import { FirebaseError } from "firebase/app";
import { useEffect, useState } from "react";
import { useSignedIn } from "../auth/session";
import { changeMyStudentId, readSavedStudentId } from "../data/bookings";
import { firebaseMessage, STUDENT_ID } from "../hooks/useSubmitBooking";
import { useToast } from "./overlays";
import { Bone, LoadError, LoadingNote } from "./Skeleton";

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
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    readSavedStudentId(me.uid).then(
      (value) => setSaved({ kind: "ready", value }),
      (e: unknown) => {
        if (!(e instanceof FirebaseError)) throw e;
        setSaved({ kind: "failed" });
      },
    );
  }, [me.uid, attempt]);

  if (saved.kind === "loading") {
    return (
      <div className="sid-row" aria-busy="true">
        <LoadingNote label="학번을 불러오는 중이에요" />
        <Bone w={112} h={18} />
        <Bone w={52} h={30} r={8} />
      </div>
    );
  }
  if (saved.kind === "failed") {
    return (
      <LoadError
        message="학번을 불러오지 못했어요."
        retry={() => {
          setSaved({ kind: "loading" });
          setAttempt((n) => n + 1);
        }}
      />
    );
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
