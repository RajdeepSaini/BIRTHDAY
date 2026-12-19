import gsap from "gsap";
import { CONFIG } from "../config";
import { sfx } from "../audio/sfx";
import type { IntroCtx } from "../timeline/context";

/**
 * BEAT 5 — CELEBRATION
 * Concentric HAPPY BIRTHDAY rings orbit steadily in alternating directions;
 * then radial ring bursts, corner confetti + ribbons, warm chime & sparkles bloom.
 */
export function buildCelebration(ctx: IntroCtx): gsap.core.Timeline {
  const { confetti, refs, store } = ctx;
  const cfg = CONFIG.timing.celebration;
  const tl = gsap.timeline();
  const totalDur = cfg.hold + cfg.length + 0.35;
  const eyePx = Math.hypot(store.W, store.H) * 1.08 * (CONFIG.birthdayRings.eyeRadius / 1000);

  // Smooth orbital spin across the celebration (finite duration inside this beat's timeline)
  refs.rings.forEach((ringEl) => {
    const spin = Number(ringEl.dataset.spin ?? "36");
    tl.to(
      ringEl,
      { rotation: spin, duration: totalDur, ease: "none", svgOrigin: "500 500" },
      0,
    );
  });

  tl.call(
    () => {
      confetti.fireCorners(cfg.pieces, cfg.ribbons);
      confetti.fireRingBurst(cfg.ringBurst, eyePx);
      confetti.sparkles(cfg.sparkles);
      confetti.floaters(cfg.floaters);
      sfx.confettiWhoosh();
      sfx.birthdayChord();
    },
    undefined,
    cfg.hold,
  );

  // Pulse the center gold seal when the burst hits
  if (refs.seal) {
    tl.to(
      refs.seal,
      { scale: 1.05, duration: 0.28, yoyo: true, repeat: 1, ease: "sine.inOut", svgOrigin: "500 500" },
      cfg.hold,
    );
  }

  // a few light ticks as the pieces scatter
  for (let i = 0; i < 5; i++) {
    tl.call(() => sfx.tick(), undefined, cfg.hold + 0.12 + i * 0.2 + Math.random() * 0.05);
  }

  // a second sparkle wave
  tl.call(() => confetti.sparkles(Math.round(cfg.sparkles * 0.65)), undefined, cfg.hold + 1.25);

  // clear the stage before the redaction wipe finishes
  tl.call(() => confetti.fadeOut(0.45), undefined, cfg.hold + cfg.length);
  tl.to({}, { duration: 0.01 }, cfg.hold + cfg.length + 0.45);
  return tl;
}
