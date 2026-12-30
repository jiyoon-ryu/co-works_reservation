// Google Apps Script(script.google.com)에 그대로 붙여넣는 코드입니다.
// 리뉴얼 앱의 메일 발송과 구글 캘린더 동기화를 함께 맡습니다. 설정은 README의 "Apps Script 설정"을 보세요.
//
// 브라우저는 시크릿 대신 Firebase 로그인 토큰을 보냅니다. 이 스크립트는 토큰으로 요청자를 확인하고,
// 메일 받는 사람과 내용은 요청 본문이 아니라 그 사람 권한으로 Firestore에서 직접 읽습니다.
// 그래서 누가 주소를 알아내도 남에게 임의의 메일을 보내거나 캘린더를 마음대로 바꿀 수 없습니다.
//
// 스크립트 속성(프로젝트 설정 → 스크립트 속성):
// - FIREBASE_API_KEY: 웹 앱의 Firebase apiKey (web/src/lib/firebase.ts, 공개 값)
// - FIREBASE_PROJECT_ID: co-works-reservation-system
// - CALENDAR_ID: (선택) 일정을 넣을 캘린더 ID. 비우면 캘린더 동기화를 건너뜁니다.
// - LEGACY_MIGRATED_FROM: (선택) 기존 예약을 옮긴 날(YYYY-MM-DD). 이날부터의 옛 자동 일정만 지웁니다. 비우면 지우지 않습니다.

const KU_EMAIL = /^[a-z0-9._%+-]+@korea[.]ac[.]kr$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RANGES = /^\d{2}:\d{2}–\d{2}:\d{2}(, \d{2}:\d{2}–\d{2}:\d{2})*$/;
const STUDENT_ID = /^\d{10}$/;

// 한 사람이 10분 동안 보낼 수 있는 메일 요청 수. 캘린더 동기화는 SYNC_LIMIT로 따로 셉니다. Gmail 하루 발송 한도를 지키기 위한 장치입니다.
const RATE_LIMIT = 30;
const RATE_WINDOW_SECONDS = 600;
// 한 사람이 예약·본인 취소로 받는 메일 수. 마지막 메일 뒤 6시간(캐시 최대 보관 시간)이 지나면 다시 셉니다.
const MAIL_LIMIT = 20;
const MAIL_WINDOW_SECONDS = 6 * 60 * 60;
// 관리자 한 사람이 보낼 수 있는 강제 취소 메일 수. 행사 때 며칠치를 한꺼번에 취소할 만큼은 두고, 세는 방식은 위와 같습니다.
const FORCE_MAIL_LIMIT = 30;
// 한 사람이 10분 동안 할 수 있는 캘린더 동기화 수. 동기화는 끝날 때까지 잠금을 쥐어 다른 사람의 메일까지 기다리게 합니다.
// 메일 요청과 함께 세면 강제 취소 15건 만에 RATE_LIMIT가 차서 메일이 빠지므로 따로 셉니다.
const SYNC_LIMIT = 15;
// 오늘부터 며칠 뒤까지 예약할 수 있는지. firestore.rules의 withinHorizon, web/src/domain/time.ts의 HORIZON_DAYS와 함께 바꿉니다.
const HORIZON_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const KOREA_OFFSET_MS = 9 * 60 * 60 * 1000;
// 메일에 넣는 이름과 취소 사유의 최대 글자 수
const NAME_MAX = 40;
const REASON_MAX = 200;
// 전환 전 예약은 Gmail 주소라, 강제 취소 메일은 학교 주소가 아니어도 보냅니다.
const ANY_EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+[.][^\s@,;<>]+$/;
// 확정·강제 취소 메일은 방금 생긴 예약·기록에만 한 번 보냅니다.
const FRESH_MS = 10 * 60 * 1000;

