import type { FirestoreError, Unsubscribe } from "firebase/firestore";
import { useEffect, useEffectEvent, useState } from "react";

export type Loadable<T> =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly data: T }
  | { readonly kind: "error"; readonly error: FirestoreError };

export type Subscribe<T> = (
  onData: (d: T) => void,
  onError: (e: FirestoreError) => void,
) => Unsubscribe;

const LOADING = { kind: "loading" } as const;

/** Firestore 실시간 구독. key가 바뀌면 다시 구독하고, subscribe가 null이면 구독하지 않는다. */
export const useWatch = <T>(key: string, subscribe: Subscribe<T> | null): Loadable<T> => {
  const [latest, setLatest] = useState<{
    readonly key: string;
    readonly value: Loadable<T>;
  } | null>(null);
  const start = useEffectEvent((forKey: string) =>
    subscribe?.(
      (data) => setLatest({ key: forKey, value: { kind: "ready", data } }),
      (error) => setLatest({ key: forKey, value: { kind: "error", error } }),
    ),
  );
  useEffect(() => start(key), [key]);
  return latest?.key === key ? latest.value : LOADING;
};

export const dataOr = <T>(l: Loadable<T>, fallback: T): T =>
  l.kind === "ready" ? l.data : fallback;
