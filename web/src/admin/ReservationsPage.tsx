import { useState } from "react";
import { Link } from "react-router";
import { watchAllDetails } from "../data/bookings";
import type { Booking, BookingDetails } from "../data/schemas";
import { byTime, isPastBooking } from "../domain/day";
import {
  addDays,
  dateLabel,
  durationLabel,
  rangeLabel,
  slotLabel,
  weekStart,
} from "../domain/time";
import { useClock } from "../hooks/env";
import { useBookingsBetween } from "../hooks/useBookings";
import { dataOr, useWatch } from "../hooks/useWatch";
import { Icon } from "../ui/Icon";
import { Bone, LoadError, LoadingNote, TableError, TableRowsSkeleton } from "../ui/Skeleton";
import { useAdminData } from "./AdminLayout";
import { downloadCsv } from "./csv";
import { ForceCancelDialog } from "./ForceCancelDialog";
import { StudentIdDialog } from "./StudentIdDialog";

type Range = "today" | "week" | "all";
const RANGES: readonly (readonly [Range, string])[] = [
  ["today", "오늘"],
  ["week", "이번 주"],
  ["all", "전체"],
];

export const ReservationsPage = () => {
  const clock = useClock();
  const { logs: logsLoaded } = useAdminData();
  const logs = dataOr(logsLoaded, []);
  const [range, setRange] = useState<Range>("week");
  const [query, setQuery] = useState("");
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [editingId, setEditingId] = useState<BookingDetails | null>(null);
  const allLoaded = useBookingsBetween("0000-01-01", "9999-12-31", true);
  const all = dataOr(allLoaded, []);
  const detailsLoaded = useWatch("details", watchAllDetails);
  const details = new Map(
    dataOr(detailsLoaded, []).map((d): [string, BookingDetails] => [d.id, d]),
  );
  const ready = allLoaded.kind === "ready" && detailsLoaded.kind === "ready";
  const failed = [allLoaded, detailsLoaded].find((l) => l.kind === "error");
  const stat = (value: string) => (allLoaded.kind === "ready" ? value : <Bone w={64} h={26} />);

  const ws = weekStart(clock.today);
  const we = addDays(ws, 6);
  const inWeek = (b: Booking) => b.date >= ws && b.date <= we;
  const week = all.filter(inWeek);
  const weekSlots = week.reduce((s, b) => s + b.end - b.start, 0);
  const q = query.trim().toLowerCase();
  const rows = all
    .filter((b) =>
      range === "all" ? true : range === "today" ? b.date === clock.today : inWeek(b),
    )
    .filter((b) => {
      if (!q) return true;
      const d = details.get(b.id);
      return [d?.name, d?.studentId, d?.email, b.purpose].some((v) => v?.toLowerCase().includes(q));
    })
    .toSorted(byTime);

  const exportCsv = () =>
    downloadCsv(`coworks-${range}-${clock.today}.csv`, [
      ["날짜", "시작", "끝", "예약자", "학번", "이메일", "사용 목적"],
      ...rows.map((b) => {
        const d = details.get(b.id);
        return [
          b.date,
          slotLabel(b.start),
          slotLabel(b.end),
          d?.name ?? b.maskedName,
          d?.studentId ?? "",
          d?.email ?? "",
          b.purpose,
        ];
      }),
    ]);

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>예약 관리</h1>
          <p>마스킹 없이 전체 예약을 보고, 필요하면 강제 취소해요.</p>
        </div>
        <div className="tools">
          <label className="search">
            <span className="sr">검색</span>
            <Icon name="search" />
            <input
              className="input"
              placeholder="이름, 학번, 이메일, 목적"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="seg" role="group" aria-label="기간">
            {RANGES.map(([v, t]) => (
              <button type="button" key={v} aria-pressed={range === v} onClick={() => setRange(v)}>
                {t}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={exportCsv}
            disabled={!ready || rows.length === 0}
          >
            CSV 내보내기
          </button>
        </div>
      </div>
      <div className="stats">
        <div className="stat">
          <span>오늘 예약</span>
          <b>{stat(`${all.filter((b) => b.date === clock.today).length}건`)}</b>
          <small>{dateLabel(clock.today)}</small>
        </div>
        <div className="stat">
          <span>이번 주 이용 시간</span>
          <b>{stat(durationLabel(weekSlots))}</b>
          <small>
            {allLoaded.kind === "ready"
              ? `하루 24시간 기준 ${Math.round((weekSlots / (7 * 48)) * 100)}%`
              : "하루 24시간 기준"}
          </small>
        </div>
        <div className="stat">
          <span>이번 주 예약자</span>
          <b>{stat(`${new Set(week.map((b) => b.uid)).size}명`)}</b>
          <small>{allLoaded.kind === "ready" ? `예약 ${week.length}건` : "예약"}</small>
        </div>
        <div className="stat">
          <span>이번 주 강제 취소</span>
          <b>
            {logsLoaded.kind === "ready" ? (
              `${logs.filter((l) => l.date >= ws && l.date <= we).length}건`
            ) : (
              <Bone w={48} h={26} />
            )}
          </b>
          <small>
            <Link to="/admin/logs">취소 기록 보기</Link>
          </small>
        </div>
      </div>
      {!ready && !failed && <LoadingNote label="예약 목록을 불러오는 중이에요" />}
      <div className="table-wrap">
        <table aria-busy={!ready && !failed}>
          <thead>
            <tr>
              <th>날짜</th>
              <th>시간</th>
              <th>예약자</th>
              <th>학번</th>
              <th>이메일</th>
              <th>사용 목적</th>
              <th>
                <span className="sr">작업</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {failed?.kind === "error" && (
              <TableError cols={7}>
                <LoadError message="예약 목록을 불러오지 못했어요." retry={failed.retry} />
              </TableError>
            )}
            {!ready && !failed && (
              <TableRowsSkeleton rows={6} cols={[96, 92, 56, 84, 150, "70%", 64]} />
            )}
            {ready &&
              rows.map((b) => {
                const d = details.get(b.id);
                return (
                  <tr key={b.id}>
                    <td>{dateLabel(b.date)}</td>
                    <td>{rangeLabel(b.start, b.end)}</td>
                    <td>{d?.name ?? b.maskedName}</td>
                    <td>
                      {d ? (
                        <div className="sid-row">
                          {d.studentId}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label={`${d.name} 학번 수정`}
                            onClick={() => setEditingId(d)}
                          >
                            수정
                          </button>
                        </div>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td>{d?.email ?? "-"}</td>
                    <td className="wrap">{b.purpose}</td>
                    <td style={{ textAlign: "right" }}>
                      {isPastBooking(clock, b) ? (
                        <span className="hint">지난 예약</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-danger-quiet btn-sm"
                          onClick={() => setCancelling(b)}
                        >
                          강제 취소
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {ready && <p className="hint">{rows.length}건 표시 중</p>}
      {editingId && (
        <StudentIdDialog
          key={editingId.id}
          details={editingId}
          onClose={() => setEditingId(null)}
        />
      )}
      {cancelling && (
        <ForceCancelDialog
          booking={cancelling}
          details={details.get(cancelling.id) ?? null}
          onClose={() => setCancelling(null)}
        />
      )}
    </>
  );
};
