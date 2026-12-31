import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  type FirestoreError,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  type Unsubscribe,
  updateDoc,
  where,
  type WriteBatch,
  writeBatch,
} from "firebase/firestore";
import { planCancel } from "../domain/cancelPlan";
import { bookingsFromTaken, isPastBooking } from "../domain/day";
import { accountName, MAX_SLOTS, maskName, seoulClock } from "../domain/time";
import { listenDoc, listenQuery } from "./listen";
import { auth, db } from "../lib/firebase";
import {
  type Booking,
  type BookingDetails,
  bookingSchema,
  claimSchema,
  contactSchema,
  detailsSchema,
  parseDoc,
  parseDocs,
  profileSchema,
  publicDaySchema,
} from "./schemas";

export type Me = { readonly uid: string; readonly email: string; readonly name: string };
export type NewBooking = {
  readonly date: string;
  readonly start: number;
  readonly end: number;
  readonly purpose: string;
  readonly studentId: string;
};

export class SlotTakenError extends Error {
  override readonly name = "SlotTakenError";
  constructor(readonly slot: number) {
    super(`slot ${slot} is already booked`);
  }
}
export class DailyLimitError extends Error {
  override readonly name = "DailyLimitError";
  constructor() {
    super("daily limit reached");
  }
}
export class MissingDetailsError extends Error {
  override readonly name = "MissingDetailsError";
  constructor(readonly bookingId: string) {
    super(`booking ${bookingId} has no details`);
  }
}
export class TooManyPiecesError extends Error {
  override readonly name = "TooManyPiecesError";
  constructor() {
    super("cancel leaves too many pieces for one request");
  }
}

const slotRef = (date: string, s: number) =>
  doc(db, "slots", `${date}_${String(s).padStart(2, "0")}`);
const bookingRef = (id: string) => doc(db, "bookings", id);
const detailsRef = (id: string) => doc(db, "bookingDetails", id);
const range = (start: number, end: number): number[] =>
  Array.from({ length: end - start }, (_, i) => start + i);

// 하루 한도 자리(dayClaims). 예약된 칸마다 12자리 중 하나를 차지하고, 칸을 지울 때 같은 요청에서 비운다.
const claimRef = (uid: string, date: string) => doc(db, "dayClaims", `${uid}_${date}`);
const FREE = -1;

const releaseClaims = async (
  batch: WriteBatch,
  uid: string,
  date: string,
  freed: readonly number[],
): Promise<void> => {
  const ref = claimRef(uid, date);
  const held = parseDoc(claimSchema, await getDoc(ref))?.held;
  if (!held?.some((s) => freed.includes(s))) return;
  batch.update(ref, { held: held.map((s) => (freed.includes(s) ? FREE : s)) });
};

// 로그인하지 않은 사람이 보는 날짜별 찬 칸. 같은 날 예약이 동시에 들어와도 서로 덮어쓰지 않게 바뀐 칸만 더하고 뺀다.
const publicDayRef = (date: string) => doc(db, "publicDays", date);

const releasePublic = async (
  batch: WriteBatch,
  date: string,
  freed: readonly number[],
): Promise<void> => {
  // 공개 요약이 생기기 전에 만든 예약도 취소할 수 있게, 문서가 없으면 건너뛴다.
  if (!(await getDoc(publicDayRef(date))).exists()) return;
  batch.update(publicDayRef(date), { taken: arrayRemove(...freed) });
};

type OnError = (e: FirestoreError) => void;

export const watchBookingsBetween = (
  from: string,
  to: string,
  onData: (b: Booking[]) => void,
  onError: OnError,
): Unsubscribe =>
  listenQuery(
    query(collection(db, "bookings"), where("date", ">=", from), where("date", "<=", to)),
    (snap) => onData(parseDocs(bookingSchema, snap.docs)),
    onError,
  );

/** 로그인 없이 볼 수 있는 일주일치 예약 현황. 날짜마다 문서 하나이고, 규칙이 7개를 넘거나 오늘 이전을 묻는 조회를 막는다. */
export const watchTakenInWeek = (
  from: string,
  to: string,
  onData: (b: Booking[]) => void,
  onError: OnError,
): Unsubscribe => {
  const { today } = seoulClock(new Date());
  return listenQuery(
    query(
      collection(db, "publicDays"),
      where("date", ">=", from < today ? today : from),
      where("date", "<=", to),
      limit(7),
    ),
    (snap) => onData(bookingsFromTaken(parseDocs(publicDaySchema, snap.docs))),
    onError,
  );
};

