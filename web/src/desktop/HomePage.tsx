import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useSession } from "../auth/session";
import { type Booking, dayContext } from "../domain/day";
import {
  type Block,
  blockMessage,
  growBlock,
  rangeFromHash,
  type Selection,
  blockOf,
  stepEnd,
  tapSlot,
} from "../domain/selection";
import {
  addDays,
  addMonths,
  HORIZON_MESSAGE,
  isDateKey,
  monthStart,
  toDate,
  weekStart,
} from "../domain/time";
import { useMyBookings, useVisibleBookings } from "../hooks/useBookings";
import { useClock } from "../hooks/env";
import { dataOr } from "../hooks/useWatch";
import { Icon } from "../ui/Icon";
import { HeatLegend, MonthCalendar } from "../ui/MonthCalendar";
import { useToast } from "../ui/overlays";
import { LoadError } from "../ui/Skeleton";
import { BookingForm } from "./BookingForm";
import {
  BookingInfoPanel,
  type Done,
  DonePanel,
  GuestIdlePanel,
  GuestInfoPanel,
  IdlePanel,
  LoginToBookPanel,
} from "./SidePanel";
import { useCellDrag } from "./useCellDrag";
import { WeekGrid } from "./WeekGrid";

type Panel =
  | { readonly kind: "idle" }
  | { readonly kind: "info"; readonly id: string }
  | { readonly kind: "done"; readonly done: Done };

const weekTitle = (ws: string): string => {
  const a = toDate(ws);
  const b = toDate(addDays(ws, 6));
  return a.getMonth() === b.getMonth()
    ? `${a.getMonth() + 1}월 ${a.getDate()}일 – ${b.getDate()}일`
    : `${a.getMonth() + 1}월 ${a.getDate()}일 – ${b.getMonth() + 1}월 ${b.getDate()}일`;
};

/**
 * 로그인하기 전이나 카카오톡에서 고른 시간은 /day/날짜#시작-끝 주소로 넘어온다. 그 날짜를 열고 시간을 한 번 골라 둔다.
 * 로그인하지 않은 사람에게는 찬 시간만 보여 주고, 예약할 때 로그인하게 한다.
 */
