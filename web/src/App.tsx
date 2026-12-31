import { Navigate, Route, Routes } from "react-router";
import { AdminLayout } from "./admin/AdminLayout";
import { HandoverPage } from "./admin/HandoverPage";
import { LogsPage } from "./admin/LogsPage";
import { ReservationsPage } from "./admin/ReservationsPage";
import { RolesPage } from "./admin/RolesPage";
import { useSession } from "./auth/session";
import { DesktopBoot } from "./desktop/Boot";
import { DesktopHome } from "./desktop/HomePage";
import { DesktopMy } from "./desktop/MyPage";
import { DesktopShell } from "./desktop/Shell";
import { detectOs, inKakaoTalk, useClock, useLayout } from "./hooks/env";
import { MobileBoot } from "./mobile/Boot";
import { MobileDay } from "./mobile/DayPage";
import { MobileGuestHome, MobileHome } from "./mobile/HomePage";
import { MobileAdminNotice, MobileDone, MobileMy, MobileMyDetail } from "./mobile/pages";
import { ConnectionBanner } from "./ui/ConnectionBanner";
import { LoginPage } from "./ui/LoginPage";

const DesktopRoutes = () => (
  <Routes>
    <Route element={<DesktopShell />}>
      <Route index element={<DesktopHome />} />
      <Route path="day/:date" element={<DesktopHome />} />
      <Route path="my" element={<DesktopMy />} />
      <Route path="my/:id" element={<DesktopMy />} />
      <Route path="admin" element={<AdminLayout />}>
        <Route index element={<ReservationsPage />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="roles" element={<RolesPage />} />
        <Route path="handover" element={<HandoverPage />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

const MobileRoutes = () => (
  <Routes>
    <Route index element={<MobileHome />} />
    <Route path="day/:date" element={<MobileDay />} />
    <Route path="done" element={<MobileDone />} />
    <Route path="my" element={<MobileMy />} />
    <Route path="my/:id" element={<MobileMyDetail />} />
    <Route path="admin/*" element={<MobileAdminNotice />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

/** 로그인하지 않아도 예약 현황은 볼 수 있다. 나머지 주소에서는 그 자리에서 로그인하고 이어 간다. */
const DesktopGuestRoutes = () => (
  <Routes>
    <Route element={<DesktopShell />}>
      <Route index element={<DesktopHome />} />
      <Route path="day/:date" element={<DesktopHome />} />
    </Route>
    <Route path="*" element={<LoginPage />} />
  </Routes>
);

const MobileGuestRoutes = () => (
  <Routes>
    <Route index element={<MobileGuestHome />} />
    <Route path="day/:date" element={<MobileDay />} />
    <Route path="*" element={<LoginPage />} />
  </Routes>
);

/** 카카오톡 안에서는 로그인할 수 없으므로, 로그인 화면으로 가는 길 없이 하루 예약 현황만 보여 준다. */
const KakaoGuestRoutes = () => {
  const { today } = useClock();
  return (
    <Routes>
      <Route path="day/:date" element={<MobileDay />} />
      <Route path="*" element={<Navigate to={`/day/${today}`} replace />} />
    </Routes>
  );
};

export const App = () => {
  const { session } = useSession();
  const layout = useLayout();
  const mobileClass = `m os-${detectOs()}`;
  switch (session.kind) {
    case "loading":
      return layout === "desktop" ? (
        <div id="app">
          <DesktopBoot />
        </div>
      ) : (
        <div id="app" className={mobileClass}>
          <MobileBoot />
        </div>
      );
    case "signedOut":
      return inKakaoTalk() ? (
        <div id="app" className={mobileClass}>
          <KakaoGuestRoutes />
          <ConnectionBanner />
        </div>
      ) : layout === "desktop" ? (
        <div id="app">
          <DesktopGuestRoutes />
          <ConnectionBanner />
        </div>
      ) : (
        <div id="app" className={mobileClass}>
          <MobileGuestRoutes />
          <ConnectionBanner />
        </div>
      );
    case "signedIn":
      return layout === "desktop" ? (
        <div id="app">
          <DesktopRoutes />
          <ConnectionBanner />
        </div>
      ) : (
        <div id="app" className={mobileClass}>
          <MobileRoutes />
          <ConnectionBanner />
        </div>
      );
    default: {
      const unreachable: never = session;
      return unreachable;
    }
  }
};
