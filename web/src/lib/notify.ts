import ky from "ky";
import { auth } from "./firebase";

const env = import.meta.env;

export const emailEnabled = Boolean(env.VITE_APPS_SCRIPT_URL);

type Reply = { readonly ok: boolean; readonly message?: string };

/**
 * Apps Script 웹앱(google-apps-script/webApp.gs)에 로그인 토큰과 함께 요청한다.
 * 스크립트가 토큰으로 요청자를 확인하고 받는 사람과 내용은 Firestore에서 직접 읽으므로, 여기서는 문서 ID만 보낸다.
 */
const post = async (url: string, payload: Record<string, unknown>): Promise<void> => {
  const user = auth.currentUser;
  if (!user) throw new Error("로그인이 필요해요");
  const reply = await ky
    .post(url, {
      body: JSON.stringify({ idToken: await user.getIdToken(), ...payload }),
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      timeout: 15_000,
      retry: 0,
    })
    .json<Reply>();
  if (!reply.ok) throw new Error(reply.message ?? "Apps Script가 요청을 거절했어요");
};

/**
 * 메일·캘린더는 부가 기능이다. 실패해도 예약 자체는 이미 끝났으므로
 * 사용자 흐름을 막지 않고 콘솔에만 남긴다(기존 서비스와 같은 정책).
 */
const fire = (label: string, payload: Record<string, unknown>): void => {
  const url = env.VITE_APPS_SCRIPT_URL;
  if (!url) return;
  post(url, payload).catch((e: unknown) => {
    console.warn(`[${label}] 보내지 못했어요`, e);
  });
};

export const notifyBooked = (bookingId: string): void =>
  fire("예약 확정 메일", { type: "booking_confirmed", bookingId });

/** 본인 취소. 예약이 이미 지워졌을 수 있어 시간 문자열을 보내지만, 메일은 언제나 본인에게만 간다. */
export const notifyCancelledByMe = (date: string, ranges: string, studentId: string | null): void =>
  fire("예약 취소 메일", { type: "booking_cancelled", date, ranges, studentId });

export const notifyForceCancelled = (logId: string): void =>
  fire("강제 취소 메일", { type: "booking_force_cancelled", logId });

/** 그날 예약을 스크립트가 Firestore에서 다시 읽어 캘린더와 맞춘다. 전환 전에는 꺼 둔다. */
export const syncCalendar = (date: string): void => {
  if (env.VITE_CALENDAR_SYNC !== "true") return;
  fire("캘린더 동기화", { type: "calendar_sync", date });
};
