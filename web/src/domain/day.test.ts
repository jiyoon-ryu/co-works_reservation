import { describe, expect, test } from "bun:test";
import { type Booking, nextFreeStarts } from "./day";

const booking = (date: string, start: number, end: number): Booking => ({
  id: `${date}-${start}`,
  date,
  start,
  end,
  uid: "u",
  maskedName: "김*수",
  purpose: "스터디",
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
