import { E, type TL } from "../../context";
import type { TurntableCtx } from "../types";

/**
 * BEAT 1 — THE CIRCLE SURVIVES.
 * The countdown's double ring is already the only thing on the black (it was
 * drawn at the countdown's exact radius by the scene geometry). Here it expands
 * a little, and its rings multiply into fine concentric grooves that become the
 * vinyl record. Still monochrome: white groove lines on near-black vinyl.
 */
export function buildCircleToGrooves(ctx: TurntableCtx, tl: TL, at: number): void {
  const { cfg, els, geo } = ctx;
  const c = cfg.cast;
  const count = geo.grooveRadii.length;

  // The pair appears on the hard cut (no fade): it is the circle that was just
  // on screen, now alone on pure black.
  tl.set(els.cast, { autoAlpha: 1, opacity: 1 }, at);

  // The whole ring pair is scaled up slightly into the final record silhouette.
  tl.to(
    els.recordMotion,
    {
      scale: 1,
      duration: c.expandSec,
      ease: E.soft,
      svgOrigin: `${geo.center.x} ${geo.center.y}`,
    },
    at + c.holdBeforeExpandSec,
  );

  // Near-black disc grows in behind the rings, so it is ready to carry grooves.
  tl.to(
    els.discBody,
    { opacity: 1, duration: c.bodyFadeSec, ease: E.soft },
    at + c.bodyFadeDelaySec,
  );

  // Rings multiply from the outside in; every fine circle grows outward from
  // ringStartScale to its final groove radius while fading in.
  for (let i = 0; i < count; i += 1) {
    const ring = els.grooveEls[i];
    if (!ring) continue;
    const start = at + c.ringStartDelaySec + (count - 1 - i) * c.ringStaggerSec;
    tl.fromTo(
      ring,
      { attr: { r: geo.grooveRadii[i] * c.ringStartScale }, opacity: 0 },
      {
        attr: { r: geo.grooveRadii[i] },
        opacity: geo.grooveOpacities[i],
        duration: c.ringFadeSec,
        ease: E.soft,
        immediateRender: false,
      },
      start,
    );
  }

  // The two borrowed countdown rings hand over to the fine groove set.
  tl.to(
    [els.castOuter, els.castInner],
    { opacity: 0, duration: c.castFadeSec, ease: E.soft },
    at + c.castFadeStartSec,
  );
  tl.set(
    els.cast,
    { autoAlpha: 0 },
    at + c.castFadeStartSec + c.castFadeSec + 0.04,
  );
}
