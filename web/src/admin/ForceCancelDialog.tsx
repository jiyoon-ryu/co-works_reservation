import { FirebaseError } from "firebase/app";
import { useState } from "react";
import { useSignedIn } from "../auth/session";
import { forceCancel } from "../data/bookings";
import type { Booking, BookingDetails } from "../data/schemas";
import { dateLabel, rangeLabel } from "../domain/time";
import { firebaseMessage } from "../hooks/useSubmitBooking";
import { notifyCancelled, syncCalendar } from "../lib/notify";
import { Dialog, useToast } from "../ui/overlays";

type Props = {
  readonly booking: Booking;
  readonly details: BookingDetails | null;
  readonly onClose: () => void;
};

export const ForceCancelDialog = ({ booking, details, onClose }: Props) => {
  const { me } = useSignedIn();
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const who = details?.name ?? booking.maskedName;

  const run = async () => {
    setBusy(true);
    try {
      await forceCancel({ booking, details, reason: reason.trim(), by: me.email });
      syncCalendar(booking.date);
      if (details) {
        notifyCancelled(
          { to: details.email, name: details.name, studentId: details.studentId },
          booking,
          rangeLabel(booking.start, booking.end),
          { reason: reason.trim(), by: "관리자" },
        );
      }
      toast("강제 취소하고 예약자에게 알렸어요");
      onClose();
    } catch (e) {
      setBusy(false);
      if (e instanceof FirebaseError) toast(firebaseMessage(e));
      else throw e;
    }
  };

  return (
    <Dialog
      title="강제 취소"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            돌아가기
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy || reason.trim() === ""}
            onClick={() => void run()}
          >
            강제 취소
          </button>
        </>
      }
    >
      <p>
        {dateLabel(booking.date)} {rangeLabel(booking.start, booking.end)}, {who}님의 예약을
        취소해요. 예약자에게 사유가 담긴 메일이 가요.
      </p>
      <div className="field">
        <label className="label" htmlFor="reason">
          취소 사유
        </label>
        <textarea
          id="reason"
          className="textarea"
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="취소 사유 (예: 학생회 행사)"
        />
      </div>
    </Dialog>
  );
};
