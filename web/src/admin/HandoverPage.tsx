import { FirebaseError } from "firebase/app";
import { useSignedIn } from "../auth/session";
import { saveHandover } from "../data/admins";
import { firebaseMessage } from "../hooks/useSubmitBooking";
import { dataOr } from "../hooks/useWatch";
import { useToast } from "../ui/overlays";
import { Bone, LoadError } from "../ui/Skeleton";
import { useAdminData } from "./AdminLayout";
import { HANDOVER_STEPS, type HandoverStep } from "./handoverSteps";

export const HandoverPage = () => {
  const { me } = useSignedIn();
  const { handoverDone } = useAdminData();
  const toast = useToast();
  const ready = handoverDone.kind === "ready";
  const done = new Set(dataOr(handoverDone, []));

  const toggle = async (i: number) => {
    const next = new Set(done);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    try {
      await saveHandover(
        [...next].sort((a, b) => a - b),
        me.email,
      );
    } catch (e) {
      if (e instanceof FirebaseError) toast(firebaseMessage(e));
      else throw e;
    }
  };

  const group = (where: HandoverStep["where"]) =>
    HANDOVER_STEPS.map((step, i) =>
      step.where !== where ? null : (
        <label key={step.title} className={`step ${done.has(i) ? "is-done" : ""}`}>
          <input
            type="checkbox"
            checked={done.has(i)}
            disabled={!ready}
            onChange={() => void toggle(i)}
          />
          <div>
            <b>
              {i + 1}. {step.title}
            </b>
            <p>{step.detail}</p>
          </div>
        </label>
      ),
    );

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>인수인계</h1>
          <p>
            담당자가 바뀔 때 순서대로 진행하세요. 저장소 README의 '관리자 권한과 인수인계'와 같은
            내용이에요.
          </p>
        </div>
        <div className="tools">
          {ready ? (
            <span className="hint">
              {done.size}/{HANDOVER_STEPS.length} 완료
            </span>
          ) : (
            <Bone w={56} h={12} />
          )}
        </div>
      </div>
      {handoverDone.kind === "error" && (
        <LoadError message="진행 상황을 불러오지 못했어요." retry={handoverDone.retry} />
      )}
      <div className={ready ? "progress" : "progress sk-fill"} aria-hidden="true">
        {ready && (
          <i style={{ width: `${Math.round((done.size / HANDOVER_STEPS.length) * 100)}%` }} />
        )}
      </div>
      <section>
        <div className="section-title">앱 안에서</div>
        <div className="list">{group("app")}</div>
      </section>
      <section>
        <div className="section-title">앱 밖에서 (콘솔 · 계정)</div>
        <div className="list">{group("outside")}</div>
      </section>
      <section className="card stack" style={{ gap: 8 }}>
        <h2 className="sub-h">알아 둘 것</h2>
        <ul className="rules">
          <li>슈퍼 관리자는 항상 1명이에요. 그만두는 사람은 해제되기 전에 반드시 넘겨야 해요.</li>
          <li>
            보안 규칙(<code>firestore.rules</code>)은 자동 배포되지 않아요. 바꿨다면{" "}
            <code>firebase deploy --only firestore:rules</code>로 직접 배포하세요.
          </li>
          <li>체크 표시는 관리자끼리 공유되는 진행 메모예요. 실제 권한은 바꾸지 않아요.</li>
        </ul>
      </section>
    </>
  );
};
