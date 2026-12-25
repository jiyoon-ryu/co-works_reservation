export type SlotRange = { readonly start: number; readonly end: number };

export type CancelPlan =
  /** 모든 칸을 취소: 예약을 지운다. */
  | { readonly kind: "deleteAll"; readonly removed: readonly number[] }
  /** 첫 남은 구간은 원래 예약을 줄여 쓰고, 뒤에 떨어진 구간은 새 예약으로 만든다. */
  | {
      readonly kind: "shrink";
      readonly keep: SlotRange;
      readonly split: readonly SlotRange[];
      readonly removed: readonly number[];
    };

export const planCancel = (booking: SlotRange, picked: ReadonlySet<number>): CancelPlan => {
  const removed: number[] = [];
  const runs: { start: number; end: number }[] = [];
  for (let x = booking.start; x < booking.end; x++) {
    if (picked.has(x)) {
      removed.push(x);
      continue;
    }
    const last = runs.at(-1);
    if (last && last.end === x) last.end = x + 1;
    else runs.push({ start: x, end: x + 1 });
  }
  const [keep, ...split] = runs;
  if (keep === undefined) return { kind: "deleteAll", removed };
  return { kind: "shrink", keep, split, removed };
};
