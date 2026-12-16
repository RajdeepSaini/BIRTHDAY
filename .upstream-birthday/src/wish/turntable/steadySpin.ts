import gsap from "gsap";
import type { TurntableCtx } from "./types";

/**
 * Starts the endless steady 33⅓ RPM rotation. Called once when the spin-up ramp
 * reaches speed, and immediately in the reduced-motion fallback. Keyed off the
 * current rotation, so it takes over seamlessly from the ramp.
 */
export function startSteadySpin(ctx: TurntableCtx): void {
  if (ctx.runtime.spin) return;
  const { cfg, els, geo } = ctx;
  ctx.runtime.spin = gsap.to(els.rotor, {
    rotation: "+=360",
    duration: Math.max(0.1, cfg.beats.spin.periodSec),
    ease: "none",
    repeat: -1,
    svgOrigin: `${geo.center.x} ${geo.center.y}`,
  });
}
