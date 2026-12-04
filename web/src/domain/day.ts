import type { DayContext } from "./selection";
import { type Clock, isPastSlot } from "./time";

export type Booking = {
  readonly id: string;
  readonly date: string;
  readonly start: number;
  readonly end: number;
  readonly uid: string;
  readonly maskedName: string;
  readonly purpose: string;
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
  uid: string,
  clock: Clock,
): DayContext => {
  const day = onDate(bookings, date);
  return {
    isPast: (x) => isPastSlot(clock, date, x),
    takenFrom: (x) => bookingAt(day, x)?.start ?? null,
    myUsedSlots: day.filter((b) => b.uid === uid).reduce((sum, b) => sum + b.end - b.start, 0),
  };
};

export const freeSlotsLeft = (bookings: readonly Booking[], date: string, clock: Clock): number => {
  const day = onDate(bookings, date);
  let n = 0;
  for (let x = 0; x < 48; x++) if (!bookingAt(day, x) && !isPastSlot(clock, date, x)) n++;
  return n;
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
