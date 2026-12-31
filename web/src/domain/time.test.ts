import { describe, expect, test } from "bun:test";
import {
  accountName,
  durationLabel,
  groupedRanges,
  isBeyondHorizon,
  maskName,
  personName,
  seoulClock,
} from "./time";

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

describe("isBeyondHorizon", () => {
  test("해가 바뀌어도 90일 뒤 날짜까지는 되고 91일 뒤부터 막힌다", () => {
    expect(isBeyondHorizon("2026-12-04", "2027-03-04")).toBe(false);
    expect(isBeyondHorizon("2026-12-04", "2027-03-05")).toBe(true);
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

  test("영문 이름은 첫 단어와 끝 단어의 첫 글자만 남긴다", () => {
    expect(["KIM MINSU", "Mary Jane Watson-Parker", "Li"].map(maskName)).toEqual([
      "K*** M***",
      "M*** W***",
      "L***",
    ]);
  });

  test("학교 계정 이름에서 보이지 않는 문자와 대괄호로 붙는 소속을 떼어 낸다", () => {
    expect(
      [
        "\u200D김민수[ 학부재학 / 컴퓨터학과 ]",
        "KIM MINSU [ 학부재학 / 컴퓨터학과 ]",
        "김민수",
      ].map(personName),
    ).toEqual(["김민수", "KIM MINSU", "김민수"]);
  });

  test("40자에서 잘린 이름 끝에 공백을 남기지 않는다", () => {
    const name = personName("Christopher Alexander Maximilian Thomas Smith");
    expect(name).toBe("Christopher Alexander Maximilian Thomas");
    expect(maskName(name)).toBe("C*** T***");
  });

  test("Google 이름이 없거나 소속만 있으면 이메일 앞부분을 이름으로 쓴다", () => {
    expect(
      [null, "", "\u200D[ 학부재학 / 컴퓨터학과 ]"].map((n) => accountName(n, "Minsu@korea.ac.kr")),
    ).toEqual(["minsu", "minsu", "minsu"]);
    expect(accountName("김민수", "minsu@korea.ac.kr")).toBe("김민수");
  });

  test("이모지로 시작하는 단어도 글자를 쪼개지 않고 가린다", () => {
    expect(maskName("Kim 😀")).toBe("K*** 😀***");
  });
});
