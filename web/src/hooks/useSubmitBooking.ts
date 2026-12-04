import { FirebaseError } from "firebase/app";
import { useSignedIn } from "../auth/session";
import { createBooking, type NewBooking, SlotTakenError } from "../data/bookings";
import { slotLabel } from "../domain/time";
import { notifyConfirmed, syncCalendar } from "../lib/notify";

export type SubmitResult =
  | { readonly ok: true; readonly id: string }
  | { readonly ok: false; readonly message: string };

export const STUDENT_ID = /^\d{10}$/;

export const firebaseMessage = (e: FirebaseError): string => {
  switch (e.code) {
    case "permission-denied":
      return "허용되지 않은 요청이에요. 시간이 지났거나 권한이 없어요.";
    case "unavailable":
      return "인터넷 연결을 확인하고 다시 시도해 주세요.";
    default:
      return `요청을 처리하지 못했어요 (${e.code})`;
  }
};

export const useSubmitBooking = () => {
  const { me } = useSignedIn();
  return async (nb: NewBooking): Promise<SubmitResult> => {
    if (!STUDENT_ID.test(nb.studentId))
      return { ok: false, message: "학번 10자리를 입력해 주세요." };
    if (nb.purpose.trim() === "") return { ok: false, message: "사용 목적을 입력해 주세요." };
    try {
      const id = await createBooking(me, { ...nb, purpose: nb.purpose.trim() });
      notifyConfirmed(
        { to: me.email, name: me.name, studentId: nb.studentId },
        nb,
        nb.purpose.trim(),
      );
      syncCalendar(nb.date);
      return { ok: true, id };
    } catch (e) {
      if (e instanceof SlotTakenError) {
        return {
          ok: false,
          message: `${slotLabel(e.slot)} 칸을 방금 다른 사람이 예약했어요. 다시 골라 주세요.`,
        };
      }
      if (e instanceof FirebaseError) return { ok: false, message: firebaseMessage(e) };
      throw e;
    }
  };
};
