import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import firebase from "firebase/compat/app";
// oxlint-disable-next-line import/no-unassigned-import -- compat Firestore를 firebase 앱에 등록하는 부수 효과 import이다
import "firebase/compat/firestore";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { accountName, maskName } from "../../src/domain/time";

type Db = firebase.firestore.Firestore;

const SUPER = "boss@korea.ac.kr";
const ADMIN = "helper@korea.ac.kr";
const arrayUnion = (...v: readonly number[]) => firebase.firestore.FieldValue.arrayUnion(...v);
const arrayRemove = (...v: readonly number[]) => firebase.firestore.FieldValue.arrayRemove(...v);
const now = () => firebase.firestore.FieldValue.serverTimestamp();

let env: RulesTestEnvironment;

beforeAll(async () => {
  firebase.firestore.setLogLevel("silent");
  env = await initializeTestEnvironment({
    projectId: "demo-coworks",
    firestore: {
      rules: readFileSync(resolve(import.meta.dir, "../../../firestore.rules"), "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("meta/roles").set({ superEmail: SUPER });
    await db.doc(`admins/${SUPER}`).set({ name: "슈퍼", grantedBy: "-", grantedAt: new Date() });
    await db.doc(`admins/${ADMIN}`).set({ name: "관리", grantedBy: SUPER, grantedAt: new Date() });
  });
});

/** 학교 Google 계정의 이름 모양. 맨 앞에 보이지 않는 문자가, 뒤에 소속이 붙는다. */
const schoolName = (name: string): string => `\u200D${name}[ 학부재학 / 컴퓨터학과 ]`;

type SignIn = { readonly sign_in_provider: "google.com" | "password" };
const GOOGLE: SignIn = { sign_in_provider: "google.com" };
const PASSWORD: SignIn = { sign_in_provider: "password" };

/**
 * 이메일이 확인된 계정. 기본 이름은 bookingDoc·detailsDoc의 김민수와 같다.
 * name이 null이면 토큰에 이름이 없고, signIn이 null이면 firebase 클레임이 없다.
 */
const ku = (
  uid: string,
  email = `${uid}@korea.ac.kr`,
  name: string | null = schoolName("김민수"),
  signIn: SignIn | null = GOOGLE,
): Db => {
  // 라이브러리는 firebase 클레임을 통째로 바꾸고, undefined면 토큰에서 뺀다. 키를 아예 안 주면 "custom"을 채운다.
  const token: Record<string, unknown> = {
    email,
    email_verified: true,
    firebase: signIn ?? undefined,
    ...(name === null ? {} : { name }),
  };
  return env.authenticatedContext(uid, token).firestore();
};

const kstDate = (offsetDays: number): string =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );

const TOMORROW = kstDate(1);
const YESTERDAY = kstDate(-1);
const slotKey = (date: string, s: number): string => `${date}_${String(s).padStart(2, "0")}`;

type Range = { readonly date: string; readonly start: number; readonly end: number };
const tomorrow = (start: number, end: number): Range => ({ date: TOMORROW, start, end });

const bookingDoc = (r: Range, uid: string) => ({
  ...r,
  uid,
  maskedName: "김*수",
  purpose: "스터디",
  createdAt: now(),
});
const detailsDoc = (uid: string) => ({
  uid,
  name: "김민수",
  email: `${uid}@korea.ac.kr`,
  studentId: "2022130123",
});

const cancelLogDoc = (r: Range, by = ADMIN) => ({
  ...r,
  name: "김민수",
  email: "minsu@korea.ac.kr",
  by,
  reason: "학생회 행사",
  at: now(),
});

const claimKey = (uid: string, date: string): string => `dayClaims/${uid}_${date}`;
const slotsOf = (r: Range): number[] =>
  Array.from({ length: r.end - r.start }, (_, i) => r.start + i);
/** 하루 한도 자리. 앞에서부터 칸 번호를 채우고 남는 자리는 -1이다. */
const heldList = (slots: readonly number[]): number[] =>
  Array.from({ length: Math.max(12, slots.length) }, (_, i) => slots[i] ?? -1);

/** 앱처럼 공개 요약에서 칸을 뺀다. 요약이 생기기 전의 예약이라 문서가 없으면 건너뛴다. */
const releasePublic = async (
  batch: firebase.firestore.WriteBatch,
  db: Db,
  date: string,
  freed: readonly number[],
) => {
  if ((await publicTaken(date)) !== null)
    batch.update(db.doc(`publicDays/${date}`), { taken: arrayRemove(...freed) });
};
/** 규칙을 거치지 않고 읽은 공개 요약의 찬 칸. 문서가 없으면 null이다. */
const publicTaken = async (date: string): Promise<number[] | null> => {
  const found: { taken: number[] | null } = { taken: null };
  await env.withSecurityRulesDisabled(async (ctx) => {
    const snap = await ctx.firestore().doc(`publicDays/${date}`).get();
    const taken: unknown = snap.get("taken");
    if (Array.isArray(taken)) found.taken = taken.map(Number).toSorted((a, b) => a - b);
  });
  return found.taken;
};

type Names = { readonly name?: string; readonly maskedName?: string };
type BookOptions = Names & {
  readonly skip?: readonly number[];
  readonly prior?: readonly number[];
};

/** 앱과 같은 모양으로 예약한다. prior는 그날 이미 자리를 차지한 칸들이다. */
const book = (
  db: Db,
  uid: string,
  id: string,
  r: Range,
  { skip = [], prior = [], name = "김민수", maskedName = "김*수" }: BookOptions = {},
) => {
  const batch = db.batch();
  batch.set(db.doc(`bookings/${id}`), { ...bookingDoc(r, uid), maskedName });
  for (const [k, s] of slotsOf(r).entries()) {
    if (!skip.includes(s)) {
      batch.set(db.doc(`slots/${slotKey(r.date, s)}`), {
        bookingId: id,
        uid,
        date: r.date,
        slot: s,
        q: prior.length + k,
      });
    }
  }
  batch.set(db.doc(claimKey(uid, r.date)), {
    uid,
    date: r.date,
    held: heldList([...prior, ...slotsOf(r)]),
  });
  batch.set(
    db.doc(`publicDays/${r.date}`),
    { date: r.date, taken: arrayUnion(...slotsOf(r).filter((s) => !skip.includes(s))) },
    { merge: true },
  );
  batch.set(db.doc(`bookingDetails/${id}`), { ...detailsDoc(uid), name });
  return batch.commit();
};

type CancelWholeOptions = {
  readonly logId?: string | null;
  readonly keepDetails?: boolean;
  readonly by?: string;
  readonly log?: Readonly<Record<string, unknown>>;
};

/** 앱과 같은 모양으로 예약을 통째로 취소한다. logId가 null이면 본인 취소처럼 기록을 남기지 않는다. claimUid가 null이면 하루 한도 자리가 없는 이관 예약이다. */
const cancelWhole = async (
  db: Db,
  id: string,
  r: Range,
  claimUid: string | null,
  { logId = id, keepDetails = false, by = ADMIN, log = {} }: CancelWholeOptions = {},
) => {
  const batch = db.batch();
  batch.delete(db.doc(`bookings/${id}`));
  if (!keepDetails) batch.delete(db.doc(`bookingDetails/${id}`));
  for (const s of slotsOf(r)) batch.delete(db.doc(`slots/${slotKey(r.date, s)}`));
  if (claimUid !== null) batch.update(db.doc(claimKey(claimUid, r.date)), { held: heldList([]) });
  await releasePublic(batch, db, r.date, slotsOf(r));
  if (logId !== null) {
    // 값이 undefined인 필드는 기록에서 뺀다.
    const fields = Object.entries({ ...cancelLogDoc(r, by), ...log });
    batch.set(
      db.doc(`cancelLogs/${logId}`),
      Object.fromEntries(fields.filter(([, v]) => v !== undefined)),
    );
  }
  return batch.commit();
};

/** 앱과 같은 모양으로 두 번째 칸만 취소한다. 첫 칸은 원래 예약에, 나머지는 새 예약에 남는다. held가 null이면 하루 한도 자리가 없는 이관 예약이다. */
const splitAfterFirst = async (
  db: Db,
  uid: string,
  id: string,
  r: Range,
  held: readonly number[] | null,
  { name = "김민수", maskedName = "김*수" }: Names = {},
) => {
  const batch = db.batch();
  const tail = { ...r, start: r.start + 2 };
  batch.delete(db.doc(`slots/${slotKey(r.date, r.start + 1)}`));
  batch.update(db.doc(`bookings/${id}`), { start: r.start, end: r.start + 1 });
  batch.set(db.doc(`bookings/${id}-tail`), { ...bookingDoc(tail, uid), maskedName });
  batch.set(db.doc(`bookingDetails/${id}-tail`), { ...detailsDoc(uid), name });
  for (const s of slotsOf(tail)) {
    batch.update(db.doc(`slots/${slotKey(r.date, s)}`), { bookingId: `${id}-tail` });
  }
  if (held !== null) batch.update(db.doc(claimKey(uid, r.date)), { held: heldList(held) });
  await releasePublic(batch, db, r.date, [r.start + 1]);
  return batch.commit();
};

/** 예약자 정보가 없는 예약의 취소 기록에 들어가는 이름과 이메일 */
const NO_DETAILS = { name: "김*수", email: "" };

/** 이관 스크립트가 만든 모양의 예약. 칸에 q가 없고 하루 한도 자리도 없다. */
const putLegacy = (id: string, r: Range, details: Readonly<Record<string, string>> | null) =>
  env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const batch = db.batch();
    batch.set(db.doc(`bookings/${id}`), bookingDoc(r, id));
    if (details) batch.set(db.doc(`bookingDetails/${id}`), { ...detailsDoc(id), ...details });
    for (const s of slotsOf(r)) {
      batch.set(db.doc(`slots/${slotKey(r.date, s)}`), {
        bookingId: id,
        uid: id,
        date: r.date,
        slot: s,
      });
    }
    batch.set(
      db.doc(`publicDays/${r.date}`),
      { date: r.date, taken: arrayUnion(...slotsOf(r)) },
      { merge: true },
    );
    await batch.commit();
  });

