import gsap from "gsap";
import { CONFIG } from "../config";
import type { IntroCtx } from "../timeline/context";

/**
 * BEAT 7 — THE DRAIN
 * Once everything has left the screen, the flat pink becomes liquid again
 * (its surface ripples), then drains off the bottom. What's left is the dark
 * placeholder scene, which is the mount point for the next section.
 */
export function buildDrain(ctx: IntroCtx): gsap.core.Timeline {
  const { store: s } = ctx;
  const L = s.liquid;
  const H = s.H;
  const cfg = CONFIG.timing.drain;
  const tl = gsap.timeline();

  // the flat field starts to ripple
  tl.to(L, { waveAmp: H * 0.014, duration: cfg.wave, ease: "sine.out" }, 0);

  // then it drains downward, and the ripple grows as it goes
  const drainAt = cfg.wave * 0.5;
  tl.to(L, { drainY: H * 1.2, duration: cfg.drain, ease: "power2.in" }, drainAt);
  tl.to(L, { waveAmp: H * 0.03, duration: cfg.drain, ease: "none" }, drainAt);

  tl.call(
    () => {
      L.on = false;
      L.drainY = 0;
      L.waveAmp = 0;
    },
    undefined,
    drainAt + cfg.drain,
  );
  return tl;
}
