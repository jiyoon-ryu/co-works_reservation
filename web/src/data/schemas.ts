import type { DocumentSnapshot, QueryDocumentSnapshot, Timestamp } from "firebase/firestore";
import { z } from "zod";

const slot = z.number().int().min(0).max(48);
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const stamp = z.custom<Timestamp>((v) => typeof v === "object" && v !== null && "toDate" in v);

export const bookingSchema = z.object({
  date: dateKey,
  start: slot,
  end: slot,
  uid: z.string(),
  maskedName: z.string(),
  purpose: z.string(),
});
export const takenSlotSchema = z.object({
  bookingId: z.string(),
  uid: z.string(),
  date: dateKey,
  slot: z.number().int().min(0).max(47),
});
export const detailsSchema = z.object({
  uid: z.string(),
  name: z.string(),
  email: z.string(),
  studentId: z.string(),
});
/** 강제 취소 기록에 옮겨 적는 값. 학번 형식이 어긋난 예약도 취소할 수 있게 이 둘만 본다. */
export const contactSchema = detailsSchema.pick({ name: true, email: true });
export const adminSchema = z.object({
  name: z.string(),
  grantedBy: z.string(),
  grantedAt: stamp.nullable(),
});
export const rolesSchema = z.object({ superEmail: z.string() });
export const handoverSchema = z.object({ done: z.array(z.number().int()) });
export const profileSchema = z.object({ studentId: z.string() });
export const claimSchema = z.object({ held: z.array(z.number().int()).length(12) });
export const cancelLogSchema = z.object({
  date: dateKey,
  start: slot,
  end: slot,
  name: z.string(),
  email: z.string(),
  by: z.string(),
  reason: z.string(),
  at: stamp.nullable(),
});

export const roleLogSchema = z.object({
  action: z.enum(["grant", "revoke", "transfer"]),
  target: z.string(),
  by: z.string(),
  at: stamp.nullable(),
});

export type { Booking } from "../domain/day";
export type BookingDetails = z.infer<typeof detailsSchema> & { readonly id: string };
export type AdminEntry = z.infer<typeof adminSchema> & { readonly email: string };
export type CancelLog = z.infer<typeof cancelLogSchema> & { readonly id: string };
export type RoleLog = z.infer<typeof roleLogSchema> & { readonly id: string };

/** Firestore 문서를 스키마로 읽는다. 모양이 다른 문서는 목록에서 빼고 콘솔에 남긴다. */
export const parseDocs = <T extends z.ZodType>(
  schema: T,
  docs: readonly QueryDocumentSnapshot[],
): (z.infer<T> & { readonly id: string })[] =>
  docs.flatMap((d) => {
    const parsed = schema.safeParse(d.data());
    if (parsed.success) return [Object.assign({ id: d.id }, parsed.data)];
    console.warn(`[firestore] ${d.ref.path} 형식이 맞지 않아 건너뜀`, parsed.error.issues);
    return [];
  });

export const parseDoc = <T extends z.ZodType>(
  schema: T,
  snap: DocumentSnapshot,
): z.infer<T> | null => {
  if (!snap.exists()) return null;
  const parsed = schema.safeParse(snap.data());
  return parsed.success ? parsed.data : null;
};
