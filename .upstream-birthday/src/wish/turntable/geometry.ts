import { WISH } from "../../config";
import type { TurntableConfig, TurntableGeometry, TurntableSchedule } from "./types";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const seeded = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const nearAngle = (angle: number, reference: number) => ((angle - reference + 540) % 360) - 180;

/**
 * Absolute direction (degrees, SVG clockwise from +x) of the arm from its pivot
 * to a point on the circle with radius `radius` around the record centre.
 * A tonearm is a rigid rod, so the needle can only sit where that circle meets
 * the circle of radius `armLength` around the pivot. We choose the intersection
 * nearest the rest direction (the near side of the record).
 */
function armAngleForGroove(cfg: TurntableConfig, radius: number): number {
  const g = cfg.geometry;
  const px = g.pivot.x;
  const py = g.pivot.y;
  const ox = g.center.x - px;
  const oy = g.center.y - py;
  const d = Math.hypot(ox, oy);
  const L = g.armLength;

  // Two circles intersect only between these radial limits. Clamp gracefully so
  // an edited config can never produce NaN transforms.
  const rr = clamp(radius, Math.abs(d - L) + 0.001, d + L - 0.001);
  const a = (d * d + L * L - rr * rr) / (2 * d);
  const h = Math.sqrt(Math.max(0, L * L - a * a));
  const ux = ox / d;
  const uy = oy / d;
  const fx = px + a * ux;
  const fy = py + a * uy;
  const nx = -uy;
  const ny = ux;

  const candidates = [
    { x: fx + h * nx, y: fy + h * ny },
    { x: fx - h * nx, y: fy - h * ny },
  ].map((pt) => (Math.atan2(pt.y - py, pt.x - px) * 180) / Math.PI);

  candidates.sort(
    (a0, b0) =>
      Math.abs(nearAngle(a0, g.restAngleDeg)) - Math.abs(nearAngle(b0, g.restAngleDeg)),
  );
  return candidates[0];
}

export function computeGeometry(cfg: TurntableConfig, W: number, H: number): TurntableGeometry {
  const g = cfg.geometry;
  const c = cfg.cast;
  const src = c.countdownSource;
  const viewBox = g.viewBox;
  const R = g.recordRadius;

  const width = Math.max(1, W);
  const height = Math.max(1, H);

  // The countdown's outer circle radius as drawn in buildCountdown (in px).
  const rOuterPx = Math.max(1, Math.min(width * src.outerWidthRatio, height * src.outerHeightRatio, src.maxOuterPx));
  const rInnerPx = Math.max(1, rOuterPx - src.ringGapPx);

  // Stage size. On a phone the cast-expansion ceiling wins and the plinth is
  // ~92% of the viewport width. On big screens the same ceiling keeps the
  // record only slightly larger than the ring pair that became it.
  const unitFromCast = (rOuterPx * c.expansion) / (R / viewBox);
  const U = Math.max(
    1,
    Math.min(width * cfg.layout.widthRatio, height * cfg.layout.maxHeightRatio, cfg.layout.maxPx, unitFromCast),
  );
  const uScale = U / viewBox;

  // Ratio at which the countdown rings are copied before expanding by 1/s0.
  const s0 = clamp(rOuterPx / (R * uScale), 0.01, 1.5);
  const innerCastRadius = R * (rInnerPx / rOuterPx);

  // Initial pixel strokes of the countdown circle (3.2 px / 2.6 px) expressed
  // in design units at s0, so the first frame is a true match-cut.
  const castStrokeOuter = src.strokeOuterPx / (s0 * uScale);
  const castStrokeInner = src.strokeInnerPx / (s0 * uScale);

  // Fine grooves: organically spaced concentric circles from label edge outward.
  const gr = g.grooves;
  const count = Math.max(1, Math.round(gr.count));
  const inner = g.labelRadius + gr.startInset;
  const outer = R - gr.endInset;
  const gap = (outer - inner) / count;
  const grooveRadii: number[] = [];
  const grooveOpacities: number[] = [];
  const grooveStrokes: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const u = (i + 0.5) / count;
    const jitter = (seeded(i + 11) - 0.5) * gap * gr.jitter;
    grooveRadii.push(clamp(inner + (outer - inner) * u + jitter, inner, outer));
    grooveOpacities.push(clamp(gr.opacityMin + (gr.opacityMax - gr.opacityMin) * seeded(i + 53), 0, 1));
    grooveStrokes.push(clamp(gr.strokeMin + (gr.strokeMax - gr.strokeMin) * seeded(i + 97), 0.1, 8));
  }
  grooveRadii.sort((a, b) => a - b);

  const landingRadius = R * g.landingRadiusRatio;
  const trackEndRadius = landingRadius - R * cfg.beats.tracking.inwardFraction;
  const playAngle = armAngleForGroove(cfg, landingRadius);
  const trackAngle = armAngleForGroove(cfg, trackEndRadius);

  return {
    W: width,
    H: height,
    U,
    uScale,
    s0,
    R,
    labelRadius: g.labelRadius,
    spindleRadius: g.spindleRadius,
    center: { x: g.center.x, y: g.center.y },
    pivot: { x: g.pivot.x, y: g.pivot.y },
    restAngleDeg: g.restAngleDeg,
    innerCastRadius,
    castStrokeOuter,
    castStrokeInner,
    grooveRadii,
    grooveOpacities,
    grooveStrokes,
    landingRadius,
    trackEndRadius,
    playRotationDeg: playAngle - g.restAngleDeg,
    trackRotationDeg: trackAngle - playAngle,
  };
}

/** All cue times, derived only from config values. */
export function computeSchedule(cfg: TurntableConfig): TurntableSchedule {
  const c = cfg.cast;
  const b = cfg.beats;

  // The existing countdown already sits on black for `finalBlackHold` after "1".
  // We add only the remainder so the total black beat is blackAfterOneSec.
  const initialBlackHoldSec = Math.max(0, b.blackAfterOneSec - WISH.fakeEnding.countdown.finalBlackHold);
  const castAt = initialBlackHoldSec;

  const grooveCount = Math.max(1, Math.round(cfg.geometry.grooves.count));
  const lastRingStart = c.ringStartDelaySec + (grooveCount - 1) * c.ringStaggerSec;
  const ringEnd = lastRingStart + c.ringFadeSec;
  const castSpan =
    Math.max(
      c.holdBeforeExpandSec + c.expandSec,
      ringEnd,
      c.bodyFadeDelaySec + c.bodyFadeSec,
      c.castFadeStartSec + c.castFadeSec,
    ) + c.tailSec;
  const colorAt = castAt + castSpan;
  const settleAt = colorAt + b.color.settleDelaySec;
  const spinAt = settleAt + b.settle.dropSec + b.settle.spinDelaySec;
  const steadyAt = spinAt + b.spin.upSec;
  const armAt = steadyAt + b.arm.startDelaySec;
  const needleAt = armAt + b.arm.liftSec + b.arm.swingSec + b.arm.hoverSec + b.arm.lowerSec;
  const crackleAt = needleAt + b.needle.crackleStartDelaySec;
  const clipAt = needleAt + b.needle.clipStartDelaySec;
  const trackingAt = clipAt + b.needle.trackingDelaySec;

  return {
    initialBlackHoldSec,
    castAt,
    colorAt,
    settleAt,
    spinAt,
    steadyAt,
    armAt,
    needleAt,
    crackleAt,
    clipAt,
    trackingAt,
    trackingEndAt: trackingAt + b.tracking.durationSec,
  };
}