describe("기존 사이트 컨렉션", () => {
  test("로그인하지 않은 사람도 학교 계정도 읽거나 쓸 수 없다", async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      ctx.firestore().doc("reservations/r1").set({ name: "김민수", passwordHash: "x" }),
    );
    const anon = env.unauthenticatedContext().firestore();
    for (const db of [anon, ku("minsu"), ku("boss", SUPER)]) {
      await assertFails(db.doc("reservations/r1").get());
      await assertFails(db.doc("reservations/r1").delete());
      await assertFails(db.doc("reservationSlots/2026-12-05_10").set({ reservationId: "r1" }));
      await assertFails(db.collection("cancellationLogs").get());
    }
  });
});

describe("로그인 방식", () => {
  const others = [
    ["이메일/비밀번호", PASSWORD],
    ["로그인 방식을 알 수 없는", null],
  ] as const;

  test("Google로 로그인한 학교 계정은 읽고 예약할 수 있다", async () => {
    const db = ku("minsu");
    await assertSucceeds(book(db, "minsu", "b1", tomorrow(20, 24)));
    await assertSucceeds(db.doc("bookings/b1").get());
    await assertSucceeds(db.doc("bookingDetails/b1").get());
  });

  for (const [label, signIn] of others) {
    test(`${label} 토큰은 학교 이메일이 확인돼 있어도 읽거나 쓸 수 없다`, async () => {
      await book(ku("minsu"), "minsu", "b1", tomorrow(20, 24));
      const db = ku("minsu", undefined, undefined, signIn);
      await assertFails(db.doc("bookings/b1").get());
      await assertFails(db.doc("bookingDetails/b1").get());
      await assertFails(db.doc(`slots/${slotKey(TOMORROW, 20)}`).get());
      await assertFails(db.doc("users/minsu").set({ studentId: "2022130123" }));
      await assertFails(cancelWhole(db, "b1", tomorrow(20, 24), "minsu", { logId: null }));
      const jiho = ku("jiho", undefined, undefined, signIn);
      await assertFails(book(jiho, "jiho", "b2", tomorrow(30, 32)));
    });

    test(`${label} 토큰은 관리자 이메일이어도 관리자 권한을 얻지 못한다`, async () => {
      await book(ku("minsu"), "minsu", "b1", tomorrow(20, 24));
      const admin = ku("helper", ADMIN, undefined, signIn);
      await assertFails(admin.doc("bookingDetails/b1").get());
      await assertFails(admin.doc(`admins/${ADMIN}`).get());
      await assertFails(cancelWhole(admin, "b1", tomorrow(20, 24), "minsu"));
      await assertFails(ku("boss", SUPER, undefined, signIn).doc("meta/roles").get());
    });

    test(`${label} 토큰도 로그인하지 않은 사람만큼은 찬 칸을 볼 수 있다`, async () => {
      const db = ku("minsu", undefined, undefined, signIn);
      const days = db.collection("publicDays").where("date", ">=", TOMORROW);
      await assertSucceeds(days.limit(7).get());
      await assertFails(days.get());
      await assertFails(db.collection("slots").where("date", ">=", TOMORROW).limit(1).get());
    });
  }
});

