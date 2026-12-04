import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useSignedIn } from "../auth/session";
import { byTime, isPastBooking } from "../domain/day";
import { addMonths, monthStart } from "../domain/time";
import { useClock } from "../hooks/env";
import { useMyBookings, useVisibleBookings } from "../hooks/useBookings";
import { dataOr } from "../hooks/useWatch";
import { Avatar } from "../ui/Avatar";
import { HeatLegend, MonthCalendar } from "../ui/MonthCalendar";
import { BookingRow } from "../ui/parts";
import { LoadError, RowsSkeleton } from "../ui/Skeleton";
import { MobileShell, RootTop } from "./chrome";

export const MobileHome = () => {
  const { me } = useSignedIn();
  const clock = useClock();
  const navigate = useNavigate();
  const [month, setMonth] = useState(monthStart(clock.today));
  const visible = useVisibleBookings(month, clock.today);
  const mine = useMyBookings(me.uid);
  const upcoming = dataOr(mine, [])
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
            bookings={dataOr(visible, [])}
            loading={visible.kind !== "ready"}
            onMonth={(d) => setMonth(addMonths(month, d))}
            onPick={(date) => void navigate(`/day/${date}`)}
          />
          <div style={{ marginTop: 12 }}>
            <HeatLegend />
          </div>
        </section>
        {visible.kind === "error" && (
          <LoadError message="예약 현황을 불러오지 못했어요." retry={visible.retry} />
        )}
        <Link className="btn btn-primary btn-lg btn-block" to={`/day/${clock.today}`}>
          오늘 시간 보기
        </Link>
        <section>
          <div className="section-title">다가오는 내 예약</div>
          {mine.kind === "loading" ? (
            <RowsSkeleton rows={2} label="내 예약을 불러오는 중이에요" />
          ) : mine.kind === "error" ? (
            <LoadError message="내 예약을 불러오지 못했어요." retry={mine.retry} />
          ) : upcoming.length ? (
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