const TAG = "coworksBookingId";
const TITLE_PREFIX = "[코웍스]";
// 이전 스크립트가 만든 일정의 제목 앞부분. LEGACY_MIGRATED_FROM부터의 날짜를 맞출 때 새 일정으로 바꿔 끼웁니다.
// 전환 전에 캘린더에서 기존 일정 제목을 보고 다르면 고쳐 주세요.
const LEGACY_TITLE_PREFIXES = ["[CO-WORKS]"];

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const user = verifyUser(data.idToken);
    if (!user) return jsonResponse({ ok: false, message: "Unauthorized" });
    if (data.type === "calendar_sync") {
      if (!withinSyncLimit(user.uid)) return jsonResponse({ ok: false, message: "Too many syncs" });
    } else if (!withinRateLimit(user.uid)) {
      return jsonResponse({ ok: false, message: "Too many requests" });
    }

    const ctx = { token: data.idToken, user: user };
    switch (data.type) {
      case "booking_confirmed":
        return jsonResponse(sendBookingConfirmed(ctx, data));
      case "booking_cancelled":
        return jsonResponse(sendBookingCancelled(ctx, data));
      case "booking_force_cancelled":
        return jsonResponse(sendForceCancelled(ctx, data));
      case "calendar_sync":
        return jsonResponse(syncCalendar(ctx, data));
      default:
        return jsonResponse({ ok: false, message: "Unknown type: " + data.type });
    }
  } catch (error) {
    // 속성 이름이나 Firestore 상태 코드가 밖으로 나가지 않게, 자세한 내용은 Apps Script의 "실행" 기록에만 남깁니다.
    console.error(error && error.stack ? error.stack : String(error));
    return jsonResponse({ ok: false, message: "요청을 처리하지 못했습니다." });
  }
}

function jsonResponse(body) {
  return ContentService
    .createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}

function prop(name) {
  const value = PropertiesService.getScriptProperties().getProperty(name);
  if (!value) throw new Error("스크립트 속성 " + name + "이 비어 있습니다.");
  return value;
}

// Firebase ID 토큰을 Google에 물어 확인합니다. 만료·위조·다른 프로젝트 토큰은 여기서 거절됩니다.
function verifyUser(idToken) {
  if (typeof idToken !== "string" || idToken === "") return null;
  const res = UrlFetchApp.fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + prop("FIREBASE_API_KEY"),
    {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ idToken: idToken }),
      muteHttpExceptions: true
    }
  );
  if (res.getResponseCode() !== 200) return null;
  const u = (JSON.parse(res.getContentText()).users || [])[0];
  if (!u || u.emailVerified !== true) return null;
  // firestore.rules의 kuUser와 같이 Google로 로그인한 토큰만 받습니다.
  if (signInProvider(idToken) !== "google.com") return null;
  const email = String(u.email || "").toLowerCase();
  if (!KU_EMAIL.test(email)) return null;
  // 학교 계정의 이름은 "김민수[ 학부재학 / 컴퓨터학과 ]" 꼴이고 맨 앞에 보이지 않는 문자가 붙어 옵니다. 이름만 씁니다.
  const name = String(u.displayName || "").split("[")[0].replace(/\p{Cf}/gu, "").trim().slice(0, 40);
  return { uid: u.localId, email: email, name: name };
}

// 이 토큰을 받을 때 쓴 로그인 방식. accounts:lookup의 providerUserInfo는 계정에 연결된 방식 전부라 쓸 수 없습니다.
// 서명은 확인하지 않으므로 accounts:lookup을 통과한 토큰에만 씁니다. 읽을 수 없는 토큰이면 null입니다.
function signInProvider(idToken) {
  try {
    const part = idToken.split(".")[1];
    // JWT에는 base64 끝의 "="가 빠져 있어 채워서 풉니다.
    const padded = part + "=".repeat((4 - (part.length % 4)) % 4);
    const json = Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString("UTF-8");
    return JSON.parse(json).firebase.sign_in_provider || null;
  } catch (error) {
    return null;
  }
}

function withinRateLimit(uid) {
  return countUp("rate:" + uid, RATE_LIMIT, RATE_WINDOW_SECONDS);
}

function withinMailLimit(uid) {
  return countUp("mail:" + uid, MAIL_LIMIT, MAIL_WINDOW_SECONDS);
}

function withinForceMailLimit(uid) {
  return countUp("forcemail:" + uid, FORCE_MAIL_LIMIT, MAIL_WINDOW_SECONDS);
}

function withinSyncLimit(uid) {
  return countUp("sync:" + uid, SYNC_LIMIT, RATE_WINDOW_SECONDS);
}

// 동시에 온 요청이 같은 값을 읽고 한도를 넘지 않도록 잠그고 셉니다.
function countUp(key, limit, seconds) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const cache = CacheService.getScriptCache();
    const count = Number(cache.get(key) || 0);
    if (count >= limit) return false;
    cache.put(key, String(count + 1), seconds);
    return true;
  } finally {
    lock.releaseLock();
  }
}

// 같은 메일을 두 번 보내지 않도록 6시간 동안 기억합니다.
function firstTime(key) {
  const cache = CacheService.getScriptCache();
  if (cache.get(key)) return false;
  cache.put(key, "1", 6 * 60 * 60);
  return true;
}

