import { Navigate, Route, Routes } from "react-router";
import { useSession } from "./auth/session";
import { DesktopHome } from "./desktop/HomePage";
import { DesktopMy } from "./desktop/MyPage";
import { DesktopShell } from "./desktop/Shell";
import { useLayout } from "./hooks/env";
import { LoginPage } from "./ui/LoginPage";

const DesktopRoutes = () => (
  <Routes>
    <Route element={<DesktopShell />}>
      <Route index element={<DesktopHome />} />
      <Route path="my" element={<DesktopMy />} />
      <Route path="my/:id" element={<DesktopMy />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export const App = () => {
  const { session } = useSession();
  const layout = useLayout();
  switch (session.kind) {
    case "loading":
      return null;
    case "signedOut":
      return <LoginPage />;
    case "signedIn":
      return <div id="app">{layout === "desktop" ? <DesktopRoutes /> : <DesktopRoutes />}</div>;
    default: {
      const unreachable: never = session;
      return unreachable;
    }
  }
};
