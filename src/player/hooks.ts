import { useEffect, useState, useSyncExternalStore } from "react";
import { isMuted, subscribeMute } from "./audio";

/** Live prefers-reduced-motion, not just the value at mount. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

/** The shared mute state, synced across every speaker icon on screen. */
export function useMuted(): boolean {
  return useSyncExternalStore(subscribeMute, isMuted, () => false);
}

export interface Viewport { w: number; h: number; mobile: boolean }

/** Viewport size + the shelf's layout mode (snap carousel under 760px). */
export function useViewport(): Viewport {
  const read = (): Viewport => ({
    w: window.innerWidth,
    h: window.innerHeight,
    mobile: window.innerWidth < 760,
  });
  const [vp, setVp] = useState<Viewport>(read);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setVp(read()));
    };
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, []);
  return vp;
}