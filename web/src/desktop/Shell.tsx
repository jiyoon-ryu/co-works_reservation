import { Link, NavLink, Outlet } from "react-router";
import { roleLabel, useSession } from "../auth/session";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";

export const MainNav = ({ staff = false }: { readonly staff?: boolean }) => (
  <nav className="nav" aria-label="주 메뉴">
    <NavLink to="/" end>
      <Icon name="cal" />
      예약하기
    </NavLink>
    <NavLink to="/my">
      <Icon name="list" />내 예약
    </NavLink>
    {staff && (
      <NavLink to="/admin">
        <Icon name="shield" />
        관리
      </NavLink>
    )}
  </nav>
);

export const DesktopShell = () => {
  const { session, signOut } = useSession();
  const user = session.kind === "signedIn" ? session : null;
  return (
    <div className="d-shell">
      <header className="topbar">
        <span className="brand">코웍스</span>
        <MainNav staff={user !== null && user.role !== "user"} />
        <div className="spacer" />
        {user ? (
          <div className="user">
            {user.role !== "user" && (
              <span className={`role ${user.role}`}>{roleLabel(user.role)}</span>
            )}
            <Avatar name={user.me.name} photoURL={user.me.photoURL} />
            {user.me.email}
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
        ) : (
          <Link className="btn btn-secondary btn-sm" to="/login">
            로그인
          </Link>
        )}
      </header>
      <Outlet />
    </div>
  );
};
