import {
  collection,
  deleteDoc,
  doc,
  type FirestoreError,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
  updateDoc,
} from "firebase/firestore";
import { listenDoc, listenQuery } from "./listen";
import { db } from "../lib/firebase";
import {
  type AdminEntry,
  adminSchema,
  type CancelLog,
  cancelLogSchema,
  handoverSchema,
  parseDoc,
  parseDocs,
  rolesSchema,
} from "./schemas";

type OnError = (e: FirestoreError) => void;

export const watchIsAdmin = (
  email: string,
  onData: (isAdmin: boolean) => void,
  onError: OnError,
): Unsubscribe => listenDoc(doc(db, "admins", email), (snap) => onData(snap.exists()), onError);

export const watchSuperEmail = (
  onData: (email: string | null) => void,
  onError: OnError,
): Unsubscribe =>
  listenDoc(
    doc(db, "meta", "roles"),
    (snap) => onData(parseDoc(rolesSchema, snap)?.superEmail ?? null),
    onError,
  );

export const watchAdmins = (onData: (list: AdminEntry[]) => void, onError: OnError): Unsubscribe =>
  listenQuery(
    collection(db, "admins"),
    (snap) =>
      onData(parseDocs(adminSchema, snap.docs).map(({ id, ...rest }) => ({ ...rest, email: id }))),
    onError,
  );

export const watchCancelLogs = (
  onData: (list: CancelLog[]) => void,
  onError: OnError,
): Unsubscribe =>
  listenQuery(
    query(collection(db, "cancelLogs"), orderBy("at", "desc")),
    (snap) => onData(parseDocs(cancelLogSchema, snap.docs)),
    onError,
  );

export const watchHandover = (onData: (done: number[]) => void, onError: OnError): Unsubscribe =>
  listenDoc(
    doc(db, "meta", "handover"),
    (snap) => onData(parseDoc(handoverSchema, snap)?.done ?? []),
    onError,
  );

export type Grant = { readonly email: string; readonly name: string; readonly by: string };

export const grantAdmin = ({ email, name, by }: Grant): Promise<void> =>
  setDoc(doc(db, "admins", email), { name, grantedBy: by, grantedAt: serverTimestamp() });

export const revokeAdmin = (email: string): Promise<void> => deleteDoc(doc(db, "admins", email));

export const transferSuper = (email: string): Promise<void> =>
  updateDoc(doc(db, "meta", "roles"), { superEmail: email, updatedAt: serverTimestamp() });

export const saveHandover = (done: readonly number[], by: string): Promise<void> =>
  setDoc(doc(db, "meta", "handover"), {
    done: [...done],
    updatedBy: by,
    updatedAt: serverTimestamp(),
  });
