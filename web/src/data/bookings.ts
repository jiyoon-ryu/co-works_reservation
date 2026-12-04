import {
  collection,
  doc,
  type FirestoreError,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
  where,
  writeBatch,
} from "firebase/firestore";
import { planCancel } from "../domain/cancelPlan";
import { maskName } from "../domain/time";
import { db } from "../lib/firebase";
import {
  type Booking,
  type BookingDetails,
  bookingSchema,
  detailsSchema,
  parseDoc,
  parseDocs,
  profileSchema,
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
export class MissingDetailsError extends Error {
  override readonly name = "MissingDetailsError";
  constructor(readonly bookingId: string) {
    super(`booking ${bookingId} has no details`);
  }
}

const slotRef = (date: string, s: number) =>
  doc(db, "slots", `${date}_${String(s).padStart(2, "0")}`);
const bookingRef = (id: string) => doc(db, "bookings", id);
const detailsRef = (id: string) => doc(db, "bookingDetails", id);
const range = (start: number, end: number): number[] =>
  Array.from({ length: end - start }, (_, i) => start + i);

type OnError = (e: FirestoreError) => void;

export const watchBookingsBetween = (
  from: string,
  to: string,
  onData: (b: Booking[]) => void,
  onError: OnError,
): Unsubscribe =>
  onSnapshot(
    query(collection(db, "bookings"), where("date", ">=", from), where("date", "<=", to)),
    (snap) => onData(parseDocs(bookingSchema, snap.docs)),
    onError,
  );

export const watchMyBookings = (
  uid: string,
  onData: (b: Booking[]) => void,
  onError: OnError,
): Unsubscribe =>
  onSnapshot(
    query(collection(db, "bookings"), where("uid", "==", uid)),
    (snap) => onData(parseDocs(bookingSchema, snap.docs)),
    onError,
  );

export const watchAllDetails = (
  onData: (d: BookingDetails[]) => void,
  onError: OnError,
): Unsubscribe =>
  onSnapshot(
    collection(db, "bookingDetails"),
    (snap) => onData(parseDocs(detailsSchema, snap.docs)),
    onError,
  );

export const readDetails = async (id: string): Promise<BookingDetails | null> => {
  const data = parseDoc(detailsSchema, await getDoc(detailsRef(id)));
  return data ? { ...data, id } : null;
};

export const readSavedStudentId = async (uid: string): Promise<string | null> =>
  parseDoc(profileSchema, await getDoc(doc(db, "users", uid)))?.studentId ?? null;

export const createBooking = async (me: Me, nb: NewBooking): Promise<string> => {
  const ref = doc(collection(db, "bookings"));
  await runTransaction(db, async (tx) => {
    for (const s of range(nb.start, nb.end)) {
      if ((await tx.get(slotRef(nb.date, s))).exists()) throw new SlotTakenError(s);
    }
    tx.set(ref, {
      date: nb.date,
      start: nb.start,
      end: nb.end,
      uid: me.uid,
      maskedName: maskName(me.name),
      purpose: nb.purpose,
      createdAt: serverTimestamp(),
    });
    for (const s of range(nb.start, nb.end)) {
      tx.set(slotRef(nb.date, s), { bookingId: ref.id, uid: me.uid, date: nb.date, slot: s });
    }
    tx.set(detailsRef(ref.id), {
      uid: me.uid,
      name: me.name,
      email: me.email,
      studentId: nb.studentId,
    });
  });
  await setDoc(doc(db, "users", me.uid), { studentId: nb.studentId });
  return ref.id;
};

/** 고른 칸만 취소한다. 남는 앞 구간은 원래 예약을 줄여 쓰고, 떨어진 뒤 구간은 새 예약으로 만든다. */
export const cancelSlots = async (booking: Booking, picked: ReadonlySet<number>): Promise<void> => {
  const plan = planCancel(booking, picked);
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
        const ref = doc(collection(db, "bookings"));
        batch.set(ref, {
          date: booking.date,
          start: part.start,
          end: part.end,
          uid: booking.uid,
          maskedName: booking.maskedName,
          purpose: booking.purpose,
          createdAt: serverTimestamp(),
        });
        const { id: _old, ...copy } = details;
        batch.set(detailsRef(ref.id), copy);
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
  await batch.commit();
};

export type ForceCancel = {
  readonly booking: Booking;
  readonly details: BookingDetails | null;
  readonly reason: string;
  readonly by: string;
};

export const forceCancel = async ({ booking, details, reason, by }: ForceCancel): Promise<void> => {
  const batch = writeBatch(db);
  batch.delete(bookingRef(booking.id));
  if (details) batch.delete(detailsRef(booking.id));
  for (const s of range(booking.start, booking.end)) batch.delete(slotRef(booking.date, s));
  batch.set(doc(collection(db, "cancelLogs")), {
    date: booking.date,
    start: booking.start,
    end: booking.end,
    name: details?.name ?? booking.maskedName,
    email: details?.email ?? "",
    by,
    reason,
    at: serverTimestamp(),
  });
  await batch.commit();
};
