import { useEffect, useState } from "react";
import { useSignedIn } from "../auth/session";
import { readSavedStudentId } from "../data/bookings";
import type { Selection } from "../domain/selection";
import { dateLabel, durationLabel, rangeLabel } from "../domain/time";
import { useSubmitBooking } from "../hooks/useSubmitBooking";
import { Sheet, useToast } from "../ui/overlays";
import { Summary } from "../ui/parts";

type Props = {
  readonly sel: Selection;
  readonly onClose: () => void;
  readonly onBooked: (id: string, purpose: string) => void;
};

export const BookSheet = ({ sel, onClose, onBooked }: Props) => {
  const { me } = useSignedIn();
  const submit = useSubmitBooking();
  const toast = useToast();
  const [studentId, setStudentId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void readSavedStudentId(me.uid).then((saved) => {
      if (saved) setStudentId((cur) => cur || saved);
    });
  }, [me.uid]);

  const book = async () => {
    setBusy(true);
    const result = await submit({ ...sel, purpose, studentId: studentId.trim() });
    setBusy(false);
    if (result.ok) onBooked(result.id, purpose.trim());
    else toast(result.message);
  };

  return (
    <Sheet title="이 시간으로 예약할까요?" onClose={onClose}>
      <Summary
        rows={[
          ["cal", dateLabel(sel.date)],
          ["clock", rangeLabel(sel.start, sel.end), durationLabel(sel.end - sel.start)],
          ["user", me.name, me.email],
        ]}
      />
      <div className="field">
        <label className="label" htmlFor="msid">
          학번
        </label>
        <input
          id="msid"
          className="input"
          inputMode="numeric"
          maxLength={10}
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="mpurpose">
          사용 목적
        </label>
        <textarea
          id="mpurpose"
          className="textarea"
          maxLength={100}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="예: 알고리즘 스터디"
        />
      </div>
      <button
        type="button"
        className="btn btn-primary btn-lg btn-block"
        disabled={busy}
        onClick={() => void book()}
      >
        {busy ? "예약하는 중…" : "예약하기"}
      </button>
    </Sheet>
  );
};
