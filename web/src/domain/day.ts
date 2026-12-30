import type { DayContext } from "./selection";
import { type Clock, isBeyondHorizon, isPastSlot } from "./time";

export type Booking = {
  readonly id: string;
  readonly date: string;
  readonly start: number;
  readonly end: number;
  readonly uid: string;
  readonly maskedName: string;
  readonly purpose: string;
};

export type TakenSlot = {
  readonly bookingId: string;
  readonly uid: string;
  readonly date: string;
  readonly slot: number;
};

/** 로그인하지 않으면 찬 칸만 읽을 수 있다. 같은 예약의 칸을 묶어 이름과 목적을 뺀 예약으로 만든다. */
export const bookingsFromSlots = (slots: readonly TakenSlot[]): Booking[] => {
  const byId = new Map<string, Booking>();
  for (const { bookingId, uid, date, slot } of slots) {
    const b = byId.get(bookingId);
    byId.set(bookingId, {
      id: bookingId,
      date,
      start: Math.min(b?.start ?? slot, slot),
      end: Math.max(b?.end ?? 0, slot + 1),
      uid,
      maskedName: "예약됨",
      purpose: "",
    });
  }
  return [...byId.values()];
};

export const onDate = (bookings: readonly Booking[], date: string): Booking[] =>
  bookings.filter((b) => b.date === date);

export const bookingAt = (dayBookings: readonly Booking[], x: number): Booking | undefined =>
  dayBookings.find((b) => x >= b.start && x < b.end);

export const bookedSlots = (bookings: readonly Booking[], date: string): number =>
  onDate(bookings, date).reduce((sum, b) => sum + b.end - b.start, 0);

export const dayContext = (
  bookings: readonly Booking[],
  date: string,
  uid: string | null,
  clock: Clock,
): DayContext => {
  const day = onDate(bookings, date);
  return {
    isPast: (x) => isPastSlot(clock, date, x),
    tooFar: isBeyondHorizon(clock.today, date),
    takenFrom: (x) => bookingAt(day, x)?.start ?? null,
    myUsedSlots: day.filter((b) => b.uid === uid).reduce((sum, b) => sum + b.end - b.start, 0),
  };
};

export const freeSlotsLeft = (bookings: readonly Booking[], date: string, clock: Clock): number => {
  if (isBeyondHorizon(clock.today, date)) return 0;
  const day = onDate(bookings, date);
  let n = 0;
  for (let x = 0; x < 48; x++) if (!bookingAt(day, x) && !isPastSlot(clock, date, x)) n++;
  return n;
};

export type FreeStart = { readonly date: string; readonly start: number };

// 빈 시간을 권할 때 새벽은 건너뛴다. 예약은 하루 종일 되지만 "내일 00:00"을 권하진 않는다.
const SUGGEST_FROM = 18;

/** 날짜 순서대로 1시간 이상 비어 있는 구간마다 시작 칸을 하나씩, 최대 limit개 찾는다. */
export const nextFreeStarts = (
  bookings: readonly Booking[],
  dates: readonly string[],
  clock: Clock,
  limit: number,
): FreeStart[] => {
  const found: FreeStart[] = [];
  for (const date of dates) {
    const day = onDate(bookings, date);
    const free = (x: number) => x < 48 && !bookingAt(day, x) && !isPastSlot(clock, date, x);
    for (let x = SUGGEST_FROM; x < 47 && found.length < limit; x++) {
      if (free(x) && free(x + 1) && (x === SUGGEST_FROM || !free(x - 1)))
        found.push({ date, start: x });
    }
  }
  return found;
};

export type HeatLevel = 0 | 1 | 2 | 3 | 4;
export const heatLevel = (slots: number): HeatLevel => {
  const hours = slots / 2;
  if (hours === 0) return 0;
  if (hours <= 4) return 1;
  if (hours <= 9) return 2;
  if (hours <= 15) return 3;
  return 4;
};

export const isPastBooking = (clock: Clock, b: Booking): boolean =>
  b.date < clock.today || (b.date === clock.today && b.end < clock.firstOpenSlot);

const sortKey = (b: Booking): string => `${b.date}${String(b.start).padStart(2, "0")}`;
export const byTime = (a: Booking, b: Booking): number => sortKey(a).localeCompare(sortKey(b));
