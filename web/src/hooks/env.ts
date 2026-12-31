import { useEffect, useState } from "react";
import { type Clock, seoulClock } from "../domain/time";

export const useClock = (): Clock => {
  const [clock, setClock] = useState(() => seoulClock(new Date()));
  useEffect(() => {
    const id = setInterval(() => setClock(seoulClock(new Date())), 30_000);
    return () => clearInterval(id);
  }, []);
  return clock;
};

const MOBILE = "(max-width: 899px)";
export type Layout = "mobile" | "desktop";

export const useLayout = (): Layout => {
  const [mobile, setMobile] = useState(() => matchMedia(MOBILE).matches);
  useEffect(() => {
    const mq = matchMedia(MOBILE);
    const onChange = () => setMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return mobile ? "mobile" : "desktop";
};

export type Os = "ios" | "android";
export const detectOs = (): Os => (/Android/i.test(navigator.userAgent) ? "android" : "ios");

/** 카카오톡에서 링크를 누르면 열리는 앱 안 브라우저. Google이 이런 브라우저의 로그인을 막는다. */
export const inKakaoTalk = (): boolean => /KAKAOTALK/i.test(navigator.userAgent);

/** 카카오톡 안에서 누르면 이 앱의 path를 기본 브라우저로 여는 주소. */
export const outsideKakaoTalk = (path: string): string =>
  `kakaotalk://web/openExternal?url=${encodeURIComponent(new URL(path, window.location.origin).href)}`;

/**
 * 인스타그램에서 링크를 누르면 열리는 앱 안 브라우저. 여기서 시작한 로그인을 Safari에서 이어 가면
 * Firebase가 탭에 저장해 둔 상태가 없어 "missing initial state" 오류로 끝난다.
 */
export const inInstagram = (): boolean => /Instagram/i.test(navigator.userAgent);
