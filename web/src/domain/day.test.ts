import { describe, expect, test } from "bun:test";
import { type Booking, bookingsFromSlots, dayContext, freeSlotsLeft, nextFreeStarts } from "./day";

const booking = (date: string, start: number, end: number): Booking => ({
  id: `${date}-${start}`,
  date,
  start,
  end,
  uid: "u",
  maskedName: "김*수",
  purpose: "스터디",
});

describe("bookingsFromSlots", () => {
  test("순서와 상관없이 같은 예약의 칸을 묶고, 맞붙은 다른 예약은 나눈다", () => {
    const taken = (bookingId: string, slot: number) => ({
      bookingId,
      uid: "u",
      date: "2026-12-08",
      slot,
    });
    const bookings = bookingsFromSlots([taken("a", 21), taken("b", 22), taken("a", 20)]);
    expect(bookings.map(({ id, start, end }) => ({ id, start, end }))).toEqual([
      { id: "a", start: 20, end: 22 },
      { id: "b", start: 22, end: 23 },
    ]);
  });
});

describe("예약할 수 있는 마지막 날", () => {
  const clock = { today: "2026-12-04", firstOpenSlot: 29 };

  test("90일 뒤는 하루 종일 비어 있고, 91일 뒤는 남은 시간이 없다", () => {
    const [last, beyond] = ["2027-03-04", "2027-03-05"] as const;
    expect(dayContext([], last, "u", clock).tooFar).toBe(false);
    expect(freeSlotsLeft([], last, clock)).toBe(48);
    expect(dayContext([], beyond, "u", clock).tooFar).toBe(true);
    expect(freeSlotsLeft([], beyond, clock)).toBe(0);
  });
});

describe("nextFreeStarts", () => {
  const clock = { today: "2026-12-08", firstOpenSlot: 29 };

  test("지난 칸과 1시간이 안 되는 틈은 건너뛰고 구간의 시작만 고른다", () => {
    const bookings = [booking("2026-12-08", 30, 34), booking("2026-12-09", 18, 20)];
    expect(nextFreeStarts(bookings, ["2026-12-08", "2026-12-09"], clock, 2)).toEqual([
      { date: "2026-12-08", start: 34 },
      { date: "2026-12-09", start: 20 },
    ]);
  });

  test("새벽은 권하지 않고 09:00부터 찾는다", () => {
    expect(nextFreeStarts([], ["2026-12-09"], clock, 1)).toEqual([
      { date: "2026-12-09", start: 18 },
    ]);
  });
});
