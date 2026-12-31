import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { useSession } from "../auth/session";
import {
  type Booking,
  bookedSlots,
  dayContext,
  freeSlotsLeft,
  heatLevel,
  onDate,
} from "../domain/day";
import { dayTone, holidayName } from "../domain/holidays";
import {
  blockMessage,
  blockOf,
  growBlock,
  rangeFromHash,
  selectionPath,
  type Selection,
  stepEnd,
  tapSlot,
} from "../domain/selection";
import {
  addDays,
  DOW,
  dateLabel,
  durationLabel,
  HORIZON_MESSAGE,
  isBeyondHorizon,
  isDateKey,
  rangeLabel,
  toDate,
  weekStart,
} from "../domain/time";
import { inKakaoTalk, outsideKakaoTalk, useClock } from "../hooks/env";
import { useWeekBookings } from "../hooks/useBookings";
import { dataOr } from "../hooks/useWatch";
import { Icon } from "../ui/Icon";
import { LoginPanel } from "../ui/LoginPanel";
import { Sheet, useToast } from "../ui/overlays";
import { Stepper, Summary } from "../ui/parts";
import { Bone, LoadError } from "../ui/Skeleton";
import { BookSheet } from "./BookSheet";
import { MobileShell, SubTop } from "./chrome";
import { DayTimeline } from "./DayTimeline";

/** 미리 골라 둘 시간. end가 null이면 start를 한 번 누른 것처럼 잡는다. */
type Preset = { readonly start: number; readonly end: number | null };

/** 홈의 빈 시간 칩은 state로, 로그인하거나 카카오톡에서 넘어온 주소는 hash로 고른 시간을 넘긴다. */
const readPreset = (state: unknown, hash: string): Preset | null => {
  const range = rangeFromHash(hash);
  if (range) return range;
  return typeof state === "object" &&
    state !== null &&
    "start" in state &&
    typeof state.start === "number"
    ? { start: state.start, end: null }
    : null;
};

export const MobileDay = () => {
  const { date = "" } = useParams();
  const { state, hash } = useLocation();
  const preset = readPreset(state, hash);
  return isDateKey(date) ? (
    <DayView key={date} date={date} preset={preset} />
  ) : (
    <Navigate to="/" replace />
  );
};

/**
 * preset은 예약 현황을 받은 뒤 한 번 골라 둔다.
 * 로그인하지 않은 사람에게는 찬 시간만 보여 주고, 예약할 때 로그인하게 한다.
 * 카카오톡 안에서는 로그인할 수 없으므로 기본 브라우저로 넘긴다.
 */
