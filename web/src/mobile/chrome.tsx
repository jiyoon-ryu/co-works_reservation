import type { ReactNode } from "react";
import { Link, NavLink } from "react-router";
import { detectOs } from "../hooks/env";
import { Icon } from "../ui/Icon";

export const RootTop = ({
  title,
  right,
  brand = false,
}: {
  readonly title: string;
  readonly right?: ReactNode;
  /** 화면 제목이 아니라 서비스 이름이면 OS와 상관없이 굵게 쓴다. */
  readonly brand?: boolean;
}) => (
  <header className="m-top large">
    <h1 className={brand ? "brand" : undefined}>{title}</h1>
    <div className="actions-r">{right}</div>
  </header>
);

export const SubTop = ({
  title,
  back,
  backLabel,
  right,
}: {
  readonly title: string;
  /** 없으면 뒤로 가기 버튼을 그리지 않는다. */
  readonly back?: string | undefined;
  readonly backLabel: string;
  readonly right?: ReactNode;
}) => (
  <header className="m-top sub">
    {back !== undefined && (
      <Link className="gbtn back" to={back} aria-label={`뒤로: ${backLabel}`}>
        <Icon name={detectOs() === "android" ? "arrowL" : "chevL"} />
      </Link>
    )}
    <h1>{title}</h1>
    <div className="actions-r">{right}</div>
  </header>
);

export const TabBar = () => (
  <nav className="tabbar" aria-label="주 메뉴">
    <NavLink to="/" end>
      <span className="ind">
        <Icon name="cal" />
      </span>
      <span>예약</span>
    </NavLink>
    <NavLink to="/my">
      <span className="ind">
        <Icon name="list" />
      </span>
      <span>내 예약</span>
    </NavLink>
  </nav>
);

type ShellProps = {
  readonly children: ReactNode;
  readonly tabs?: boolean;
  readonly bar?: ReactNode;
  readonly withBar?: boolean;
};

export const MobileShell = ({ children, tabs = false, bar, withBar = false }: ShellProps) => (
  <>
    <div className={`m-shell ${withBar ? "has-bar" : tabs ? "" : "no-tab"}`}>{children}</div>
    {bar}
    {tabs && <TabBar />}
  </>
);
