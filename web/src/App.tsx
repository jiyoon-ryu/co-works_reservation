import { Navigate, Route, Routes } from "react-router";
import { AdminLayout } from "./admin/AdminLayout";
import { HandoverPage } from "./admin/HandoverPage";
import { LogsPage } from "./admin/LogsPage";
import { ReservationsPage } from "./admin/ReservationsPage";
import { RolesPage } from "./admin/RolesPage";
import { useSession } from "./auth/session";
import { DesktopHome } from "./desktop/HomePage";
import { DesktopMy } from "./desktop/MyPage";
import { DesktopShell } from "./desktop/Shell";
import { detectOs, inKakaoTalk, useClock, useLayout } from "./hooks/env";
import { MobileDay } from "./mobile/DayPage";
import { MobileHome } from "./mobile/HomePage";
import { MobileAdminNotice, MobileDone, MobileMy, MobileMyDetail } from "./mobile/pages";
import { DesktopBoot, MobileBoot } from "./ui/BootSkeleton";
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

/** 카카오톡 안에서는 로그인할 수 없으므로, 로그인 화면 대신 하루 예약 현황을 보여 준다. */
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
      ) : (
        <div id="app" className={layout === "mobile" ? mobileClass : undefined}>
          <LoginPage />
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
