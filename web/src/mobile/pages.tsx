import { Link, Navigate, useLocation, useParams } from "react-router";
import { z } from "zod";
import { roleLabel, useSession, useSignedIn } from "../auth/session";
import { byTime, isPastBooking } from "../domain/day";
import { dateLabel, durationLabel, rangeLabel } from "../domain/time";
import { useClock } from "../hooks/env";
import { useMyBookings } from "../hooks/useBookings";
import { dataOr } from "../hooks/useWatch";
import { emailEnabled } from "../lib/notify";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { MyBookingDetail } from "../ui/MyBookingDetail";
import { StudentIdCard } from "../ui/StudentIdCard";
import { BookingRow, Summary } from "../ui/parts";
import { DetailSkeleton, LoadError, RowsSkeleton } from "../ui/Skeleton";
import { MobileShell, RootTop, SubTop } from "./chrome";

const doneState = z.object({
  id: z.string(),
  date: z.string(),
  start: z.number(),
  end: z.number(),
  purpose: z.string(),
});

export const MobileDone = () => {
  const { me } = useSignedIn();
  const parsed = doneState.safeParse(useLocation().state);
  if (!parsed.success) return <Navigate to="/" replace />;
  const d = parsed.data;
  return (
    <MobileShell>
      <div className="done">
        <div className="done-mark">
          <Icon name="check" />
        </div>
        <div>
          <h1>예약했어요</h1>
          <p className="p-sub">
            {emailEnabled ? `확인 메일을 ${me.email}로 보냈어요.` : "예약이 저장됐어요."}
          </p>
        </div>
        <Summary
          rows={[
            ["cal", dateLabel(d.date)],
            ["clock", rangeLabel(d.start, d.end), durationLabel(d.end - d.start)],
            ["text", d.purpose],
          ]}
        />
        <div className="bottom-actions">
          <Link className="btn btn-primary btn-lg btn-block" to={`/my/${d.id}`}>
            내 예약에서 보기
          </Link>
          <Link className="btn btn-ghost btn-lg btn-block" to={`/day/${d.date}`}>
            같은 날 더 예약하기
          </Link>
        </div>
      </div>
    </MobileShell>
  );
};

export const MobileMy = () => {
  const { me, role } = useSignedIn();
  const { signOut } = useSession();
  const clock = useClock();
  const loaded = useMyBookings(me.uid);
  const mine = dataOr(loaded, []).toSorted(byTime);
  const upcoming = mine.filter((b) => !isPastBooking(clock, b));
  const past = mine.filter((b) => isPastBooking(clock, b)).reverse();
  return (
    <MobileShell tabs>
      <RootTop title="내 예약" />
      <div className="m-body">
        <section>
          <div className="section-title">
            다가오는 예약 {loaded.kind === "ready" && `${upcoming.length}건`}
          </div>
          {loaded.kind === "loading" ? (
            <RowsSkeleton rows={3} label="내 예약을 불러오는 중이에요" />
          ) : loaded.kind === "error" ? (
            <LoadError message="내 예약을 불러오지 못했어요." retry={loaded.retry} />
          ) : upcoming.length ? (
            <div className="list">
              {upcoming.map((b) => (
                <BookingRow key={b.id} b={b} to={`/my/${b.id}`} clock={clock} />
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
                <BookingRow key={b.id} b={b} to={`/my/${b.id}`} clock={clock} />
              ))}
            </div>
          </section>
        )}
        <section>
          <div className="section-title">학번</div>
          <div className="m-card">
            <StudentIdCard />
          </div>
        </section>
        <section>
          <div className="m-card account">
            <Avatar name={me.name} photoURL={me.photoURL} size="lg" />
            <div className="main">
              {me.name}
              <span>{me.email}</span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void signOut()}>
              로그아웃
            </button>
          </div>
          {role !== "user" && (
            <p className="hint m-foot">
              {roleLabel(role)} 계정이에요. 관리 페이지는 PC에서 열 수 있어요.
            </p>
          )}
        </section>
      </div>
    </MobileShell>
  );
};

export const MobileMyDetail = () => {
  const { me } = useSignedIn();
  const clock = useClock();
  const { id } = useParams();
  const loaded = useMyBookings(me.uid);
  const booking = dataOr(loaded, []).find((b) => b.id === id);
  return (
    <MobileShell>
      <SubTop title="예약 상세" back="/my" backLabel="내 예약" />
      <div className="m-body">
        {loaded.kind === "loading" ? (
          <DetailSkeleton />
        ) : loaded.kind === "error" ? (
          <LoadError message="예약 정보를 불러오지 못했어요." retry={loaded.retry} />
        ) : booking ? (
          <MyBookingDetail key={booking.id} booking={booking} clock={clock} />
        ) : (
          <p className="hint">예약을 찾을 수 없어요. 이미 취소됐을 수 있어요.</p>
        )}
      </div>
    </MobileShell>
  );
};

export const MobileAdminNotice = () => {
  const { role } = useSignedIn();
  const user = role === "user";
  return (
    <MobileShell>
      <SubTop title="관리" back="/" backLabel="홈" />
      <div className="m-body">
        <section className="m-card m-notice">
          <h2 className="p-title">
            {user ? "관리자만 쓸 수 있는 메뉴예요" : "관리는 PC에서 해 주세요"}
          </h2>
          <p className="p-sub">
            {user
              ? "예약과 내 예약은 아래 탭에서 볼 수 있어요."
              : "예약 관리, 취소 기록, 권한, 인수인계는 화면이 넓은 PC에서만 제공해요."}
          </p>
          <Link className="btn btn-primary btn-lg btn-block" to="/">
            예약 화면으로
          </Link>
        </section>
      </div>
    </MobileShell>
  );
};
