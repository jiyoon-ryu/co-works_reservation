import { describe, expect, test } from "bun:test";
import { blockOf, type DayContext, stepEnd, tapSlot } from "./selection";

const DATE = "2026-12-04";
/** 13:30(27칸)부터 예약 가능, 19:30–22:00(39~43칸)은 다른 예약. */
const ctx = (myUsedSlots = 0): DayContext => ({
  isPast: (x) => x < 27,
  tooFar: false,
  takenFrom: (x) => (x >= 39 && x < 44 ? 39 : null),
  myUsedSlots,
});

describe("tapSlot", () => {
  test("빈 칸을 누르면 1시간이 잡힌다", () => {
    expect(tapSlot(ctx(), null, DATE, 30).selection).toEqual({ date: DATE, start: 30, end: 32 });
  });

  test("다른 예약 바로 앞 칸은 30분만 잡힌다", () => {
    expect(tapSlot(ctx(), null, DATE, 38).selection).toEqual({ date: DATE, start: 38, end: 39 });
  });

  test("선택 뒤쪽 칸을 누르면 그 칸까지 늘어난다", () => {
    const s = { date: DATE, start: 30, end: 32 };
    expect(tapSlot(ctx(), s, DATE, 35).selection).toEqual({ date: DATE, start: 30, end: 36 });
  });

  test("선택 안쪽 칸을 누르면 그 칸까지 줄어든다", () => {
    const s = { date: DATE, start: 30, end: 36 };
    expect(tapSlot(ctx(), s, DATE, 31).selection).toEqual({ date: DATE, start: 30, end: 32 });
  });

  test("6시간을 넘게 늘리려 하면 선택은 그대로고 이유가 나온다", () => {
    const s = { date: DATE, start: 27, end: 29 };
    const step = tapSlot(ctx(), s, DATE, 39 + 1);
    expect(step.selection).toEqual(s);
    expect(step.block?.kind).toBe("tooLong");
  });

  test("다른 예약을 넘어서 누르면 그 칸부터 새로 잡는다", () => {
    const s = { date: DATE, start: 36, end: 38 };
    expect(tapSlot(ctx(), s, DATE, 45).selection).toEqual({ date: DATE, start: 45, end: 47 });
  });

  test("지난 칸은 잡히지 않는다", () => {
    const step = tapSlot(ctx(), null, DATE, 26);
    expect(step.selection).toBeNull();
    expect(step.block?.kind).toBe("past");
  });

  test("예약 기간보다 먼 날짜는 잡히지 않고 이유가 나온다", () => {
    const step = tapSlot({ ...ctx(), tooFar: true }, null, DATE, 30);
    expect(step.selection).toBeNull();
    expect(step.block?.kind).toBe("tooFar");
  });

  test("하루 6시간을 이미 다 쓰면 새로 잡히지 않는다", () => {
    expect(tapSlot(ctx(12), null, DATE, 30).block?.kind).toBe("dailyCap");
  });
});

describe("stepEnd", () => {
  test("다른 예약 직전까지는 30분씩 늘어난다", () => {
    const s = { date: DATE, start: 36, end: 38 };
    expect(stepEnd(ctx(), s, 1).selection).toEqual({ date: DATE, start: 36, end: 39 });
  });

  test("다른 예약과 겹치면 늘어나지 않고 시작 시각을 알려 준다", () => {
    const s = { date: DATE, start: 36, end: 39 };
    expect(stepEnd(ctx(), s, 1).block).toEqual({ kind: "taken", from: 39 });
  });

  test("30분보다 짧게 줄일 수는 없다", () => {
    const s = { date: DATE, start: 36, end: 37 };
    expect(stepEnd(ctx(), s, -1).selection).toEqual(s);
  });
});

describe("blockOf", () => {
  test("자정을 넘기면 막힌다", () => {
    expect(blockOf(ctx(), 46, 49)?.kind).toBe("midnight");
  });
});
