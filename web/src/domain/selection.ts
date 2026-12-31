import { HORIZON_MESSAGE, MAX_SLOTS, SLOTS_PER_DAY, slotLabel } from "./time";

export type Selection = { readonly date: string; readonly start: number; readonly end: number };

/** 고른 시간을 담은 하루 화면 주소. 로그인하거나 다른 브라우저로 넘어가도 rangeFromHash로 이어서 고른다. */
export const selectionPath = (s: Selection): string => `/day/${s.date}#${s.start}-${s.end}`;

/** selectionPath가 만든 주소의 "#28-31"에서 고른 칸 범위를 읽는다. */
export const rangeFromHash = (
  hash: string,
): { readonly start: number; readonly end: number } | null => {
  const picked = /^#(\d{1,2})-(\d{1,2})$/.exec(hash);
  if (!picked) return null;
  const start = Number(picked[1]);
  const end = Number(picked[2]);
  return start < end ? { start, end } : null;
};

export type Block =
  | { readonly kind: "midnight" }
  | { readonly kind: "tooLong" }
  | { readonly kind: "dailyCap"; readonly leftSlots: number }
  | { readonly kind: "past" }
  | { readonly kind: "tooFar" }
  | { readonly kind: "taken"; readonly from: number };

export type DayContext = {
  readonly isPast: (slot: number) => boolean;
  readonly tooFar: boolean;
  /** 그 칸을 차지한 예약의 시작 칸. 비어 있으면 null. */
  readonly takenFrom: (slot: number) => number | null;
  readonly myUsedSlots: number;
};

export const blockOf = (ctx: DayContext, start: number, end: number): Block | null => {
  if (ctx.tooFar) return { kind: "tooFar" };
  if (end > SLOTS_PER_DAY) return { kind: "midnight" };
  if (end - start > MAX_SLOTS) return { kind: "tooLong" };
  if (ctx.myUsedSlots + end - start > MAX_SLOTS) {
    return { kind: "dailyCap", leftSlots: Math.max(0, MAX_SLOTS - ctx.myUsedSlots) };
  }
  for (let x = start; x < end; x++) {
    if (ctx.isPast(x)) return { kind: "past" };
    const from = ctx.takenFrom(x);
    if (from !== null) return { kind: "taken", from };
  }
  return null;
};

export const blockMessage = (b: Block): string => {
  switch (b.kind) {
    case "midnight":
      return "자정까지만 예약할 수 있어요";
    case "tooLong":
      return "한 번에 최대 6시간까지 예약할 수 있어요";
    case "dailyCap":
      return "하루 최대 6시간까지 예약할 수 있어요";
    case "past":
      return "지난 시간은 예약할 수 없어요";
    case "tooFar":
      return HORIZON_MESSAGE;
    case "taken":
      return `${slotLabel(b.from)}부터 다른 예약이 있어서 더 늘릴 수 없어요`;
    default: {
      const unreachable: never = b;
      return unreachable;
    }
  }
};

export type Step = { readonly selection: Selection | null; readonly block: Block | null };

/**
 * 칸 하나를 눌렀을 때. 새로 누르면 1시간(안 되면 30분)을 잡고,
 * 선택 뒤쪽 칸을 누르면 거기까지 늘리고, 선택 안쪽 칸을 누르면 거기까지 줄인다.
 */
export const tapSlot = (
  ctx: DayContext,
  current: Selection | null,
  date: string,
  x: number,
): Step => {
  if (current && current.date === date && x >= current.start) {
    if (x === current.start && current.end - current.start === 1)
      return { selection: null, block: null };
    if (x < current.end) return { selection: { ...current, end: x + 1 }, block: null };
    const block = blockOf(ctx, current.start, x + 1);
    if (block === null) return { selection: { ...current, end: x + 1 }, block: null };
    if (block.kind === "tooLong" || block.kind === "dailyCap") return { selection: current, block };
  }
  const oneHour = blockOf(ctx, x, x + 2) === null;
  const single = blockOf(ctx, x, x + 1);
  if (!oneHour && single !== null) return { selection: current, block: single };
  return { selection: { date, start: x, end: oneHour ? x + 2 : x + 1 }, block: null };
};

export const stepEnd = (ctx: DayContext, current: Selection, delta: 1 | -1): Step => {
  const end = current.end + delta;
  if (end - current.start < 1) return { selection: current, block: null };
  const block = delta > 0 ? blockOf(ctx, current.start, end) : null;
  return block ? { selection: current, block } : { selection: { ...current, end }, block: null };
};

/** 끝을 30분 더 늘릴 수 없으면 그 이유. 늘릴 수 있으면 null. */
export const growBlock = (ctx: DayContext, s: Selection): Block | null =>
  blockOf(ctx, s.start, s.end + 1);
