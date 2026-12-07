import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useSignedIn } from "../auth/session";
import { type Booking, byTime, isPastBooking, nextFreeStarts } from "../domain/day";
import {
  addDays,
  addMonths,
  type Clock,
  dateLabel,
  durationLabel,
  monthStart,
  rangeLabel,
  relativeDay,
  slotLabel,
} from "../domain/time";
import { useClock } from "../hooks/env";
import { useBookingsBetween, useMyBookings, useVisibleBookings } from "../hooks/useBookings";
import { dataOr } from "../hooks/useWatch";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { HeatLegend, MonthCalendar } from "../ui/MonthCalendar";
import { BookingRow } from "../ui/parts";
import { Bone, LoadError, RowsSkeleton } from "../ui/Skeleton";
import { MobileShell, RootTop } from "./chrome";

const whenLabel = (clock: Clock, b: Booking): string => {
  if (b.date === clock.today && b.start < clock.firstOpenSlot) return "지금 이용 중";
  return `${relativeDay(clock.today, b.date)} ${slotLabel(b.start)} 시작`;
};

const NextBooking = ({ b, clock }: { readonly b: Booking; readonly clock: Clock }) => (
  <Link className="m-card next-card" to={`/my/${b.id}`}>
    <span className="when">{whenLabel(clock, b)}</span>
    <b className="range">{rangeLabel(b.start, b.end)}</b>
    <span className="meta">
      {dateLabel(b.date)} · {durationLabel(b.end - b.start)}
    </span>
    <span className="meta">{b.purpose}</span>
    <Icon name="chevR" className="icon chev" />
  </Link>
);

/** 예약이 없을 때 사흘 안의 가장 빠른 빈 시간을 권한다. 누르면 그 시간이 잡힌 채로 하루 화면이 열린다. */
const FreeSuggestions = ({ clock }: { readonly clock: Clock }) => {
  const last = addDays(clock.today, 2);
  const days = [clock.today, addDays(clock.today, 1), last];
  const soon = useBookingsBetween(clock.today, last);
  const starts = soon.kind === "ready" ? nextFreeStarts(soon.data, days, clock, 3) : [];
  return (
    <div className="m-card empty-card">
      <span className="empty-icon">
        <Icon name="cal" />
      </span>
      <b>아직 예약이 없어요</b>
      <span className="hint">
        {soon.kind === "ready" && starts.length === 0
          ? "사흘 안에는 1시간 이상 빈 시간이 없어요."
          : "가장 빠른 빈 시간이에요. 누르면 바로 골라 둘게요."}
      </span>
      <div className="chips">
        {soon.kind === "loading" && [0, 1, 2].map((i) => <Bone key={i} w={92} h={36} r={999} />)}
        {starts.map((s) => (
          <Link
            key={`${s.date}-${s.start}`}
            className="chip"
            to={`/day/${s.date}`}
            state={{ start: s.start }}
          >
            {relativeDay(clock.today, s.date)} {slotLabel(s.start)}
          </Link>
        ))}
      </div>
    </div>
  );
};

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
    .slice(0, 3);
  const [next, ...more] = upcoming;

  return (
    <MobileShell tabs>
      <RootTop
        brand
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
        <section className="stack" style={{ gap: 12 }}>
          <div className="section-title">{next ? "다음 예약" : "다가오는 내 예약"}</div>
          {mine.kind === "loading" ? (
            <RowsSkeleton rows={2} label="내 예약을 불러오는 중이에요" />
          ) : mine.kind === "error" ? (
            <LoadError message="내 예약을 불러오지 못했어요." retry={mine.retry} />
          ) : next ? (
            <>
              <NextBooking b={next} clock={clock} />
              {more.length > 0 && (
                <div className="list">
                  {more.map((b) => (
                    <BookingRow key={b.id} b={b} to={`/my/${b.id}`} clock={clock} />
                  ))}
                </div>
              )}
            </>
          ) : (
            <FreeSuggestions clock={clock} />
          )}
        </section>
      </div>
    </MobileShell>
  );
};
