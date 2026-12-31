import { bookedSlots, type Booking, heatLevel } from "../domain/day";
import { dayTone, holidayName } from "../domain/holidays";
import {
  addDays,
  DOW,
  dateLabel,
  durationLabel,
  isBeyondHorizon,
  toDate,
  toKey,
  weekStart,
} from "../domain/time";
import { Icon } from "./Icon";

type Props = {
  readonly month: string;
  readonly today: string;
  /** null이면 날짜만 보여 준다. 로그인하지 않으면 한 달치 예약을 받을 수 없다. */
  readonly bookings: readonly Booking[] | null;
  readonly onMonth: (delta: 1 | -1) => void;
  readonly onPick: (date: string) => void;
  readonly weekOf?: string;
  readonly big?: boolean;
  readonly loading?: boolean;
};

export const HeatLegend = () => (
  <div className="legend" aria-label="예약 밀도 범례">
    여유
    {[0, 1, 2, 3, 4].map((l) => (
      <i key={l} style={{ background: `var(--c${l})` }} />
    ))}
    붐빔
  </div>
);

export const MonthCalendar = ({
  month,
  today,
  bookings,
  onMonth,
  onPick,
  weekOf,
  big,
  loading = false,
}: Props) => {
  const first = toDate(month);
  const y = first.getFullYear();
  const m = first.getMonth();
  const days = new Date(y, m + 1, 0).getDate();
  const ws = weekOf ? weekStart(weekOf) : null;
  const we = ws ? addDays(ws, 6) : null;
  return (
    <>
      <div className="cal-head">
        <h2>
          {y}년 {m + 1}월
        </h2>
        <div className="nav-btns">
          <button
            type="button"
            className="icon-btn"
            onClick={() => onMonth(-1)}
            aria-label="이전 달"
          >
            <Icon name="chevL" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onMonth(1)}
            aria-label="다음 달"
          >
            <Icon name="chevR" />
          </button>
        </div>
      </div>
      <div className={big ? "cal big" : "cal"} aria-busy={loading}>
        {DOW.map((d, i) => (
          <div key={d} className={`dow ${i === 0 ? "sun" : i === 6 ? "sat" : ""}`}>
            {d}
          </div>
        ))}
        {Array.from({ length: first.getDay() }, (_, i) => (
          <div key={`blank${i}`} className="day blank" aria-hidden="true" />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = toKey(new Date(y, m, i + 1));
          const slots = bookings && bookedSlots(bookings, date);
          const holiday = holidayName(date);
          const cls = [
            "day",
            loading ? "sk-fill" : slots === null ? "" : `c${heatLevel(slots)}`,
            dayTone(date),
            date < today || isBeyondHorizon(today, date) ? "past" : "",
            date === today ? "today" : "",
            ws && we && date >= ws && date <= we ? "in-week" : "",
          ].join(" ");
          const usage =
            loading || slots === null ? "" : `, 예약 ${slots ? durationLabel(slots) : "없음"}`;
          const label = `${dateLabel(date)}${holiday ? ` ${holiday}` : ""}${date === today ? ", 오늘" : ""}${usage}`;
          return (
            <button
              type="button"
              key={date}
              className={cls}
              onClick={() => onPick(date)}
              aria-label={label}
              title={holiday}
            >
              <span className="num">{i + 1}</span>
            </button>
          );
        })}
      </div>
    </>
  );
};
