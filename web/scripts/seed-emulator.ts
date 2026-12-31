import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { addDays, maskName, seoulClock } from "../src/domain/time";

process.env["FIRESTORE_EMULATOR_HOST"] ??= "127.0.0.1:8080";
initializeApp({ projectId: "demo-coworks" });
const db = getFirestore();

const SUPER = process.argv[2] ?? "minsu22@korea.ac.kr";
const today = seoulClock(new Date()).today;

const people = [
  { uid: "seed-haneul", name: "정하늘", email: "haneul@korea.ac.kr", studentId: "2021120456" },
  { uid: "seed-seowon", name: "이서원", email: "seowon@korea.ac.kr", studentId: "2023170111" },
  { uid: "seed-serin", name: "오세린", email: "serin@korea.ac.kr", studentId: "2021190777" },
] as const;

const samples = [
  { who: 0, day: 0, start: 39, end: 44, purpose: "학회 세미나" },
  { who: 1, day: 1, start: 20, end: 24, purpose: "팀플 회의" },
  { who: 2, day: 1, start: 30, end: 36, purpose: "학생회 업무" },
  { who: 0, day: 2, start: 26, end: 34, purpose: "학회 발표 준비" },
  { who: 1, day: 4, start: 36, end: 42, purpose: "동아리 회의" },
] as const;

const batch = db.batch();
batch.set(db.doc("meta/roles"), { superEmail: SUPER });
batch.set(db.doc(`admins/${SUPER}`), {
  name: "김민수",
  grantedBy: "seed",
  grantedAt: FieldValue.serverTimestamp(),
});
batch.set(db.doc("admins/serin@korea.ac.kr"), {
  name: "오세린",
  grantedBy: SUPER,
  grantedAt: FieldValue.serverTimestamp(),
});

for (const [i, s] of samples.entries()) {
  const p = people[s.who];
  const date = addDays(today, s.day);
  const id = `seed-${i}`;
  batch.set(db.doc(`bookings/${id}`), {
    date,
    start: s.start,
    end: s.end,
    uid: p.uid,
    maskedName: maskName(p.name),
    purpose: s.purpose,
    createdAt: FieldValue.serverTimestamp(),
  });
  batch.set(db.doc(`bookingDetails/${id}`), {
    uid: p.uid,
    name: p.name,
    email: p.email,
    studentId: p.studentId,
  });
  const held = Array.from({ length: 12 }, (_, q) => (s.start + q < s.end ? s.start + q : -1));
  batch.set(db.doc(`dayClaims/${p.uid}_${date}`), { uid: p.uid, date, held });
  const taken = held.filter((x) => x >= 0);
  batch.set(
    db.doc(`publicDays/${date}`),
    { date, taken: FieldValue.arrayUnion(...taken) },
    { merge: true },
  );
  for (let x = s.start; x < s.end; x++) {
    batch.set(db.doc(`slots/${date}_${String(x).padStart(2, "0")}`), {
      bookingId: id,
      uid: p.uid,
      date,
      slot: x,
      q: x - s.start,
    });
  }
}
await batch.commit();
console.log(`seeded: super admin ${SUPER}, ${samples.length} bookings from ${today}`);