describe("예약 만들기", () => {
  test("학교 계정이 아니면 예약 목록을 읽을 수 없다", async () => {
    await assertFails(ku("x", "x@gmail.com").doc("bookings/any").get());
  });

  test("로그인하지 않으면 오늘부터 찬 칸만 일주일치까지 볼 수 있다", async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 24));
    const anon = env.unauthenticatedContext().firestore();
    const from = (date: string) => anon.collection("publicDays").where("date", ">=", date);
    const seen = await assertSucceeds(from(TOMORROW).limit(7).get());
    expect(seen.docs.map((d) => d.data())).toEqual([{ date: TOMORROW, taken: [20, 21, 22, 23] }]);
    await assertFails(from(TOMORROW).limit(8).get());
    await assertFails(from(TOMORROW).get());
    await assertSucceeds(from(kstDate(0)).limit(7).get());
    await assertFails(from(YESTERDAY).limit(7).get());
    await assertFails(anon.collection("publicDays").limit(7).get());
    await assertFails(anon.doc(`publicDays/${TOMORROW}`).set({ date: TOMORROW, taken: [] }));
    await assertFails(anon.doc(`publicDays/${TOMORROW}`).delete());
  });

  test("로그인하지 않으면 누가 잡았는지 담긴 칸 문서는 볼 수 없다", async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 24));
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(anon.collection("slots").where("date", ">=", TOMORROW).limit(1).get());
    await assertFails(anon.doc(`slots/${slotKey(TOMORROW, 20)}`).get());
    await assertFails(anon.collection("bookings").limit(1).get());
    await assertFails(anon.doc("bookingDetails/b1").get());
    await assertFails(anon.doc(`slots/${slotKey(TOMORROW, 20)}`).delete());
  });

  test("범위의 모든 칸을 함께 만들면 예약된다", async () => {
    await assertSucceeds(book(ku("minsu"), "minsu", "b1", tomorrow(20, 24)));
  });

  test("이미 잡힌 칸과 겹치면 예약되지 않는다", async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 24));
    await assertFails(book(ku("jiho"), "jiho", "b2", tomorrow(23, 26)));
  });

  test("칸 하나라도 빠지면 예약되지 않는다", async () => {
    await assertFails(book(ku("minsu"), "minsu", "b1", tomorrow(20, 24), { skip: [22] }));
  });

  test("예약자 정보 없이는 예약되지 않는다", async () => {
    const db = ku("minsu");
    const batch = db.batch();
    batch.set(db.doc("bookings/b1"), bookingDoc(tomorrow(20, 21), "minsu"));
    batch.set(db.doc(`slots/${slotKey(TOMORROW, 20)}`), {
      bookingId: "b1",
      uid: "minsu",
      date: TOMORROW,
      slot: 20,
      q: 0,
    });
    batch.set(db.doc(claimKey("minsu", TOMORROW)), {
      uid: "minsu",
      date: TOMORROW,
      held: heldList([20]),
    });
    await assertFails(batch.commit());
  });

  test("하루 한도 자리 없이 칸만 만들면 예약되지 않는다", async () => {
    const db = ku("minsu");
    const batch = db.batch();
    batch.set(db.doc("bookings/b1"), bookingDoc(tomorrow(20, 21), "minsu"));
    batch.set(db.doc("bookingDetails/b1"), detailsDoc("minsu"));
    batch.set(db.doc(`slots/${slotKey(TOMORROW, 20)}`), {
      bookingId: "b1",
      uid: "minsu",
      date: TOMORROW,
      slot: 20,
    });
    await assertFails(batch.commit());
  });

  test("한 번에 6시간을 꽉 채워 예약하고, 줄이고, 취소할 수 있다", async () => {
    const db = ku("minsu");
    await assertSucceeds(book(db, "minsu", "b1", tomorrow(20, 32)));

    const shrink = db.batch();
    shrink.update(db.doc("bookings/b1"), { start: 20, end: 22 });
    for (const s of slotsOf(tomorrow(22, 32)))
      shrink.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    shrink.update(db.doc(claimKey("minsu", TOMORROW)), { held: heldList([20, 21]) });
    await releasePublic(shrink, db, TOMORROW, slotsOf(tomorrow(22, 32)));
    await assertSucceeds(shrink.commit());
    expect(await publicTaken(TOMORROW)).toEqual([20, 21]);

    const cancel = db.batch();
    cancel.delete(db.doc("bookings/b1"));
    cancel.delete(db.doc("bookingDetails/b1"));
    for (const s of [20, 21]) cancel.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    cancel.update(db.doc(claimKey("minsu", TOMORROW)), { held: heldList([]) });
    await releasePublic(cancel, db, TOMORROW, [20, 21]);
    await assertSucceeds(cancel.commit());
    expect(await publicTaken(TOMORROW)).toEqual([]);
  });

  test("관리자는 6시간짜리 예약도 통째로 강제 취소할 수 있다", async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 32));
    await assertSucceeds(cancelWhole(ku("helper", ADMIN), "b1", tomorrow(20, 32), "minsu"));
    expect(await publicTaken(TOMORROW)).toEqual([]);
  });

  test("6시간을 넘으면 예약되지 않는다", async () => {
    await assertFails(book(ku("minsu"), "minsu", "b1", tomorrow(10, 23)));
  });

  test("지난 날짜는 예약되지 않는다", async () => {
    await assertFails(book(ku("minsu"), "minsu", "b1", { date: YESTERDAY, start: 20, end: 22 }));
  });

  test("90일 뒤 날짜는 마지막 칸까지, 6시간을 꽉 채워서도 예약된다", async () => {
    const date = kstDate(90);
    await assertSucceeds(book(ku("minsu"), "minsu", "b1", { date, start: 36, end: 48 }));
    await assertSucceeds(book(ku("jiho"), "jiho", "b2", { date, start: 0, end: 12 }));
  });

  test("91일 뒤부터는 첫 칸도 예약되지 않는다", async () => {
    const at = (days: number) => ({ date: kstDate(days), start: 0, end: 1 });
    await assertFails(book(ku("minsu"), "minsu", "b1", at(91)));
    await assertFails(book(ku("minsu"), "minsu", "b2", at(365 * 5)));
  });

  test("제한이 생기기 전에 잡은 먼 날짜의 예약도 가운데를 취소해 나눌 수 있다", async () => {
    const far = { date: kstDate(120), start: 20, end: 24 };
    await env.withSecurityRulesDisabled((ctx) => book(ctx.firestore(), "minsu", "far", far));
    await assertSucceeds(splitAfterFirst(ku("minsu"), "minsu", "far", far, [20, -1, 22, 23]));
  });

  test("먼 날짜에 가진 칸을 빌미로 시간을 늘리거나 남의 칸을 넘겨받을 수 없다", async () => {
    const far = { date: kstDate(120), start: 20, end: 22 };
    await env.withSecurityRulesDisabled(async (ctx) => {
      await book(ctx.firestore(), "minsu", "far", far);
      await book(ctx.firestore(), "jiho", "other", { ...far, start: 30, end: 32 });
    });
    const db = ku("minsu");
    // 가진 칸에서 시작해 뒤로 늘린 예약
    const wider = db.batch();
    wider.delete(db.doc("bookings/far"));
    wider.delete(db.doc("bookingDetails/far"));
    wider.set(db.doc("bookings/wide"), bookingDoc({ ...far, end: 24 }, "minsu"));
    wider.set(db.doc("bookingDetails/wide"), detailsDoc("minsu"));
    for (const s of [20, 21]) {
      wider.update(db.doc(`slots/${slotKey(far.date, s)}`), { bookingId: "wide" });
    }
    for (const [k, s] of [22, 23].entries()) {
      wider.set(db.doc(`slots/${slotKey(far.date, s)}`), {
        bookingId: "wide",
        uid: "minsu",
        date: far.date,
        slot: s,
        q: 2 + k,
      });
    }
    wider.update(db.doc(claimKey("minsu", far.date)), { held: heldList([20, 21, 22, 23]) });
    await assertFails(wider.commit());
    // 완전히 새 시간
    await assertFails(
      book(db, "minsu", "fresh", { ...far, start: 40, end: 42 }, { prior: [20, 21] }),
    );
    // 남의 칸 위
    await assertFails(
      book(db, "minsu", "theirs", { ...far, start: 30, end: 32 }, { prior: [20, 21] }),
    );
  });

  test("먼 날짜의 예약에서 취소한 가운데 칸을 두 조각을 합쳐 다시 잡을 수 없다", async () => {
    const far = { date: kstDate(120), start: 20, end: 24 };
    await env.withSecurityRulesDisabled((ctx) => book(ctx.firestore(), "minsu", "far", far));
    const db = ku("minsu");
    await assertSucceeds(splitAfterFirst(db, "minsu", "far", far, [20, -1, 22, 23]));
    const merge = db.batch();
    for (const id of ["far", "far-tail"]) {
      merge.delete(db.doc(`bookings/${id}`));
      merge.delete(db.doc(`bookingDetails/${id}`));
    }
    merge.set(db.doc("bookings/again"), bookingDoc(far, "minsu"));
    merge.set(db.doc("bookingDetails/again"), detailsDoc("minsu"));
    for (const s of [20, 22, 23]) {
      merge.update(db.doc(`slots/${slotKey(far.date, s)}`), { bookingId: "again" });
    }
    merge.set(db.doc(`slots/${slotKey(far.date, 21)}`), {
      bookingId: "again",
      uid: "minsu",
      date: far.date,
      slot: 21,
      q: 1,
    });
    merge.update(db.doc(claimKey("minsu", far.date)), { held: heldList([20, 21, 22, 23]) });
    merge.set(
      db.doc(`publicDays/${far.date}`),
      { date: far.date, taken: arrayUnion(21) },
      { merge: true },
    );
    await assertFails(merge.commit());
  });

  test("먼 날짜의 6시간 예약도 가운데를 취소해 나눌 수 있다", async () => {
    const far = { date: kstDate(120), start: 20, end: 32 };
    await env.withSecurityRulesDisabled((ctx) => book(ctx.firestore(), "minsu", "far", far));
    await assertSucceeds(
      splitAfterFirst(ku("minsu"), "minsu", "far", far, [20, -1, ...slotsOf(far).slice(2)]),
    );
  });
});

