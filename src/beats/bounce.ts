import gsap from "gsap";
import { CONFIG } from "../config";
import { sfx } from "../audio/sfx";
import { samplePose, simulateBounce } from "../engine/physics";
import type { IntroCtx } from "../timeline/context";

/**
 * BEAT 1 — THE BALL
 * Falls from the top, bounces with real physics (thud per landing, decreasing
 * heights, squash on impact, stretch in flight) on the invisible floor at the
 * vertical centre of the screen, then settles there.
 */
export function buildBounce(ctx: IntroCtx): gsap.core.Timeline {
  const { store: s } = ctx;
  const b = s.ball;
  const cfg = CONFIG.timing.bounce;
  const H = s.H;
  const g = cfg.gravity * H;

  const groundCenter = s.ground - b.r; // ball centre when resting on the floor
  const hDrop = groundCenter + b.r; // from above the top edge down to the floor
  const sim = simulateBounce(hDrop, g, cfg.restitution, cfg.minBounce * H);

  // initial state
  b.x = s.W / 2;
  b.y = -b.r;
  b.visible = true;
  b.alpha = 1;
  b.sx = 1;
  b.sy = 1;
  b.shadow = 0;
  b.shadowW = 1;

  const tl = gsap.timeline();
  const proxy = { t: 0 };

  tl.to(
    proxy,
    {
      t: sim.duration,
      duration: sim.duration,
      ease: "none",
      onUpdate: () => {
        const p = samplePose(sim, proxy.t, cfg.squash);
        b.y = groundCenter - p.h;
        b.sx = p.sx;
        b.sy = p.sy;
        b.shadow = p.shadow;
        b.shadowW = p.shadowW;
      },
    },
    0,
  );

  sim.contacts.forEach((c) => tl.call(() => sfx.thud(c.strength), undefined, c.t));

  // settle on the centre floor: the simulation ends at rest, so apply the final pose
  tl.call(
    () => {
      const p = samplePose(sim, sim.duration, cfg.squash);
      b.y = groundCenter - p.h;
      b.sx = p.sx;
      b.sy = p.sy;
      b.shadow = p.shadow;
      b.shadowW = p.shadowW;
    },
    undefined,
    sim.duration,
  );

  return tl;
}
