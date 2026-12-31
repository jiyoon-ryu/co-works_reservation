import { addDays, HORIZON_MESSAGE, toDate, weekStart } from "../domain/time";
import { Icon } from "../ui/Icon";

const weekTitle = (ws: string): string => {
  const a = toDate(ws);
  const b = toDate(addDays(ws, 6));
  return a.getMonth() === b.getMonth()
    ? `${a.getMonth() + 1}월 ${a.getDate()}일 – ${b.getDate()}일`
    : `${a.getMonth() + 1}월 ${a.getDate()}일 – ${b.getMonth() + 1}월 ${b.getDate()}일`;
};

export const WeekHead = ({
  focus,
  today,
  member,
  onGo,
}: {
  readonly focus: string;
  readonly today: string;
  readonly member: boolean;
  readonly onGo: (date: string) => void;
}) => (
  <div className="week-head">
    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onGo(today)}>
      오늘
    </button>
    <button
      type="button"
      className="icon-btn"
      onClick={() => onGo(addDays(focus, -7))}
      aria-label="이전 주"
    >
      <Icon name="chevL" />
    </button>
    <button
      type="button"
      className="icon-btn"
      onClick={() => onGo(addDays(focus, 7))}
      aria-label="다음 주"
    >
      <Icon name="chevR" />
    </button>
    <h1>{weekTitle(weekStart(focus))}</h1>
    <div className="legend">
      <i className="slot-free" />빈 시간
      <span className="gap" />
      <i className="slot-res" />
      예약됨
      <span className="gap" />
      {member && (
        <>
          <i className="slot-mine" />내 예약
          <span className="gap" />
        </>
      )}
      <i className="slot-sel" />
      선택
    </div>
  </div>
);

export const Rules = () => (
  <section>
    <div className="side-title">이용 규칙</div>
    <ul className="rules">
      <li>30분 단위로, 1회·1인 하루 최대 6시간까지 예약할 수 있어요.</li>
      <li>지난 시간은 예약할 수 없어요.</li>
      <li>{HORIZON_MESSAGE}.</li>
      <li>다른 사람 이름은 일부를 가려서 보여 줘요.</li>
    </ul>
  </section>
);
