import gsap from "gsap";
import { CONFIG } from "../config";
import { sfx } from "../audio/sfx";
import type { IntroCtx } from "../timeline/context";

/**
 * BEAT 2 — TENSION BUILD
 * One second of stillness, then swells that read as "about to detonate":
 * accelerating scale pulse, shake, glow and a rising hum. Each swell returns to
 * normal with an elastic settle. The second swell is bigger. A silent beat
 * precedes the burst.
 */
export function buildTension(ctx: IntroCtx): gsap.core.Timeline {
  const { store: s } = ctx;
  const b = s.ball;
  const cfg = CONFIG.timing.tension;
  const tl = gsap.timeline();

  let t = cfg.hold; // the held silence: nothing happens

  cfg.swells.forEach((sw, i) => {
    const hum = { v: 0 };
    const buildEnd = t + sw.build;
    const releaseEnd = buildEnd + sw.release;

    // build (accelerating)
    tl.call(() => {
      b.hz = sw.pulseHz;
      sfx.humStart();
    }, undefined, t);
    tl.to(hum, { v: sw.hum, duration: sw.build, ease: "power2.in", onUpdate: () => sfx.humLevel(hum.v) }, t);
    tl.to(b, { swell: sw.scale, duration: sw.build, ease: "power2.in" }, t);
    tl.to(b, { shake: sw.shake, duration: sw.build, ease: "power2.in" }, t);
    tl.to(b, { glow: sw.glow, duration: sw.build, ease: "power1.in" }, t);

    // release (back to normal)
    tl.to(b, { swell: 0, duration: sw.release, ease: "elastic.out(1, 0.5)" }, buildEnd);
    tl.to(b, { shake: 0, glow: 0, duration: sw.release * 0.8, ease: "power3.out" }, buildEnd);
    tl.to(hum, { v: 0, duration: sw.release * 0.6, ease: "power1.out", onUpdate: () => sfx.humLevel(hum.v) }, buildEnd);
    tl.call(() => sfx.humStop(0.15), undefined, buildEnd + sw.release * 0.6);

    t = releaseEnd + (i < cfg.swells.length - 1 ? cfg.gap : cfg.preBurst);
  });

  tl.to({}, { duration: 0.01 }, t); // locks the total length
  return tl;
}