describe("예약자 이름", () => {
  const r = tomorrow(20, 21);
  const bookAs = (displayName: string | null, names: Names) =>
    book(ku("minsu", undefined, displayName), "minsu", "b1", r, names);

  test.each([
    "김민수",
    "김민",
    "김",
    "남궁민수",
    "가나다라마바사아자차카타파하",
    "KIM MINSU",
    "Mary Jane Watson-Parker",
    "Li",
    "José García",
    "José García".normalize("NFD"),
    "Nguyễn Văn An",
    "O’Brien 😀",
    "Kim 𠮷野",
    "김 Minsu",
    "김민수 (Kim)",
    "王小明",
    "たなか",
    "김민수".normalize("NFD"),
    "김".normalize("NFD"),
    "김민수😀",
    "😀",
    "😀김",
    "👍🏽김민수👍🏽",
    "𠮷野家",
    "Иван Петров",
    "\u3000김민수\u00A0",
    "가".repeat(45),
    "A".repeat(45),
    "Christopher Alexander Maximilian Thomas Smith",
  ])("앱이 계산한 이름과 가린 이름으로 예약된다: %s", async (raw) => {
    const name = accountName(schoolName(raw), "minsu@korea.ac.kr");
    await assertSucceeds(bookAs(schoolName(raw), { name, maskedName: maskName(name) }));
  });

  test.each([
    ["이름 없음", null],
    ["빈 이름", ""],
    ["소속만 있음", schoolName("")],
  ])(
    "Google 이름이 없으면 이메일 앞부분만 이름으로 쓸 수 있다: %s",
    async (_label, displayName) => {
      await assertFails(bookAs(displayName, {}));
      await assertFails(bookAs(displayName, { name: "", maskedName: "" }));
      await assertSucceeds(bookAs(displayName, { name: "minsu", maskedName: "m***" }));
    },
  );

  test("토큰과 다른 실명으로 예약할 수 없다", async () => {
    for (const name of ["이지호", "김민수 회장", "김*수", "", schoolName("김민수")]) {
      await assertFails(bookAs(schoolName("김민수"), { name }));
    }
  });

  test.each([
    ["김민수", ["총학생회장 홍길동", "이지호", "이*호", "김민수", "김*호", "김**수", "김*", ""]],
    ["김민", ["김민", "이*", "김**"]],
    ["김", ["이", "김*"]],
    ["KIM MINSU", ["KIM MINSU", "J*** M***", "K*** H***", "K***", "K*** M*** 회장"]],
    ["Li", ["Li", "K***", "L*** M***"]],
    ["김민수😀", ["총학생회장 홍길동", "이*😀", "김*호", "김**회장", "*", "김*민*😀", ""]],
  ])("실명과 맞지 않는 가린 이름으로 예약할 수 없다: %s", async (name, masks) => {
    for (const maskedName of masks) {
      await assertFails(bookAs(schoolName(name), { name, maskedName }));
    }
  });

  test("긴 영문 이름으로도 6시간을 꽉 채워 예약된다", async () => {
    const name = "Mary Jane Watson-Parker";
    const db = ku("minsu", undefined, schoolName(name));
    const names = { name, maskedName: maskName(name) };
    await assertSucceeds(book(db, "minsu", "b1", tomorrow(20, 32), names));
  });

  test("예약한 뒤 Google 이름이 바뀌면 나눈 예약에는 지금 이름만 쓸 수 있다", async () => {
    const whole = tomorrow(20, 32);
    await book(ku("minsu"), "minsu", "b1", whole);
    const db = ku("minsu", undefined, schoolName("김지호"));
    const held = [20, -1, ...slotsOf(whole).slice(2)];
    await assertFails(splitAfterFirst(db, "minsu", "b1", whole, held));
    await assertSucceeds(
      splitAfterFirst(db, "minsu", "b1", whole, held, { name: "김지호", maskedName: "김*호" }),
    );
  });
});

describe("하루 6시간 합산", () => {
  beforeEach(async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 28));
    await book(ku("minsu"), "minsu", "b2", tomorrow(30, 34), { prior: slotsOf(tomorrow(20, 28)) });
  });
  const all = [...slotsOf(tomorrow(20, 28)), ...slotsOf(tomorrow(30, 34))];

  test("합계 6시간을 채우면 그날은 더 예약되지 않는다", async () => {
    await assertFails(book(ku("minsu"), "minsu", "b3", tomorrow(40, 41), { prior: all }));
  });

  test("아직 가진 칸의 자리를 덮어써 13번째 칸을 잡을 수 없다", async () => {
    const db = ku("minsu");
    const batch = db.batch();
    batch.set(db.doc("bookings/b3"), bookingDoc(tomorrow(40, 41), "minsu"));
    batch.set(db.doc("bookingDetails/b3"), detailsDoc("minsu"));
    batch.set(db.doc(`slots/${slotKey(TOMORROW, 40)}`), {
      bookingId: "b3",
      uid: "minsu",
      date: TOMORROW,
      slot: 40,
      q: 0,
    });
    batch.update(db.doc(claimKey("minsu", TOMORROW)), { held: heldList([40, ...all.slice(1)]) });
    await assertFails(batch.commit());
  });

  test("칸을 남긴 채 자리만 비울 수 없다", async () => {
    await assertFails(
      ku("minsu")
        .doc(claimKey("minsu", TOMORROW))
        .update({ held: heldList([-1, ...all.slice(1)]) }),
    );
  });

  test("자리를 비우지 않고 칸만 지울 수 없다", async () => {
    const db = ku("minsu");
    const batch = db.batch();
    batch.delete(db.doc("bookings/b2"));
    batch.delete(db.doc("bookingDetails/b2"));
    for (const s of slotsOf(tomorrow(30, 34)))
      batch.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    await assertFails(batch.commit());
  });

  test("취소하면서 자리를 비우면 그만큼 다시 예약할 수 있다", async () => {
    const db = ku("minsu");
    const batch = db.batch();
    batch.delete(db.doc("bookings/b2"));
    batch.delete(db.doc("bookingDetails/b2"));
    for (const s of slotsOf(tomorrow(30, 34)))
      batch.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    batch.update(db.doc(claimKey("minsu", TOMORROW)), {
      held: heldList(slotsOf(tomorrow(20, 28))),
    });
    await assertSucceeds(batch.commit());
    await assertSucceeds(
      book(db, "minsu", "b3", tomorrow(40, 44), { prior: slotsOf(tomorrow(20, 28)) }),
    );
  });

  test("다른 학생은 내 하루 자리를 보거나 고칠 수 없다", async () => {
    await assertFails(ku("jiho").doc(claimKey("minsu", TOMORROW)).get());
    await assertFails(
      ku("jiho")
        .doc(claimKey("minsu", TOMORROW))
        .update({ held: heldList([]) }),
    );
  });
});

describe("공개 요약", () => {
  const ref = (db: Db, date = TOMORROW) => db.doc(`publicDays/${date}`);
  beforeEach(async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 24));
  });

  test("실제로 빈 칸을 찼다고 쓸 수 없다", async () => {
    const db = ku("jiho");
    await assertFails(ref(db).update({ taken: arrayUnion(30) }));
    await assertFails(ref(db).update({ taken: arrayUnion(30, 31) }));
    await assertFails(ref(db, kstDate(2)).set({ date: kstDate(2), taken: [30] }));
  });

  test("실제로 찬 칸을 비었다고 쓸 수 없다", async () => {
    const db = ku("jiho");
    await assertFails(ref(db).update({ taken: arrayRemove(20) }));
    await assertFails(ref(db).update({ taken: [] }));
    await assertFails(ref(db).delete());
  });

  test("칸이 아닌 값, 겹친 칸, 다른 필드, 빈 문서는 쓸 수 없다", async () => {
    const db = ku("minsu");
    for (const taken of [
      ["20"],
      [20, 20.5, 21, 22, 23],
      [20, 21, 22, 23, 48],
      [20, 21, 22, 23, 23],
      "20",
      null,
    ])
      await assertFails(ref(db).update({ taken }));
    await assertFails(ref(db).update({ uid: "minsu" }));
    await assertFails(ref(db, kstDate(2)).set({ date: kstDate(2), taken: [] }));
    await assertFails(ref(db, "아무거나").set({ date: "아무거나", taken: [] }));
  });

  test("요약에서 빠진 칸은 실제 칸대로 바로잡을 수 있고, 빠져 있어도 예약을 취소할 수 있다", async () => {
    await env.withSecurityRulesDisabled((ctx) => ref(ctx.firestore()).update({ taken: [21, 40] }));
    await assertSucceeds(ref(ku("jiho")).update({ taken: [20, 21, 22, 23] }));
    await env.withSecurityRulesDisabled((ctx) => ref(ctx.firestore()).update({ taken: [21] }));
    await assertSucceeds(
      splitAfterFirst(ku("minsu"), "minsu", "b1", tomorrow(20, 24), [20, -1, 22, 23]),
    );
  });

  test("요약이 생기기 전에 만든 6시간 예약도 요약 없이 취소할 수 있다", async () => {
    const r = { date: kstDate(2), start: 0, end: 12 };
    await book(ku("jiho"), "jiho", "b2", r);
    await env.withSecurityRulesDisabled((ctx) => ref(ctx.firestore(), r.date).delete());
    await assertSucceeds(cancelWhole(ku("jiho"), "b2", r, "jiho", { logId: null }));
    expect(await publicTaken(r.date)).toBeNull();
  });

  test("6시간보다 긴 이관 예약도 관리자는 강제 취소하고, 학생은 12칸 넘게 뺄 수 없다", async () => {
    const long = { date: kstDate(2), start: 10, end: 26 };
    await putLegacy("legacy-long", long, null);
    await assertFails(ref(ku("jiho"), long.date).update({ taken: arrayRemove(...slotsOf(long)) }));
    await assertSucceeds(
      cancelWhole(ku("helper", ADMIN), "legacy-long", long, null, { log: NO_DETAILS }),
    );
    expect(await publicTaken(long.date)).toEqual([]);
  });

  test("이미 36칸이 찬 날에도 6시간을 예약하고, 나누고, 강제 취소할 수 있다", async () => {
    const date = kstDate(3);
    for (const [i, uid] of ["a1", "a2", "a3"].entries())
      await book(ku(uid), uid, uid, { date, start: 12 + i * 12, end: 24 + i * 12 });
    const r = { date, start: 0, end: 12 };
    await assertSucceeds(book(ku("jiho"), "jiho", "b2", r));
    await assertSucceeds(
      cancelWhole(ku("helper", ADMIN), "b2", r, "jiho", {
        log: { email: "jiho@korea.ac.kr" },
      }),
    );
    await assertSucceeds(book(ku("jiho"), "jiho", "b3", r));
    await assertSucceeds(
      splitAfterFirst(ku("jiho"), "jiho", "b3", r, [0, -1, ...slotsOf(r).slice(2)]),
    );
    expect(await publicTaken(date)).toEqual([0, ...slotsOf({ date, start: 2, end: 48 })]);
  });

  test("같은 날 동시에 들어온 예약이 서로의 칸을 지우지 않는다", async () => {
    const people = ["a1", "a2", "a3", "a4"];
    await Promise.all(
      people.map((uid, i) => book(ku(uid), uid, uid, tomorrow(24 + i * 6, 30 + i * 6))),
    );
    expect(await publicTaken(TOMORROW)).toEqual(slotsOf(tomorrow(20, 48)));
  });
});

