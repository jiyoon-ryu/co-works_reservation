export type SlotRange = { readonly start: number; readonly end: number };

/** Firestore가 묶음 요청 하나에 허용하는 규칙의 문서 접근 수. 넘으면 요청이 통째로 거절된다. */
const MAX_RULE_READS = 20;

/**
 * 나누어 취소할 때 규칙이 읽는 문서 수: 원래 예약에 남지 않는 칸, 하루 한도 자리 1개, 남는 구간마다 예약 1개,
 * 새 예약마다 예약자 정보와 취소 기록 2개. 같은 요청에서 쓰는 문서도 센 보수적인 값이다.
 * firestore.rules가 읽는 문서를 바꾸면 함께 바꾼다.
 */
const ruleReads = (movedSlots: number, pieces: number): number =>
  movedSlots + 1 + pieces + 2 * (pieces - 1);

export type CancelPlan =
  /** 모든 칸을 취소: 예약을 지운다. */
  | { readonly kind: "deleteAll"; readonly removed: readonly number[] }
  /** 남는 구간이 너무 많아 한 번에 취소할 수 없다. 나눠서 취소하면 된다. */
  | { readonly kind: "tooManyPieces" }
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
  const moved = booking.end - booking.start - (keep.end - keep.start);
  if (ruleReads(moved, runs.length) > MAX_RULE_READS) return { kind: "tooManyPieces" };
  return { kind: "shrink", keep, split, removed };
};
