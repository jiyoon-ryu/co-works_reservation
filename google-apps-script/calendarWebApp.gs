// Google Apps Script(script.google.com)에 그대로 붙여넣는 코드입니다.
// 설정과 배포 방법은 README의 "캘린더 동기화 설정"을 참고하세요.
//
// 스크립트 속성(프로젝트 설정 → 스크립트 속성)에 두 값을 넣어야 동작합니다.
// - SHARED_SECRET: GitHub 변수 VITE_CALENDAR_SECRET과 같은 값
// - CALENDAR_ID: 일정을 넣을 캘린더 ID (캘린더 설정 → 캘린더 통합)

const TAG = "coworksBookingId";
const TITLE_PREFIX = "[코웍스]";
// 이전 스크립트가 만든 일정의 제목 앞부분. 그날을 맞출 때 새 일정으로 바꿔 끼웁니다.
// 전환 전에 캘린더에서 기존 일정 제목을 보고 다르면 고쳐 주세요.
const LEGACY_TITLE_PREFIXES = ["[CO-WORKS]"];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-4]):(00|30)$/;

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();

    if (!data.secret || data.secret !== props.getProperty("SHARED_SECRET")) {
      return jsonResponse({ ok: false, message: "Unauthorized" });
    }
    if (data.type !== "calendar_sync_date") {
      return jsonResponse({ ok: false, message: "Unknown type: " + data.type });
    }

    const calendar = CalendarApp.getCalendarById(props.getProperty("CALENDAR_ID"));
    if (!calendar) {
      return jsonResponse({ ok: false, message: "CALENDAR_ID 캘린더를 찾을 수 없습니다." });
    }

    const day = parseDay(data);
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      return jsonResponse({ ok: true, ...syncDay(calendar, day) });
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    return jsonResponse({ ok: false, message: String(error) });
  }
}

function jsonResponse(body) {
  return ContentService
    .createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}

// 잘못된 요청은 캘린더를 건드리기 전에 통째로 거절합니다.
function parseDay(data) {
  if (!DATE.test(data.date) || !Array.isArray(data.reservations)) {
    throw new Error("date와 reservations가 필요합니다.");
  }
  const dayStart = new Date(data.date + "T00:00:00+09:00");
  const reservations = data.reservations.map(function (r) {
    if (typeof r.id !== "string" || r.id === "" || r.date !== data.date
      || !TIME.test(r.time) || !TIME.test(r.endTime)) {
      throw new Error("예약 형식이 올바르지 않습니다: " + JSON.stringify(r));
    }
    const start = atMinutes(dayStart, r.time);
    const end = atMinutes(dayStart, r.endTime);
    if (end <= start || end - dayStart > 24 * 60 * 60 * 1000) {
      throw new Error("예약 시간이 올바르지 않습니다: " + r.time + "-" + r.endTime);
    }
    const name = String(r.name || "").slice(0, 50);
    const purpose = String(r.purpose || "").slice(0, 200);
    return {
      id: r.id,
      start: start,
      end: end,
      title: TITLE_PREFIX + " " + purpose + (name ? " (" + name + ")" : ""),
      description: [
        "예약자: " + name,
        "이용 목적: " + purpose,
        "예약 번호: " + r.id,
        "",
        "코웍스 예약 사이트가 자동으로 맞추는 일정입니다. 직접 고치면 다음 동기화 때 덮어씁니다."
      ].join("\n")
    };
  });
  return { start: dayStart, end: new Date(dayStart.getTime() + 24 * 60 * 60 * 1000), reservations: reservations };
}

function atMinutes(dayStart, hhmm) {
  const parts = hhmm.split(":");
  return new Date(dayStart.getTime() + (Number(parts[0]) * 60 + Number(parts[1])) * 60 * 1000);
}

// 그날 이 스크립트가 관리하는 일정만 예약 목록과 똑같이 맞춥니다. 직접 넣은 일정은 그대로 둡니다.
function syncDay(calendar, day) {
  const kept = {};
  let deleted = 0;
  calendar.getEvents(day.start, day.end).forEach(function (event) {
    const t = event.getStartTime().getTime();
    if (t < day.start.getTime() || t >= day.end.getTime()) return;
    const id = event.getTag(TAG);
    const legacy = !id && LEGACY_TITLE_PREFIXES.some(function (p) {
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

  Object.keys(kept).forEach(function (id) {
    kept[id].deleteEvent();
    deleted++;
  });
  return { created: created, updated: updated, deleted: deleted };
}
