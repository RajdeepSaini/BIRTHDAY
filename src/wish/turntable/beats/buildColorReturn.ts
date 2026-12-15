import { E, type TL } from "../../context";
import type { TurntableCtx } from "../types";

/**
 * BEAT 2 — COLOUR RETURNS SLOWLY.
 * Not a flood: the black backdrop breathes into the deep wine family while the
 * plinth, platter, label, spindle, controls and resting tonearm fade into place
 * around the record. Transform + opacity only.
 */
export function buildColorReturn(ctx: TurntableCtx, tl: TL, at: number): void {
  const { cfg, els, geo } = ctx;
  const c = cfg.beats.color;
  const center = `${geo.center.x} ${geo.center.y}`;

  tl.to(els.warm, { opacity: 1, duration: c.bgFadeSec, ease: E.soft }, at);

  tl.fromTo(
    els.plinth,
    { opacity: 0, scale: c.plinthScaleFrom },
    {
      opacity: 1,
      scale: 1,
      duration: c.assembleSec,
      ease: E.settle,
      svgOrigin: center,
      immediateRender: false,
    },
    at + c.assembleDelaySec,
  );

  tl.to(
    els.platterArt,
    { opacity: 1, duration: c.platterFadeSec, ease: E.soft },
    at + c.platterDelaySec,
  );

  // Label and spindle arrive before the tonearm, then the knurled controls.
  tl.to(
    els.label,
    { opacity: 1, duration: c.detailsSec * 0.8, ease: E.soft },
    at + c.detailsDelaySec,
  );
  tl.to(
    els.spindle,
    { opacity: 1, duration: c.detailsSec * 0.55, ease: E.soft },
    at + c.detailsDelaySec + 0.18,
  );
  tl.to(
    els.controls,
    { opacity: 1, duration: c.detailsSec * 0.7, ease: E.soft },
    at + c.detailsDelaySec + 0.22,
  );
  tl.to(
    els.armAll,
    { opacity: 1, duration: c.detailsSec, ease: E.soft },
    at + c.detailsDelaySec + 0.05,
  );
}
