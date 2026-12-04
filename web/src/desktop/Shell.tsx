import { NavLink, Outlet } from "react-router";
import { useSession, useSignedIn } from "../auth/session";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";

const ROLE_LABEL = { admin: "관리자", super: "슈퍼 관리자" } as const;

export const DesktopShell = () => {
  const { me, role } = useSignedIn();
  const { signOut } = useSession();
  return (
    <div className="d-shell">
      <header className="topbar">
        <span className="brand">코웍스</span>
        <nav className="nav" aria-label="주 메뉴">
          <NavLink to="/" end>
            <Icon name="cal" />
            예약하기
          </NavLink>
          <NavLink to="/my">
            <Icon name="list" />내 예약
          </NavLink>
          {role !== "user" && (
            <NavLink to="/admin">
              <Icon name="shield" />
              관리
            </NavLink>
          )}
        </nav>
        <div className="spacer" />
        <div className="user">
          {role !== "user" && <span className={`role ${role}`}>{ROLE_LABEL[role]}</span>}
          <Avatar name={me.name} photoURL={me.photoURL} />
          {me.email}
          <button
            type="button"
            className="icon-btn"
            onClick={() => void signOut()}
            aria-label="로그아웃"
            title="로그아웃"
          >
            <Icon name="out" />
          </button>
        </div>
      </header>
      <Outlet />
    </div>
  );
};
