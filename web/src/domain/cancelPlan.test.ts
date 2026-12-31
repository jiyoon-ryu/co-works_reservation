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

  // 6시간(12칸) 예약. 숫자는 취소할 칸이다.
  const longest = { start: 20, end: 32 };

  test("6시간 예약도 세 구간으로는 언제나 나눌 수 있다", () => {
    expect(planCancel(longest, new Set([21, 23]))).toMatchObject({
      kind: "shrink",
      split: [
        { start: 22, end: 23 },
        { start: 24, end: 32 },
      ],
    });
  });

  test("규칙의 문서 접근 20회를 넘게 나누는 취소는 거절한다", () => {
    expect(planCancel(longest, new Set([21, 23, 25]))).toEqual({ kind: "tooManyPieces" });
    // 첫 구간의 칸은 읽지 않으므로, 앞에 3칸이 남으면 네 구간도 딱 20회다.
    expect(planCancel(longest, new Set([22, 24, 26]))).toEqual({ kind: "tooManyPieces" });
    expect(planCancel(longest, new Set([23, 25, 27]))).toMatchObject({ kind: "shrink" });
  });

  test("짧은 예약은 한 칸 걸러 취소해도 된다", () => {
    expect(planCancel(booking, new Set([29, 31, 33, 35]))).toMatchObject({ kind: "shrink" });
  });
});
