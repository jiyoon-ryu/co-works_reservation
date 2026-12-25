import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import { maskName, seoulClock } from "../src/domain/time";

/**
 * 전환 때 한 번 실행한다. 기존 서비스의 앞으로 남은 예약(reservations, 1시간 단위)을
 * 새 앱 형식(bookings·slots·bookingDetails, 30분 칸)으로 옮긴다.
 * 기존 예약은 로그인 계정과 연결돼 있지 않아 uid에 예약 ID를 넣는다. 그래서 옮긴 예약은
 * 본인 화면의 '내 예약'에 나오지 않고, 취소는 관리자가 대신한다.
 * 칸(slots)은 로그인 없이도 읽히므로, uid를 이메일 해시처럼 사람을 알아낼 수 있는 값으로 만들지 않는다.
 *
 *   bun scripts/migrate-legacy.ts            # 무엇을 옮길지 보여 주기만 한다
 *   bun scripts/migrate-legacy.ts --apply    # 실제로 쓴다
 *   bun scripts/migrate-legacy.ts --undo     # 옮긴 예약을 새 앱에서 모두 지운다 (기존 예약은 그대로)
 *
 * 옮긴 예약은 migrations/{id}에 남겨, 다시 실행해도 그사이 취소된 예약을 되살리지 않는다.
 *
 * 운영에 쓸 때는 GOOGLE_APPLICATION_CREDENTIALS로 서비스 계정 키를 지정한다.
 * 에뮬레이터에 쓸 때는 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080을 지정한다.
 */

const legacySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:00$/),
  endTime: z.string().regex(/^\d{2}:00$/),
  name: z.string(),
  email: z.string(),
  studentId: z.string(),
  purpose: z.string(),
});

const ALREADY_EXISTS = 6;
const apply = process.argv.includes("--apply");
initializeApp({ projectId: process.env["GCLOUD_PROJECT"] ?? "co-works-reservation-system" });
const db = getFirestore();
const today = seoulClock(new Date()).today;
const hourToSlot = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 2;

if (process.argv.includes("--undo")) {
  const moved = await db.collection("migrations").get();
  for (const { id, ref } of moved.docs) {
    const slots = await db.collection("slots").where("bookingId", "==", id).get();
    const batch = db.batch();
    for (const slot of slots.docs) batch.delete(slot.ref);
    batch.delete(db.doc(`bookings/${id}`));
    batch.delete(db.doc(`bookingDetails/${id}`));
    batch.delete(ref);
    await batch.commit();
  }
  console.log(`옮긴 예약 ${moved.size}건을 새 앱에서 지웠어요.`);
  process.exit(0);
}

const snap = await db.collection("reservations").where("date", ">=", today).get();
let moved = 0;
for (const doc of snap.docs) {
  const parsed = legacySchema.safeParse(doc.data());
  if (!parsed.success) {
    console.warn(`건너뜀 ${doc.id}: 형식이 맞지 않음`);
    continue;
  }
  const r = parsed.data;
  const start = hourToSlot(r.time);
  const end = r.endTime === "00:00" ? 48 : hourToSlot(r.endTime);
  if (start >= end || end > 48) {
    console.warn(`건너뜀 ${doc.id}: 시간이 맞지 않음 (${r.time}-${r.endTime})`);
    continue;
  }
  const id = `legacy-${doc.id}`;
  const marker = db.doc(`migrations/${id}`);
  if ((await marker.get()).exists) {
    console.log(`건너뜀 ${doc.id}: 이미 옮겼음`);
    continue;
  }
  const uid = id;
  const label = `${r.date} ${r.time}-${r.endTime} ${maskName(r.name)} → bookings/${id}`;
  if (!apply) {
    console.log(`옮길 예정 ${label}`);
    continue;
  }
  const batch = db.batch();
  batch.create(marker, { at: FieldValue.serverTimestamp() });
  batch.set(db.doc(`bookings/${id}`), {
    date: r.date,
    start,
    end,
    uid,
    maskedName: maskName(r.name),
    purpose: r.purpose.slice(0, 100) || "기존 예약",
    createdAt: FieldValue.serverTimestamp(),
  });
  batch.set(db.doc(`bookingDetails/${id}`), {
    uid,
    name: r.name,
    email: r.email,
    studentId: r.studentId,
  });
  for (let x = start; x < end; x++) {
    batch.create(db.doc(`slots/${r.date}_${String(x).padStart(2, "0")}`), {
      bookingId: id,
      uid,
      date: r.date,
      slot: x,
    });
  }
  try {
    await batch.commit();
    moved++;
    console.log(`옮김 ${label}`);
  } catch (e) {
    const alreadyTaken = e instanceof Error && "code" in e && e.code === ALREADY_EXISTS;
    if (!alreadyTaken) throw e;
    console.warn(`건너뜀 ${doc.id}: 새 앱에서 이미 잡힌 칸과 겹쳐요. 관리자가 직접 조율해 주세요.`);
  }
}
console.log(
  apply ? `${moved}건을 옮겼어요.` : `${snap.size}건 확인. 실제로 옮기려면 --apply를 붙이세요.`,
);
