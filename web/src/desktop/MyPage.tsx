import { Link, useParams } from "react-router";
import { useSignedIn } from "../auth/session";
import { byTime, isPastBooking } from "../domain/day";
import { useMyBookings } from "../hooks/useBookings";
import { useClock } from "../hooks/env";
import { dataOr } from "../hooks/useWatch";
import { MyBookingDetail } from "../ui/MyBookingDetail";
import { BookingRow, EmptyState } from "../ui/parts";
import { DetailSkeleton, LoadError, RowsSkeleton } from "../ui/Skeleton";
import { StudentIdCard } from "../ui/StudentIdCard";

export const DesktopMy = () => {
  const { me } = useSignedIn();
  const clock = useClock();
  const { id } = useParams();
  const loaded = useMyBookings(me.uid);
  const mine = dataOr(loaded, []).toSorted(byTime);
  const upcoming = mine.filter((b) => !isPastBooking(clock, b));
  const past = mine.filter((b) => isPastBooking(clock, b)).reverse();
  const selected = mine.find((b) => b.id === (id ?? upcoming[0]?.id));
  const none = loaded.kind === "ready" && mine.length === 0;

  return (
    <main className="d-page">
      <div className="d-page-head">
        <h1>내 예약</h1>
      </div>
      <div className={none ? "d-split single" : "d-split"}>
        <div className="stack" style={{ gap: 24 }}>
          <section>
            <div className="section-title">
              다가오는 예약 {loaded.kind === "ready" && `${upcoming.length}건`}
            </div>
            {loaded.kind === "loading" ? (
              <RowsSkeleton rows={3} label="내 예약을 불러오는 중이에요" />
            ) : loaded.kind === "error" ? (
              <LoadError message="내 예약을 불러오지 못했어요." retry={loaded.retry} />
            ) : none ? (
              <EmptyState
                className="card"
                title="아직 예약이 없어요"
                body="원하는 시간을 골라 바로 예약할 수 있어요. 예약하면 여기에서 확인하고 취소할 수 있어요."
              >
                <Link className="btn btn-primary" to="/" style={{ marginTop: 12 }}>
                  예약하러 가기
                </Link>
              </EmptyState>
            ) : upcoming.length ? (
              <div className="list">
                {upcoming.map((b) => (
                  <BookingRow
                    key={b.id}
                    b={b}
                    to={`/my/${b.id}`}
                    clock={clock}
                    current={b.id === selected?.id}
                  />
                ))}
              </div>
            ) : (
              <p className="hint">다가오는 예약이 없어요.</p>
            )}
          </section>
          {past.length > 0 && (
            <section>
              <div className="section-title">지난 예약</div>
              <div className="list">
                {past.map((b) => (
                  <BookingRow
                    key={b.id}
                    b={b}
                    to={`/my/${b.id}`}
                    clock={clock}
                    current={b.id === selected?.id}
                  />
                ))}
              </div>
            </section>
          )}
          <section>
            <div className="section-title">학번</div>
            <div className="card">
              <StudentIdCard />
            </div>
          </section>
        </div>
        {!none && (
          <div className="card">
            {loaded.kind === "loading" ? (
              <DetailSkeleton />
            ) : selected ? (
              <MyBookingDetail key={selected.id} booking={selected} clock={clock} />
            ) : (
              <p className="hint">왼쪽에서 예약을 고르세요.</p>
            )}
          </div>
        )}
      </div>
    </main>
  );
};