// ---------- Firestore (요청자 본인의 토큰으로 읽으므로 보안 규칙이 그대로 적용됩니다) ----------

function firestoreBase() {
  return "https://firestore.googleapis.com/v1/projects/" + prop("FIREBASE_PROJECT_ID") + "/databases/(default)/documents";
}

function readDoc(token, path) {
  const res = UrlFetchApp.fetch(firestoreBase() + "/" + path, {
    headers: { Authorization: "Bearer " + token },
    muteHttpExceptions: true
  });
  if (res.getResponseCode() === 404) return null;
  if (res.getResponseCode() !== 200) throw new Error(path + " 읽기 실패 (" + res.getResponseCode() + ")");
  return decodeFields(JSON.parse(res.getContentText()).fields || {});
}

function queryBookingsOn(token, date) {
  const res = UrlFetchApp.fetch(firestoreBase() + ":runQuery", {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + token },
    payload: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "bookings" }],
        where: { fieldFilter: { field: { fieldPath: "date" }, op: "EQUAL", value: { stringValue: date } } }
      }
    }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error("예약 목록 읽기 실패 (" + res.getResponseCode() + ")");
  return JSON.parse(res.getContentText())
    .filter(function (row) { return row.document; })
    .map(function (row) {
      const b = decodeFields(row.document.fields || {});
      b.id = row.document.name.split("/").pop();
      return b;
    });
}

function decodeFields(fields) {
  const out = {};
  Object.keys(fields).forEach(function (k) { out[k] = decodeValue(fields[k]); });
  return out;
}

function decodeValue(v) {
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return new Date(v.timestampValue);
  if ("nullValue" in v) return null;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decodeValue);
  if ("mapValue" in v) return decodeFields(v.mapValue.fields || {});
  return undefined;
}

// ---------- 메일 ----------

function slotLabel(s) {
  const h = Math.floor(s / 2);
  return (h < 10 ? "0" : "") + h + ":" + (s % 2 === 0 ? "00" : "30");
}

function isFresh(date) {
  return date instanceof Date && Math.abs(Date.now() - date.getTime()) < FRESH_MS;
}

// 보안 규칙이 이미 막지만, 규칙을 거치지 않고 쓴 기록으로도 이상한 메일이 나가지 않게 한 번 더 봅니다.
function isValidLog(log) {
  return typeof log.date === "string" && DATE.test(log.date)
    && Number.isInteger(log.start) && Number.isInteger(log.end)
    && log.start >= 0 && log.end <= 48 && log.start < log.end
    && typeof log.name === "string" && typeof log.reason === "string";
}

// 본인 예약의 확정 메일. 받는 사람과 내용은 Firestore의 예약자 정보에서 가져옵니다.
function sendBookingConfirmed(ctx, data) {
  if (typeof data.bookingId !== "string" || data.bookingId === "") return { ok: false, message: "bookingId가 필요합니다." };
  const booking = readDoc(ctx.token, "bookings/" + data.bookingId);
  const details = readDoc(ctx.token, "bookingDetails/" + data.bookingId);
  if (!booking || !details || booking.uid !== ctx.user.uid || details.uid !== ctx.user.uid) {
    return { ok: false, message: "본인 예약이 아닙니다." };
  }
  if (!isFresh(booking.createdAt)) return { ok: false, message: "방금 만든 예약이 아닙니다." };
  if (!firstTime("sent:confirmed:" + data.bookingId)) return { ok: true, skipped: "already sent" };
  if (!withinMailLimit(ctx.user.uid)) return { ok: false, message: "Too many mails" };

  const timeRange = slotLabel(booking.start) + "–" + slotLabel(booking.end);
  GmailApp.sendEmail(ctx.user.email, "[코웍스 예약 확정] " + booking.date + " " + timeRange, [
    details.name + "님, 코웍스 공간 예약이 확정되었습니다.",
    "",
    "- 날짜: " + booking.date,
    "- 시간: " + timeRange,
    "- 학번: " + details.studentId,
    "- 이용 목적: " + booking.purpose,
    "",
    "예약을 취소하려면 코웍스 예약 사이트에서 취소해주세요."
  ].join("\n"));
  return { ok: true };
}

