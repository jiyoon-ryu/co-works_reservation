import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useSignedIn } from "../auth/session";
import { byTime, isPastBooking, nextFreeStarts } from "../domain/day";
import { addDays, addMonths, type Clock, monthStart, relativeDay, slotLabel } from "../domain/time";
import { detectOs, useClock } from "../hooks/env";
import { useBookingsBetween, useMyBookings, useVisibleBookings } from "../hooks/useBookings";
import { dataOr } from "../hooks/useWatch";
import { Avatar } from "../ui/Avatar";
import { HeatLegend, MonthCalendar } from "../ui/MonthCalendar";
import { EmptyState, NextBooking } from "../ui/parts";
import { Bone, LoadError, NextSkeleton } from "../ui/Skeleton";
import { MobileShell, RootTop } from "./chrome";

/** 예약이 없을 때 사흘 안의 가장 빠른 빈 시간을 권한다. 누르면 그 시간이 잡힌 채로 하루 화면이 열린다. */
const FreeSuggestions = ({
  clock,
  signedIn,
}: {
  readonly clock: Clock;
  readonly signedIn: boolean;
}) => {
  const last = addDays(clock.today, 2);
  const days = [clock.today, addDays(clock.today, 1), last];
  const soon = useBookingsBetween(clock.today, last, signedIn);
  // 자리표시가 칩과 크기가 같아야 불러온 뒤 아래가 밀리지 않는다.
  const android = detectOs() === "android";
  const starts = soon.kind === "ready" ? nextFreeStarts(soon.data, days, clock, 3) : [];
  return (
    <EmptyState
      className="m-card"
      title="언제 예약할까요?"
      body={
        soon.kind === "ready" && starts.length === 0
          ? "사흘 안에는 1시간 이상 빈 시간이 없어요."
          : "가장 빠른 빈 시간이에요."
      }
    >
      <div className="chips">
        {soon.kind === "loading" &&
          [0, 1, 2].map((i) => <Bone key={i} w={92} h={android ? 40 : 44} r={android ? 8 : 999} />)}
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
    </EmptyState>
  );
};

/** 로그인하지 않은 사람의 홈. 날짜를 골라 빈 시간을 보고, 예약할 때 로그인한다. */
export const MobileGuestHome = () => {
  const clock = useClock();
  const navigate = useNavigate();
  const [month, setMonth] = useState(monthStart(clock.today));
  return (
    <MobileShell tabs>
      <RootTop
        brand
        title="코웍스"
        right={
          <Link className="btn btn-secondary btn-sm" to="/login">
            로그인
          </Link>
        }
      />
      <div className="m-body">
        <FreeSuggestions clock={clock} signedIn={false} />
        <Link className="btn btn-primary btn-lg btn-block" to={`/day/${clock.today}`}>
          오늘 시간 보기
        </Link>
        <section className="m-card">
          <MonthCalendar
            big
            month={month}
            today={clock.today}
            bookings={null}
            onMonth={(d) => setMonth(addMonths(month, d))}
            onPick={(date) => void navigate(`/day/${date}`)}
          />
        </section>
      </div>
    </MobileShell>
  );
};

export const MobileHome = () => {
  const { me } = useSignedIn();
  const clock = useClock();
  const navigate = useNavigate();
  const [month, setMonth] = useState(monthStart(clock.today));
  const visible = useVisibleBookings(month, clock.today, true);
  const mine = useMyBookings(me.uid);
  const upcoming = dataOr(mine, [])
    .filter((b) => !isPastBooking(clock, b))
    .toSorted(byTime);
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
        <section className="stack" style={{ gap: 4 }}>
          {mine.kind === "loading" ? (
            <NextSkeleton label="내 예약을 불러오는 중이에요" />
          ) : mine.kind === "error" ? (
            <LoadError message="내 예약을 불러오지 못했어요." retry={mine.retry} />
          ) : next ? (
            <>
              <NextBooking className="m-card next-card" b={next} clock={clock} />
              {more.length > 0 && (
                <Link className="btn btn-ghost next-more" to="/my">
                  예약 {more.length}건 더 보기
                </Link>
              )}
            </>
          ) : (
            <FreeSuggestions clock={clock} signedIn />
          )}
        </section>
        <Link className="btn btn-primary btn-lg btn-block" to={`/day/${clock.today}`}>
          오늘 시간 보기
        </Link>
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
      </div>
    </MobileShell>
  );
};
