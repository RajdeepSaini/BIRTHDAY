import { E, type TL } from "../../context";
import type { TurntableCtx } from "../types";

/**
 * RITUAL (c) — TONEARM.
 * The arm lifts off its cradle (a tiny kick away from the record and a scale
 * toward the eye, with a softer/further shadow), swings along the only arc a
 * rigid tonearm can make around its pivot, hovers, and lowers onto the outer
 * groove. The landing angle comes from the circle-intersection geometry, so the
 * needle tip and the groove actually meet.
 */
export function buildTonearm(ctx: TurntableCtx, tl: TL, at: number): void {
  const { cfg, els, geo } = ctx;
  const a = cfg.beats.arm;
  const pivot = `${geo.pivot.x} ${geo.pivot.y}`;
  const liftAt = at;
  const swingAt = liftAt + a.liftSec;
  const hoverAt = swingAt + a.swingSec;
  const lowerAt = hoverAt + a.hoverSec;

  // Lift off the rest.
  tl.to(els.armLift, { scale: a.liftScale, duration: a.liftSec, ease: E.soft, svgOrigin: pivot }, liftAt);
  tl.to(
    [els.armSwing, els.armShadowSwing],
    { rotation: -a.liftKickDeg, duration: a.liftSec, ease: E.soft, svgOrigin: pivot },
    liftAt,
  );
  tl.to(els.armShadowWrap, { opacity: a.shadowLift, duration: a.liftSec, ease: E.soft }, liftAt);

  // Swing along the arc to the outer groove.
  tl.to(
    [els.armSwing, els.armShadowSwing],
    { rotation: geo.playRotationDeg, duration: a.swingSec, ease: E.soft, svgOrigin: pivot },
    swingAt,
  );

  // Hover: a slow final few millimetres upward, held until the arm begins to lower.
  tl.to(
    els.armLift,
    { scale: a.hoverScale, duration: a.hoverSec * 0.5, ease: E.soft, svgOrigin: pivot },
    hoverAt,
  );
  tl.to(
    els.armShadowWrap,
    { opacity: a.shadowHover, duration: a.hoverSec * 0.5, ease: E.soft },
    hoverAt,
  );

  // Lower onto the groove. Gravity eases it down to rest.
  tl.to(els.armLift, { scale: 1, duration: a.lowerSec, ease: E.soft, svgOrigin: pivot }, lowerAt);
  tl.to(els.armShadowWrap, { opacity: a.shadowLower, duration: a.lowerSec, ease: E.soft }, lowerAt);
}
