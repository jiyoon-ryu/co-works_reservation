import ky from "ky";
import type { Booking } from "../data/schemas";
import { dateLabel, rangeLabel, slotLabel } from "../domain/time";

const env = import.meta.env;

export const emailEnabled = Boolean(env.VITE_EMAIL_WEBAPP_URL && env.VITE_EMAIL_SECRET);

const post = (url: string, secret: string, payload: Record<string, unknown>): Promise<unknown> =>
  ky.post(url, {
    body: JSON.stringify({ secret, ...payload }),
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    timeout: 10_000,
    retry: 0,
  });

/**
 * 메일·캘린더는 Apps Script 웹앱으로 보내는 부가 기능이다. 실패해도 예약 자체는 이미 끝났으므로
 * 사용자 흐름을 막지 않고 콘솔에만 남긴다(기존 서비스와 같은 정책).
 */
const fire = (label: string, task: () => Promise<unknown>): void => {
  task().catch((e: unknown) => {
    console.warn(`[${label}] 보내지 못했어요`, e);
  });
};

export type Recipient = { readonly to: string; readonly name: string; readonly studentId: string };
type Span = { readonly date: string; readonly start: number; readonly end: number };

export const notifyConfirmed = (r: Recipient, s: Span, purpose: string): void => {
  const { VITE_EMAIL_WEBAPP_URL: url, VITE_EMAIL_SECRET: secret } = env;
  if (!url || !secret) return;
  fire("예약 확정 메일", () =>
    post(url, secret, {
      type: "reservation_confirmed",
      ...r,
      date: s.date,
      timeRange: rangeLabel(s.start, s.end),
      purpose,
    }),
  );
};

export const notifyCancelled = (
  r: Recipient,
  s: Span,
  ranges: string,
  why: { reason: string; by: string },
): void => {
  const { VITE_EMAIL_WEBAPP_URL: url, VITE_EMAIL_SECRET: secret } = env;
  if (!url || !secret) return;
  fire("예약 취소 메일", () =>
    post(url, secret, {
      type: "reservation_cancelled",
      ...r,
      date: s.date,
      timeRange: ranges,
      reason: why.reason,
      cancelledBy: why.by,
    }),
  );
};

/** 그날 예약 전체를 캘린더와 맞춘다. 실명은 비공개라 가린 이름만 보낸다. 전환 전에는 꺼 둔다. */
export const syncCalendar = (date: string, bookings: readonly Booking[]): void => {
  const {
    VITE_CALENDAR_SYNC: on,
    VITE_CALENDAR_WEBAPP_URL: url,
    VITE_CALENDAR_SECRET: secret,
  } = env;
  if (on !== "true" || !url || !secret) return;
  fire(`캘린더 동기화 ${dateLabel(date)}`, () =>
    post(url, secret, {
      type: "calendar_sync_date",
      date,
      reservations: bookings
        .filter((b) => b.date === date)
        .map((b) => ({
          id: b.id,
          date: b.date,
          time: slotLabel(b.start),
          endTime: slotLabel(b.end),
          name: b.maskedName,
          purpose: b.purpose,
        })),
    }),
  );
};
