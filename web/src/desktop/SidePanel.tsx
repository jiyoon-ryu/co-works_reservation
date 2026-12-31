import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { type Booking, byTime, isPastBooking } from "../domain/day";
import { type Selection, selectionPath } from "../domain/selection";
import { type Clock, dateLabel, durationLabel, rangeLabel } from "../domain/time";
import type { Loadable } from "../hooks/useWatch";
import { emailEnabled } from "../lib/notify";
import { Icon } from "../ui/Icon";
import { LoginPanel } from "../ui/LoginPanel";
import { BookingRow, NextBooking, Stepper, Summary } from "../ui/parts";
import { LoadError, RowsSkeleton } from "../ui/Skeleton";

export type Done = {
  readonly id: string;
  readonly date: string;
  readonly start: number;
  readonly end: number;
  readonly purpose: string;
};

export const DonePanel = ({
  done,
  email,
  onClose,
}: {
  readonly done: Done;
  readonly email: string;
  readonly onClose: () => void;
}) => (
  <div className="stack">
    <div className="done-mark">
      <Icon name="check" />
    </div>
    <div>
      <h2 className="p-title">예약했어요</h2>
      <p className="p-sub">
        {emailEnabled ? `확인 메일을 ${email}로 보냈어요.` : "예약이 저장됐어요."}
      </p>
    </div>
    <Summary
      rows={[
        ["cal", dateLabel(done.date)],
        ["clock", rangeLabel(done.start, done.end), durationLabel(done.end - done.start)],
        ["text", done.purpose],
      ]}
    />
    <div className="actions">
      <Link className="btn btn-primary btn-block" to={`/my/${done.id}`}>
        내 예약에서 보기
      </Link>
      <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
        계속 예약하기
      </button>
    </div>
  </div>
);

/**
 * 로그인하지 않은 사람이 시간을 골랐을 때. 고른 시간을 주소에 남겨, 로그인하거나 다른 브라우저로 열어도
 * 같은 시간이 잡힌 예약 양식이 열린다.
 */
export const LoginToBookPanel = ({
  sel,
  note,
  canGrow,
  onStep,
  onClear,
}: {
  readonly sel: Selection;
  readonly note: string | null;
  readonly canGrow: boolean;
  readonly onStep: (delta: 1 | -1) => void;
  readonly onClear: () => void;
}) => {
  const navigate = useNavigate();
  const path = selectionPath(sel);
  useEffect(() => void navigate(path, { replace: true }), [navigate, path]);
  return (
    <div className="stack">
      <div>
        <h2 className="p-title">
          {dateLabel(sel.date)}
          <br />
          {rangeLabel(sel.start, sel.end)}
        </h2>
        <p className="p-sub">로그인하면 이 시간으로 예약할 수 있어요.</p>
      </div>
      <div className="field">
        <span className="label">이용 시간</span>
        <Stepper slots={sel.end - sel.start} canGrow={canGrow} onStep={onStep} />
        {note && (
          <p className="hint" role="status">
            {note}
          </p>
        )}
      </div>
      <LoginPanel />
      <button type="button" className="btn btn-ghost btn-block" onClick={onClear}>
        선택 해제
      </button>
    </div>
  );
};

export const GuestInfoPanel = ({
  b,
  onClose,
}: {
  readonly b: Booking;
  readonly onClose: () => void;
}) => (
  <div className="stack">
    <div>
      <h2 className="p-title">예약된 시간</h2>
      <p className="p-sub">예약한 사람과 목적은 로그인하면 볼 수 있어요.</p>
    </div>
    <Summary
      rows={[
        ["cal", dateLabel(b.date)],
        ["clock", rangeLabel(b.start, b.end), durationLabel(b.end - b.start)],
      ]}
    />
    <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
      닫기
    </button>
  </div>
);

export const GuestIdlePanel = () => (
  <div>
    <h2 className="p-title">언제 예약할까요?</h2>
    <p className="p-sub">빈 칸을 누르거나 드래그해 주세요. 예약할 때 로그인하면 돼요.</p>
  </div>
);

export const BookingInfoPanel = ({
  b,
  mine,
  onClose,
}: {
  readonly b: Booking;
  readonly mine: boolean;
  readonly onClose: () => void;
}) => (
  <div className="stack">
    <div>
      <h2 className="p-title">{mine ? "내 예약" : `${b.maskedName}님의 예약`}</h2>
      <p className="p-sub">{mine ? b.purpose : "다른 사람의 예약이라 수정할 수 없어요."}</p>
    </div>
    <Summary
      rows={[
        ["cal", dateLabel(b.date)],
        ["clock", rangeLabel(b.start, b.end), durationLabel(b.end - b.start)],
        ...(mine ? [] : [["text", b.purpose] as const]),
      ]}
    />
    <div className="actions">
      {mine && (
        <Link className="btn btn-secondary btn-block" to={`/my/${b.id}`}>
          30분 단위로 취소하기
        </Link>
      )}
      <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
        닫기
      </button>
    </div>
  </div>
);

export const IdlePanel = ({
  mine,
  clock,
}: {
  readonly mine: Loadable<readonly Booking[]>;
  readonly clock: Clock;
}) => {
  const [next, ...more] =
    mine.kind === "ready"
      ? mine.data
          .filter((b) => !isPastBooking(clock, b))
          .toSorted(byTime)
          .slice(0, 3)
      : [];
  return (
    <>
      <div>
        <h2 className="p-title">언제 예약할까요?</h2>
        <p className="p-sub">빈 칸을 누르거나 드래그해 주세요.</p>
      </div>
      <div>
        <div className="section-title">내 예약</div>
        {mine.kind === "loading" ? (
          <RowsSkeleton rows={2} label="내 예약을 불러오는 중이에요" />
        ) : mine.kind === "error" ? (
          <LoadError message="내 예약을 불러오지 못했어요." retry={mine.retry} />
        ) : next ? (
          <>
            <NextBooking className="next-card" b={next} clock={clock} />
            {more.length > 0 && (
              <div className="list">
                {more.map((b) => (
                  <BookingRow key={b.id} b={b} to={`/my/${b.id}`} clock={clock} />
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="hint">아직 예약이 없어요.</p>
        )}
      </div>
    </>
  );
};