export const watchMyBookings = (
  uid: string,
  onData: (b: Booking[]) => void,
  onError: OnError,
): Unsubscribe =>
  listenQuery(
    query(collection(db, "bookings"), where("uid", "==", uid)),
    (snap) => onData(parseDocs(bookingSchema, snap.docs)),
    onError,
  );

export const watchAllDetails = (
  onData: (d: BookingDetails[]) => void,
  onError: OnError,
): Unsubscribe =>
  listenQuery(
    collection(db, "bookingDetails"),
    (snap) => onData(parseDocs(detailsSchema, snap.docs)),
    onError,
  );

export const watchDetails = (
  id: string,
  onData: (d: BookingDetails | null) => void,
  onError: OnError,
): Unsubscribe =>
  listenDoc(
    detailsRef(id),
    (snap) => {
      const data = parseDoc(detailsSchema, snap);
      onData(data ? { ...data, id } : null);
    },
    onError,
  );

export const readDetails = async (id: string): Promise<BookingDetails | null> => {
  const data = parseDoc(detailsSchema, await getDoc(detailsRef(id)));
  return data ? { ...data, id } : null;
};

export const readSavedStudentId = async (uid: string): Promise<string | null> =>
  parseDoc(profileSchema, await getDoc(doc(db, "users", uid)))?.studentId ?? null;

// 규칙이 예약마다 부모 문서를 읽는데 배치 하나는 문서 접근 20회까지라 나눠 쓴다.
const DETAILS_PER_BATCH = 15;
// 곧 끝날 예약을 넣으면 커밋 시점에 규칙(끝 시각 > 지금)이 배치를 통째로 거절하므로 여유를 두고 뺀다.
const ENDING_SOON_MS = 5 * 60_000;

/** 다음 예약에 채울 학번과 아직 끝나지 않은 내 예약들의 학번을 바꾸고, 바뀐 예약 수를 돌려준다. */
export const changeMyStudentId = async (uid: string, studentId: string): Promise<number> => {
  const soon = seoulClock(new Date(Date.now() + ENDING_SOON_MS));
  const snap = await getDocs(query(collection(db, "bookings"), where("uid", "==", uid)));
  const ids = parseDocs(bookingSchema, snap.docs)
    .filter((b) => !isPastBooking(soon, b))
    .map((b) => b.id);
  for (let i = 0; i === 0 || i < ids.length; i += DETAILS_PER_BATCH) {
    const batch = writeBatch(db);
    if (i === 0) batch.set(doc(db, "users", uid), { studentId });
    for (const id of ids.slice(i, i + DETAILS_PER_BATCH)) {
      batch.update(detailsRef(id), { studentId });
    }
    await batch.commit();
  }
  return ids.length;
};

export const correctStudentId = (bookingId: string, studentId: string): Promise<void> =>
  updateDoc(detailsRef(bookingId), { studentId });

export const createBooking = async (me: Me, nb: NewBooking): Promise<string> => {
  const ref = doc(collection(db, "bookings"));
  await runTransaction(db, async (tx) => {
    const slots = range(nb.start, nb.end);
    for (const s of slots) {
      if ((await tx.get(slotRef(nb.date, s))).exists()) throw new SlotTakenError(s);
    }
    const held =
      parseDoc(claimSchema, await tx.get(claimRef(me.uid, nb.date)))?.held ??
      Array.from({ length: MAX_SLOTS }, () => FREE);
    const free = held.flatMap((s, i) => (s === FREE ? [i] : []));
    const assigned = slots.flatMap((s, k) => {
      const q = free[k];
      return q === undefined ? [] : [{ s, q }];
    });
    if (assigned.length < slots.length) throw new DailyLimitError();
    tx.set(ref, {
      date: nb.date,
      start: nb.start,
      end: nb.end,
      uid: me.uid,
      maskedName: maskName(me.name),
      purpose: nb.purpose,
      createdAt: serverTimestamp(),
    });
    const next = [...held];
    for (const { s, q } of assigned) {
      next[q] = s;
      tx.set(slotRef(nb.date, s), { bookingId: ref.id, uid: me.uid, date: nb.date, slot: s, q });
    }
    tx.set(publicDayRef(nb.date), { date: nb.date, taken: arrayUnion(...slots) }, { merge: true });
    tx.set(claimRef(me.uid, nb.date), { uid: me.uid, date: nb.date, held: next });
    tx.set(detailsRef(ref.id), {
      uid: me.uid,
      name: me.name,
      email: me.email,
      studentId: nb.studentId,
    });
    tx.set(doc(db, "users", me.uid), { studentId: nb.studentId });
  });
  return ref.id;
};

