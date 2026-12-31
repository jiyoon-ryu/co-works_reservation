import { Link, Route, Routes, useParams } from "react-router";
import { dateLabel, isDateKey, monthStart } from "../domain/time";
import { inKakaoTalk, useClock } from "../hooks/env";
import { HeatLegend, MonthCalendar } from "../ui/MonthCalendar";
import {
  BOOT_LABEL,
  Bone,
  DetailSkeleton,
  LoadingNote,
  NextSkeleton,
  RowsSkeleton,
} from "../ui/Skeleton";
import { MobileShell, RootTop, SubTop } from "./chrome";
import { DayNav } from "./DayNav";
import { DayTimeline } from "./DayTimeline";
import { TAP_HINT, WeekStrip } from "./WeekStrip";

const noop = (): void => undefined;

const HomeBoot = () => {
  const { today } = useClock();
  return (
    <MobileShell tabs>
      <RootTop
        brand
        title="코웍스"
        right={
          <span className="gbtn">
            <span className="avatar sk" />
          </span>
        }
      />
      <div className="m-body">
        <NextSkeleton label={BOOT_LABEL} />
        <Link className="btn btn-primary btn-lg btn-block" to={`/day/${today}`}>
          오늘 시간 보기
        </Link>
        <section className="m-card">
          <MonthCalendar
            big
            month={monthStart(today)}
            today={today}
            bookings={null}
            loading
            onMonth={noop}
            onPick={noop}
          />
          <div style={{ marginTop: 12 }}>
            <HeatLegend />
          </div>
        </section>
      </div>
    </MobileShell>
  );
};

const DayBoot = () => {
  const { date = "" } = useParams();
  const clock = useClock();
  if (!isDateKey(date)) return null;
  return (
    <MobileShell>
      <SubTop
        title={dateLabel(date)}
        back={inKakaoTalk() ? undefined : "/"}
        backLabel="홈"
        right={<DayNav date={date} />}
      />
      <WeekStrip date={date} today={clock.today} bookings={null} />
      <div className="daymeta">
        <span>{TAP_HINT}</span>
        <Bone w={72} />
      </div>
      <DayTimeline
        key={date}
        date={date}
        day={[]}
        uid={null}
        clock={clock}
        sel={null}
        onTap={noop}
        onBooking={noop}
        placeholder="loading"
      />
    </MobileShell>
  );
};

const MyBoot = () => (
  <MobileShell tabs>
    <RootTop title="내 예약" />
    <div className="m-body">
      <section>
        <div className="section-title">다가오는 예약</div>
        <RowsSkeleton rows={3} label={BOOT_LABEL} />
      </section>
    </div>
  </MobileShell>
);

const DetailBoot = () => (
  <MobileShell>
    <SubTop title="예약 상세" back="/my" backLabel="내 예약" />
    <div className="m-body">
      <DetailSkeleton />
    </div>
  </MobileShell>
);

/** 로그인을 확인하는 동안의 화면. 주소에 맞는 화면을 실제 부품으로 그려, 확인이 끝나도 자리가 바뀌지 않는다. */
export const MobileBoot = () => (
  <>
    <LoadingNote label={BOOT_LABEL} />
    <div inert>
      <Routes>
        <Route index element={<HomeBoot />} />
        <Route path="day/:date" element={<DayBoot />} />
        <Route path="my" element={<MyBoot />} />
        <Route path="my/:id" element={<DetailBoot />} />
        <Route path="*" element={<MobileShell>{null}</MobileShell>} />
      </Routes>
    </div>
  </>
);
