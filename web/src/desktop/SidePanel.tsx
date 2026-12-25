import { Link } from "react-router";
import { type Booking, byTime, isPastBooking } from "../domain/day";
import { type Clock, dateLabel, durationLabel, rangeLabel } from "../domain/time";
import type { Loadable } from "../hooks/useWatch";
import { emailEnabled } from "../lib/notify";
import { Icon } from "../ui/Icon";
import { BookingRow, NextBooking, Summary } from "../ui/parts";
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
