import { FirebaseError } from "firebase/app";
import { useState } from "react";
import { correctStudentId } from "../data/bookings";
import type { BookingDetails } from "../data/schemas";
import { firebaseMessage, STUDENT_ID } from "../hooks/useSubmitBooking";
import { Dialog, useToast } from "../ui/overlays";

type Props = { readonly details: BookingDetails; readonly onClose: () => void };

export const StudentIdDialog = ({ details, onClose }: Props) => {
  const toast = useToast();
  const [value, setValue] = useState(details.studentId);
  const [busy, setBusy] = useState(false);
  const next = value.trim();

  const save = async () => {
    setBusy(true);
    try {
      await correctStudentId(details.id, next);
      toast(`${details.name}님의 학번을 고쳤어요`);
      onClose();
    } catch (e) {
      setBusy(false);
      if (e instanceof FirebaseError) toast(firebaseMessage(e));
      else throw e;
    }
  };

  return (
    <Dialog
      title="학번 수정"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            돌아가기
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !STUDENT_ID.test(next) || next === details.studentId}
            onClick={() => void save()}
          >
            저장
          </button>
        </>
      }
    >
      <p>
        {details.name}({details.email})님의 이 예약 기록만 바뀌어요. 다음 예약 때 자동으로 채워지는
        학번은 학생이 '내 예약'에서 직접 고쳐야 해요.
      </p>
      <div className="field">
        <label className="label" htmlFor="sid-fix">
          학번 (10자리)
        </label>
        <input
          id="sid-fix"
          className="input"
          inputMode="numeric"
          maxLength={10}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
    </Dialog>
  );
};