const DayView = ({ date, preset }: { readonly date: string; readonly preset: Preset | null }) => {
  const { session } = useSession();
  const uid = session.kind === "signedIn" ? session.me.uid : null;
  const guest = uid === null;
  const kakaoGuest = guest && inKakaoTalk();
  const clock = useClock();
  const toast = useToast();
  const navigate = useNavigate();
  const ws = weekStart(date);
  const week = useWeekBookings(date, !guest);
  const bookings = dataOr(week, []);
  const ready = week.kind === "ready";
  const [sel, setSel] = useState<Selection | null>(null);
  const [sheet, setSheet] = useState<
    | { readonly kind: "book" }
    | { readonly kind: "login" }
    | { readonly kind: "info"; readonly b: Booking }
    | null
  >(null);
  const ctx = dayContext(bookings, date, uid, clock);
  const [presetUsed, setPresetUsed] = useState(false);
  const [presetMissed, setPresetMissed] = useState(false);
  if (ready && preset !== null && !presetUsed) {
    setPresetUsed(true);
    const { start, end } = preset;
    const free = end === null || blockOf(ctx, start, end) === null;
    const picked = end === null ? tapSlot(ctx, null, date, start).selection : { date, start, end };
    setSel(free ? picked : null);
    setPresetMissed(!free || picked === null);
  }

  const apply = (step: ReturnType<typeof tapSlot>) => {
    setSel(step.selection);
    setPresetMissed(false);
    if (step.block) toast(blockMessage(step.block));
  };
  const openBooking = (b: Booking) => {
    if (b.uid === uid) void navigate(`/my/${b.id}`);
    else setSheet({ kind: "info", b });
  };

  const n = sel ? sel.end - sel.start : 0;
  const grow = sel ? growBlock(ctx, sel) : null;
  const bar = sel ? (
    <div className="selbar">
      <div className="top">
        <div className="info">
          <b>{rangeLabel(sel.start, sel.end)}</b>
          <span>{durationLabel(n)} · 30분씩 조절</span>
        </div>
        <Stepper slots={n} canGrow={grow === null} onStep={(d) => apply(stepEnd(ctx, sel, d))} />
      </div>
      {grow && <p className="selbar-note">{blockMessage(grow)}</p>}
      {kakaoGuest && (
        <p className="selbar-note">
          예약은 Safari나 Chrome에서 이어져요. 안 열리면 카카오톡 메뉴에서 '다른 브라우저로 열기'를
          눌러 주세요.
        </p>
      )}
      <div className="bottom">
        <button type="button" className="btn btn-ghost btn-lg" onClick={() => setSel(null)}>
          해제
        </button>
        {kakaoGuest ? (
          <a className="btn btn-primary btn-lg grow" href={outsideKakaoTalk(selectionPath(sel))}>
            브라우저에서 예약하기
          </a>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-lg grow"
            onClick={() => {
              if (!guest) return setSheet({ kind: "book" });
              // 여기서 다른 브라우저로 열거나 로그인해도 고른 시간이 이어지게 주소에 남긴다.
              void navigate(selectionPath(sel), { replace: true });
              setSheet({ kind: "login" });
            }}
          >
            {durationLabel(n)} 예약하기
          </button>
        )}
      </div>
    </div>
  ) : (
    kakaoGuest && (
      <div className="selbar">
        <div className="top">
          <div className="info">
            <b>예약 현황을 보고 있어요</b>
            <span>시간을 고르면 이어서 예약할 수 있어요</span>
          </div>
          <a className="btn btn-secondary" href={outsideKakaoTalk("/")}>
            로그인
          </a>
        </div>
      </div>
    )
  );

  return (
    <MobileShell withBar={sel !== null || kakaoGuest} bar={bar}>
      <SubTop
        title={dateLabel(date)}
        back={kakaoGuest ? undefined : "/"}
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
            className={`${dayTone(d)} ${d === clock.today ? "today" : ""} ${d < clock.today || isBeyondHorizon(clock.today, d) ? "past" : ""}`}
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
          {ctx.tooFar
            ? HORIZON_MESSAGE
            : presetMissed
              ? "고른 시간은 지금 예약할 수 없어요. 다시 골라 주세요"
              : sel
                ? "다른 칸을 누르면 끝 시간이 바뀌어요"
                : "시작할 칸을 누르면 1시간이 잡혀요"}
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
        uid={uid}
        clock={clock}
        sel={sel}
        onTap={(x) => apply(tapSlot(ctx, sel, date, x))}
        onBooking={openBooking}
        focus={preset?.start}
        placeholder={ready ? undefined : week.kind}
      />
      {sheet?.kind === "book" && sel && (
        <BookSheet
          sel={sel}
          onClose={() => setSheet(null)}
          onBooked={(id, purpose) => void navigate("/done", { state: { id, purpose, ...sel } })}
        />
      )}
      {sheet?.kind === "login" && sel && (
        <Sheet title="로그인하고 예약해 주세요" onClose={() => setSheet(null)}>
          <Summary
            rows={[
              ["cal", dateLabel(sel.date)],
              ["clock", rangeLabel(sel.start, sel.end), durationLabel(n)],
            ]}
          />
          <LoginPanel />
        </Sheet>
      )}
      {sheet?.kind === "info" && (
        <Sheet
          title={guest ? "예약된 시간" : `${sheet.b.maskedName}님의 예약`}
          onClose={() => setSheet(null)}
        >
          <p className="p-sub">
            {guest
              ? "예약한 사람과 목적은 로그인하면 볼 수 있어요."
              : "다른 사람의 예약이라 수정할 수 없어요."}
          </p>
          <Summary
            rows={[
              ["cal", dateLabel(sheet.b.date)],
              ["clock", rangeLabel(sheet.b.start, sheet.b.end)],
              ...(guest ? [] : [["text", sheet.b.purpose] as const]),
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
