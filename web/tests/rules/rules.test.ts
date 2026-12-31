import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach, describe, test } from "bun:test";
import firebase from "firebase/compat/app";
// oxlint-disable-next-line import/no-unassigned-import -- compat Firestore를 firebase 앱에 등록하는 부수 효과 import이다
import "firebase/compat/firestore";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

type Db = firebase.firestore.Firestore;

const SUPER = "boss@korea.ac.kr";
const ADMIN = "helper@korea.ac.kr";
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

const ku = (uid: string, email = `${uid}@korea.ac.kr`): Db =>
  env.authenticatedContext(uid, { email, email_verified: true }).firestore();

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

const claimKey = (uid: string, date: string): string => `dayClaims/${uid}_${date}`;
const slotsOf = (r: Range): number[] =>
  Array.from({ length: r.end - r.start }, (_, i) => r.start + i);
/** 하루 한도 자리. 앞에서부터 칸 번호를 채우고 남는 자리는 -1이다. */
const heldList = (slots: readonly number[]): number[] =>
  Array.from({ length: Math.max(12, slots.length) }, (_, i) => slots[i] ?? -1);

type BookOptions = { readonly skip?: readonly number[]; readonly prior?: readonly number[] };

/** 앱과 같은 모양으로 예약한다. prior는 그날 이미 자리를 차지한 칸들이다. */
const book = (
  db: Db,
  uid: string,
  id: string,
  r: Range,
  { skip = [], prior = [] }: BookOptions = {},
) => {
  const batch = db.batch();
  batch.set(db.doc(`bookings/${id}`), bookingDoc(r, uid));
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
  batch.set(db.doc(`bookingDetails/${id}`), detailsDoc(uid));
  return batch.commit();
};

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

describe("예약 만들기", () => {
  test("학교 계정이 아니면 예약 목록을 읽을 수 없다", async () => {
    const outsider = env.authenticatedContext("x", { email: "x@gmail.com", email_verified: true });
    await assertFails(outsider.firestore().doc("bookings/any").get());
  });

  test("로그인하지 않으면 오늘부터 찬 칸만 일주일치까지 볼 수 있다", async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 24));
    const anon = env.unauthenticatedContext().firestore();
    const slots = anon.collection("slots").where("date", ">=", TOMORROW);
    await assertSucceeds(slots.limit(336).get());
    await assertFails(slots.limit(337).get());
    await assertFails(slots.get());
    const from = (date: string) => anon.collection("slots").where("date", ">=", date).limit(336);
    await assertSucceeds(from(kstDate(0)).get());
    await assertFails(from(YESTERDAY).get());
    await assertFails(anon.collection("slots").limit(336).get());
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
    await assertSucceeds(shrink.commit());

    const cancel = db.batch();
    cancel.delete(db.doc("bookings/b1"));
    cancel.delete(db.doc("bookingDetails/b1"));
    for (const s of [20, 21]) cancel.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    cancel.update(db.doc(claimKey("minsu", TOMORROW)), { held: heldList([]) });
    await assertSucceeds(cancel.commit());
  });

  test("관리자는 6시간짜리 예약도 통째로 강제 취소할 수 있다", async () => {
    await book(ku("minsu"), "minsu", "b1", tomorrow(20, 32));
    const db = ku("helper", ADMIN);
    const batch = db.batch();
    batch.delete(db.doc("bookings/b1"));
    batch.delete(db.doc("bookingDetails/b1"));
    for (const s of slotsOf(tomorrow(20, 32)))
      batch.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    batch.update(db.doc(claimKey("minsu", TOMORROW)), { held: heldList([]) });
    batch.set(db.doc("cancelLogs/l1"), {
      ...tomorrow(20, 32),
      name: "김민수",
      email: "minsu@korea.ac.kr",
      by: ADMIN,
      reason: "학생회 행사",
      at: now(),
    });
    await assertSucceeds(batch.commit());
  });

  test("6시간을 넘으면 예약되지 않는다", async () => {
    await assertFails(book(ku("minsu"), "minsu", "b1", tomorrow(10, 23)));
  });

  test("지난 날짜는 예약되지 않는다", async () => {
    await assertFails(book(ku("minsu"), "minsu", "b1", { date: YESTERDAY, start: 20, end: 22 }));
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
    await assertSucceeds(batch.commit());
  });

  test("예약을 줄이면서 빠진 칸을 남겨 두면 거부된다", async () => {
    await assertFails(ku("minsu").doc("bookings/b1").update({ start: 20, end: 24 }));
  });

  test("관리자는 남의 예약을 강제 취소하고 기록을 남길 수 있다", async () => {
    const db = ku("helper", ADMIN);
    const batch = db.batch();
    batch.delete(db.doc("bookings/b1"));
    batch.delete(db.doc("bookingDetails/b1"));
    for (let s = 20; s < 28; s++) batch.delete(db.doc(`slots/${slotKey(TOMORROW, s)}`));
    batch.update(db.doc(claimKey("minsu", TOMORROW)), { held: heldList([]) });
    batch.set(db.doc("cancelLogs/l1"), {
      ...tomorrow(20, 28),
      name: "김민수",
      email: "minsu@korea.ac.kr",
      by: ADMIN,
      reason: "학생회 행사",
      at: now(),
    });
    await assertSucceeds(batch.commit());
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
