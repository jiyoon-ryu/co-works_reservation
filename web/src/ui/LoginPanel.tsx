import { FirebaseError } from "firebase/app";
import { type FormEvent, useState } from "react";
import { useSession } from "../auth/session";
import { inInstagram } from "../hooks/env";
import { usingEmulators } from "../lib/firebase";
import { GoogleMark, Icon } from "./Icon";

const popupClosed = (e: unknown): boolean =>
  e instanceof FirebaseError &&
  (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request");

type Props = {
  /** Google 창을 열기 직전에 부른다. 로그인하면 화면이 새로 그려지므로 고른 시간을 주소에 남길 때 쓴다. */
  readonly onStart?: () => void;
};

/** 로그인 버튼과 로그인 오류 안내. 로그인 화면과 예약하려는 자리에서 함께 쓴다. */
export const LoginPanel = ({ onStart }: Props) => {
  const { session, signIn, signInForDev } = useSession();
  const [error, setError] = useState<string | null>(null);
  const rejected = session.kind === "signedOut" ? session.rejectedEmail : null;

  const google = async () => {
    setError(null);
    onStart?.();
    try {
      await signIn();
    } catch (e) {
      if (popupClosed(e)) return;
      if (e instanceof FirebaseError) {
        setError(`로그인하지 못했어요 (${e.code})`);
        return;
      }
      throw e;
    }
  };

  const dev = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onStart?.();
    const form = new FormData(e.currentTarget);
    const text = (key: string): string => {
      const v = form.get(key);
      return typeof v === "string" ? v.trim() : "";
    };
    await signInForDev(text("email"), text("name"));
  };

  return (
    <>
      {rejected && (
        <div className="alert" role="alert">
          <Icon name="alert" />
          <div>
            <b>학교 계정이 아니에요</b>
            {rejected}으로는 이용할 수 없어요. @korea.ac.kr 계정으로 다시 로그인해 주세요.
          </div>
        </div>
      )}
      {error && (
        <div className="alert" role="alert">
          <Icon name="alert" />
          <div>{error}</div>
        </div>
      )}
      {inInstagram() ? (
        <div className="alert" role="alert">
          <Icon name="alert" />
          <div>
            <b>인스타그램 안에서는 로그인할 수 없어요</b>
            화면 위 ⋯ 메뉴에서 '외부 브라우저에서 열기'를 누른 뒤 로그인해 주세요. 메뉴가 없으면
            Safari나 Chrome에 {window.location.host} 주소를 입력해 주세요.
          </div>
        </div>
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          <button type="button" className="btn btn-google btn-block" onClick={() => void google()}>
            <GoogleMark /> 고려대 Google 계정으로 계속하기
          </button>
          <p className="hint" style={{ textAlign: "center" }}>
            @korea.ac.kr 계정만 로그인할 수 있어요.
          </p>
        </div>
      )}
      {usingEmulators && (
        <form className="card stack" style={{ gap: 10 }} onSubmit={(e) => void dev(e)}>
          <b>개발용 로그인 (에뮬레이터)</b>
          <input
            className="input"
            name="email"
            defaultValue="minsu22@korea.ac.kr"
            aria-label="이메일"
          />
          <input className="input" name="name" defaultValue="김민수" aria-label="이름" />
          <button type="submit" className="btn btn-secondary">
            이 계정으로 들어가기
          </button>
        </form>
      )}
    </>
  );
};
