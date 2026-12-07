import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { useSignedIn } from "../auth/session";
import {
  type Booking,
  bookedSlots,
  dayContext,
  freeSlotsLeft,
  heatLevel,
  onDate,
} from "../domain/day";
import { dayTone, holidayName } from "../domain/holidays";
import { blockMessage, growBlock, type Selection, stepEnd, tapSlot } from "../domain/selection";
import {
  addDays,
  DOW,
  dateLabel,
  durationLabel,
  rangeLabel,
  toDate,
  weekStart,
} from "../domain/time";
import { useClock } from "../hooks/env";
import { useBookingsBetween } from "../hooks/useBookings";
import { dataOr } from "../hooks/useWatch";
import { Icon } from "../ui/Icon";
import { Sheet, useToast } from "../ui/overlays";
import { Stepper, Summary } from "../ui/parts";
import { Bone, LoadError } from "../ui/Skeleton";
import { BookSheet } from "./BookSheet";
import { MobileShell, SubTop } from "./chrome";
import { DayTimeline } from "./DayTimeline";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const MobileDay = () => {
  const { date = "" } = useParams();
  const state: unknown = useLocation().state;
  const preset =
    typeof state === "object" &&
    state !== null &&
    "start" in state &&
    typeof state.start === "number"
      ? state.start
      : null;
  return DATE.test(date) ? (
    <DayView key={date} date={date} preset={preset} />
  ) : (
    <Navigate to="/" replace />
  );
};

/** preset은 홈의 빈 시간 칩에서 넘어온 시작 칸이다. 예약 현황을 받은 뒤 한 번 골라 둔다. */
const DayView = ({ date, preset }: { readonly date: string; readonly preset: number | null }) => {
  const { me } = useSignedIn();
  const clock = useClock();
  const toast = useToast();
  const navigate = useNavigate();
  const ws = weekStart(date);
  const week = useBookingsBetween(ws, addDays(ws, 6));
  const bookings = dataOr(week, []);
  const ready = week.kind === "ready";
  const [sel, setSel] = useState<Selection | null>(null);
  const [sheet, setSheet] = useState<
    { readonly kind: "book" } | { readonly kind: "info"; readonly b: Booking } | null
  >(null);
  const ctx = dayContext(bookings, date, me.uid, clock);
  const [presetUsed, setPresetUsed] = useState(false);
  if (ready && preset !== null && !presetUsed) {
    setPresetUsed(true);
    setSel(tapSlot(ctx, null, date, preset).selection);
  }

  const apply = (step: ReturnType<typeof tapSlot>) => {
    setSel(step.selection);
    if (step.block) toast(blockMessage(step.block));
  };
  const openBooking = (b: Booking) => {
    if (b.uid === me.uid) void navigate(`/my/${b.id}`);
    else setSheet({ kind: "info", b });
  };

  const n = sel ? sel.end - sel.start : 0;
  const grow = sel ? growBlock(ctx, sel) : null;
  const bar = sel && (
    <div className="selbar">
      <div className="top">
        <div className="info">
          <b>{rangeLabel(sel.start, sel.end)}</b>
          <span>{durationLabel(n)} · 30분씩 조절</span>
        </div>
        <Stepper slots={n} canGrow={grow === null} onStep={(d) => apply(stepEnd(ctx, sel, d))} />
      </div>
      {grow && <p className="selbar-note">{blockMessage(grow)}</p>}
      <div className="bottom">
        <button type="button" className="btn btn-ghost btn-lg" onClick={() => setSel(null)}>
          해제
        </button>
        <button
          type="button"
          className="btn btn-primary btn-lg grow"
          onClick={() => setSheet({ kind: "book" })}
        >
          {durationLabel(n)} 예약하기
        </button>
      </div>
    </div>
  );

  return (
    <MobileShell withBar={sel !== null} bar={bar}>
      <SubTop
        title={dateLabel(date)}
        back="/"
        backLabel="홈"
        right={
          <div className="ggroup">
            <Link to={`/day/${addDays(date, -1)}`} aria-label="전날">
              <Icon name="chevL" />
            </Link>
            <Link to={`/day/${addDays(date, 1)}`} aria-label="다음 날">
              <Icon name="chevR" />
            </Link>
          </div>
        }
      />
      <div className="wstrip">
        {Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map((d) => (
          <Link
            key={d}
            to={`/day/${d}`}
            className={`${dayTone(d)} ${d === clock.today ? "today" : ""} ${d < clock.today ? "past" : ""}`}
            aria-current={d === date ? "date" : undefined}
            aria-label={`${dateLabel(d)}${holidayName(d) ? ` ${holidayName(d)}` : ""}`}
          >
            {DOW[toDate(d).getDay()]}
            <b>{toDate(d).getDate()}</b>
            {ready ? (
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
      <div className="daymeta">
        <span>
          {sel ? "다른 칸을 누르면 끝 시간이 바뀌어요" : "시작할 칸을 누르면 1시간이 잡혀요"}
        </span>
        {ready ? (
          <span>남은 {durationLabel(freeSlotsLeft(bookings, date, clock))}</span>
        ) : (
          <Bone w={72} h={12} />
        )}
      </div>
      {week.kind === "error" && (
        <LoadError message="예약 현황을 불러오지 못했어요." retry={week.retry} />
      )}
      <DayTimeline
        date={date}
        day={onDate(bookings, date)}
        uid={me.uid}
        clock={clock}
        sel={sel}
        onTap={(x) => apply(tapSlot(ctx, sel, date, x))}
        onBooking={openBooking}
        focus={preset ?? undefined}
        placeholder={ready ? undefined : week.kind}
      />
      {sheet?.kind === "book" && sel && (
        <BookSheet
          sel={sel}
          onClose={() => setSheet(null)}
          onBooked={(id, purpose) => void navigate("/done", { state: { id, purpose, ...sel } })}
        />
      )}
      {sheet?.kind === "info" && (
        <Sheet title={`${sheet.b.maskedName}님의 예약`} onClose={() => setSheet(null)}>
          <p className="p-sub">다른 사람의 예약이라 수정할 수 없어요.</p>
          <Summary
            rows={[
              ["cal", dateLabel(sheet.b.date)],
              ["clock", rangeLabel(sheet.b.start, sheet.b.end)],
              ["text", sheet.b.purpose],
            ]}
          />
          <button
            type="button"
            className="btn btn-secondary btn-lg btn-block"
            onClick={() => setSheet(null)}
          >
            닫기
          </button>
        </Sheet>
      )}
    </MobileShell>
  );
};
