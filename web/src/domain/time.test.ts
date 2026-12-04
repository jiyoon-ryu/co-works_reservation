import { describe, expect, test } from "bun:test";
import { durationLabel, groupedRanges, maskName, seoulClock } from "./time";

describe("seoulClock", () => {
  test("한국 시각 13:10이면 13:30 칸(27)부터 예약할 수 있다", () => {
    expect(seoulClock(new Date("2026-12-04T04:10:00Z"))).toEqual({
      today: "2026-12-04",
      firstOpenSlot: 27,
    });
  });

  test("UTC로는 전날이어도 한국 날짜를 쓴다", () => {
    expect(seoulClock(new Date("2026-12-03T16:00:00Z")).today).toBe("2026-12-04");
  });
});

describe("표시 문구", () => {
  test("칸 수를 시간 문구로 바꾼다", () => {
    expect([0, 1, 2, 3, 12].map(durationLabel)).toEqual([
      "0시간",
      "30분",
      "1시간",
      "1시간 30분",
      "6시간",
    ]);
  });

  test("떨어진 칸은 구간별로 묶는다", () => {
    expect(groupedRanges([29, 28, 32])).toBe("14:00–15:00, 16:00–16:30");
  });

  test("이름은 첫 글자와 끝 글자만 남긴다", () => {
    expect([maskName("이서원"), maskName("김민"), maskName("남궁민수")]).toEqual([
      "이*원",
      "김*",
      "남**수",
    ]);
  });
});
