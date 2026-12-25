import { watchRoleLogs } from "../data/admins";
import type { RoleLog } from "../data/schemas";
import { dateLabel, rangeLabel } from "../domain/time";
import { useWatch } from "../hooks/useWatch";
import { LoadError, LoadingNote, TableRowsSkeleton } from "../ui/Skeleton";
import { useAdminData } from "./AdminLayout";

const stampLabel = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "short",
  timeStyle: "short",
});

const ACTION_LABEL: Record<RoleLog["action"], string> = {
  grant: "관리자 추가",
  revoke: "관리자 해제",
  transfer: "슈퍼 관리자 넘기기",
};

const RoleLogs = () => {
  const roleLogs = useWatch("roleLogs", watchRoleLogs);
  return (
    <>
      <div className="ad-head" style={{ marginTop: 40 }}>
        <div>
          <h1>권한 변경 기록</h1>
          <p>
            관리자 추가·해제와 슈퍼 관리자 넘기기 기록이에요. 기록 없이는 권한을 바꿀 수 없어요.
          </p>
        </div>
      </div>
      {roleLogs.kind === "error" ? (
        <LoadError message="권한 변경 기록을 불러오지 못했어요." retry={roleLogs.retry} />
      ) : roleLogs.kind === "ready" && roleLogs.data.length === 0 ? (
        <p className="hint">아직 권한을 바꾼 적이 없어요.</p>
      ) : (
        <div className="table-wrap">
          {roleLogs.kind === "loading" && (
            <LoadingNote label="권한 변경 기록을 불러오는 중이에요" />
          )}
          <table aria-busy={roleLogs.kind === "loading"}>
            <thead>
              <tr>
                <th>처리 시각</th>
                <th>변경</th>
                <th>대상</th>
                <th>처리한 슈퍼 관리자</th>
              </tr>
            </thead>
            <tbody>
              {roleLogs.kind === "loading" && (
                <TableRowsSkeleton rows={3} cols={[110, 120, 180, 180]} />
              )}
              {(roleLogs.kind === "ready" ? roleLogs.data : []).map((l) => (
                <tr key={l.id}>
                  <td>{l.at ? stampLabel.format(l.at.toDate()) : "-"}</td>
                  <td>{ACTION_LABEL[l.action]}</td>
                  <td>{l.target}</td>
                  <td>{l.by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
};

export const LogsPage = () => {
  const { logs } = useAdminData();
  return (
    <>
      <div className="ad-head">
        <div>
          <h1>취소 기록</h1>
          <p>관리자가 강제 취소한 예약과 사유예요. 기록은 지우거나 고칠 수 없어요.</p>
        </div>
      </div>
      {logs.kind === "error" ? (
        <LoadError message="취소 기록을 불러오지 못했어요." retry={logs.retry} />
      ) : logs.kind === "ready" && logs.data.length === 0 ? (
        <p className="hint">아직 강제 취소한 예약이 없어요.</p>
      ) : (
        <div className="table-wrap">
          {logs.kind === "loading" && <LoadingNote label="취소 기록을 불러오는 중이에요" />}
          <table aria-busy={logs.kind === "loading"}>
            <thead>
              <tr>
                <th>처리 시각</th>
                <th>예약</th>
                <th>예약자</th>
                <th>처리한 관리자</th>
                <th>사유</th>
              </tr>
            </thead>
            <tbody>
              {logs.kind === "loading" && (
                <TableRowsSkeleton rows={4} cols={[110, 150, 120, 140, "70%"]} />
              )}
              {(logs.kind === "ready" ? logs.data : []).map((l) => (
                <tr key={l.id}>
                  <td>{l.at ? stampLabel.format(l.at.toDate()) : "-"}</td>
                  <td>
                    {dateLabel(l.date)} {rangeLabel(l.start, l.end)}
                  </td>
                  <td>
                    {l.name}
                    {l.email && <span className="hint"> · {l.email}</span>}
                  </td>
                  <td>{l.by}</td>
                  <td className="wrap">{l.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <RoleLogs />
    </>
  );
};
