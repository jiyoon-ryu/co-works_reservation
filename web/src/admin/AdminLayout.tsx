import type { ReactNode } from "react";
import { Link, NavLink, Outlet, useOutletContext } from "react-router";
import { roleLabel, useSignedIn } from "../auth/session";
import { watchAdmins, watchCancelLogs, watchHandover } from "../data/admins";
import type { AdminEntry, CancelLog } from "../data/schemas";
import { type Loadable, useWatch } from "../hooks/useWatch";
import { Avatar } from "../ui/Avatar";
import { Icon, type IconName } from "../ui/Icon";
import { Bone } from "../ui/Skeleton";
import { HANDOVER_STEPS } from "./handoverSteps";

export type AdminData = {
  readonly admins: Loadable<readonly AdminEntry[]>;
  readonly logs: Loadable<readonly CancelLog[]>;
  readonly handoverDone: Loadable<readonly number[]>;
};

export const useAdminData = (): AdminData => useOutletContext<AdminData>();

const SECTIONS: readonly (readonly [string, string, IconName])[] = [
  ["", "예약 관리", "cal"],
  ["logs", "취소 기록", "text"],
  ["roles", "권한 관리", "shield"],
  ["handover", "인수인계", "list"],
];

const countOf = <T,>(l: Loadable<readonly T[]>, show: (n: number) => string): ReactNode =>
  l.kind === "ready" ? show(l.data.length) : l.kind === "loading" ? <Bone w={18} h={10} /> : "";

export const AdminLayout = () => {
  const { me, role } = useSignedIn();
  const staff = role !== "user";
  const admins = useWatch(staff ? "admins" : "none", staff ? watchAdmins : null);
  const logs = useWatch(staff ? "logs" : "none", staff ? watchCancelLogs : null);
  const handoverDone = useWatch(staff ? "handover" : "none", staff ? watchHandover : null);

  if (role === "user") {
    return (
      <main className="d-page">
        <div className="card stack" style={{ maxWidth: 520, margin: "40px auto" }}>
          <h1 className="p-title">관리자만 볼 수 있는 페이지예요</h1>
          <p className="p-sub">권한이 필요하면 슈퍼 관리자에게 요청하세요.</p>
          <Link className="btn btn-primary" to="/">
            예약 화면으로
          </Link>
        </div>
      </main>
    );
  }

  const count = (key: string): ReactNode => {
    if (key === "logs") return countOf(logs, String);
    if (key === "roles") return countOf(admins, String);
    if (key === "handover") return countOf(handoverDone, (n) => `${n}/${HANDOVER_STEPS.length}`);
    return "";
  };
  const data: AdminData = { admins, logs, handoverDone };

  return (
    <div className="ad">
      <aside className="ad-nav">
        <div className="ad-who">
          <Avatar name={me.name} photoURL={me.photoURL} size="lg" />
          <div>
            <b>{me.name}</b>
            <span className={`role ${role}`}>{roleLabel(role)}</span>
          </div>
        </div>
        <nav className="ad-links" aria-label="관리 메뉴">
          {SECTIONS.map(([key, title, icon]) => (
            <NavLink key={key} to={key ? `/admin/${key}` : "/admin"} end>
              <Icon name={icon} />
              {title}
              <span className="count">{count(key)}</span>
            </NavLink>
          ))}
        </nav>
        <p className="hint ad-foot">관리 기능은 PC에서만 제공해요.</p>
      </aside>
      <main className="ad-main">
        <Outlet context={data} />
      </main>
    </div>
  );
};
