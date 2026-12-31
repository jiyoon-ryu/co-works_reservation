import { FirebaseError } from "firebase/app";
import {
  deleteUser,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
  type UserCredential,
} from "firebase/auth";
import { createContext, type ReactNode, use, useEffect, useRef, useState } from "react";
import { watchIsAdmin, watchSuperEmail } from "../data/admins";
import { personName } from "../domain/time";
import { auth, usingEmulators } from "../lib/firebase";

export type Role = "user" | "admin" | "super";
export const roleLabel = (role: Exclude<Role, "user">): string =>
  role === "super" ? "슈퍼 관리자" : "관리자";
export type Me = {
  readonly uid: string;
  readonly email: string;
  readonly name: string;
  readonly photoURL: string | null;
};
export type Session =
  | { readonly kind: "loading" }
  | { readonly kind: "signedOut"; readonly rejectedEmail: string | null }
  | {
      readonly kind: "signedIn";
      readonly me: Me;
      readonly role: Role;
      readonly superEmail: string | null;
    };

type SessionApi = {
  readonly session: Session;
  readonly signIn: () => Promise<void>;
  readonly signInForDev: (email: string, name: string) => Promise<void>;
  readonly signOut: () => Promise<void>;
};

const SCHOOL = /^[^@\s]+@korea\.ac\.kr$/i;
const isSchoolAccount = (u: User): boolean => u.emailVerified && SCHOOL.test(u.email ?? "");

const toMe = (u: User): Me => {
  const email = (u.email ?? "").toLowerCase();
  return {
    uid: u.uid,
    email,
    name: personName(u.displayName ?? "") || (email.split("@")[0] ?? email),
    photoURL: u.photoURL,
  };
};

const SessionContext = createContext<SessionApi | null>(null);

export const SessionProvider = ({ children }: { readonly children: ReactNode }) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [rejectedEmail, setRejectedEmail] = useState<string | null>(null);
  const [adminCheckedFor, setAdminCheckedFor] = useState<string | null>(null);
  const [superEmail, setSuperEmail] = useState<string | null>(null);
  const signingIn = useRef(false);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        if (u && !isSchoolAccount(u)) {
          if (signingIn.current) return;
          setRejectedEmail(u.email);
          void signOut(auth);
          return;
        }
        setUser(u);
      }),
    [],
  );

  const email = user ? toMe(user).email : null;
  useEffect(() => {
    if (!email) return undefined;
    return watchIsAdmin(
      email,
      (yes) => setAdminCheckedFor(yes ? email : null),
      () => setAdminCheckedFor(null),
    );
  }, [email]);
  const isAdmin = email !== null && adminCheckedFor === email;
  useEffect(() => {
    if (!isAdmin) return undefined;
    return watchSuperEmail(setSuperEmail, () => setSuperEmail(null));
  }, [isAdmin]);

  const session: Session =
    user === undefined
      ? { kind: "loading" }
      : user === null
        ? { kind: "signedOut", rejectedEmail }
        : {
            kind: "signedIn",
            me: toMe(user),
            role: !isAdmin ? "user" : superEmail === toMe(user).email ? "super" : "admin",
            superEmail: isAdmin ? superEmail : null,
          };

  /**
   * 학교 밖 도메인의 계정이 이번 로그인으로 막 생겼다면 Auth에 기록이 남지 않게 지운다.
   * 이미 있던 계정(예: 기존 admin.html의 이메일/비밀번호 관리자)과 학교 도메인 계정은 지우지 않는다.
   * 로그아웃은 runSignIn의 finally가 맡는다.
   */
  const deleteNewOutsider = async (cred: UserCredential): Promise<void> => {
    if (isSchoolAccount(cred.user)) return;
    setRejectedEmail(cred.user.email);
    const triedEmail = cred.user.email;
    const outsideDomain = triedEmail !== null && !SCHOOL.test(triedEmail);
    if (!outsideDomain || !getAdditionalUserInfo(cred)?.isNewUser) return;
    try {
      await deleteUser(cred.user);
    } catch (e) {
      if (!(e instanceof FirebaseError)) throw e;
      console.warn("[auth] 학교 밖 계정을 지우지 못해 로그아웃만 해요", e.code);
    }
  };

  // 로그인하는 동안에는 위 구독이 학교 밖 계정을 건드리지 않는다. 끝난 뒤 남아 있는 학교 밖 세션은
  // (삭제 실패, 취소, 로그인 중 다른 탭의 로그인 포함) finally에서 모두 로그아웃한다.
  const runSignIn = async (attempt: () => Promise<UserCredential>): Promise<void> => {
    if (signingIn.current) return;
    setRejectedEmail(null);
    signingIn.current = true;
    try {
      await deleteNewOutsider(await attempt());
    } finally {
      signingIn.current = false;
      const left = auth.currentUser;
      if (left && !isSchoolAccount(left)) {
        setRejectedEmail(left.email);
        await signOut(auth);
      }
    }
  };

  const api: SessionApi = {
    session,
    signIn: () =>
      runSignIn(() => {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ hd: "korea.ac.kr", prompt: "select_account" });
        return signInWithPopup(auth, provider);
      }),
    signInForDev: async (devEmail, name) => {
      if (!usingEmulators) return;
      const token = JSON.stringify({ sub: devEmail, email: devEmail, email_verified: true, name });
      await runSignIn(() => signInWithCredential(auth, GoogleAuthProvider.credential(token)));
    },
    signOut: () => signOut(auth),
  };

  return <SessionContext value={api}>{children}</SessionContext>;
};

export const useSession = (): SessionApi => {
  const api = use(SessionContext);
  if (api === null) throw new Error("useSession must be used inside SessionProvider");
  return api;
};

export const useSignedIn = (): {
  readonly me: Me;
  readonly role: Role;
  readonly superEmail: string | null;
} => {
  const { session } = useSession();
  if (session.kind !== "signedIn") throw new Error("useSignedIn used before sign-in");
  return session;
};
