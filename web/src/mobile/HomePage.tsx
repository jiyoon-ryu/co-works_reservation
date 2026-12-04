import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useSignedIn } from "../auth/session";
import { byTime, isPastBooking } from "../domain/day";
import { addMonths, monthStart } from "../domain/time";
import { useClock } from "../hooks/env";
import { useMyBookings, useVisibleBookings } from "../hooks/useBookings";
import { Avatar } from "../ui/Avatar";
import { HeatLegend, MonthCalendar } from "../ui/MonthCalendar";
import { BookingRow } from "../ui/parts";
import { MobileShell, RootTop } from "./chrome";

export const MobileHome = () => {
  const { me } = useSignedIn();
  const clock = useClock();
  const navigate = useNavigate();
  const [month, setMonth] = useState(monthStart(clock.today));
  const bookings = useVisibleBookings(month, clock.today);
  const upcoming = useMyBookings(me.uid)
    .filter((b) => !isPastBooking(clock, b))
    .toSorted(byTime)
    .slice(0, 2);

  return (
    <MobileShell tabs>
      <RootTop
        title="코웍스"
        right={
          <Link className="gbtn" to="/my" aria-label={`내 계정: ${me.name}`}>
            <Avatar name={me.name} photoURL={me.photoURL} />
          </Link>
        }
      />
      <div className="m-body">
        <section className="m-card">
          <MonthCalendar
            big
            month={month}
            today={clock.today}
            bookings={bookings}
            onMonth={(d) => setMonth(addMonths(month, d))}
            onPick={(date) => void navigate(`/day/${date}`)}
          />
          <div style={{ marginTop: 12 }}>
            <HeatLegend />
          </div>
        </section>
        <Link className="btn btn-primary btn-lg btn-block" to={`/day/${clock.today}`}>
          오늘 시간 보기
        </Link>
        <section>
          <div className="section-title">다가오는 내 예약</div>
          {upcoming.length ? (
            <div className="list">
              {upcoming.map((b) => (
                <BookingRow key={b.id} b={b} to={`/my/${b.id}`} clock={clock} />
              ))}
            </div>
          ) : (
            <p className="hint">아직 예약이 없어요.</p>
          )}
        </section>
      </div>
    </MobileShell>
  );
};