// 본인 취소 메일. 예약이 이미 지워졌을 수 있어 시간은 요청에서 받지만, 받는 사람은 언제나 요청자 본인입니다.
function sendBookingCancelled(ctx, data) {
  if (!DATE.test(data.date) || typeof data.ranges !== "string"
    || data.ranges.length > 200 || !RANGES.test(data.ranges)) {
    return { ok: false, message: "date와 ranges 형식이 올바르지 않습니다." };
  }
  if (!withinMailLimit(ctx.user.uid)) return { ok: false, message: "Too many mails" };
  const studentId = STUDENT_ID.test(data.studentId) ? data.studentId : "";
  GmailApp.sendEmail(ctx.user.email, "[코웍스 예약 취소] " + data.date + " " + data.ranges, [
    (ctx.user.name || "예약자") + "님, 코웍스 공간 예약이 취소되었습니다.",
    "",
    "- 날짜: " + data.date,
    "- 시간: " + data.ranges,
    "- 학번: " + (studentId || "-"),
    "- 취소 처리: 본인"
  ].join("\n"));
  return { ok: true };
}

// 관리자 강제 취소 메일. 관리자만 읽을 수 있는 취소 기록에서 받는 사람과 사유를 가져옵니다.
function sendForceCancelled(ctx, data) {
  if (typeof data.logId !== "string" || data.logId === "") return { ok: false, message: "logId가 필요합니다." };
  const log = readDoc(ctx.token, "cancelLogs/" + data.logId);
  if (!log || log.by !== ctx.user.email) return { ok: false, message: "본인이 남긴 취소 기록이 아닙니다." };
  if (!isFresh(log.at)) return { ok: false, message: "방금 남긴 취소 기록이 아닙니다." };
  if (!isValidLog(log)) return { ok: false, message: "취소 기록 형식이 올바르지 않습니다." };
  const to = String(log.email || "").toLowerCase();
  if (!ANY_EMAIL.test(to)) return { ok: false, message: "예약자 이메일이 없어 보내지 못했습니다." };
  // 한도를 먼저 봅니다. 순서를 바꾸면 한도에 걸려 못 보낸 메일이 보낸 것으로 기억됩니다.
  if (!withinForceMailLimit(ctx.user.uid)) return { ok: false, message: "Too many mails" };
  if (!firstTime("sent:force:" + data.logId)) return { ok: true, skipped: "already sent" };

  const name = log.name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX) || "예약자";
  const timeRange = slotLabel(log.start) + "–" + slotLabel(log.end);
  GmailApp.sendEmail(to, "[코웍스 예약 취소] " + log.date + " " + timeRange, [
    name + "님, 코웍스 공간 예약이 관리자에 의해 취소되었습니다.",
    "",
    "- 날짜: " + log.date,
    "- 시간: " + timeRange,
    "- 취소 사유: " + log.reason.slice(0, REASON_MAX),
    "- 취소 처리: 관리자"
  ].join("\n"));
  return { ok: true };
}

// ---------- 캘린더 ----------

