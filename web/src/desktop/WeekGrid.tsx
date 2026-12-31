import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { type Booking, bookingAt, onDate } from "../domain/day";
import { dayTone, holidayName } from "../domain/holidays";
import type { Selection } from "../domain/selection";
import {
  type Clock,
  DOW,
  dateLabel,
  durationLabel,
  HORIZON_MESSAGE,
  isBeyondHorizon,
  isPastSlot,
  rangeLabel,
  slotLabel,
  toDate,
} from "../domain/time";
import type { CellDrag } from "./useCellDrag";

type Props = {
  readonly days: readonly string[];
  readonly bookings: readonly Booking[];
  /** 로그인하지 않았으면 null. 이때 예약에는 이름과 목적이 없다. */
  readonly uid: string | null;
  readonly clock: Clock;
  readonly sel: Selection | null;
  readonly activeId: string | null;
  readonly drag: CellDrag;
  readonly onCellKey: (date: string, x: number) => void;
  readonly onBooking: (b: Booking) => void;
  readonly placeholder?: "loading" | "error" | undefined;
};

const at = (row: number | string, col: number) => ({ gridRow: row, gridColumn: col });

/** 좀은 열에서는 시간 범위가 대시 뒤에서 줄을 바꾸도록 끊을 자리를 둔다. */
const WrappingRange = ({ start, end }: { readonly start: number; readonly end: number }) => (
  <>
    <span className="nw">{slotLabel(start)}–</span>
    <wbr />
    <span className="nw">{slotLabel(end)}</span>
  </>
);

type Tip = { readonly b: Booking; readonly x: number; readonly y: number; readonly left: boolean };
const TIP_WIDTH = 240;
const TIP_HEIGHT = 120;

const tipFor = (b: Booking, el: Element): Tip => {
  const r = el.getBoundingClientRect();
  const left = r.right + 8 + TIP_WIDTH > window.innerWidth;
  return {
    b,
    x: left ? r.left - 8 : r.right + 8,
    y: Math.max(8, Math.min(r.top, window.innerHeight - TIP_HEIGHT)),
    left,
  };
};

const BookingTip = ({ tip, uid }: { readonly tip: Tip; readonly uid: string | null }) => {
  const { b } = tip;
  return (
    <div
      className="wg-tip"
      role="tooltip"
      style={{
        top: tip.y,
        left: tip.x,
        maxWidth: TIP_WIDTH,
        transform: tip.left ? "translateX(-100%)" : undefined,
      }}
    >
      <b>{uid === null ? "예약된 시간" : b.uid === uid ? "내 예약" : `${b.maskedName}님의 예약`}</b>
      <span>
        {dateLabel(b.date)} {rangeLabel(b.start, b.end)}
      </span>
      <span className="muted">{durationLabel(b.end - b.start)}</span>
      <span>{b.purpose}</span>
    </div>
  );
};

const BookingBlock = ({
  b,
  col,
  mine,
  active,
  onClick,
  onTip,
}: {
  readonly b: Booking;
  readonly col: number;
  readonly mine: boolean;
  readonly active: boolean;
  readonly onClick: () => void;
  readonly onTip: (tip: Tip | null) => void;
}) => {
  const n = b.end - b.start;
  const who = mine ? "내 예약" : b.maskedName;
  const show = (e: PointerEvent | FocusEvent) => onTip(tipFor(b, e.currentTarget));
  return (
    <button
      type="button"
      className={`slot ${mine ? "slot-mine" : "slot-res"} ${active ? "active" : ""}`}
      style={at(`${b.start + 1} / span ${n}`, col)}
      onClick={onClick}
      onPointerEnter={show}
      onPointerLeave={() => onTip(null)}
      onFocus={show}
      onBlur={() => onTip(null)}
      aria-label={`${dateLabel(b.date)} ${rangeLabel(b.start, b.end)} ${who}${b.purpose && `, ${b.purpose}`}`}
    >
      {n < 2 ? (
        <span className="t one">
          {slotLabel(b.start)} {who}
        </span>
      ) : (
        <>
          <span className="t">{who}</span>
          <span className="s">
            <WrappingRange start={b.start} end={b.end} />
          </span>
          <span className="s">{b.purpose}</span>
        </>
      )}
    </button>
  );
};