describe("하루 한도 자리 문서", () => {
  const putClaim = (date: unknown, held: readonly unknown[] = heldList([20])) =>
    ku("minsu")
      .doc(claimKey("minsu", String(date)))
      .set({ uid: "minsu", date, held });

  test("오늘부터 90일 뒤까지의 날짜에는 만들 수 있다", async () => {
    await assertSucceeds(putClaim(kstDate(0)));
    await assertSucceeds(putClaim(TOMORROW));
    await assertSucceeds(putClaim(kstDate(90)));
  });

  test("내일과 90일 뒤 예약은 자리 문서를 함께 만든다", async () => {
    const db = ku("minsu");
    for (const [id, date] of [
      ["b1", TOMORROW],
      ["b2", kstDate(90)],
    ] as const) {
      await assertSucceeds(book(db, "minsu", id, { date, start: 20, end: 22 }));
      const claim = await db.doc(claimKey("minsu", date)).get();
      expect(claim.data()).toEqual({ uid: "minsu", date, held: heldList([20, 21]) });
    }
  });

  test.each([
    ["긴 문자열", "x".repeat(1000)],
    ["날짜 뒤에 붙은 글자", `${TOMORROW}-junk`],
    ["자릿수가 다른 날짜", TOMORROW.replace(/^(\d+)-/, "$1-0")],
    ["숫자", 20270101],
  ])("날짜 형식이 아니면 만들 수 없다: %s", async (_label, date) => {
    await assertFails(putClaim(date));
  });

  test("달력에 없는 날짜로는 만들 수 없다", async () => {
    // 2월 30일이나 32일처럼 예약할 수 있는 기간의 달에 없는 날을 넣어 본다.
    const real = new Set(Array.from({ length: 91 }, (_, i) => kstDate(i)));
    const months = new Set([...real].map((d) => d.slice(0, 7)));
    for (const month of months) {
      for (const day of ["00", "30", "31", "32", "45", "99"]) {
        const date = `${month}-${day}`;
        if (!real.has(date)) await assertFails(putClaim(date));
      }
    }
  });

  test("지난 날짜로는 만들 수 없다", async () => {
    await assertFails(putClaim(YESTERDAY));
  });

  test("90일 뒤를 넘는 날짜로는 만들 수 없다", async () => {
    await assertFails(putClaim(kstDate(91)));
    await assertFails(putClaim("9999-12-31"));
  });

  test.each([
    ["-2", -2],
    ["48", 48],
    ["큰 수", 1_000_000],
    ["소수", 20.5],
    // SDK는 -0을 정수가 아니라 실수로 보낸다.
    ["실수 0", -0],
    ["문자열", "20"],
  ])("자리에 칸 번호가 아닌 값을 넣어 만들거나 고칠 수 없다: %s", async (_label, value) => {
    const last = [...heldList([]).slice(1), value];
    await assertFails(putClaim(TOMORROW, last));
    await assertSucceeds(putClaim(TOMORROW));
    const claim = ku("minsu").doc(claimKey("minsu", TOMORROW));
    await assertFails(claim.update({ held: last }));
  });

  test("자리에는 첫 칸과 마지막 칸 번호도 넣을 수 있다", async () => {
    await assertSucceeds(putClaim(TOMORROW, heldList([0, 47])));
  });

  test("관리자가 지난 예약을 강제 취소하면 지난 날짜의 자리도 비워진다", async () => {
    const r = { date: YESTERDAY, start: 20, end: 32 };
    await env.withSecurityRulesDisabled((ctx) => book(ctx.firestore(), "minsu", "old", r));
    const db = ku("helper", ADMIN);
    await assertSucceeds(cancelWhole(db, "old", r, "minsu"));
    const claim = await db.doc(claimKey("minsu", YESTERDAY)).get();
    expect(claim.data()?.["held"]).toEqual(heldList([]));
  });
});

describe("저장된 학번", () => {
  const mine = () => ku("minsu").doc("users/minsu");

  test("본인은 학번을 저장하고 바꿀 수 있다", async () => {
    await assertSucceeds(mine().set({ studentId: "2022130123" }));
    await assertSucceeds(mine().set({ studentId: "2022130999" }));
  });

  test("다른 학생은 남의 학번을 저장할 수 없다", async () => {
    await assertFails(ku("jiho").doc("users/minsu").set({ studentId: "2022130123" }));
  });

  test.each([
    ["짧은 문자열", { studentId: "2022" }],
    ["숫자", { studentId: 2022130123 }],
    ["목록", { studentId: ["2022130123"] }],
    ["빈 문서", {}],
    ["다른 필드", { studentId: "2022130123", memo: "x" }],
  ])("10자리 숫자 문자열이 아니면 저장할 수 없다: %s", async (_label, data) => {
    await assertFails(mine().set(data));
  });

  test("본인도 저장된 학번 문서를 지울 수 없다", async () => {
    await assertSucceeds(mine().set({ studentId: "2022130123" }));
    await assertFails(mine().delete());
  });
});

