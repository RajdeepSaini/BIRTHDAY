import gsap from "gsap";
import { CONFIG, type FontKey } from "../config";
import { sfx } from "../audio/sfx";
import { scheduleGlitch, type GlitchFrame } from "../engine/glitch";
import type { IntroCtx } from "../timeline/context";

/**
 * BEAT 4 — HAPPY BIRTHDAY (handoff)
 * a) A giant, very faint ghost headline fills the screen, holds briefly, then
 *    glitches out.
 * b) On the SAME tick the ghost is removed, the main headline appears mid-glitch
 *    and cycles through the contrast fonts before snapping to the final font.
 *    One stutter, no blank frame.
 */
export function buildHandoff(ctx: IntroCtx): gsap.core.Timeline {
  const { refs } = ctx;
  const cfg = CONFIG.timing.ghost;
  const main = CONFIG.timing.main;
  const tl = gsap.timeline();

  // a) ghost appears: zooms in from slightly large, settling at full size
  tl.fromTo(
    refs.ghost,
    { opacity: 0, scale: 1.07 },
    { opacity: cfg.opacity, scale: 1, duration: cfg.fadeIn, ease: "expo.out" },
    0,
  );

  const tOut = cfg.fadeIn + cfg.hold;

  // ghost glitch-out: slice displacement and RGB split, ends right at the handoff
  scheduleGlitch(tl, tOut, [refs.ghostStack], [
    { t: 0, intensity: 0.5 },
    { t: 0.03, intensity: 1 },
    { t: 0.06, intensity: 0.7 },
    { t: 0.09, intensity: 1 },
  ]);

  // b) the handoff tick: ghost hidden + main + concentric birthday rings appear together
  const tMain = tOut + cfg.glitchOut;
  tl.set(refs.ghost, { opacity: 0 }, tMain);
  tl.set(refs.main, { opacity: 1 }, tMain);
  tl.set(refs.ringsWrap, { opacity: 1 }, tMain);
  if (refs.seal) {
    tl.fromTo(
      refs.seal,
      { opacity: 0, scale: 0.78, svgOrigin: "500 500" },
      { opacity: 1, scale: 1, duration: 0.28, ease: "back.out(1.6)", svgOrigin: "500 500" },
      tMain,
    );
  }
  if (refs.rings.length) {
    tl.fromTo(
      refs.rings,
      { opacity: 0, scale: 0.72, rotation: 0, svgOrigin: "500 500" },
      { opacity: 1, scale: 1, duration: 0.28, stagger: 0.025, ease: "expo.out", svgOrigin: "500 500" },
      tMain,
    );
  }
  tl.call(() => sfx.glitch(), undefined, tMain);

  // main stutter: cycle through the other fonts, then snap to the final font
  const frames: GlitchFrame[] = CONFIG.glitchCycle.map((font: FontKey, i) => ({
    t: i * main.glitchStep,
    intensity: main.glitchIntensity[i] ?? 0.3,
    font,
  }));
  const endT = CONFIG.glitchCycle.length * main.glitchStep;
  frames.push({ t: endT, intensity: 0.2, font: CONFIG.finalFont });
  frames.push({ t: endT + main.glitchStep * 0.5, intensity: 0 });
  scheduleGlitch(tl, tMain, refs.wordStacks, frames);

  tl.to({}, { duration: 0.01 }, tMain + endT + main.glitchStep);
  return tl;
}
