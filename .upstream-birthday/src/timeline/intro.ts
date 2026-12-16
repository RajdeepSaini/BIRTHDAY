import gsap from "gsap";
import { CONFIG } from "../config";
import type { IntroCtx } from "./context";
import { buildBounce } from "../beats/bounce";
import { buildTension } from "../beats/tension";
import { buildBurst } from "../beats/burst";
import { buildHandoff } from "../beats/handoff";
import { buildCelebration } from "../beats/celebration";
import { buildRedaction } from "../beats/redaction";
import { buildDrain } from "../beats/drain";
import { buildReducedIntro } from "../beats/reduced";

/**
 * Master timeline. Each beat is its own timeline; they are chained here.
 * Rough runtime from tap: ~17s. Beat timing lives in CONFIG.timing.
 *
 *   bounce → tension → burst → handoff → celebration (hold, then confetti)
 *                                          ↳ redaction (overlaps confetti)
 *                                                    → drain → 'intro:complete'
 */
export function buildIntro(ctx: IntroCtx): gsap.core.Timeline {
  if (ctx.reduced) return buildReducedIntro(ctx);

  const master = gsap.timeline();
  const place = (tl: gsap.core.Timeline, at: number) => {
    master.add(tl, at);
    return at + tl.duration();
  };

  let t = 0;
  t = place(buildBounce(ctx), t);
  t = place(buildTension(ctx), t);
  t = place(buildBurst(ctx), t);
  t = place(buildHandoff(ctx), t);

  const celebStart = t;
  t = place(buildCelebration(ctx), celebStart);

  const redStart = celebStart + CONFIG.timing.celebration.hold + CONFIG.timing.celebration.redactionAfter;
  const redaction = buildRedaction(ctx);
  master.add(redaction, redStart);

  const drain = buildDrain(ctx);
  const drainStart = redStart + redaction.duration();
  master.add(drain, drainStart);

  master.call(() => window.dispatchEvent(new CustomEvent("intro:complete")), undefined, drainStart + drain.duration());
  return master;
}
