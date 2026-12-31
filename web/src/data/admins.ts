import {
  collection,
  doc,
  type FirestoreError,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
  type WriteBatch,
  writeBatch,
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
  type RoleLog,
  roleLogSchema,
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

export const watchRoleLogs = (onData: (list: RoleLog[]) => void, onError: OnError): Unsubscribe =>
  listenQuery(
    query(collection(db, "roleLogs"), orderBy("at", "desc")),
    (snap) => onData(parseDocs(roleLogSchema, snap.docs)),
    onError,
  );

export const watchHandover = (onData: (done: number[]) => void, onError: OnError): Unsubscribe =>
  listenDoc(
    doc(db, "meta", "handover"),
    (snap) => onData(parseDoc(handoverSchema, snap)?.done ?? []),
    onError,
  );

export type Grant = { readonly email: string; readonly name: string; readonly by: string };

/** 권한 변경 기록을 같은 배치에 남기고 ID를 돌려준다. 규칙이 meta/roles.lastLog로 기록 없는 변경을 막는다. */
const logRole = (batch: WriteBatch, action: RoleLog["action"], target: string, by: string) => {
  const log = doc(collection(db, "roleLogs"));
  batch.set(log, { action, target, by, at: serverTimestamp() });
  return log.id;
};

export const grantAdmin = ({ email, name, by }: Grant): Promise<void> => {
  const batch = writeBatch(db);
  batch.set(doc(db, "admins", email), { name, grantedBy: by, grantedAt: serverTimestamp() });
  batch.update(doc(db, "meta", "roles"), {
    lastLog: logRole(batch, "grant", email, by),
    updatedAt: serverTimestamp(),
  });
  return batch.commit();
};

export const revokeAdmin = (email: string, by: string): Promise<void> => {
  const batch = writeBatch(db);
  batch.delete(doc(db, "admins", email));
  batch.update(doc(db, "meta", "roles"), {
    lastLog: logRole(batch, "revoke", email, by),
    updatedAt: serverTimestamp(),
  });
  return batch.commit();
};

export const transferSuper = (email: string, by: string): Promise<void> => {
  const batch = writeBatch(db);
  batch.update(doc(db, "meta", "roles"), {
    superEmail: email,
    lastLog: logRole(batch, "transfer", email, by),
    updatedAt: serverTimestamp(),
  });
  return batch.commit();
};

export const saveHandover = (done: readonly number[], by: string): Promise<void> =>
  setDoc(doc(db, "meta", "handover"), {
    done: [...done],
    updatedBy: by,
    updatedAt: serverTimestamp(),
  });
