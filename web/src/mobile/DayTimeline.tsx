import { type ReactNode, useEffect, useRef } from "react";
import { type Booking, bookingAt } from "../domain/day";
import type { Selection } from "../domain/selection";
import { type Clock, durationLabel, isPastSlot, rangeLabel, slotLabel } from "../domain/time";

type Props = {
  readonly date: string;
  readonly day: readonly Booking[];
  readonly uid: string;
  readonly clock: Clock;
  readonly sel: Selection | null;
  readonly onTap: (x: number) => void;
  readonly onBooking: (b: Booking) => void;
  /** 처음 열 때 보여 줄 칸. 없으면 오늘은 지금 직전, 다른 날은 08:00이다. */
  readonly focus?: number | undefined;
  readonly placeholder?: "loading" | "error" | undefined;
};

const at = (row: number | string, col: number) => ({ gridRow: row, gridColumn: col });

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
  const anchorX =
    focus !== undefined
      ? Math.max(0, focus - 2)
      : date === clock.today
        ? Math.max(0, clock.firstOpenSlot - 3)
        : 16;
  useEffect(() => {
    anchor.current?.scrollIntoView({ block: "start" });
  }, []);

  const cells: ReactNode[] = [];
  for (let x = 0; x < 48; x++) {
    cells.push(
      <div
        key={`t${x}`}
        ref={x === anchorX ? anchor : undefined}
        className={`wg-time ${x % 2 ? "half" : ""}`}
        style={at(x + 1, 1)}
      >
        {slotLabel(x)}
      </div>,
    );
  }
  const skeletonEnd = placeholder ? 48 : 0;
  const slotEnd = placeholder ? 0 : 48;
  for (let x = 0; x < skeletonEnd; x += 2) {
    cells.push(
      <div
        key={`sk${x}`}
        className={placeholder === "loading" ? "sk-fill wg-sk" : "wg-sk off"}
        style={at(`${x + 1} / span 2`, 2)}
        aria-hidden="true"
      />,
    );
  }
  for (let x = 0; x < slotEnd;) {
    const b = bookingAt(day, x);
    if (b) {
      const mine = b.uid === uid;
      cells.push(
        <button
          type="button"
          key={b.id}
          className={`dslot ${mine ? "slot-mine" : "slot-res"}`}
          style={at(`${b.start + 1} / span ${b.end - b.start}`, 2)}
          onClick={() => onBooking(b)}
        >
          <span className="t">
            {mine ? "내 예약" : b.maskedName} · {b.purpose}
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
          style={at(x + 1, 2)}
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
    } else if (isPastSlot(clock, date, x)) {
      cells.push(
        <div key={`p${x}`} className="dslot slot-past" style={at(x + 1, 2)} aria-hidden="true" />,
      );
    } else {
      cells.push(
        <button
          type="button"
          key={`f${x}`}
          className="dslot slot-free"
          style={at(x + 1, 2)}
          onClick={() => onTap(tapX)}
          aria-label={`${slotLabel(x)} 예약 가능`}
        />,
      );
    }
    x++;
  }
  if (date === clock.today) {
    cells.push(
      <div key="now" className="now-line" style={at(clock.firstOpenSlot, 2)} aria-hidden="true" />,
    );
  }
  return (
    <div className="dlist" aria-busy={placeholder === "loading"}>
      {cells}
    </div>
  );
};
