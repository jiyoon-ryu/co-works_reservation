import { FirebaseError } from "firebase/app";
import { useState } from "react";
import { useSignedIn } from "../auth/session";
import { cancelSlots, MissingDetailsError, watchDetails } from "../data/bookings";
import type { BookingDetails } from "../data/schemas";
import { planCancel } from "../domain/cancelPlan";
import { type Booking, isPastBooking } from "../domain/day";
import {
  type Clock,
  dateLabel,
  durationLabel,
  groupedRanges,
  isPastSlot,
  rangeLabel,
} from "../domain/time";
import { firebaseMessage } from "../hooks/useSubmitBooking";
import { dataOr, useWatch } from "../hooks/useWatch";
import { notifyCancelledByMe, syncCalendar } from "../lib/notify";
import { Icon } from "./Icon";
import { Dialog, useToast } from "./overlays";
import { Summary } from "./parts";

type Props = { readonly booking: Booking; readonly clock: Clock };

export const MyBookingDetail = ({ booking, clock }: Props) => {
  const { me } = useSignedIn();
  const toast = useToast();
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const details = dataOr(
    useWatch<BookingDetails | null>(`details:${booking.id}`, (onData, onError) =>
      watchDetails(booking.id, onData, onError),
    ),
    null,
  );
  const studentId = details?.studentId ?? null;

  const slots = Array.from({ length: booking.end - booking.start }, (_, i) => booking.start + i);
  const kept = slots.filter((x) => !picked.has(x));
  const tooManyPieces = planCancel(booking, picked).kind === "tooManyPieces";
  const toggle = (x: number) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(x)) next.delete(x);
      else next.add(x);
      return next;
    });

  const cancel = async () => {
    setConfirming(false);
    try {
      await cancelSlots(booking, picked);
      notifyCancelledByMe(booking.date, groupedRanges(picked), studentId);
      syncCalendar(booking.date);
      toast(`${durationLabel(picked.size)}을 취소했어요`);
      setPicked(new Set());
    } catch (e) {
      if (e instanceof MissingDetailsError)
        toast("예약 정보를 찾지 못해 나눌 수 없어요. 전체 취소를 이용해 주세요.");
      else if (e instanceof FirebaseError) toast(firebaseMessage(e));
      else throw e;
    }
  };

  return (
    <div className="stack">
      <h2 className="p-title">{booking.purpose}</h2>
      <Summary
        rows={[
          ["cal", dateLabel(booking.date)],
          [
            "clock",
            rangeLabel(booking.start, booking.end),
            durationLabel(booking.end - booking.start),
          ],
          ["user", me.name, studentId ?? undefined],
        ]}
      />
      {isPastBooking(clock, booking) ? (
        <p className="hint">지난 예약은 취소할 수 없어요.</p>
      ) : (
        <>
          <div className="stack" style={{ gap: 10 }}>
            <div className="label">어떤 시간을 취소할까요?</div>
            <div className="chips">
              {slots.map((x) => (
                <button
                  type="button"
                  key={x}
                  className="chip"
                  aria-pressed={picked.has(x)}
                  disabled={isPastSlot(clock, booking.date, x)}
                  onClick={() => toggle(x)}
                >
                  {picked.has(x) && <Icon name="check" />}
                  {rangeLabel(x, x + 1)}
                </button>
              ))}
            </div>
            <p className="hint" role="status">
              {tooManyPieces
                ? "남는 시간이 너무 여러 조각으로 나뉘어요. 몇 칸씩 나눠서 취소해 주세요."
                : "일부만 고르면 나머지 시간은 그대로 남아요."}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-danger-quiet btn-lg btn-block"
            disabled={picked.size === 0 || tooManyPieces}
            onClick={() => setConfirming(true)}
          >
            {picked.size ? `${durationLabel(picked.size)} 취소하기` : "취소할 시간을 골라 주세요"}
          </button>
        </>
      )}
      {confirming && (
        <Dialog
          title="예약을 취소할까요?"
          onClose={() => setConfirming(false)}
          actions={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirming(false)}
              >
                돌아가기
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void cancel()}>
                취소하기
              </button>
            </>
          }
        >
          <p>
            {dateLabel(booking.date)} {groupedRanges(picked)}을 취소해요.
            {kept.length
              ? ` 남은 ${groupedRanges(kept)}은 그대로 유지돼요.`
              : " 이 예약은 모두 사라져요."}
          </p>
        </Dialog>
      )}
    </div>
  );
};
