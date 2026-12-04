import { dateLabel, rangeLabel } from "../domain/time";
import { useAdminData } from "./AdminLayout";

const stampLabel = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "short",
  timeStyle: "short",
});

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
      {logs.length === 0 ? (
        <p className="hint">아직 강제 취소한 예약이 없어요.</p>
      ) : (
        <div className="table-wrap">
          <table>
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
              {logs.map((l) => (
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
    </>
  );
};
