import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { createContext, type ReactNode, use, useEffect, useState } from "react";
import { watchIsAdmin, watchSuperEmail } from "../data/admins";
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
    name: u.displayName ?? email.split("@")[0] ?? email,
    photoURL: u.photoURL,
  };
};

const SessionContext = createContext<SessionApi | null>(null);

export const SessionProvider = ({ children }: { readonly children: ReactNode }) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [rejectedEmail, setRejectedEmail] = useState<string | null>(null);
  const [adminCheckedFor, setAdminCheckedFor] = useState<string | null>(null);
  const [superEmail, setSuperEmail] = useState<string | null>(null);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        if (u && !isSchoolAccount(u)) {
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

  const api: SessionApi = {
    session,
    signIn: async () => {
      setRejectedEmail(null);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ hd: "korea.ac.kr", prompt: "select_account" });
      await signInWithPopup(auth, provider);
    },
    signInForDev: async (devEmail, name) => {
      if (!usingEmulators) return;
      setRejectedEmail(null);
      const token = JSON.stringify({ sub: devEmail, email: devEmail, email_verified: true, name });
      await signInWithCredential(auth, GoogleAuthProvider.credential(token));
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
