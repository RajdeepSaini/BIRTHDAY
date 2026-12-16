import { WISH } from "../../config";
import { el, type TL, type WishCtx } from "../context";
import type { CreditsHandle } from "./buildCredits";

/**
 * BEAT 3 — GLITCH + REWIND
 * Partway through the credits (~74%), the audio and picture glitch:
 * horizontal slice displacement, slight VHS chromatic tint, and a harsh tape drop.
 * Then the credits rewind: they scroll back down at 2x speed with a vintage
 * tape-rewind look (horizontal tearing, tracking scanlines, brief jitter) and
 * a rewinding whoosh sound. The credits end up completely off-screen.
 * Hard stop on pure black with total silence.
 */
export function buildRewind(
  ctx: WishCtx,
  tl: TL,
  handle: CreditsHandle,
  container: HTMLElement,
): number {
  const cfg = WISH.fakeEnding.rewind;
  const { H } = ctx;
  const { wrap, glitchAt, scrollSpeed, travelToGlitch } = handle;

  // 1. Audio Glitch & Visual Glitch at trigger time
  tl.call(() => ctx.bed.creditsGlitchSound(), undefined, glitchAt);

  // Overlay container for VHS tracking scanlines and slice tears
  const vhsLayer = el("div", "wish-vhs-layer", container);
  vhsLayer.style.visibility = "hidden";
  // Add 3 tape-tracking static bars
  [0, 1, 2].forEach((i) => {
    el("div", `wish-tracking-bar wish-tracking-bar-${i}`, vhsLayer);
  });

  const glitchDur = cfg.glitchDuration;
  const rewindStart = glitchAt + glitchDur;
  const endY = H + 80; // completely off-screen at the bottom
  const rewindSpeed = scrollSpeed * cfg.speedMultiplier;
  const rewindDur = Math.max(2.2, travelToGlitch / rewindSpeed);
  const rewindEnd = rewindStart + rewindDur;

  // Visual glitch stutters during the transition (horizontal slice displacements & tint)
  const steps = 6;
  for (let s = 0; s < steps; s++) {
    const tSlice = glitchAt + (s / steps) * glitchDur;
    const dx = (s % 2 === 0 ? 1 : -1) * (14 + Math.random() * 18);
    tl.set(
      wrap,
      {
        x: dx,
        filter: s % 2 === 1 ? "invert(0.15) contrast(1.4) drop-shadow(4px 0 0 rgba(200,50,88,0.7))" : "none",
      },
      tSlice,
    );
  }

  // 2. Rewind Phase: tape whoosh sound starts
  tl.call(() => ctx.bed.tapeRewindSound(rewindDur), undefined, rewindStart);

  // Activate tracking lines
  tl.set(vhsLayer, { autoAlpha: 1 }, rewindStart);

  // Smooth 2x rewind scroll back down off the bottom of the screen
  tl.to(
    wrap,
    {
      y: endY,
      duration: rewindDur,
      ease: "power1.in", // accelerating tape spool
      filter: "blur(0px 3px)",
    },
    rewindStart,
  );

  // Rapid horizontal jitter during tape rewind
  const jitterSteps = Math.floor(rewindDur * 16);
  for (let j = 0; j < jitterSteps; j++) {
    const tj = rewindStart + (j / jitterSteps) * rewindDur;
    const jx = (Math.random() - 0.5) * 7;
    tl.set(wrap, { x: jx }, tj);
  }

  // 3. Hard stop on black with total silence
  tl.call(() => ctx.bed.cancelFx(), undefined, rewindEnd);
  tl.set([wrap, vhsLayer], { autoAlpha: 0, opacity: 0, filter: "none", x: 0 }, rewindEnd);

  return rewindEnd;
}
