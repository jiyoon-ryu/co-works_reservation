import { FirebaseError } from "firebase/app";
import { type FormEvent, useState } from "react";
import { useSignedIn } from "../auth/session";
import { grantAdmin } from "../data/admins";
import type { AdminEntry } from "../data/schemas";
import { firebaseMessage } from "../hooks/useSubmitBooking";
import { dataOr } from "../hooks/useWatch";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { useToast } from "../ui/overlays";
import { LoadError, LoadingNote, TableError, TableRowsSkeleton } from "../ui/Skeleton";
import { useAdminData } from "./AdminLayout";
import { RevokeDialog, TransferDialog } from "./RoleDialogs";

const SCHOOL = /^[a-z0-9._%+-]+@korea\.ac\.kr$/;
const dateOnly = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

const GrantForm = ({
  admins,
  ready,
}: {
  readonly admins: readonly AdminEntry[];
  readonly ready: boolean;
}) => {
  const { me } = useSignedIn();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const target = email.trim().toLowerCase();
    if (!SCHOOL.test(target)) return setNote("@korea.ac.kr 이메일을 정확히 입력해 주세요.");
    if (admins.some((a) => a.email === target)) return setNote("이미 관리자인 계정이에요.");
    const label = name.trim() || target.split("@")[0] || target;
    try {
      await grantAdmin({ email: target, name: label, by: me.email });
      setEmail("");
      setName("");
      setNote(null);
      toast(`${label}님을 관리자로 추가했어요`);
    } catch (err) {
      if (err instanceof FirebaseError) setNote(firebaseMessage(err));
      else throw err;
    }
  };

  return (
    <form className="card stack" style={{ gap: 10 }} onSubmit={(e) => void submit(e)}>
      <h2 className="sub-h">관리자 추가</h2>
      <div className="add-row">
        <input
          className="input"
          type="email"
          placeholder="이름@korea.ac.kr"
          aria-label="추가할 관리자 이메일"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="input"
          style={{ maxWidth: 180 }}
          placeholder="이름 (선택)"
          aria-label="관리자 이름"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          관리자로 추가
        </button>
      </div>
      {note ? (
        <p className="hint-danger" role="status">
          {note}
        </p>
      ) : (
        <p className="hint">
          @korea.ac.kr 계정만 추가할 수 있어요. 추가된 사람이 그 계정으로 로그인하면 관리 메뉴가
          보여요.
        </p>
      )}
    </form>
  );
};

export const RolesPage = () => {
  const { me, role, superEmail } = useSignedIn();
  const { admins: loaded } = useAdminData();
  const admins = dataOr(loaded, []);
  const [dialog, setDialog] = useState<{
    readonly kind: "revoke" | "transfer";
    readonly target: AdminEntry;
  } | null>(null);
  const isSuper = role === "super";
  const sorted = admins.toSorted(
    (a, b) => Number(b.email === superEmail) - Number(a.email === superEmail),
  );

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>권한 관리</h1>
          <p>관리자는 슈퍼 관리자 1명과 관리자 여러 명으로 나뉘어요.</p>
        </div>
      </div>
      <div className="role-cards">
        <section className="card role-card">
          <span className="role super">슈퍼 관리자 · 1명</span>
          <ul>
            <li>
              <Icon name="check" />
              관리자가 할 수 있는 모든 일
            </li>
            <li>
              <Icon name="check" />
              관리자 추가와 권한 해제
            </li>
            <li>
              <Icon name="check" />
              다른 관리자에게 슈퍼 관리자 넘기기
            </li>
            <li>
              <Icon name="alert" />
              자기 권한은 해제할 수 없어요. 먼저 넘겨야 해요.
            </li>
          </ul>
        </section>
        <section className="card role-card">
          <span className="role admin">관리자 · 여러 명</span>
          <ul>
            <li>
              <Icon name="check" />
              전체 예약 보기 (이름·학번·이메일 그대로)
            </li>
            <li>
              <Icon name="check" />
              강제 취소, 취소 기록 보기
            </li>
            <li>
              <Icon name="minus" />
              권한은 바꿀 수 없어요
            </li>
          </ul>
        </section>
      </div>
      {isSuper ? (
        <GrantForm admins={admins} ready={loaded.kind === "ready"} />
      ) : (
        <div className="note">
          <Icon name="alert" />
          <span>권한 변경은 슈퍼 관리자만 할 수 있어요.</span>
        </div>
      )}
      {loaded.kind === "loading" && <LoadingNote label="관리자 목록을 불러오는 중이에요" />}
      <div className="table-wrap">
        <table aria-busy={loaded.kind === "loading"}>
          <thead>
            <tr>
              <th>관리자</th>
              <th>역할</th>
              <th>부여한 사람</th>
              <th>부여일</th>
              <th>
                <span className="sr">작업</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {loaded.kind === "loading" && (
              <TableRowsSkeleton rows={3} cols={[220, 84, 150, 90, 120]} />
            )}
            {loaded.kind === "error" && (
              <TableError cols={5}>
                <LoadError message="관리자 목록을 불러오지 못했어요." retry={loaded.retry} />
              </TableError>
            )}
            {sorted.map((a) => {
              const mine = a.email === me.email;
              const thisIsSuper = a.email === superEmail;
              return (
                <tr key={a.email}>
                  <td>
                    <div className="person">
                      <Avatar name={a.name} photoURL={mine ? me.photoURL : null} />
                      <div>
                        {a.name}
                        {mine && " (나)"}
                        <small>{a.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`role ${thisIsSuper ? "super" : "admin"}`}>
                      {thisIsSuper ? "슈퍼 관리자" : "관리자"}
                    </span>
                  </td>
                  <td>{a.grantedBy}</td>
                  <td>{a.grantedAt ? dateOnly.format(a.grantedAt.toDate()) : "-"}</td>
                  <td>
                    {isSuper && !thisIsSuper && (
                      <div className="cell-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setDialog({ kind: "transfer", target: a })}
                        >
                          슈퍼 관리자 넘기기
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-quiet btn-sm"
                          onClick={() => setDialog({ kind: "revoke", target: a })}
                        >
                          권한 해제
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="hint">
        권한은 Firestore 보안 규칙이 서버에서 다시 검사해요. 메뉴를 숨기는 것만으로는 막을 수
        없어요.
      </p>
      {dialog?.kind === "revoke" && (
        <RevokeDialog target={dialog.target} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "transfer" && (
        <TransferDialog target={dialog.target} onClose={() => setDialog(null)} />
      )}
    </>
  );
};
