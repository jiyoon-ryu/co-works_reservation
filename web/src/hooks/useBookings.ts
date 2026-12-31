import { watchBookingsBetween, watchMyBookings, watchTakenInWeek } from "../data/bookings";
import type { Booking } from "../domain/day";
import { addDays, addMonths, monthStart, weekStart } from "../domain/time";
import { type Loadable, useWatch } from "./useWatch";

export const useBookingsBetween = (from: string, to: string): Loadable<readonly Booking[]> =>
  useWatch(`between:${from}:${to}`, (ok, err) => watchBookingsBetween(from, to, ok, err));

/** 그 날짜가 든 주의 예약. 로그인하지 않았으면 찬 시간만 받는다. */
export const useWeekBookings = (date: string, signedIn: boolean): Loadable<readonly Booking[]> => {
  const from = weekStart(date);
  const to = addDays(from, 6);
  const watch = signedIn ? watchBookingsBetween : watchTakenInWeek;
  return useWatch(`week:${from}:${signedIn}`, (ok, err) => watch(from, to, ok, err));
};

/** 달력에 보이는 달과 그리드에 보이는 주를 모두 덮는 기간을 한 번에 구독한다. */
export const useVisibleBookings = (month: string, focus: string): Loadable<readonly Booking[]> => {
  const ws = weekStart(focus);
  const we = addDays(ws, 6);
  const monthEnd = addDays(addMonths(monthStart(month), 1), -1);
  return useBookingsBetween(ws < month ? ws : month, we > monthEnd ? we : monthEnd);
};

export const useMyBookings = (uid: string): Loadable<readonly Booking[]> =>
  useWatch(`mine:${uid}`, (ok, err) => watchMyBookings(uid, ok, err));