describe("취소", () => {
  beforeEach(async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 28));
  });

  test("다른 사람은 내 예약을 취소할 수 없다", async () => {
    const db = ku("jiho");
    const batch = db.batch();
    batch.delete(db.doc("bookings/b1"));
    for (let s = 20; s < 28; s++) batch.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    await assertFails(batch.commit());
  });

  test("가운데를 취소하면 앞은 줄고 뒤는 새 예약으로 나뉜다", async () => {
    const db = ku("minsu");
    const batch = db.batch();
    batch.update(db.doc("bookings/b1"), { start: 20, end: 22 });
    batch.set(db.doc("bookings/b2"), bookingDoc(tomorrow(24, 28), "minsu"));
    for (const s of [22, 23]) batch.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    for (const s of [24, 25, 26, 27]) {
      batch.update(db.doc(`slots/${slotKey(TOMORROW, s)}`), { bookingId: "b2" });
    }
    batch.set(db.doc("bookingDetails/b2"), detailsDoc("minsu"));
    batch.update(db.doc(claimKey("minsu", TOMORROW)), {
      held: heldList([20, 21, -1, -1, 24, 25, 26, 27]),
    });
    await releasePublic(batch, db, TOMORROW, [22, 23]);
    await assertSucceeds(batch.commit());
  });

  test("6시간 예약에서 두 번째 칸만 취소해 뒤 10칸을 새 예약으로 옮길 수 있다", async () => {
    // 한 칸을 취소할 때 옮길 칸이 가장 많은 경우다. 에뮬레이터는 같은 요청에서 쓰는 문서를 문서 접근 한도에 세지 않는 것으로 보여, 운영의 20회 한도는 여기서 확인되지 않는다.
    const whole = { date: kstDate(2), start: 20, end: 32 };
    await book(ku("minsu"), "minsu", "long", whole);
    await assertSucceeds(
      splitAfterFirst(ku("minsu"), "minsu", "long", whole, [20, -1, ...slotsOf(whole).slice(2)]),
    );
    expect(await publicTaken(whole.date)).toEqual([20, ...slotsOf(whole).slice(2)]);
  });

  test("q가 없는 이관 예약도 가운데를 취소해 나눌 수 있다", async () => {
    const whole = tomorrow(30, 42);
    await putLegacy("jiho", whole, {});
    await assertSucceeds(splitAfterFirst(ku("jiho"), "jiho", "jiho", whole, null));
  });

  test("이미 가진 칸을 새 예약으로 돌려 같은 시간에 예약을 겹쳐 쌓을 수 없다", async () => {
    const db = ku("minsu");
    const r = tomorrow(20, 28);
    const batch = db.batch();
    batch.set(db.doc("bookings/b2"), bookingDoc(r, "minsu"));
    batch.set(db.doc("bookingDetails/b2"), detailsDoc("minsu"));
    for (const s of slotsOf(r)) {
      batch.update(db.doc(`slots/${slotKey(TOMORROW, s)}`), { bookingId: "b2" });
    }
    await assertFails(batch.commit());
  });

  test("원래 예약이 아직 덮는 칸은 하나도 내 다른 예약으로 돌릴 수 없다", async () => {
    const db = ku("minsu");
    // 원래 예약을 줄이되 21번 칸은 남긴 채, 새 예약이 21번 칸부터 가져가려 한다.
    const batch = db.batch();
    batch.update(db.doc("bookings/b1"), { start: 20, end: 22 });
    batch.set(db.doc("bookings/b2"), bookingDoc(tomorrow(21, 28), "minsu"));
    batch.set(db.doc("bookingDetails/b2"), detailsDoc("minsu"));
    for (const s of slotsOf(tomorrow(21, 28))) {
      batch.update(db.doc(`slots/${slotKey(TOMORROW, s)}`), { bookingId: "b2" });
    }
    await assertFails(batch.commit());

    // 원래 예약을 건드리지 않고 한 칸만 가져가는 요청
    const one = db.batch();
    one.set(db.doc("bookings/b3"), bookingDoc(tomorrow(27, 28), "minsu"));
    one.set(db.doc("bookingDetails/b3"), detailsDoc("minsu"));
    one.update(db.doc(`slots/${slotKey(TOMORROW, 27)}`), { bookingId: "b3" });
    await assertFails(one.commit());
  });

  test("칸을 지우고 다시 만드는 요청으로도 예약을 겹쳐 쌓을 수 없다", async () => {
    const db = ku("minsu");
    const r = tomorrow(20, 28);
    const batch = db.batch();
    for (const s of slotsOf(r)) batch.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    batch.set(db.doc("bookings/b2"), bookingDoc(r, "minsu"));
    batch.set(db.doc("bookingDetails/b2"), detailsDoc("minsu"));
    for (const [q, s] of slotsOf(r).entries()) {
      batch.set(db.doc(`slots/${slotKey(TOMORROW, s)}`), {
        bookingId: "b2",
        uid: "minsu",
        date: TOMORROW,
        slot: s,
        q,
      });
    }
    await assertFails(batch.commit());
  });

  test("예약을 줄이면서 빠진 칸을 남겨 두면 거부된다", async () => {
    await assertFails(ku("minsu").doc("bookings/b1").update({ start: 20, end: 24 }));
  });

  test.each([
    ["마지막 30분", 20, 31],
    ["처음 30분", 21, 32],
    ["양쪽 30분", 21, 31],
    ["뒤 3시간", 20, 26],
    ["30분만 남기고 앞뒤", 25, 26],
  ])("6시간 예약에서 %s 취소할 수 있다", async (_label, start, end) => {
    const db = ku("jiho");
    const whole = { date: kstDate(2), start: 20, end: 32 };
    await book(db, "jiho", "long", whole);
    const gone = slotsOf(whole).filter((s) => s < start || s >= end);
    const batch = db.batch();
    batch.update(db.doc("bookings/long"), { start, end });
    for (const s of gone) batch.delete(db.doc(`slots/${slotKey(whole.date, s)}`));
    batch.update(db.doc(claimKey("jiho", whole.date)), {
      held: slotsOf(whole).map((s) => (gone.includes(s) ? -1 : s)),
    });
    await releasePublic(batch, db, whole.date, gone);
    await assertSucceeds(batch.commit());
  });

  test("예약을 줄이면서 아직 덮는 칸을 지울 수 없다", async () => {
    const db = ku("minsu");
    const batch = db.batch();
    batch.update(db.doc("bookings/b1"), { end: 26 });
    for (const s of [22, 26, 27]) batch.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    batch.update(db.doc(claimKey("minsu", TOMORROW)), {
      held: heldList([20, 21, -1, 23, 24, 25]),
    });
    await releasePublic(batch, db, TOMORROW, [22, 26, 27]);
    await assertFails(batch.commit());
  });

  test("시작이나 끝을 소수로 바꿔 칸 없는 예약을 남길 수 없다", async () => {
    const db = ku("jiho");
    await book(db, "jiho", "g1", tomorrow(30, 31));
    // 칸과 하루 한도 자리는 비우고 예약은 30.5~31로 남기려 한다. 되풀이하면 같은 시간에 끝없이 쌓을 수 있다.
    const batch = db.batch();
    batch.update(db.doc("bookings/g1"), { start: 30.5 });
    batch.delete(db.doc(`slots/${slotKey(TOMORROW, 30)}`));
    batch.update(db.doc(claimKey("jiho", TOMORROW)), { held: heldList([]) });
    await releasePublic(batch, db, TOMORROW, [30]);
    await assertFails(batch.commit());
  });

  test.each([
    ["소수 시작", { start: 20.5 }],
    ["소수 끝", { end: 27.5 }],
    ["문자열 시작", { start: "20" }],
    ["문자열 끝", { end: "28" }],
    ["빈 값", { end: null }],
  ])("예약을 줄일 때 시작과 끝은 정수여야 한다: %s", async (_label, change) => {
    await assertFails(ku("minsu").doc("bookings/b1").update(change));
  });

  test("값이 같아도 정수가 아닌 시작 칸으로 바꾸거나 만들 수 없다", async () => {
    const db = ku("jiho");
    const midnight = tomorrow(0, 2);
    await assertSucceeds(book(db, "jiho", "m1", midnight));
    // SDK는 -0을 정수가 아니라 실수로 보낸다.
    await assertFails(db.doc("bookings/m1").update({ start: -0 }));
    await assertSucceeds(cancelWhole(db, "m1", midnight, "jiho", { logId: null }));
    const doc = { ...bookingDoc(midnight, "jiho"), start: -0 };
    const batch = db.batch();
    batch.set(db.doc("bookings/m2"), doc);
    batch.set(db.doc("bookingDetails/m2"), detailsDoc("jiho"));
    for (const [q, s] of [0, 1].entries())
      batch.set(db.doc(`slots/${slotKey(TOMORROW, s)}`), {
        bookingId: "m2",
        uid: "jiho",
        date: TOMORROW,
        slot: s,
        q,
      });
    batch.update(db.doc(claimKey("jiho", TOMORROW)), { held: heldList([0, 1]) });
    await assertFails(batch.commit());
  });

  test("6시간 예약을 세 구간으로 나눌 수 있다", async () => {
    // 길이와 상관없이 앱이 언제나 허용하는 조각 수다(domain/cancelPlan.ts).
    const db = ku("jiho");
    const date = kstDate(2);
    await book(db, "jiho", "long", { date, start: 20, end: 32 });
    const batch = db.batch();
    batch.update(db.doc("bookings/long"), { end: 21 });
    for (const s of [21, 23]) batch.delete(db.doc(`slots/${slotKey(date, s)}`));
    for (const [id, start, end] of [
      ["p1", 22, 23],
      ["p2", 24, 32],
    ] as const) {
      batch.set(db.doc(`bookings/${id}`), bookingDoc({ date, start, end }, "jiho"));
      batch.set(db.doc(`bookingDetails/${id}`), detailsDoc("jiho"));
      for (const s of slotsOf({ date, start, end }))
        batch.update(db.doc(`slots/${slotKey(date, s)}`), { bookingId: id });
    }
    batch.update(db.doc(claimKey("jiho", date)), {
      held: [20, -1, 22, -1, ...slotsOf({ date, start: 24, end: 32 })],
    });
    await releasePublic(batch, db, date, [21, 23]);
    await assertSucceeds(batch.commit());
  });

  test("관리자는 남의 예약을 강제 취소하고 기록을 남길 수 있다", async () => {
    await assertSucceeds(cancelWhole(ku("helper", ADMIN), "b1", tomorrow(20, 28), "minsu"));
  });

  test("취소 기록 없이는 강제 취소할 수 없다", async () => {
    const db = ku("helper", ADMIN);
    const r = tomorrow(20, 28);
    await assertFails(cancelWhole(db, "b1", r, "minsu", { logId: null }));
    await assertFails(cancelWhole(db, "b1", r, "minsu", { logId: "other" }));
  });

  test("예약자 정보를 남겨 둔 채 예약을 지울 수 없다", async () => {
    const r = tomorrow(20, 28);
    await assertFails(cancelWhole(ku("helper", ADMIN), "b1", r, "minsu", { keepDetails: true }));
    await assertFails(
      cancelWhole(ku("minsu"), "b1", r, "minsu", { keepDetails: true, logId: null }),
    );
  });

  test("본인은 기록 없이 취소하고, 관리자가 아니면 기록을 남길 수 없다", async () => {
    const r = tomorrow(20, 28);
    const mine = ku("minsu");
    await assertFails(cancelWhole(mine, "b1", r, "minsu", { by: "minsu@korea.ac.kr" }));
    await assertSucceeds(cancelWhole(mine, "b1", r, "minsu", { logId: null }));
  });

  test("관리자도 자기 예약은 시작 전이면 기록 없이, 시작한 뒤에는 기록을 남겨야 지울 수 있다", async () => {
    const db = ku("helper", ADMIN);
    const upcoming = tomorrow(30, 32);
    await book(db, "helper", "h1", upcoming);
    await assertSucceeds(cancelWhole(db, "h1", upcoming, "helper", { logId: null }));

    const past = { date: YESTERDAY, start: 20, end: 22 };
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc("bookings/old").set(bookingDoc(past, "helper"));
      for (const s of slotsOf(past)) {
        await ctx
          .firestore()
          .doc(`slots/${slotKey(past.date, s)}`)
          .set({ bookingId: "old", uid: "helper", date: past.date, slot: s });
      }
    });
    await assertFails(cancelWhole(db, "old", past, null, { logId: null }));
    await assertSucceeds(cancelWhole(db, "old", past, null, { log: NO_DETAILS }));
  });

  test("예약을 실제로 지우지 않으면 취소 기록을 남길 수 없다", async () => {
    const db = ku("helper", ADMIN);
    const log = cancelLogDoc(tomorrow(20, 28));
    await assertFails(db.doc("cancelLogs/b1").set(log));
    await assertFails(db.doc("cancelLogs/none").set(log));
  });

  test("같은 예약의 취소 기록을 두 번 남길 수 없다", async () => {
    const db = ku("helper", ADMIN);
    const r = tomorrow(20, 28);
    await assertSucceeds(cancelWhole(db, "b1", r, "minsu"));
    await assertFails(db.doc("cancelLogs/b1").set(cancelLogDoc(r)));
  });

  test("예전 취소 기록이 있어도 새 기록 없이는 강제 취소할 수 없다", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc("cancelLogs/b1")
        .set({ reason: "x", at: new Date(Date.now() - 60_000) });
    });
    await assertFails(
      cancelWhole(ku("helper", ADMIN), "b1", tomorrow(20, 28), "minsu", { logId: null }),
    );
  });

  test("강제 취소된 예약의 ID로 다시 예약할 수 없다", async () => {
    const r = tomorrow(20, 28);
    await assertSucceeds(cancelWhole(ku("helper", ADMIN), "b1", r, "minsu"));
    await assertFails(book(ku("minsu"), "minsu", "b1", r));
    await assertSucceeds(book(ku("minsu"), "minsu", "b2", r));
  });

  test("예약자 정보가 없는 예약도 본인이 취소할 수 있다", async () => {
    await env.withSecurityRulesDisabled((ctx) => ctx.firestore().doc("bookingDetails/b1").delete());
    await assertSucceeds(
      cancelWhole(ku("minsu"), "b1", tomorrow(20, 28), "minsu", { logId: null }),
    );
  });

  test("예약자 정보와 하루 한도 자리가 없는 이관 예약도 강제 취소할 수 있다", async () => {
    const r = tomorrow(30, 42);
    await putLegacy("legacy-1", r, null);
    await assertSucceeds(
      cancelWhole(ku("helper", ADMIN), "legacy-1", r, null, { log: NO_DETAILS }),
    );
  });

  describe("취소 기록의 내용", () => {
    const r = tomorrow(20, 28);
    const cancelWith = (log: Readonly<Record<string, unknown>>) =>
      cancelWhole(ku("helper", ADMIN), "b1", r, "minsu", { log });

    test.each([
      ["날짜", { date: YESTERDAY }],
      ["시작", { start: 21 }],
      ["끝", { end: 27 }],
      ["이름", { name: "이지호" }],
      ["가린 이름", { name: "김*수" }],
      ["이메일", { email: "victim@example.com" }],
      ["빈 이메일", { email: "" }],
    ])("지우는 예약과 다르면 남길 수 없다: %s", async (_label, log) => {
      await assertFails(cancelWith(log));
    });

    test.each(["date", "start", "end", "name", "email", "by", "reason", "at"])(
      "빠진 값이 있으면 남길 수 없다: %s",
      async (field) => {
        await assertFails(cancelWith({ [field]: undefined }));
      },
    );

    test.each([
      ["date", { date: 20270101 }],
      ["start", { start: "20" }],
      ["end", { end: "28" }],
      ["name", { name: ["김민수"] }],
      ["email", { email: ["minsu@korea.ac.kr"] }],
    ])("값의 종류가 다르면 남길 수 없다: %s", async (_label, log) => {
      await assertFails(cancelWith(log));
    });

    test("시작 칸은 값이 같아도 정수가 아니면 남길 수 없다", async () => {
      const midnight = tomorrow(0, 2);
      await putLegacy("legacy-0", midnight, null);
      const db = ku("helper", ADMIN);
      // SDK는 -0을 정수가 아니라 실수로 보낸다.
      const log = { ...NO_DETAILS, start: -0 };
      await assertFails(cancelWhole(db, "legacy-0", midnight, null, { log }));
      await assertSucceeds(cancelWhole(db, "legacy-0", midnight, null, { log: NO_DETAILS }));
    });

    test("옮긴 예약은 예약자 정보에 있는 Gmail 주소로만 남길 수 있다", async () => {
      const legacy = tomorrow(30, 42);
      const email = "Minsu.Kim@gmail.com";
      await putLegacy("legacy-1", legacy, { email });
      const db = ku("helper", ADMIN);
      await assertFails(cancelWhole(db, "legacy-1", legacy, null));
      await assertSucceeds(cancelWhole(db, "legacy-1", legacy, null, { log: { email } }));
    });

    test("예약자 정보가 없으면 이메일은 비우고 가린 이름만 남길 수 있다", async () => {
      await env.withSecurityRulesDisabled((ctx) =>
        ctx.firestore().doc("bookingDetails/b1").delete(),
      );
      await assertFails(cancelWith({ ...NO_DETAILS, email: "minsu@korea.ac.kr" }));
      await assertFails(cancelWith({ ...NO_DETAILS, name: "김민수" }));
      await assertSucceeds(cancelWith(NO_DETAILS));
    });
  });

  test("지난 예약은 본인도 취소할 수 없다", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc("bookings/old")
        .set({ date: YESTERDAY, start: 20, end: 22, uid: "minsu" });
    });
    await assertFails(ku("minsu").doc("bookings/old").delete());
  });
});

