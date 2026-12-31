import { Link } from "react-router";
import { type Booking, bookedSlots, heatLevel } from "../domain/day";
import { dayTone, holidayName } from "../domain/holidays";
import { addDays, DOW, dateLabel, isBeyondHorizon, toDate, weekStart } from "../domain/time";

export const TAP_HINT = "시작할 칸을 누르면 1시간이 잡혀요";

type Props = {
  readonly date: string;
  readonly today: string;
  /** 아직 받지 못했으면 null. */
  readonly bookings: readonly Booking[] | null;
};

export const WeekStrip = ({ date, today, bookings }: Props) => (
  <div className="wstrip">
    {Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i)).map((d) => (
      <Link
        key={d}
        to={`/day/${d}`}
        className={`${dayTone(d)} ${d === today ? "today" : ""} ${d < today || isBeyondHorizon(today, d) ? "past" : ""}`}
        aria-current={d === date ? "date" : undefined}
        aria-label={`${dateLabel(d)}${holidayName(d) ? ` ${holidayName(d)}` : ""}`}
      >
        {DOW[toDate(d).getDay()]}
        <b>{toDate(d).getDate()}</b>
        {bookings ? (
          <i
            className="bar"
            style={{ background: `var(--h${heatLevel(bookedSlots(bookings, d))})` }}
          />
        ) : (
          <i className="bar sk-fill" />
        )}
      </Link>
    ))}
  </div>
);
