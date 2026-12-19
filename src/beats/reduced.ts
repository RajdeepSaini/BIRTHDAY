import gsap from "gsap";
import { CONFIG } from "../config";
import { sfx } from "../audio/sfx";
import type { IntroCtx } from "../timeline/context";
import { buildRedaction } from "./redaction";

/**
 * prefers-reduced-motion version: no physics bounce, no shake or swells, no
 * slice glitch, no overshoot. Everything is a cross-fade, the same beats are
 * still present, and the sound design is kept.
 */
export function buildReducedIntro(ctx: IntroCtx): gsap.core.Timeline {
  const { store: s, refs } = ctx;
  const b = s.ball;
  const L = s.liquid;
  const cover = Math.hypot(s.W / 2, s.H / 2) * 1.02;
  const master = gsap.timeline();

  // 1. the ball fades in, resting on the centre floor
  b.x = s.W / 2;
  b.y = s.ground - b.r;
  b.visible = true;
  b.alpha = 0;
  b.shadow = 1;
  b.shadowW = 1;
  master.to(b, { alpha: 1, duration: 0.6, ease: "power1.out" }, 0);
  master.to({}, { duration: 1.0 }, 0.6);

  // 2. the flood is a plain cross-fade to flat pink
  const burstAt = 2.6;
  master.call(
    () => {
      sfx.pop();
      L.on = true;
      L.cx = s.W / 2;
      L.cy = s.H / 2;
      L.R = cover;
      L.mix = 1;
      L.edge = 0;
      L.wobble = 0;
      L.alpha = 0;
    },
    undefined,
    burstAt,
  );
  master.to(L, { alpha: 1, duration: 0.6, ease: "power1.inOut" }, burstAt);
  master.set(b, { visible: false }, burstAt + 0.6);

  // 3. ghost fades in, then the main headline fades in in its place
  const ghostAt = burstAt + 0.8;
  master.set(refs.ghostStack, { fontFamily: CONFIG.fonts.heavy.family }, ghostAt);
  master.fromTo(refs.ghost, { opacity: 0 }, { opacity: CONFIG.timing.ghost.opacity, duration: 0.5 }, ghostAt);
  master.to(refs.ghost, { opacity: 0, duration: 0.3 }, ghostAt + 0.75);
  master.set(refs.wordStacks, { fontFamily: CONFIG.fonts[CONFIG.finalFont].family }, ghostAt + 0.75);
  master.to(refs.main, { opacity: 1, duration: 0.5, ease: "power1.out" }, ghostAt + 0.75);
  master.to(refs.ringsWrap, { opacity: 1, duration: 0.5, ease: "power1.out" }, ghostAt + 0.75);

  // 4. hold, then the redaction wipe, then the cross-fade drain
  const celebAt = ghostAt + 1.05 + CONFIG.timing.celebration.hold;
  const redaction = buildRedaction(ctx);
  master.add(redaction, celebAt + CONFIG.timing.celebration.redactionAfter);
  const drainAt = celebAt + CONFIG.timing.celebration.redactionAfter + redaction.duration();
  master.to(L, { alpha: 0, duration: 0.8, ease: "power1.in" }, drainAt);
  master.call(
    () => {
      L.on = false;
      L.alpha = 1;
      window.dispatchEvent(new CustomEvent("intro:complete"));
    },
    undefined,
    drainAt + 0.8,
  );

  return master;
}
