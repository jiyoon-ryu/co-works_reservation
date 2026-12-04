import { FirebaseError } from "firebase/app";
import { useEffect, useState } from "react";
import { useSignedIn } from "../auth/session";
import { changeMyStudentId, readSavedStudentId } from "../data/bookings";
import { firebaseMessage, STUDENT_ID } from "../hooks/useSubmitBooking";
import { useToast } from "./overlays";

type Saved =
  | { readonly kind: "loading" }
  | { readonly kind: "failed" }
  | { readonly kind: "ready"; readonly value: string | null };

export const StudentIdCard = () => {
  const { me } = useSignedIn();
  const toast = useToast();
  const [saved, setSaved] = useState<Saved>({ kind: "loading" });
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    readSavedStudentId(me.uid).then(
      (value) => setSaved({ kind: "ready", value }),
      (e: unknown) => {
        if (!(e instanceof FirebaseError)) throw e;
        setSaved({ kind: "failed" });
      },
    );
  }, [me.uid]);

  if (saved.kind === "loading") return <p className="hint">학번을 불러오는 중이에요.</p>;
  if (saved.kind === "failed") {
    return <p className="hint-danger">학번을 불러오지 못했어요. 새로고침해 주세요.</p>;
  }

  const save = async (value: string) => {
    setBusy(true);
    try {
      const n = await changeMyStudentId(me.uid, value);
      setSaved({ kind: "ready", value });
      setDraft(null);
      toast(n ? `학번을 바꾸고 다가오는 예약 ${n}건에도 반영했어요` : "학번을 바꿨어요");
    } catch (e) {
      if (e instanceof FirebaseError) toast(firebaseMessage(e));
      else throw e;
    } finally {
      setBusy(false);
    }
  };

  const next = draft?.trim() ?? "";
  return (
    <div className="stack" style={{ gap: 10 }}>
      {draft === null ? (
        <div className="sid-row">
          <b>{saved.value ?? "아직 저장된 학번이 없어요"}</b>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setDraft(saved.value ?? "")}
          >
            {saved.value ? "수정" : "입력"}
          </button>
        </div>
      ) : (
        <div className="sid-row">
          <input
            className="input"
            inputMode="numeric"
            maxLength={10}
            aria-label="학번 (10자리)"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(null)}>
            취소
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy || !STUDENT_ID.test(next) || next === saved.value}
            onClick={() => void save(next)}
          >
            저장
          </button>
        </div>
      )}
      <p className="hint">
        고치면 다음 예약과 아직 끝나지 않은 내 예약에 함께 반영돼요. 지난 예약의 학번은 관리자에게
        요청하세요.
      </p>
    </div>
  );
};