describe("예약자 정보", () => {
  beforeEach(async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 22));
  });

  test("본인은 자기 학번·이메일을 읽을 수 있다", async () => {
    await assertSucceeds(ku("minsu").doc("bookingDetails/b1").get());
  });

  test("다른 학생은 남의 학번·이메일을 읽을 수 없다", async () => {
    await assertFails(ku("jiho").doc("bookingDetails/b1").get());
  });

  test("관리자는 예약자 정보를 읽을 수 있다", async () => {
    await assertSucceeds(ku("helper", ADMIN).doc("bookingDetails/b1").get());
  });

  test("본인은 다가오는 예약의 학번을 고칠 수 있다", async () => {
    await assertSucceeds(ku("minsu").doc("bookingDetails/b1").update({ studentId: "2022130999" }));
  });

  test("학번 말고 이름·이메일은 고칠 수 없다", async () => {
    await assertFails(ku("minsu").doc("bookingDetails/b1").update({ name: "다른 이름" }));
  });

  test("학번과 함께 이메일을 바꾸는 요청은 본인과 관리자 모두 거부된다", async () => {
    const change = { studentId: "2022130999", email: "other@korea.ac.kr" };
    await assertFails(ku("minsu").doc("bookingDetails/b1").update(change));
    await assertFails(ku("helper", ADMIN).doc("bookingDetails/b1").update(change));
  });

  test("10자리 숫자가 아닌 학번은 거부된다", async () => {
    await assertFails(ku("minsu").doc("bookingDetails/b1").update({ studentId: "2022" }));
  });

  test("다른 학생은 남의 학번을 고칠 수 없다", async () => {
    await assertFails(ku("jiho").doc("bookingDetails/b1").update({ studentId: "2022130999" }));
  });

  describe("지난 예약", () => {
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await db
          .doc("bookings/old")
          .set(bookingDoc({ date: YESTERDAY, start: 20, end: 22 }, "minsu"));
        await db.doc("bookingDetails/old").set(detailsDoc("minsu"));
      });
    });

    test("본인은 지난 예약의 학번을 고칠 수 없다", async () => {
      await assertFails(ku("minsu").doc("bookingDetails/old").update({ studentId: "2022130999" }));
    });

    test("관리자는 지난 예약의 학번도 고칠 수 있다", async () => {
      await assertSucceeds(
        ku("helper", ADMIN).doc("bookingDetails/old").update({ studentId: "2022130999" }),
      );
    });
  });
});

