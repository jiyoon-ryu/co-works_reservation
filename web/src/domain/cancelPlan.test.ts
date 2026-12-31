import { describe, expect, test } from "bun:test";
import { planCancel } from "./cancelPlan";

const booking = { start: 28, end: 36 };

describe("planCancel", () => {
  test("모든 칸을 고르면 예약을 지운다", () => {
    const all = new Set([28, 29, 30, 31, 32, 33, 34, 35]);
    expect(planCancel(booking, all)).toEqual({ kind: "deleteAll", removed: [...all] });
  });

  test("끝부분만 고르면 원래 예약을 줄인다", () => {
    expect(planCancel(booking, new Set([34, 35]))).toEqual({
      kind: "shrink",
      keep: { start: 28, end: 34 },
      split: [],
      removed: [34, 35],
    });
  });

  test("가운데를 고르면 앞은 줄이고 뒤는 새 예약으로 나눈다", () => {
    expect(planCancel(booking, new Set([30, 31]))).toEqual({
      kind: "shrink",
      keep: { start: 28, end: 30 },
      split: [{ start: 32, end: 36 }],
      removed: [30, 31],
    });
  });

  test("앞부분만 고르면 남은 구간이 원래 예약이 된다", () => {
    expect(planCancel(booking, new Set([28]))).toEqual({
      kind: "shrink",
      keep: { start: 29, end: 36 },
      split: [],
      removed: [28],
    });
  });
});
