import { useSession } from "../auth/session";
import { useOnline, useStalled } from "../hooks/connection";
import { Icon } from "./Icon";

export const ConnectionBanner = () => {
  const online = useOnline();
  const stalled = useStalled();
  const { session, signOut } = useSession();
  const signedIn = session.kind === "signedIn";
  if (online && !stalled) return null;
  return (
    <div className="conn-banner" role="alert">
      <Icon name="alert" />
      <span>
        {online
          ? `서버에 연결하지 못하고 있어요. 새로고침${signedIn ? "하거나 다시 로그인" : ""}해 보세요.`
          : "인터넷에 연결돼 있지 않아요."}
      </span>
      <div className="conn-actions">
        <button type="button" onClick={() => window.location.reload()}>
          새로고침
        </button>
        {online && signedIn && (
          <button type="button" onClick={() => void signOut()}>
            다시 로그인
          </button>
        )}
      </div>
    </div>
  );
};
