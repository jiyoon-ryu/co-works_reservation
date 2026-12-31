export const SLOTS_PER_DAY = 48;
export const MAX_SLOTS = 12;
/** 오늘부터 며칠 뒤 날짜까지 예약할 수 있는지. 바꾸면 firestore.rules의 withinHorizon도 함께 바꾼다. */
export const HORIZON_DAYS = 90;
export const HORIZON_MESSAGE = `오늘부터 ${HORIZON_DAYS}일 뒤까지만 예약할 수 있어요`;
export const DOW = ["일", "월", "화", "수", "목", "금", "토"] as const;

const SEOUL = "Asia/Seoul";
const dateFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: SEOUL });
const timeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: SEOUL,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export const isDateKey = (text: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(text);
export const toDate = (key: string): Date => {
  const [y = 1970, m = 1, d = 1] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const toKey = (dt: Date): string =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
export const addDays = (key: string, n: number): string => {
  const d = toDate(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
};
export const addMonths = (key: string, n: number): string => {
  const d = toDate(key);
  return toKey(new Date(d.getFullYear(), d.getMonth() + n, 1));
};
export const monthStart = (key: string): string => `${key.slice(0, 8)}01`;
export const weekStart = (key: string): string => addDays(key, -toDate(key).getDay());
export const weekday = (key: string): number => toDate(key).getDay();

/** 예약 기준 시각(한국)으로 본 오늘 날짜와, 지금 예약할 수 있는 첫 칸. 진행 중인 칸은 지난 칸으로 본다. */
export type Clock = { readonly today: string; readonly firstOpenSlot: number };
export const seoulClock = (now: Date): Clock => {
  const [h = 0, m = 0] = timeFmt.format(now).split(":").map(Number);
  return { today: dateFmt.format(now), firstOpenSlot: Math.floor((h * 60 + m) / 30) + 1 };
};
export const isPastSlot = (clock: Clock, date: string, slot: number): boolean =>
  date < clock.today || (date === clock.today && slot < clock.firstOpenSlot);
/** 아직 예약을 받지 않는 먼 날짜인지. 날짜 단위라 마지막 날은 하루 종일 예약할 수 있다. */
export const isBeyondHorizon = (today: string, date: string): boolean =>
  date > addDays(today, HORIZON_DAYS);

export const slotLabel = (x: number): string =>
  `${String(Math.floor(x / 2)).padStart(2, "0")}:${x % 2 ? "30" : "00"}`;
export const rangeLabel = (s: number, e: number): string => `${slotLabel(s)}–${slotLabel(e)}`;
export const durationLabel = (slots: number): string => {
  const h = Math.floor(slots / 2);
  const half = slots % 2 === 1;
  if (h === 0) return half ? "30분" : "0시간";
  return half ? `${h}시간 30분` : `${h}시간`;
};
export const dateLabel = (key: string): string => {
  const d = toDate(key);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
};

/** 오늘을 기준으로 "오늘", "내일", 그 뒤는 "3일 뒤"처럼 부른다. */
export const daysLeft = (today: string, key: string): string => {
  const diff = Math.round((toDate(key).getTime() - toDate(today).getTime()) / 86_400_000);
  if (diff === 0) return "오늘";
  return diff === 1 ? "내일" : `${diff}일 뒤`;
};

/** 오늘을 기준으로 "오늘", "내일", 그 뒤는 "12월 9일"처럼 부른다. */
export const relativeDay = (today: string, key: string): string => {
  if (key === today || key === addDays(today, 1)) return daysLeft(today, key);
  const d = toDate(key);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
};

/** 연속된 칸 번호를 "14:00–15:00, 16:00–16:30"처럼 묶는다. */
export const groupedRanges = (slots: Iterable<number>): string => {
  const runs: [number, number][] = [];
  for (const x of [...slots].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && last[1] === x) last[1] = x + 1;
    else runs.push([x, x + 1]);
  }
  return runs.map(([s, e]) => rangeLabel(s, e)).join(", ");
};

/**
 * 학교 Google 계정의 이름은 "김민수[ 학부재학 / 컴퓨터학과 ]" 꼴이라 대괄호 앞의 이름만 쓴다.
 * 맨 앞에 보이지 않는 문자(U+200D 등)가 붙어 와서, 가릴 때 첫 글자로 세지 않게 지운다.
 * 40자에서 자른 자리가 공백이면 끝 단어가 빈 글자가 되므로 자른 뒤 다시 다듬는다.
 * 보안 규칙의 tokenName이 똑같이 계산해 비교하므로 함께 바꾼다.
 */
export const personName = (displayName: string): string =>
  displayName
    .replace(/\[.*$/s, "")
    .replace(/\p{Cf}/gu, "")
    .trim()
    .slice(0, 40)
    .trimEnd();

/** 예약자 이름. Google 이름이 비어 있으면 이메일 앞부분을 쓴다. */
export const accountName = (displayName: string | null, email: string): string =>
  personName(displayName ?? "") || (email.toLowerCase().split("@")[0] ?? email);

const graphemes = new Intl.Segmenter("ko", { granularity: "grapheme" });
const maskWord = (word: string): string => `${Array.from(word)[0] ?? ""}***`;
// 규칙이 가린 이름을 20자까지만 받는다.
const MAX_STARS = 10;

/**
 * 한글 이름은 첫 글자와 끝 글자를(김*수), 영문 이름은 첫 단어와 끝 단어의 첫 글자를(K*** M***) 남긴다.
 * 영문은 길이가 제각각이라 별 수를 고정해, 규칙이 받는 20자를 넘지 않게 한다.
 * 보안 규칙의 maskOk가 같은 방식으로 검사하므로 함께 바꾼다.
 */
export const maskName = (name: string): string => {
  if (/^\p{Script=Latin}/u.test(name)) {
    const words = name.split(/\s+/).filter(Boolean);
    return [...words.slice(0, 1), ...words.slice(1).slice(-1)].map(maskWord).join(" ");
  }
  const chars = Array.from(graphemes.segment(name), (g) => g.segment);
  if (chars.length <= 1) return name;
  if (chars.length === 2) return `${chars[0]}*`;
  return `${chars[0]}${"*".repeat(Math.min(chars.length - 2, MAX_STARS))}${chars.at(-1)}`;
};
