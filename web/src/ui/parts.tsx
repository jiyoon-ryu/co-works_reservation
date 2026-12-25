import type { ReactNode } from "react";
import { Link } from "react-router";
import { type Booking, isPastBooking } from "../domain/day";
import {
  type Clock,
  dateLabel,
  daysLeft,
  durationLabel,
  rangeLabel,
  relativeDay,
  slotLabel,
} from "../domain/time";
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
  const past = isPastBooking(clock, b);
  return (
    <Link className={past ? "row past" : "row"} to={to} aria-current={current ? "true" : undefined}>
      <div className="main">
        <b>{dateLabel(b.date)}</b>
        <span className="time">
          {rangeLabel(b.start, b.end)} · {durationLabel(b.end - b.start)}
        </span>
        <span>{b.purpose}</span>
      </div>
      {!past && <span className="when">{daysLeft(clock.today, b.date)}</span>}
      <Icon name="chevR" className="icon chev" />
    </Link>
  );
};

const headline = (clock: Clock, b: Booking): string =>
  b.date === clock.today && b.start < clock.firstOpenSlot
    ? "지금 이용하고 있어요"
    : `${relativeDay(clock.today, b.date)} ${slotLabel(b.start)}에 예약이 있어요`;

export const NextBooking = ({
  b,
  clock,
  className,
}: {
  readonly b: Booking;
  readonly clock: Clock;
  readonly className: string;
}) => (
  <Link className={className} to={`/my/${b.id}`}>
    <b className="headline">{headline(clock, b)}</b>
    <span className="meta">
      {dateLabel(b.date)} {rangeLabel(b.start, b.end)}
    </span>
    <span className="meta">
      {durationLabel(b.end - b.start)} · {b.purpose}
    </span>
    <Icon name="chevR" className="icon chev" />
  </Link>
);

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
