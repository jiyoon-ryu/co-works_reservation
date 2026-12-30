import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Booking, bookingAt } from "../domain/day";
import type { Selection } from "../domain/selection";
import {
  type Clock,
  durationLabel,
  isBeyondHorizon,
  isPastSlot,
  rangeLabel,
  slotLabel,
} from "../domain/time";

type Props = {
  readonly date: string;
  readonly day: readonly Booking[];
  readonly uid: string | null;
  readonly clock: Clock;
  readonly sel: Selection | null;
  readonly onTap: (x: number) => void;
  readonly onBooking: (b: Booking) => void;
  /** 처음 열 때 보여 줄 칸. 없으면 오늘은 지금 직전, 다른 날은 08:00이다. */
  readonly focus?: number | undefined;
  readonly placeholder?: "loading" | "error" | undefined;
};

const at = (row: number | string, col: number) => ({ gridRow: row, gridColumn: col });

// 00:00~08:00은 거의 쓰지 않아 접어 둔다. 그 시간에 예약·선택이 있거나 오늘 새벽이면 펼친다.
const EARLY_END = 16;

const firstShownSlot = (
  date: string,
  day: readonly Booking[],
  clock: Clock,
  keep: readonly (number | undefined)[],
): number => {
  if (day.some((b) => b.start < EARLY_END) || keep.some((x) => x !== undefined && x < EARLY_END))
    return 0;
  return date === clock.today ? Math.min(EARLY_END, clock.firstOpenSlot) : EARLY_END;
};

export const DayTimeline = ({
  date,
  day,
  uid,
  clock,
  sel,
  onTap,
  onBooking,
  focus,
  placeholder,
}: Props) => {
  const anchor = useRef<HTMLDivElement>(null);
  const [showEarly, setShowEarly] = useState(false);
  const selStart = sel?.date === date ? sel.start : undefined;
  const from = showEarly ? 0 : firstShownSlot(date, day, clock, [selStart, focus]);
  const row = (x: number) => x - from + 1;
  const anchorX =
    focus !== undefined
      ? Math.max(0, focus - 2)
      : date === clock.today
        ? Math.max(0, clock.firstOpenSlot - 3)
        : 16;
  const anchorAt = Math.max(from, anchorX);
  useEffect(() => {
    anchor.current?.scrollIntoView({ block: "start" });
  }, []);

  const cells: ReactNode[] = [];
  for (let x = from; x < 48; x++) {
    cells.push(
      <div
        key={`t${x}`}
        ref={x === anchorAt ? anchor : undefined}
        className={`wg-time ${x % 2 ? "half" : ""}`}
        style={at(row(x), 1)}
      >
        {slotLabel(x)}
      </div>,
    );
  }
  const skeletonEnd = placeholder ? 48 : 0;
  const slotEnd = placeholder ? 0 : 48;
  for (let x = from; x < skeletonEnd; x += 2) {
    cells.push(
      <div
        key={`sk${x}`}
        className={placeholder === "loading" ? "sk-fill wg-sk" : "wg-sk off"}
        style={at(`${row(x)} / span 2`, 2)}
        aria-hidden="true"
      />,
    );
  }
  for (let x = from; x < slotEnd;) {
    const b = bookingAt(day, x);
    if (b) {
      const mine = b.uid === uid;
      cells.push(
        <button
          type="button"
          key={b.id}
          className={`dslot ${mine ? "slot-mine" : "slot-res"}`}
          style={at(`${row(b.start)} / span ${b.end - b.start}`, 2)}
          onClick={() => onBooking(b)}
        >
          <span className="t">
            {mine ? "내 예약" : b.maskedName}
            {b.purpose && ` · ${b.purpose}`}
          </span>
          <span className="s">{rangeLabel(b.start, b.end)}</span>
        </button>,
      );
      x = b.end;
      continue;
    }
    const tapX = x;
    if (sel && sel.date === date && x >= sel.start && x < sel.end) {
      const first = x === sel.start;
      cells.push(
        <button
          type="button"
          key={`s${x}`}
          className={`dslot slot-sel ${x === sel.end - 1 ? "" : "join-down"} ${first ? "" : "join-up"}`}
          style={at(row(x), 2)}
          onClick={() => onTap(tapX)}
          aria-label={`${slotLabel(x)} 선택됨`}
        >
          {first && (
            <>
              <span className="t">{rangeLabel(sel.start, sel.end)}</span>
              <span className="s">{durationLabel(sel.end - sel.start)}</span>
            </>
          )}
        </button>,
      );
    } else if (isBeyondHorizon(clock.today, date) || isPastSlot(clock, date, x)) {
      cells.push(
        <div key={`p${x}`} className="dslot slot-past" style={at(row(x), 2)} aria-hidden="true" />,
      );
    } else {
      cells.push(
        <button
          type="button"
          key={`f${x}`}
          className={`dslot slot-free ${x % 2 ? "half" : ""}`}
          style={at(row(x), 2)}
          onClick={() => onTap(tapX)}
          aria-label={`${slotLabel(x)} 예약 가능`}
        />,
      );
    }
    x++;
  }
  if (date === clock.today && clock.firstOpenSlot > from) {
    cells.push(
      <div
        key="now"
        className="now-line"
        style={at(row(clock.firstOpenSlot) - 1, 2)}
        aria-hidden="true"
      />,
    );
  }
  return (
    <>
      {from > 0 && (
        <button type="button" className="dlist-more" onClick={() => setShowEarly(true)}>
          {slotLabel(0)}–{slotLabel(from)} 보기
        </button>
      )}
      <div
        className="dlist"
        style={{ gridTemplateRows: `repeat(${48 - from}, 44px)` }}
        aria-busy={placeholder === "loading"}
      >
        {cells}
      </div>
    </>
  );
};