/** 고른 칸만 취소한다. 남는 앞 구간은 원래 예약을 줄여 쓰고, 떨어진 뒤 구간은 새 예약으로 만든다. */
export const cancelSlots = async (booking: Booking, picked: ReadonlySet<number>): Promise<void> => {
  const plan = planCancel(booking, picked);
  if (plan.kind === "tooManyPieces") throw new TooManyPiecesError();
  const batch = writeBatch(db);
  for (const s of plan.removed) batch.delete(slotRef(booking.date, s));
  switch (plan.kind) {
    case "deleteAll":
      batch.delete(bookingRef(booking.id));
      batch.delete(detailsRef(booking.id));
      break;
    case "shrink": {
      batch.update(bookingRef(booking.id), { start: plan.keep.start, end: plan.keep.end });
      const details = plan.split.length > 0 ? await readDetails(booking.id) : null;
      for (const part of plan.split) {
        if (details === null) throw new MissingDetailsError(booking.id);
        // 규칙이 이름을 지금 로그인한 계정과 비교하므로, 예약한 뒤 이름이 바뀌었어도 통과하게 지금 이름을 쓴다.
        const name = accountName(auth.currentUser?.displayName ?? null, details.email);
        const ref = doc(collection(db, "bookings"));
        batch.set(ref, {
          date: booking.date,
          start: part.start,
          end: part.end,
          uid: booking.uid,
          maskedName: maskName(name),
          purpose: booking.purpose,
          createdAt: serverTimestamp(),
        });
        const { id: _old, ...copy } = details;
        batch.set(detailsRef(ref.id), { ...copy, name });
        for (const s of range(part.start, part.end))
          batch.update(slotRef(booking.date, s), { bookingId: ref.id });
      }
      break;
    }
    default: {
      const unreachable: never = plan;
      return unreachable;
    }
  }
  await releaseClaims(batch, booking.uid, booking.date, plan.removed);
  await releasePublic(batch, booking.date, plan.removed);
  await batch.commit();
};

export type ForceCancel = {
  readonly booking: Booking;
  readonly reason: string;
  readonly by: string;
};

export type ForceCancelled = { readonly logId: string; readonly hasEmail: boolean };

/** 강제 취소하고 취소 기록 ID(예약 ID와 같다)와 예약자 이메일이 있는지를 돌려준다. 메일은 이 기록을 보고 Apps Script가 보낸다. */
export const forceCancel = async ({
  booking,
  reason,
  by,
}: ForceCancel): Promise<ForceCancelled> => {
  // 규칙이 기록의 이름·이메일을 예약자 정보와 비교하므로, 화면이 가진 값 대신 지금 값을 읽어 쓴다.
  const contact = parseDoc(contactSchema, await getDoc(detailsRef(booking.id)));
  const email = contact?.email ?? "";
  const batch = writeBatch(db);
  const log = doc(db, "cancelLogs", booking.id);
  batch.delete(bookingRef(booking.id));
  // 형식이 어긋나 못 읽은 문서도 남아 있을 수 있고, 남기면 규칙이 거절하므로 항상 지운다.
  batch.delete(detailsRef(booking.id));
  for (const s of range(booking.start, booking.end)) batch.delete(slotRef(booking.date, s));
  batch.set(log, {
    date: booking.date,
    start: booking.start,
    end: booking.end,
    name: contact?.name ?? booking.maskedName,
    email,
    by,
    reason,
    at: serverTimestamp(),
  });
  await releaseClaims(batch, booking.uid, booking.date, range(booking.start, booking.end));
  await releasePublic(batch, booking.date, range(booking.start, booking.end));
  await batch.commit();
  return { logId: log.id, hasEmail: email !== "" };
};
