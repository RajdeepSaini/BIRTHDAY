import gsap from "gsap";
import { CONFIG } from "../config";
import { sfx } from "../audio/sfx";
import type { IntroCtx } from "../timeline/context";

/**
 * BEAT 5 — CELEBRATION
 * The headline sits alone first. Then confetti fires from both bottom corners,
 * with sparkles and faint floating rings. Light ticks. Everything fades at the end.
 */
export function buildCelebration(ctx: IntroCtx): gsap.core.Timeline {
  const { confetti } = ctx;
  const cfg = CONFIG.timing.celebration;
  const tl = gsap.timeline();

  tl.call(
    () => {
      confetti.fireCorners(cfg.pieces);
      confetti.sparkles(cfg.sparkles);
      confetti.floaters(cfg.floaters);
      sfx.confettiWhoosh();
    },
    undefined,
    cfg.hold,
  );

  // a few light ticks as the pieces scatter
  for (let i = 0; i < 5; i++) {
    tl.call(() => sfx.tick(), undefined, cfg.hold + 0.12 + i * 0.2 + Math.random() * 0.05);
  }

  // a second sparkle wave
  tl.call(() => confetti.sparkles(Math.round(cfg.sparkles * 0.6)), undefined, cfg.hold + 1.1);

  // clear the stage before the redaction wipe finishes
  tl.call(() => confetti.fadeOut(0.45), undefined, cfg.hold + cfg.length);
  tl.to({}, { duration: 0.01 }, cfg.hold + cfg.length + 0.45);
  return tl;
}