export const DesktopHome = () => {
  const { session } = useSession();
  const me = session.kind === "signedIn" ? session.me : null;
  const uid = me?.uid ?? null;
  const navigate = useNavigate();
  const { date: linked = "" } = useParams();
  const linkedRange = rangeFromHash(useLocation().hash);
  const clock = useClock();
  const toast = useToast();
  const [focus, setFocus] = useState(isDateKey(linked) ? linked : clock.today);
  const [month, setMonth] = useState(monthStart(focus));
  const [linkUsed, setLinkUsed] = useState(false);
  const [sel, setSel] = useState<Selection | null>(null);
  const [block, setBlock] = useState<Block | null>(null);
  const [panel, setPanel] = useState<Panel>({ kind: "idle" });
  const visible = useVisibleBookings(month, focus, me !== null);
  const bookings = dataOr(visible, []);
  const mine = useMyBookings(uid);

  const ws = weekStart(focus);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const ctxFor = (date: string) => dayContext(bookings, date, uid, clock);
  if (visible.kind === "ready" && isDateKey(linked) && linkedRange && !linkUsed) {
    setLinkUsed(true);
    if (blockOf(ctxFor(linked), linkedRange.start, linkedRange.end) === null)
      setSel({ date: linked, ...linkedRange });
  }

  const choose = (date: string, x: number) => {
    const step = tapSlot(ctxFor(date), sel, date, x);
    setSel(step.selection);
    setBlock(step.block);
    setPanel({ kind: "idle" });
  };
  const drag = useCellDrag(choose, (date, start, end) => {
    const why = blockOf(ctxFor(date), start, end);
    setBlock(why);
    if (!why) setSel({ date, start, end });
    setPanel({ kind: "idle" });
  });

  const goWeek = (date: string) => {
    setFocus(date);
    setMonth(monthStart(date));
  };
  const openInfo = (b: Booking) => {
    setSel(null);
    setPanel({ kind: "info", id: b.id });
  };

  const info = panel.kind === "info" ? bookings.find((b) => b.id === panel.id) : undefined;
  const onStep = (d: 1 | -1) => {
    if (!sel) return;
    const step = stepEnd(ctxFor(sel.date), sel, d);
    setSel(step.selection);
    setBlock(step.block);
  };
  const onClear = () => {
    setSel(null);
    setBlock(null);
  };
  const memberPanel = (email: string) =>
    sel ? (
      <BookingForm
        sel={sel}
        block={block}
        usedToday={ctxFor(sel.date).myUsedSlots}
        growBlock={growBlock(ctxFor(sel.date), sel)}
        onStep={onStep}
        onClear={onClear}
        onBooked={(id, purpose) => {
          setPanel({ kind: "done", done: { id, purpose, ...sel } });
          setSel(null);
          setBlock(null);
        }}
        onFail={toast}
      />
    ) : panel.kind === "done" ? (
      <DonePanel done={panel.done} email={email} onClose={() => setPanel({ kind: "idle" })} />
    ) : info ? (
      <BookingInfoPanel
        b={info}
        mine={info.uid === uid}
        onClose={() => setPanel({ kind: "idle" })}
      />
    ) : (
      <IdlePanel mine={mine} clock={clock} />
    );

  const grow = sel ? growBlock(ctxFor(sel.date), sel) : null;
  const note = block ?? grow;
  const guestPanel = () =>
    sel ? (
      <LoginToBookPanel
        sel={sel}
        note={note && blockMessage(note)}
        canGrow={grow === null}
        onStep={onStep}
        onClear={() => {
          onClear();
          void navigate("/", { replace: true });
        }}
      />
    ) : info ? (
      <GuestInfoPanel b={info} onClose={() => setPanel({ kind: "idle" })} />
    ) : (
      <GuestIdlePanel />
    );

  return (
    <div className="d-home">
      <aside className="d-side">
        <section>
          <MonthCalendar
            month={month}
            today={clock.today}
            bookings={me && bookings}
            loading={me !== null && visible.kind !== "ready"}
            weekOf={focus}
            onMonth={(d) => setMonth(addMonths(month, d))}
            onPick={(date) => {
              setFocus(date);
              setPanel({ kind: "idle" });
            }}
          />
          {me && (
            <div style={{ marginTop: 10 }}>
              <HeatLegend />
            </div>
          )}
        </section>
        <section>
          <div className="side-title">이용 규칙</div>
          <ul className="rules">
            <li>30분 단위로, 1회·1인 하루 최대 6시간까지 예약할 수 있어요.</li>
            <li>지난 시간은 예약할 수 없어요.</li>
            <li>{HORIZON_MESSAGE}.</li>
            <li>다른 사람 이름은 일부를 가려서 보여 줘요.</li>
          </ul>
        </section>
      </aside>
      <section className="d-main" aria-label="주간 시간표">
        <div className="week-head">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => goWeek(clock.today)}
          >
            오늘
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => goWeek(addDays(focus, -7))}
            aria-label="이전 주"
          >
            <Icon name="chevL" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => goWeek(addDays(focus, 7))}
            aria-label="다음 주"
          >
            <Icon name="chevR" />
          </button>
          <h1>{weekTitle(ws)}</h1>
          <div className="legend">
            <i style={{ background: "var(--h0)" }} />빈 시간
            <span className="gap" />
            <i style={{ background: "var(--h2)" }} />
            예약됨
            <span className="gap" />
            {me && (
              <>
                <i style={{ background: "var(--accent-wash-2)" }} />내 예약
                <span className="gap" />
              </>
            )}
            <i style={{ background: "var(--primary)" }} />
            선택
          </div>
        </div>
        {visible.kind === "error" && (
          <LoadError message="예약 현황을 불러오지 못했어요." retry={visible.retry} />
        )}
        <WeekGrid
          days={days}
          bookings={bookings}
          uid={uid}
          clock={clock}
          sel={sel}
          activeId={info?.id ?? null}
          drag={drag}
          onCellKey={choose}
          onBooking={openInfo}
          placeholder={visible.kind === "ready" ? undefined : visible.kind}
        />
      </section>
      <aside className="d-panel" aria-live="polite">
        {me ? memberPanel(me.email) : guestPanel()}
      </aside>
    </div>
  );
};
