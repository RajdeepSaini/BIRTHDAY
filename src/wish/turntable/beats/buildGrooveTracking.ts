import { E, type TL } from "../../context";
import type { TurntableCtx } from "../types";

/**
 * RITUAL (e) — TRACKING THE GROOVE.
 * The tonearm keeps drifting inward by the tiny angle the geometry allows for
 * the configured inward travel. No other part of the arm moves; the record keeps
 * turning on its separate endless spin tween, and the clip keeps playing.
 */
export function buildGrooveTracking(ctx: TurntableCtx, tl: TL, at: number): void {
  const { cfg, els, geo } = ctx;
  const t = cfg.beats.tracking;
  if (t.durationSec <= 0 || Math.abs(geo.trackRotationDeg) < 1e-4) return;

  tl.to(
    [els.armSwing, els.armShadowSwing],
    {
      rotation: `+=${geo.trackRotationDeg}`,
      duration: t.durationSec,
      ease: E.soft,
      svgOrigin: `${geo.pivot.x} ${geo.pivot.y}`,
    },
    at,
  );
}
