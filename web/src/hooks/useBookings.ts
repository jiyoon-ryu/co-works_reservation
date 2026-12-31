import { watchBookingsBetween, watchMyBookings, watchTakenInWeek } from "../data/bookings";
import type { Booking } from "../domain/day";
import { addDays, addMonths, monthStart, weekStart } from "../domain/time";
import { type Loadable, useWatch } from "./useWatch";

/** 기간 안의 예약. 로그인하지 않았으면 찬 시간만 받으며, 규칙 때문에 기간이 일주일을 넘을 수 없다. */
export const useBookingsBetween = (
  from: string,
  to: string,
  signedIn: boolean,
): Loadable<readonly Booking[]> => {
  const watch = signedIn ? watchBookingsBetween : watchTakenInWeek;
  return useWatch(`between:${from}:${to}:${signedIn}`, (ok, err) => watch(from, to, ok, err));
};

/** 그 날짜가 든 주의 예약. */
export const useWeekBookings = (date: string, signedIn: boolean): Loadable<readonly Booking[]> => {
  const from = weekStart(date);
  return useBookingsBetween(from, addDays(from, 6), signedIn);
};

/**
 * 달력에 보이는 달과 그리드에 보이는 주를 모두 덮는 기간을 한 번에 구독한다.
 * 로그인하지 않았으면 그리드에 보이는 주만 받는다.
 */
export const useVisibleBookings = (
  month: string,
  focus: string,
  signedIn: boolean,
): Loadable<readonly Booking[]> => {
  const ws = weekStart(focus);
  const we = addDays(ws, 6);
  const monthEnd = addDays(addMonths(monthStart(month), 1), -1);
  return useBookingsBetween(
    !signedIn || ws < month ? ws : month,
    !signedIn || we > monthEnd ? we : monthEnd,
    signedIn,
  );
};

/** uid가 null이면(로그인하지 않음) 구독하지 않는다. */
export const useMyBookings = (uid: string | null): Loadable<readonly Booking[]> =>
  useWatch(`mine:${uid}`, uid === null ? null : (ok, err) => watchMyBookings(uid, ok, err));