describe("권한", () => {
  const superDb = (): Db => ku("boss", SUPER);
  type Action = "grant" | "revoke" | "transfer";
  let logSeq = 0;
  const withLog = (
    db: Db,
    by: string,
    action: Action,
    target: string,
    change: (b: firebase.firestore.WriteBatch, lastLog: string) => void,
  ) => {
    const batch = db.batch();
    const id = `log${++logSeq}`;
    batch.set(db.doc(`roleLogs/${id}`), { action, target, by, at: now() });
    change(batch, id);
    return batch.commit();
  };
  const touchRoles = (b: firebase.firestore.WriteBatch, db: Db, lastLog: string) =>
    b.update(db.doc("meta/roles"), { lastLog, updatedAt: now() });
  const grant = (db: Db, by: string, email: string) =>
    withLog(db, by, "grant", email, (b, id) => {
      b.set(db.doc(`admins/${email}`), { name: "새 관리자", grantedBy: by, grantedAt: now() });
      touchRoles(b, db, id);
    });
  const revoke = (db: Db, by: string, email: string) =>
    withLog(db, by, "revoke", email, (b, id) => {
      b.delete(db.doc(`admins/${email}`));
      touchRoles(b, db, id);
    });
  const handTo = (db: Db, email: string) =>
    withLog(db, SUPER, "transfer", email, (b, id) =>
      b.update(db.doc("meta/roles"), { superEmail: email, lastLog: id, updatedAt: now() }),
    );

  test("일반 학생은 자기 관리자 여부만 확인할 수 있다", async () => {
    await assertSucceeds(ku("jiho").doc("admins/jiho@korea.ac.kr").get());
    await assertFails(ku("jiho").doc(`admins/${ADMIN}`).get());
  });

  test("슈퍼 관리자는 학교 계정을 관리자로 추가할 수 있다", async () => {
    await assertSucceeds(grant(superDb(), SUPER, "jiho@korea.ac.kr"));
  });

  test("일반 관리자는 관리자를 추가할 수 없다", async () => {
    await assertFails(grant(ku("helper", ADMIN), ADMIN, "jiho@korea.ac.kr"));
  });

  test("학교 계정이 아니면 관리자로 추가할 수 없다", async () => {
    await assertFails(grant(superDb(), SUPER, "jiho@gmail.com"));
  });

  test("슈퍼 관리자는 자기 자신을 해제할 수 없다", async () => {
    await assertFails(revoke(superDb(), SUPER, SUPER));
  });

  test("슈퍼 관리자는 기록을 남기며 관리자를 해제할 수 있다", async () => {
    await assertSucceeds(revoke(superDb(), SUPER, ADMIN));
  });

  test("기록 없이는 관리자를 추가·해제하거나 슈퍼 관리자를 넘길 수 없다", async () => {
    const db = superDb();
    await assertFails(
      db
        .doc("admins/jiho@korea.ac.kr")
        .set({ name: "새 관리자", grantedBy: SUPER, grantedAt: now() }),
    );
    await assertFails(db.doc(`admins/${ADMIN}`).delete());
    await assertFails(db.doc("meta/roles").update({ superEmail: ADMIN, updatedAt: now() }));
  });

  test("실제 변경과 다른 기록은 남길 수 없다", async () => {
    const db = superDb();
    await assertFails(
      withLog(db, SUPER, "grant", "jiho@korea.ac.kr", (b, id) => {
        b.set(db.doc("admins/minsu@korea.ac.kr"), {
          name: "새 관리자",
          grantedBy: SUPER,
          grantedAt: now(),
        });
        touchRoles(b, db, id);
      }),
    );
    await assertFails(withLog(db, SUPER, "revoke", ADMIN, (b, id) => touchRoles(b, db, id)));
    await assertFails(withLog(db, SUPER, "grant", "jiho@korea.ac.kr", () => undefined));
  });

  test("예전 기록을 다시 가리켜 권한을 바꿀 수 없다", async () => {
    await grant(superDb(), SUPER, "jiho@korea.ac.kr");
    await env.withSecurityRulesDisabled((ctx) =>
      ctx.firestore().doc("meta/roles").update({ lastLog: "none" }),
    );
    const db = superDb();
    const batch = db.batch();
    batch.delete(db.doc("admins/jiho@korea.ac.kr"));
    batch.update(db.doc("meta/roles"), { lastLog: `log${logSeq}`, updatedAt: now() });
    await assertFails(batch.commit());
  });

  test("권한 변경 기록은 관리자만 보고, 아무도 고치거나 지울 수 없다", async () => {
    await grant(superDb(), SUPER, "jiho@korea.ac.kr");
    const id = `roleLogs/log${logSeq}`;
    await assertSucceeds(ku("helper", ADMIN).doc(id).get());
    await assertFails(ku("minsu").doc(id).get());
    await assertFails(superDb().doc(id).update({ target: "x@korea.ac.kr" }));
    await assertFails(superDb().doc(id).delete());
  });

  test("관리자가 아닌 사람에게는 슈퍼 관리자를 넘길 수 없다", async () => {
    await assertFails(handTo(superDb(), "jiho@korea.ac.kr"));
  });

  test("기존 관리자에게 슈퍼 관리자를 넘길 수 있다", async () => {
    await assertSucceeds(handTo(superDb(), ADMIN));
  });

  test("넘긴 뒤에는 이전 슈퍼 관리자가 권한을 바꿀 수 없다", async () => {
    await handTo(superDb(), ADMIN);
    await assertFails(revoke(superDb(), SUPER, ADMIN));
  });

  test("취소 기록은 고칠 수 없다", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc("cancelLogs/l1").set({ reason: "x" });
    });
    await assertFails(ku("helper", ADMIN).doc("cancelLogs/l1").update({ reason: "y" }));
  });
});

describe("인수인계 체크", () => {
  const save = (db: Db, done: unknown, by = ADMIN) =>
    db.doc("meta/handover").set({ done, updatedBy: by, updatedAt: now() });

  test("관리자는 단계 번호를 저장하고, 학생은 저장할 수 없다", async () => {
    await assertSucceeds(save(ku("helper", ADMIN), []));
    await assertSucceeds(save(ku("helper", ADMIN), [0, 3, 7]));
    await assertFails(save(ku("minsu"), [0], "minsu@korea.ac.kr"));
  });

  test.each([
    ["문자열", ["x"]],
    ["소수", [0.5]],
    ["없는 단계", [20]],
    ["객체", [{ a: 1 }]],
  ])("단계 번호가 아닌 값은 저장할 수 없다: %s", async (_label, done) => {
    await assertFails(save(ku("helper", ADMIN), done));
  });
});