// 2026-02-31처럼 형식만 맞고 없는 날짜는 거절합니다.
function isRealDate(date) {
  if (typeof date !== "string" || !DATE.test(date)) return false;
  const d = new Date(date + "T00:00:00Z");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

function koreaDate(ms) {
  return new Date(ms + KOREA_OFFSET_MS).toISOString().slice(0, 10);
}

// 학생이 앱에서 예약을 바꿀 수 있는 날짜는 오늘부터 HORIZON_DAYS일 뒤까지입니다.
// 관리자는 지난 예약이나 더 먼 날짜로 옮겨진 기존 예약도 강제 취소하므로 날짜를 가리지 않습니다.
function maySync(ctx, date) {
  const now = Date.now();
  if (date >= koreaDate(now) && date <= koreaDate(now + HORIZON_DAYS * DAY_MS)) return true;
  // 본인의 admins 문서는 누구나 읽을 수 있고, 관리자가 아니면 문서가 없습니다.
  return readDoc(ctx.token, "admins/" + encodeURIComponent(ctx.user.email)) !== null;
}

// 옮기지 않은 날의 옛 일정을 지우면 되살릴 예약이 없습니다. 이관은 실행한 날부터의 예약만 옮기므로 그 날짜부터만 지웁니다.
function replacesLegacy(date) {
  const from = PropertiesService.getScriptProperties().getProperty("LEGACY_MIGRATED_FROM");
  return isRealDate(from) && date >= from;
}

// 그날 예약을 Firestore에서 직접 읽어 캘린더와 통째로 맞춥니다. 실명은 쓰지 않고 가린 이름만 씁니다.
function syncCalendar(ctx, data) {
  const calendarId = PropertiesService.getScriptProperties().getProperty("CALENDAR_ID");
  if (!calendarId) return { ok: true, skipped: "no calendar" };
  if (!isRealDate(data.date)) return { ok: false, message: "date 형식이 올바르지 않습니다." };
  if (!maySync(ctx, data.date)) return { ok: false, message: "동기화할 수 없는 날짜입니다." };
  const calendar = CalendarApp.getCalendarById(calendarId);
  if (!calendar) return { ok: false, message: "CALENDAR_ID 캘린더를 찾을 수 없습니다." };

  // 예약은 잠근 뒤에 읽습니다. 먼저 읽으면 늦게 잠근 요청이 옛 목록으로 방금 추가된 일정을 지울 수 있습니다.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, message: "Busy" };
  try {
    const day = buildDay(data.date, queryBookingsOn(ctx.token, data.date));
    const result = syncDay(calendar, day, replacesLegacy(data.date));
    result.ok = true;
    return result;
  } finally {
    lock.releaseLock();
  }
}

// 잘못된 문서 하나 때문에 그날 동기화가 통째로 멈추지 않도록 건너뜁니다. 시간을 알 수 없으므로 이미 있는 일정은 그대로 둡니다.
function buildDay(date, bookings) {
  const dayStart = new Date(date + "T00:00:00+09:00");
  const skipped = [];
  const valid = bookings.filter(function (b) {
    if (b.date !== date || !Number.isInteger(b.start) || !Number.isInteger(b.end)
      || b.start < 0 || b.end > 48 || b.end <= b.start) {
      console.error("예약 형식이 올바르지 않아 건너뜁니다: " + b.id);
      skipped.push(b.id);
      return false;
    }
    return true;
  });
  const reservations = valid.map(function (b) {
    const name = String(b.maskedName || "").slice(0, 50);
    const purpose = String(b.purpose || "").slice(0, 200);
    return {
      id: b.id,
      start: new Date(dayStart.getTime() + b.start * 30 * 60 * 1000),
      end: new Date(dayStart.getTime() + b.end * 30 * 60 * 1000),
      title: TITLE_PREFIX + " " + purpose + (name ? " (" + name + ")" : ""),
      description: [
        "예약자: " + name,
        "이용 목적: " + purpose,
        "예약 번호: " + b.id,
        "",
        "코웍스 예약 사이트가 자동으로 맞추는 일정입니다. 직접 고치면 다음 동기화 때 덮어씁니다."
      ].join("\n")
    };
  });
  return { start: dayStart, end: new Date(dayStart.getTime() + DAY_MS), reservations: reservations, skipped: skipped };
}

// 그날 이 스크립트가 관리하는 일정만 예약 목록과 똑같이 맞춥니다. 직접 넣은 일정은 그대로 둡니다.
function syncDay(calendar, day, replaceLegacy) {
  const kept = {};
  let deleted = 0;
  calendar.getEvents(day.start, day.end).forEach(function (event) {
    const t = event.getStartTime().getTime();
    if (t < day.start.getTime() || t >= day.end.getTime()) return;
    const id = event.getTag(TAG);
    const legacy = !id && replaceLegacy && LEGACY_TITLE_PREFIXES.some(function (p) {
      return event.getTitle().indexOf(p) === 0;
    });
    if (!id && !legacy) return;
    if (id && !kept[id]) {
      kept[id] = event;
      return;
    }
    event.deleteEvent();
    deleted++;
  });

  let created = 0;
  let updated = 0;
  day.reservations.forEach(function (r) {
    const event = kept[r.id];
    delete kept[r.id];
    if (!event) {
      calendar.createEvent(r.title, r.start, r.end, { description: r.description }).setTag(TAG, r.id);
      created++;
      return;
    }
    let changed = false;
    if (event.getStartTime().getTime() !== r.start.getTime()
      || event.getEndTime().getTime() !== r.end.getTime()) {
      event.setTime(r.start, r.end);
      changed = true;
    }
    if (event.getTitle() !== r.title) {
      event.setTitle(r.title);
      changed = true;
    }
    if (event.getDescription() !== r.description) {
      event.setDescription(r.description);
      changed = true;
    }
    if (changed) updated++;
  });

  day.skipped.forEach(function (id) { delete kept[id]; });
  Object.keys(kept).forEach(function (id) {
    kept[id].deleteEvent();
    deleted++;
  });
  return { created: created, updated: updated, deleted: deleted };
}
