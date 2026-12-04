import { watchBookingsBetween, watchMyBookings } from "../data/bookings";
import type { Booking } from "../domain/day";
import { addDays, addMonths, monthStart, weekStart } from "../domain/time";
import { dataOr, useWatch } from "./useWatch";

export const useBookingsBetween = (from: string, to: string): readonly Booking[] =>
  dataOr(
    useWatch(`between:${from}:${to}`, (ok, err) => watchBookingsBetween(from, to, ok, err)),
    [],
  );

/** 달력에 보이는 달과 그리드에 보이는 주를 모두 덮는 기간을 한 번에 구독한다. */
export const useVisibleBookings = (month: string, focus: string): readonly Booking[] => {
  const ws = weekStart(focus);
  const we = addDays(ws, 6);
  const monthEnd = addDays(addMonths(monthStart(month), 1), -1);
  return useBookingsBetween(ws < month ? ws : month, we > monthEnd ? we : monthEnd);
};

export const useMyBookings = (uid: string): readonly Booking[] =>
  dataOr(
    useWatch(`mine:${uid}`, (ok, err) => watchMyBookings(uid, ok, err)),
    [],
  );
