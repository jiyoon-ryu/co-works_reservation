import { useSyncExternalStore } from "react";

// Firestore 구독은 서버가 확인한 스냅숏만 화면에 넘기므로(data/listen.ts), 연결이나 인증이 막히면
// 오류 없이 로딩만 이어진다. 기다리는 구독 중 하나라도 이만큼 넘으면 막혔다고 본다.
const STALL_MS = 10_000;

const waiting = new Map<symbol, number>();
const listeners = new Set<() => void>();
let stalled = false;

const recompute = () => {
  const now = Date.now();
  const next = [...waiting.values()].some((since) => now - since >= STALL_MS);
  if (next === stalled) return;
  stalled = next;
  for (const l of listeners) l();
};

/** 구독이 첫 서버 응답을 기다리기 시작할 때 부르고, 돌려받은 함수로 끝낸다. */
export const trackWaiting = (): (() => void) => {
  const id = Symbol("waiting");
  waiting.set(id, Date.now());
  const timer = setTimeout(recompute, STALL_MS);
  return () => {
    clearTimeout(timer);
    waiting.delete(id);
    recompute();
  };
};

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
};

export const useStalled = (): boolean => useSyncExternalStore(subscribe, () => stalled);

const subscribeOnline = (onChange: () => void) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

export const useOnline = (): boolean =>
  useSyncExternalStore(subscribeOnline, () => navigator.onLine);
