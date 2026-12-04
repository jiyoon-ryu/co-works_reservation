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
