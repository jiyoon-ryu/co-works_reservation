import { FirebaseError } from "firebase/app";
import { useState } from "react";
import { useSignedIn } from "../auth/session";
import { revokeAdmin, transferSuper } from "../data/admins";
import type { AdminEntry } from "../data/schemas";
import { firebaseMessage } from "../hooks/useSubmitBooking";
import { Dialog, useToast } from "../ui/overlays";

type Props = { readonly target: AdminEntry; readonly onClose: () => void };

const useRun = (onClose: () => void) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await task();
      toast(done);
      onClose();
    } catch (e) {
      setBusy(false);
      if (e instanceof FirebaseError) toast(firebaseMessage(e));
      else throw e;
    }
  };
  return { busy, run };
};

export const RevokeDialog = ({ target, onClose }: Props) => {
  const { me } = useSignedIn();
  const { busy, run } = useRun(onClose);
  return (
    <Dialog
      title="관리자 권한을 해제할까요?"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            돌아가기
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() =>
              void run(
                () => revokeAdmin(target.email, me.email),
                `${target.name}님의 관리자 권한을 해제했어요`,
              )
            }
          >
            권한 해제
          </button>
        </>
      }
    >
      <p>
        {target.name}({target.email})님은 더 이상 관리 메뉴를 볼 수 없어요. 예약 기능은 그대로 쓸 수
        있어요.
      </p>
    </Dialog>
  );
};

export const TransferDialog = ({ target, onClose }: Props) => {
  const { me } = useSignedIn();
  const { busy, run } = useRun(onClose);
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === target.email;
  return (
    <Dialog
      title="슈퍼 관리자를 넘길까요?"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            돌아가기
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy || !matches}
            onClick={() =>
              void run(
                () => transferSuper(target.email, me.email),
                `${target.name}님이 새 슈퍼 관리자가 됐어요`,
              )
            }
          >
            넘기기
          </button>
        </>
      }
    >
      <p>
        {target.name}({target.email})님이 새 슈퍼 관리자가 되고, 나는 관리자로 바뀌어요. 그 뒤로
        권한을 바꾸거나 되돌리는 일은 {target.name}님만 할 수 있어요.
      </p>
      <div className="field">
        <label className="label" htmlFor="confirm-email">
          확인을 위해 {target.email}을 입력하세요
        </label>
        <input
          id="confirm-email"
          className="input"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </div>
    </Dialog>
  );
};
