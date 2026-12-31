import { Route, Routes, useParams } from "react-router";
import { isDateKey, monthStart, weekStart, addDays } from "../domain/time";
import { useClock } from "../hooks/env";
import { HeatLegend, MonthCalendar } from "../ui/MonthCalendar";
import { BOOT_LABEL, Bone, DetailSkeleton, LoadingNote, RowsSkeleton } from "../ui/Skeleton";
import { Rules, WeekHead } from "./homeParts";
import { MainNav } from "./Shell";
import { WeekGrid } from "./WeekGrid";

const noop = (): void => undefined;
const IDLE_DRAG = { dragging: false, onPointerDown: noop };

const HomeBoot = () => {
  const { date = "" } = useParams();
  const clock = useClock();
  const focus = isDateKey(date) ? date : clock.today;
  return (
    <div className="d-home">
      <aside className="d-side">
        <section>
          <MonthCalendar
            month={monthStart(focus)}
            today={clock.today}
            bookings={null}
            loading
            weekOf={focus}
            onMonth={noop}
            onPick={noop}
          />
          <div style={{ marginTop: 10 }}>
            <HeatLegend />
          </div>
        </section>
        <Rules />
      </aside>
      <section className="d-main">
        <WeekHead focus={focus} today={clock.today} member onGo={noop} />
        <WeekGrid
          days={Array.from({ length: 7 }, (_, i) => addDays(weekStart(focus), i))}
          bookings={[]}
          uid={null}
          clock={clock}
          sel={null}
          activeId={null}
          drag={IDLE_DRAG}
          onCellKey={noop}
          onBooking={noop}
          placeholder="loading"
        />
      </section>
      <aside className="d-panel">
        <div>
          <h2 className="p-title">언제 예약할까요?</h2>
          <p className="p-sub">빈 칸을 누르거나 드래그해 주세요.</p>
        </div>
      </aside>
    </div>
  );
};

const MyBoot = () => (
  <main className="d-page">
    <div className="d-page-head">
      <h1>내 예약</h1>
    </div>
    <div className="d-split">
      <section>
        <div className="section-title">다가오는 예약</div>
        <RowsSkeleton rows={3} label={BOOT_LABEL} />
      </section>
      <div className="card">
        <DetailSkeleton />
      </div>
    </div>
  </main>
);

/** 로그인을 확인하는 동안의 화면. 주소에 맞는 화면을 실제 부품으로 그려, 확인이 끝나도 자리가 바뀌지 않는다. */
export const DesktopBoot = () => (
  <>
    <LoadingNote label={BOOT_LABEL} />
    <div className="d-shell" inert>
      <header className="topbar">
        <span className="brand">코웍스</span>
        <MainNav />
        <div className="spacer" />
        <div className="user">
          <span className="avatar sk" />
          <Bone w={150} />
          <span className="icon-btn" />
        </div>
      </header>
      <Routes>
        <Route index element={<HomeBoot />} />
        <Route path="day/:date" element={<HomeBoot />} />
        <Route path="my/*" element={<MyBoot />} />
        <Route path="*" element={null} />
      </Routes>
    </div>
  </>
);
