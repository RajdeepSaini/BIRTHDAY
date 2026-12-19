import gsap from "gsap";
import { CONFIG } from "../config";
import type { IntroCtx } from "../timeline/context";

/**
 * BEAT 6 — THE REDACTION WIPE
 * One maroon bar per word. It sweeps in right → left. When covered, the word
 * is gone, the bar turns cream, then its right end travels to its left end
 * and it disappears. The next word starts as soon as the previous is covered.
 */
export function buildRedaction(ctx: IntroCtx): gsap.core.Timeline {
  const { refs } = ctx;
  const cfg = CONFIG.timing.redaction;
  const tl = gsap.timeline();
  const n = refs.bars.length;

  refs.bars.forEach((bar, i) => {
    const t0 = i * cfg.sweep;
    const covered = t0 + cfg.sweep;
    const turnAt = covered + cfg.hold;
    const retractAt = turnAt + cfg.turn;

    // set all bars up front (hidden, maroon, origin right)
    tl.set(bar, { scaleX: 0, transformOrigin: "100% 50%", backgroundColor: CONFIG.colors.maroon }, 0);

    // sweep: origin on the right, grows leftwards
    tl.to(bar, { scaleX: 1, duration: cfg.sweep, ease: "power3.inOut" }, t0);

    // once covered, the word is gone
    tl.set(refs.wordStacks[i], { opacity: 0 }, covered);

    // turn cream
    tl.to(bar, { backgroundColor: CONFIG.colors.cream, duration: cfg.turn, ease: "power1.inOut" }, turnAt);

    // retract: origin flips to the left, so the right end travels toward it
    tl.set(bar, { transformOrigin: "0% 50%" }, retractAt);
    tl.to(bar, { scaleX: 0, duration: cfg.retract, ease: "power2.in" }, retractAt);
  });

  // Collapse and clear the concentric rings + center seal alongside the final wipe
  const collapseAt = Math.max(0, (n - 1) * cfg.sweep + cfg.sweep * 0.35);
  if (refs.rings.length) {
    tl.to(
      refs.rings,
      { opacity: 0, scale: 0.84, duration: 0.5, stagger: { each: 0.04, from: "end" }, ease: "power2.in", svgOrigin: "500 500" },
      collapseAt,
    );
  }
  if (refs.seal) {
    tl.to(
      refs.seal,
      { opacity: 0, scale: 0.9, duration: 0.42, ease: "power2.in", svgOrigin: "500 500" },
      collapseAt,
    );
  }

  const end = (n - 1) * cfg.sweep + cfg.sweep + cfg.hold + cfg.turn + cfg.retract;
  tl.set(refs.ringsWrap, { opacity: 0 }, end);
  tl.to({}, { duration: 0.01 }, end);
  return tl;
}
