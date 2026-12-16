import { E, type TL } from "../../context";
import type { TurntableCtx } from "../types";

/**
 * RITUAL (a) — THE RECORD SETTLES.
 * It is already centred over the platter. It barely lifts, is released, and
 * falls the last few design units under gravity; the contact shadow widens and
 * deepens as it lands. No bounce — just the weight of the thing.
 */
export function buildRecordSettle(ctx: TurntableCtx, tl: TL, at: number): void {
  const { cfg, els, geo } = ctx;
  const s = cfg.beats.settle;
  const center = `${geo.center.x} ${geo.center.y}`;

  if (s.preLiftSec > 0) {
    tl.to(
      els.recordMotion,
      { y: -s.dropHeight, duration: s.preLiftSec, ease: E.soft },
      at - s.preLiftSec,
    );
  }

  tl.to(els.recordMotion, { y: 0, duration: s.dropSec, ease: E.fall }, at);

  tl.fromTo(
    els.contactShadow,
    { opacity: s.shadowFrom, scale: s.shadowScaleFrom },
    {
      opacity: s.shadowTo,
      scale: 1,
      duration: s.dropSec,
      ease: E.soft,
      svgOrigin: center,
      immediateRender: false,
    },
    at,
  );
}
