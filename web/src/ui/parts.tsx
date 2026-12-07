import type { ReactNode } from "react";
import { Link } from "react-router";
import { type Booking, isPastBooking } from "../domain/day";
import { dayTone } from "../domain/holidays";
import { type Clock, DOW, durationLabel, rangeLabel, toDate } from "../domain/time";
import { Icon, type IconName } from "./Icon";

export const BookingRow = ({
  b,
  to,
  clock,
  current,
}: {
  readonly b: Booking;
  readonly to: string;
  readonly clock: Clock;
  readonly current?: boolean;
}) => {
  const d = toDate(b.date);
  const past = isPastBooking(clock, b);
  return (
    <Link className={past ? "row past" : "row"} to={to} aria-current={current ? "true" : undefined}>
      <div className="datebox">
        <small>
          {d.getMonth() + 1}월 · {DOW[d.getDay()]}
        </small>
        <b className={dayTone(b.date)}>{d.getDate()}</b>
      </div>
      <div className="main">
        <b>{rangeLabel(b.start, b.end)}</b>
        <span>
          {b.purpose} · {durationLabel(b.end - b.start)}
        </span>
      </div>
      {b.date === clock.today && !past && <span className="status">오늘</span>}
      <Icon name="chevR" className="icon chev" />
    </Link>
  );
};

export const EmptyState = ({
  className,
  title,
  body,
  children,
}: {
  readonly className: string;
  readonly title: string;
  readonly body: string;
  readonly children?: ReactNode;
}) => (
  <div className={`${className} empty-card`}>
    <span className="empty-icon">
      <Icon name="cal" />
    </span>
    <b>{title}</b>
    <span className="hint">{body}</span>
    {children}
  </div>
);

type StepperProps = {
  readonly slots: number;
  readonly canGrow: boolean;
  readonly onStep: (delta: 1 | -1) => void;
};

export const Stepper = ({ slots, canGrow, onStep }: StepperProps) => (
  <div className="stepper" role="group" aria-label="이용 시간">
    <button type="button" onClick={() => onStep(-1)} aria-label="30분 줄이기" disabled={slots <= 1}>
      <Icon name="minus" />
    </button>
    <output aria-live="polite">{durationLabel(slots)}</output>
    <button type="button" onClick={() => onStep(1)} aria-label="30분 늘리기" disabled={!canGrow}>
      <Icon name="plus" />
    </button>
  </div>
);

type SummaryRow = readonly [IconName, string, (string | undefined)?];

export const Summary = ({ rows }: { readonly rows: readonly SummaryRow[] }) => (
  <div className="summary">
    {rows.map(([icon, main, muted]) => (
      <div className="sum-row" key={`${icon}${main}`}>
        <Icon name={icon} />
        {main}
        {muted && <span className="muted">· {muted}</span>}
      </div>
    ))}
  </div>
);
