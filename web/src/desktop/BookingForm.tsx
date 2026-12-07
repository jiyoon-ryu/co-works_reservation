import { useEffect, useState } from "react";
import { useSignedIn } from "../auth/session";
import { readSavedStudentId } from "../data/bookings";
import { type Block, blockMessage, type Selection } from "../domain/selection";
import { dateLabel, durationLabel, MAX_SLOTS, rangeLabel } from "../domain/time";
import { type SubmitResult, useSubmitBooking } from "../hooks/useSubmitBooking";
import { Stepper } from "../ui/parts";

type Props = {
  readonly sel: Selection;
  readonly block: Block | null;
  readonly usedToday: number;
  readonly growBlock: Block | null;
  readonly onStep: (delta: 1 | -1) => void;
  readonly onClear: () => void;
  readonly onBooked: (id: string, purpose: string) => void;
  readonly onFail: (message: string) => void;
};

export const BookingForm = ({
  sel,
  block,
  usedToday,
  growBlock,
  onStep,
  onClear,
  onBooked,
  onFail,
}: Props) => {
  const { me } = useSignedIn();
  const submit = useSubmitBooking();
  const [studentId, setStudentId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [busy, setBusy] = useState(false);
  const n = sel.end - sel.start;

  useEffect(() => {
    void readSavedStudentId(me.uid).then((saved) => {
      if (saved) setStudentId((cur) => cur || saved);
    });
  }, [me.uid]);

  const book = async () => {
    setBusy(true);
    const result: SubmitResult = await submit({ ...sel, purpose, studentId: studentId.trim() });
    setBusy(false);
    if (result.ok) onBooked(result.id, purpose.trim());
    else onFail(result.message);
  };

  return (
    <div className="stack">
      <div>
        <h2 className="p-title">새 예약</h2>
        <p className="p-sub">{dateLabel(sel.date)}</p>
      </div>
      <div className="field">
        <span className="label">이용 시간</span>
        <div className="dur-row">
          <Stepper slots={n} canGrow={growBlock === null} onStep={onStep} />
          <span className="range">{rangeLabel(sel.start, sel.end)}</span>
        </div>
        {block ? (
          <p className="hint-danger" role="status">
            {blockMessage(block)}
          </p>
        ) : growBlock ? (
          <p className="hint">{blockMessage(growBlock)}</p>
        ) : (
          <p className="hint">
            그리드에서 끝나는 칸을 누르거나 드래그해도 바뀌어요. 이날 남은 한도{" "}
            {durationLabel(Math.max(0, MAX_SLOTS - usedToday))}.
          </p>
        )}
      </div>
      <div className="field">
        <span className="label">예약자</span>
        <input className="input" readOnly value={`${me.name} · ${me.email}`} aria-label="예약자" />
      </div>
      <div className="field">
        <label className="label" htmlFor="sid">
          학번
        </label>
        <input
          id="sid"
          className="input"
          inputMode="numeric"
          maxLength={10}
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
          placeholder="10자리"
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="purpose">
          사용 목적
        </label>
        <textarea
          id="purpose"
          className="textarea"
          maxLength={100}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="예: 알고리즘 스터디"
        />
      </div>
      <div className="actions">
        <button
          type="button"
          className="btn btn-primary btn-lg btn-block"
          disabled={busy}
          onClick={() => void book()}
        >
          {busy ? "예약하는 중…" : `${durationLabel(n)} 예약하기`}
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={onClear}>
          선택 해제
        </button>
      </div>
    </div>
  );
};