export const WeekGrid = ({
  days,
  bookings,
  uid,
  clock,
  sel,
  activeId,
  drag,
  onCellKey,
  onBooking,
  placeholder,
}: Props) => {
  const scroller = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 16 * 26;
  }, []);

  const key = (date: string, x: number) => (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onCellKey(date, x);
  };

  const cells: ReactNode[] = [];
  for (let h = 1; h < 24; h++) {
    cells.push(
      <div key={`t${h}`} className="wg-time" style={at(h * 2 + 1, 1)}>
        {slotLabel(h * 2)}
      </div>,
    );
  }
  days.forEach((date, ci) => {
    const col = ci + 2;
    const day = onDate(bookings, date);
    const tooFar = isBeyondHorizon(clock.today, date);
    for (let x = 0; x < 48;) {
      const b = bookingAt(day, x);
      if (b) {
        cells.push(
          <BookingBlock
            key={b.id}
            b={b}
            col={col}
            mine={b.uid === uid}
            active={b.id === activeId}
            onClick={() => onBooking(b)}
            onTip={setTip}
          />,
        );
        x = b.end;
        continue;
      }
      const id = `${date}-${x}`;
      const closed = tooFar || isPastSlot(clock, date, x);
      if (placeholder && !closed) {
        cells.push(
          <div
            key={id}
            className={`wg-sk ${placeholder === "loading" ? "sk-fill" : "off"} ${x % 2 ? "half" : ""}`}
            style={at(x + 1, col)}
            aria-hidden="true"
          />,
        );
      } else if (!placeholder && sel && sel.date === date && x >= sel.start && x < sel.end) {
        const first = x === sel.start;
        cells.push(
          <button
            type="button"
            key={id}
            className={`slot slot-sel ${x === sel.end - 1 ? "" : "join-down"} ${first ? "" : "join-up"}`}
            style={at(x + 1, col)}
            data-cell
            data-date={date}
            data-x={x}
            onKeyDown={key(date, x)}
            aria-label={`${slotLabel(x)} 선택됨`}
          />,
        );
      } else if (closed) {
        cells.push(
          <div
            key={id}
            className="slot slot-past"
            style={at(x + 1, col)}
            title={tooFar ? HORIZON_MESSAGE : undefined}
            aria-hidden="true"
          />,
        );
      } else {
        cells.push(
          <button
            type="button"
            key={id}
            className={`slot slot-free ${x % 2 ? "half" : ""}`}
            style={at(x + 1, col)}
            data-cell
            data-date={date}
            data-x={x}
            onKeyDown={key(date, x)}
            aria-label={`${dateLabel(date)} ${slotLabel(x)} 예약 가능`}
          />,
        );
      }
      x++;
    }
    if (!placeholder && sel && sel.date === date) {
      const n = sel.end - sel.start;
      cells.push(
        <div
          key={`${date}-sel`}
          className={n <= 2 ? "sel-label compact" : "sel-label"}
          style={at(`${sel.start + 1} / span ${n}`, col)}
          aria-hidden="true"
        >
          {n === 1 ? (
            <span className="one">{rangeLabel(sel.start, sel.end)}</span>
          ) : (
            <>
              <span>
                <WrappingRange start={sel.start} end={sel.end} />
              </span>
              <span className="d">{durationLabel(n)}</span>
            </>
          )}
        </div>,
      );
    }
  });
  const todayCol = days.indexOf(clock.today);
  if (todayCol >= 0) {
    cells.push(
      <div
        key="now"
        className="now-line"
        style={at(clock.firstOpenSlot, todayCol + 2)}
        aria-hidden="true"
      />,
    );
  }

  return (
    <>
      <div className="wg-cols" aria-hidden="true">
        <div />
        {days.map((d) => (
          <div
            key={d}
            className={`wg-dayhead ${dayTone(d)} ${d === clock.today ? "today" : ""}`}
            title={holidayName(d)}
          >
            {DOW[toDate(d).getDay()]}
            <b>{toDate(d).getDate()}</b>
          </div>
        ))}
      </div>
      <div
        className="wg-scroll"
        ref={scroller}
        aria-busy={placeholder === "loading"}
        onScroll={() => setTip(null)}
      >
        <div className={drag.dragging ? "wg dragging" : "wg"} onPointerDown={drag.onPointerDown}>
          {cells}
        </div>
      </div>
      {tip && !drag.dragging && <BookingTip tip={tip} uid={uid} />}
    </>
  );
};
