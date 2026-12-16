import type { Font } from "opentype.js";
import { MESSAGE_CONFIG } from "./config";
import { clamp, clamp01, easeSmileOvershoot, lerp, smoothstep } from "./easing";
import {
  PathMorph,
  buildCubicBezierLUT,
  computeContourNormals,
  extractGlyphContours,
  resampleContoursByBudget,
  sampleBezierLUT,
  type MorphKeyframe,
  type RawContour,
  type Vec2,
} from "./pathMorph";

/**
 * ============================================================================
 *  SMILE MORPH — Beat 6 ("widely")
 *
 *  Extracts the real glyph outlines of `word` ("widely") from a locally
 *  bundled chunky soft-bold font (Fraunces Soft 800) via opentype.js,
 *  flattens and resamples them to ~3,000 evenly spaced points via PathMorph,
 *  and pre-computes 4 curved-warp keyframes (flat 0, mid 0.5, settled 1.0,
 *  overshoot 1.15) along an arc-length-parameterised U-shaped cubic Bezier.
 *
 *  Key craft details:
 *  - Every glyph translates cleanly by its tight-kerned shift (NO cumulative
 *    vertical shear!) so `w`, `i`, `d`, `e`, `l`, `y` stay plump, upright
 *    along the smile normal, and effortlessly readable at every single frame.
 *  - Middle is gently compressed and sags downward FIRST; left (`w`) and right
 *    (`y`) ends are thicker, plump, and curl upward AFTER with a subtle
 *    "a bit too wide" overshoot before settling cleanly.
 *  - Adjacent letters overlap gently near their feet AND smooth rounded
 *    join-fillets (hidden inside the glyphs at t = 0) fuse them into ONE
 *    continuous connected smiling form, even after the peak goo filter
 *    relaxes back to crisp vector edges at t = 1.
 *  - The SVG goo filter's alpha-threshold matrix ramps smoothly from identity
 *    `(1, 0)` to `(16, -6.8)` in lockstep with `stdDeviation`, eliminating
 *    any aliased stair-stepping at low blur values.
 * ============================================================================
 */

export interface SmileMorphSample {
  /** Unified single-path SVG `d` attribute (rendered with `fill-rule="nonzero"`). */
  pathData: string;
  /** Gaussian blur `stdDeviation` in SVG viewBox units for the gooey merge. */
  gooSigma: number;
  /** Smoothly ramped alpha slope for `feColorMatrix` (1 = identity, ~16 = goo). */
  gooSlope: number;
  /** Smoothly ramped alpha intercept for `feColorMatrix` (0 = identity, ~-6.8 = goo). */
  gooIntercept: number;
  /** Whether the SVG goo filter should be attached this frame. */
  gooActive: boolean;
  /** Overall 0..~1.15 smile intensity (drives the metro reflection in sync). */
  smileAmount: number;
  /** Horizontal expansion ratio relative to the flat word (1.0 -> ~1.25). */
  widthRatio: number;
  /** Downward belly sag in viewBox units (for rearranging text below). */
  sagUnits: number;
  /** Upward corner rise in viewBox units (for rearranging text above). */
  riseUnits: number;
  /** Subtle warm gold colour blend 0 (cream) -> 1 (warm sunlit gold). */
  warmth: number;
}

export interface SmileMorphAsset {
  word: string;
  morph: PathMorph;
  totalPoints: number;
  contourCount: number;
  viewBox: { x: number; y: number; width: number; height: number };
  flatWidth: number;
  flatHeight: number;
  /** Distance from top of viewBox to the flat word's optical top (for snug layout). */
  flatTopPad: number;
  /** Distance from flat word's optical bottom to bottom of viewBox. */
  flatBottomPad: number;
  warpedWidth: number;
  pointCenterNorm: Float32Array;
  pointDelay: Float32Array;
  flatPathData: string;
  settledPathData: string;
  sample(progress: number, reduced?: boolean): SmileMorphSample;
}

/** Build a smooth clockwise meniscus/fillet contour joining two points. */
function makeBridgeContour(
  a: Vec2,
  b: Vec2,
  halfThick: number,
  sag: number,
  glyphIndex: number,
  steps = 12,
): RawContour {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const nx = ty;
  const ny = -tx;

  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    // Slight concave-in waist like a hand-drawn ink ligature / liquid meniscus.
    const waist = 1 - 0.22 * Math.sin(Math.PI * u);
    const arc = Math.sin(Math.PI * u) * sag;
    const cx = a.x + dx * u;
    const cy = a.y + dy * u + arc;
    pts.push({ x: cx + nx * halfThick * waist, y: cy + ny * halfThick * waist });
  }
  for (let i = 1; i < 6; i++) {
    const ang = Math.PI * 0.5 - (Math.PI * i) / 6;
    pts.push({
      x: b.x + (tx * Math.cos(ang) + nx * Math.sin(ang)) * halfThick,
      y: b.y + (ty * Math.cos(ang) + ny * Math.sin(ang)) * halfThick,
    });
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const waist = 1 - 0.08 * Math.sin(Math.PI * u);
    const arc = Math.sin(Math.PI * u) * sag;
    const cx = a.x + dx * u;
    const cy = a.y + dy * u + arc;
    pts.push({ x: cx - nx * halfThick * waist, y: cy - ny * halfThick * waist });
  }
  for (let i = 1; i < 6; i++) {
    const ang = -Math.PI * 0.5 - (Math.PI * i) / 6;
    pts.push({
      x: a.x + (tx * Math.cos(ang) + nx * Math.sin(ang)) * halfThick,
      y: a.y + (ty * Math.cos(ang) + ny * Math.sin(ang)) * halfThick,
    });
  }

  return {
    points: pts,
    area: 1,
    isHole: false,
    glyphIndex,
    tag: "bridge",
  };
}

/**
 * Find the cleanest lower-body / baseline join between two adjacent glyphs'
 * outer contours, anchored firmly inside both strokes so the fillet fuses
 * them into one continuous flowing smile line while keeping counters & tops open.
 */
function findJoinAnchors(
  leftContours: readonly RawContour[],
  rightContours: readonly RawContour[],
  yMin: number,
  yMax: number,
  preferY: number,
): { a: Vec2; b: Vec2 } | null {
  const leftPts: Vec2[] = [];
  const rightPts: Vec2[] = [];
  for (const c of leftContours) {
    if (c.isHole) continue;
    for (const p of c.points) {
      if (p.y >= yMin && p.y <= yMax) leftPts.push(p);
    }
  }
  for (const c of rightContours) {
    if (c.isHole) continue;
    for (const p of c.points) {
      if (p.y >= yMin && p.y <= yMax) rightPts.push(p);
    }
  }
  if (!leftPts.length || !rightPts.length) return null;

  let bestA = leftPts[0];
  let bestB = rightPts[0];
  let bestScore = Infinity;

  const lStep = Math.max(1, Math.floor(leftPts.length / 90));
  const rStep = Math.max(1, Math.floor(rightPts.length / 90));
  for (let i = 0; i < leftPts.length; i += lStep) {
    const a = leftPts[i];
    for (let j = 0; j < rightPts.length; j += rStep) {
      const b = rightPts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (dx < -10) continue;
      const midY = (a.y + b.y) * 0.5;
      const yPenalty = Math.abs(midY - preferY) * 0.55;
      const score = Math.hypot(Math.max(0, dx), dy * 1.4) + yPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestA = a;
        bestB = b;
      }
    }
  }

  // Inset smoothly into each glyph's solid stroke (keeping `a` left of `b`).
  const ax = Math.min(bestA.x, bestB.x) - 5.5;
  const bx = Math.max(bestA.x, bestB.x) + 5.5;
  return {
    a: { x: ax, y: clamp(bestA.y, yMin + 2, -4.5) },
    b: { x: bx, y: clamp(bestB.y, yMin + 2, -4.5) },
  };
}

export function buildSmileMorph(
  font: Font,
  word: string = MESSAGE_CONFIG.beat6.morphWord,
): SmileMorphAsset {
  const fontSize = 112;
  const scale = fontSize / font.unitsPerEm;
  const glyphs = font.stringToGlyphs(word);
  const tightenCfg = MESSAGE_CONFIG.beat6.pairTighten;

  // 1. Extract flat glyph contours (natural kerning) and pure horizontal tight shifts.
  let penFlat = 0;
  let penTight = 0;
  const glyphFlatContours: RawContour[][] = [];
  const glyphTightShift: number[] = [];

  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    const kern = i > 0 ? font.getKerningValue(glyphs[i - 1], g) * scale : 0;
    const tight = i > 0 ? (tightenCfg[i - 1] ?? 7.5) : 0;
    penFlat += kern;
    penTight += kern - tight;
    glyphTightShift.push(penTight - penFlat);

    const path = g.getPath(penFlat, 0, fontSize);
    glyphFlatContours.push(extractGlyphContours(path, i, 1.05));

    const adv = (g.advanceWidth ?? font.unitsPerEm * 0.5) * scale;
    penFlat += adv;
    penTight += adv;
  }

  // 2. Build organic lower-baseline join fillets in tight space so every adjacent
  //    pair of letters connects cleanly into ONE flowing smiling word at t = 1.
  const bridgeContoursFlat: RawContour[] = [];
  const bridgeContoursTight: RawContour[] = [];
  const bridgeAnchors: Array<{ a: Vec2; b: Vec2 }> = [];

  for (let i = 0; i < glyphs.length - 1; i++) {
    const shiftL = glyphTightShift[i];
    const shiftR = glyphTightShift[i + 1];
    const leftT = glyphFlatContours[i].map((c) => ({
      ...c,
      points: c.points.map((p) => ({ x: p.x + shiftL, y: p.y })),
    }));
    const rightT = glyphFlatContours[i + 1].map((c) => ({
      ...c,
      points: c.points.map((p) => ({ x: p.x + shiftR, y: p.y })),
    }));

    // Connect along the lower baseline ribbon (y ~ -8 in 112px font space),
    // except `w->i` and `l->y` which meet slightly higher along their diagonal strokes.
    const chL = word[i]?.toLowerCase() ?? "";
    const chR = word[i + 1]?.toLowerCase() ?? "";
    const isDiag = chL === "w" || chR === "y";
    const pair = findJoinAnchors(
      leftT,
      rightT,
      isDiag ? -24 : -18,
      -2,
      isDiag ? -10 : -7.5,
    );
    if (!pair) continue;

    // Gentle, flowing baseline stroke thickness (matches Fraunces Soft's bottom serifs).
    const halfThick = isDiag ? 5.6 : 5.8;
    const flatCenter = { x: pair.a.x - shiftL, y: pair.a.y };
    bridgeAnchors.push({ a: pair.a, b: pair.b });
    bridgeContoursFlat.push(
      makeBridgeContour(
        { x: flatCenter.x - 0.25, y: flatCenter.y },
        { x: flatCenter.x + 0.25, y: flatCenter.y },
        0.2,
        0,
        i,
        10,
      ),
    );
    bridgeContoursTight.push(makeBridgeContour(pair.a, pair.b, halfThick, 2.2, i, 10));
  }

  // 3. Resample all glyph + bridge contours to ~3,000 evenly spaced points.
  const allGlyphContours = glyphFlatContours.flat();
  const glyphContourCount = allGlyphContours.length;
  const bridgePtsEach = 36;
  const glyphBudget = Math.max(
    1400,
    MESSAGE_CONFIG.beat6.pointBudget - bridgeContoursFlat.length * bridgePtsEach,
  );
  const glyphShape = resampleContoursByBudget(allGlyphContours, glyphBudget, 40);

  const combinedContours = [...allGlyphContours, ...bridgeContoursFlat];
  const fixedCounts: number[] = [];
  for (let i = 0; i < glyphShape.contourCount; i++) fixedCounts.push(glyphShape.counts[i]);
  for (let i = 0; i < bridgeContoursFlat.length; i++) fixedCounts.push(bridgePtsEach);
  const flatShape = resampleContoursByBudget(
    combinedContours,
    MESSAGE_CONFIG.beat6.pointBudget,
    32,
    fixedCounts,
  );

  const tightBridgeShape =
    bridgeContoursTight.length > 0
      ? resampleContoursByBudget(
          bridgeContoursTight,
          bridgeContoursTight.length * bridgePtsEach,
          bridgePtsEach,
          bridgeContoursTight.map(() => bridgePtsEach),
        )
      : null;

  // Smoothed outward normals for true, spike-free stroke-thickness tapering.
  const normals = computeContourNormals(flatShape, 6);

  // Measure flat & tight glyph-only bounds and per-glyph tight centers.
  let flatMinX = Infinity;
  let flatMaxX = -Infinity;
  let flatMinY = Infinity;
  let flatMaxY = -Infinity;
  let tightMinX = Infinity;
  let tightMaxX = -Infinity;

  for (let c = 0; c < glyphContourCount; c++) {
    const off = flatShape.offsets[c];
    const n = flatShape.counts[c];
    const shift = glyphTightShift[flatShape.glyphIndex[c]];
    for (let i = 0; i < n; i++) {
      const fx = flatShape.xs[off + i];
      const fy = flatShape.ys[off + i];
      if (fx < flatMinX) flatMinX = fx;
      if (fx > flatMaxX) flatMaxX = fx;
      if (fy < flatMinY) flatMinY = fy;
      if (fy > flatMaxY) flatMaxY = fy;
      const tx = fx + shift;
      if (tx < tightMinX) tightMinX = tx;
      if (tx > tightMaxX) tightMaxX = tx;
    }
  }

  const flatCx = (flatMinX + flatMaxX) * 0.5;
  const flatWidth = Math.max(1, flatMaxX - flatMinX);
  const flatHeight = Math.max(1, flatMaxY - flatMinY);
  const tightWidth = Math.max(1, tightMaxX - tightMinX);
  // Reference spine near the lower-middle of x-height so the bottom of the word
  // tracks the U-curve cleanly as one glowing smile arc.
  const refY = -24;
  const lastGlyphIdx = Math.max(0, glyphs.length - 1);

  // Identify the `i` dot contour (small detached outer contour high above x-height)
  // so we can keep it cheerfully round instead of squashing it.
  const isDotContour = new Uint8Array(flatShape.contourCount);
  for (let c = 0; c < glyphContourCount; c++) {
    if (flatShape.isHole[c]) continue;
    const off = flatShape.offsets[c];
    const n = flatShape.counts[c];
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      if (flatShape.ys[off + i] > maxY) maxY = flatShape.ys[off + i];
    }
    if (maxY < -52) isDotContour[c] = 1;
  }

  // Pre-compute per-point normalised horizontal coordinate `c` in [-1, 1] and
  // stagger delay (middle sags FIRST, ends curl UP after!).
  const pointCenterNorm = new Float32Array(flatShape.totalPoints);
  const pointDelay = new Float32Array(flatShape.totalPoints);
  for (let c = 0; c < flatShape.contourCount; c++) {
    const off = flatShape.offsets[c];
    const n = flatShape.counts[c];
    const isB = flatShape.isBridge[c] === 1;
    const shift = glyphTightShift[flatShape.glyphIndex[c]];
    for (let i = 0; i < n; i++) {
      const idx = off + i;
      const tx =
        isB && tightBridgeShape
          ? tightBridgeShape.xs[tightBridgeShape.offsets[c - glyphContourCount] + i]
          : flatShape.xs[idx] + shift;
      const u = clamp01((tx - tightMinX) / tightWidth);
      const cn = (u - 0.5) * 2;
      pointCenterNorm[idx] = cn;
      // Center starts immediately (0.0); ends wait up to 0.28 so at 30% you
      // unmistakably see the belly sag before the corners curl up!
      pointDelay[idx] = 0.28 * Math.pow(Math.abs(cn), 1.5);
    }
  }

  /**
   * Build an exact curved-warp keyframe at intensity `k`
   * (0 = flat, 0.5 = mid, 1.0 = settled wide smile, 1.15 = slight overshoot).
   */
  const buildKeyframe = (k: number): MorphKeyframe => {
    const xs = new Float32Array(flatShape.totalPoints);
    const ys = new Float32Array(flatShape.totalPoints);

    if (k === 0) {
      for (let i = 0; i < flatShape.totalPoints; i++) {
        xs[i] = flatShape.xs[i] - flatCx;
        ys[i] = flatShape.ys[i] - refY;
      }
      return { t: 0, xs, ys };
    }

    // Wide, joyful, slightly asymmetric U-shaped cubic Bezier smile spine.
    // Right ("y") corner rises a touch higher and wider than left ("w").
    const halfSpan = lerp(flatWidth * 0.5, flatWidth * 0.61, k);
    const leftLift = -42 * k;
    const rightLift = -58 * k;
    const bellySag = 64 * k;

    const lut = buildCubicBezierLUT(
      { x: -halfSpan * 1.0, y: leftLift },
      { x: -halfSpan * 0.48, y: bellySag },
      { x: halfSpan * 0.46, y: bellySag * 1.02 },
      { x: halfSpan * 1.04, y: rightLift },
      512,
    );

    const kTight = clamp(k, 0, 1.05);
    const domMin = lerp(flatMinX, tightMinX, clamp01(kTight));
    const domW = lerp(flatWidth, tightWidth, clamp01(kTight));
    // Smoothly grow the baseline join fillets once letters pull together.
    const bridgeBloom = smoothstep(0.28, 0.85, k);

    for (let c = 0; c < flatShape.contourCount; c++) {
      const off = flatShape.offsets[c];
      const n = flatShape.counts[c];
      const isB = flatShape.isBridge[c] === 1;
      const isHole = flatShape.isHole[c] === 1;
      const isDot = isDotContour[c] === 1;
      const gi = flatShape.glyphIndex[c];
      const shift = glyphTightShift[gi];

      for (let i = 0; i < n; i++) {
        const idx = off + i;
        let baseX: number;
        let baseY: number;
        let onx = 0;
        let ony = 0;

        if (isB && tightBridgeShape) {
          const bIdx = c - glyphContourCount;
          const bOff = tightBridgeShape.offsets[bIdx] + i;
          const anchor = bridgeAnchors[bIdx];
          const midAx = (anchor.a.x + anchor.b.x) * 0.5;
          const midAy = (anchor.a.y + anchor.b.y) * 0.5;
          // Grow outward from the left stroke anchor so nothing floats detached.
          const bx = tightBridgeShape.xs[bOff];
          const by = tightBridgeShape.ys[bOff];
          baseX = lerp(anchor.a.x, bx, bridgeBloom);
          baseY = lerp(lerp(anchor.a.y, midAy, 0.2), by, bridgeBloom);
          void midAx;
        } else {
          // Pure rigid per-glyph horizontal shift — ZERO cumulative shear!
          baseX = flatShape.xs[idx] + shift * kTight;
          baseY = flatShape.ys[idx];
          onx = normals.nx[idx];
          ony = normals.ny[idx];
        }

        const uRaw = (baseX - domMin) / domW;
        const cn = clamp((uRaw - 0.5) * 2, -1.08, 1.08);
        const absC = Math.min(1, Math.abs(cn));

        // Stroke-thickness taper: gently compressed in the middle, noticeably
        // fuller & plumper at the rising ends (smoothly extra-full on `y`'s
        // slimmer right diagonal so the smile corner stays chunky and bold).
        const endBoost = Math.pow(absC, 1.55);
        const yRightBoost = gi === lastGlyphIdx ? smoothstep(0.86, 0.98, uRaw) * 0.72 : 0;
        const rawInflate = (-0.3 + 2.0 * endBoost + yRightBoost) * clamp(k, 0, 1.08);
        const inflate = isB
          ? 0
          : isHole
            ? -0.45 * clamp01(k) // keep counters crisp & airy!
            : isDot
              ? 0.6 * clamp01(k)
              : rawInflate;

        const px = baseX + onx * inflate;
        const py = baseY + ony * inflate;

        // Subtle arc-length remapping: slightly tighter in the very center,
        // slightly roomier for `w` and `y` at the rising smile corners.
        const uLinear = clamp((px - domMin) / domW, -0.02, 1.02);
        const uCentered = (uLinear - 0.5) * 2; // -1..1
        const uShaped =
          0.5 +
          0.5 *
            lerp(
              uCentered,
              Math.sign(uCentered) * Math.pow(Math.abs(uCentered), 1.08),
              clamp01(k) * 0.7,
            );
        const uNorm = clamp01(0.035 + 0.93 * uShaped);
        const sp = sampleBezierLUT(lut, uNorm);

        // Positive `relY` = UP above the optical spine.
        const relY = -(py - refY);

        // Vertical taper: gently compressed in the middle (0.82 — keeps `d` and
        // `e` completely legible!), taller and rising at both ends (1.16 / 1.22).
        const endRise = cn < 0 ? 0.34 : 0.4;
        const sy = lerp(1, 0.82 + endRise * Math.pow(absC, 1.45), k);

        let yShaped = relY;
        if (relY > 34 && !isDot) {
          // Gently soften the very tips of `d` and `l` ascenders so the overall
          // word flows as a smile while `d` and `l` remain unmistakably tall.
          yShaped = 34 + (relY - 34) * lerp(1, 0.84, clamp01(k));
        } else if (isDot) {
          // Keep the `i` dot perched cleanly above `i` and nicely round.
          yShaped = relY * lerp(1, 0.95, clamp01(k));
        } else if (gi === lastGlyphIdx && relY < -24) {
          // Keep `y`'s descender plump, rounded, and clearly legible as a `y`,
          // just slightly tucked so it hugs the lower-right curve of the grin.
          yShaped = -24 + (relY + 24) * lerp(1, 0.82, clamp01(k));
        }
        const yOff = yShaped * sy;

        // Blend curve normal (0.58) with vertical (0.42): gives a luscious,
        // genuinely bent continuous smile shape WITHOUT crushing `l` into `y`
        // or `w` into `i` on the concave inside of the U!
        const tilt = 0.58;
        const bnx = sp.nx * tilt;
        const bny = sp.ny * tilt - (1 - tilt);
        const bnl = Math.hypot(bnx, bny) || 1;
        const nx = bnx / bnl;
        const ny = bny / bnl;

        let wx = sp.x + nx * yOff;
        let wy = sp.y + ny * yOff;

        // Smooth, continuous, plump corner swoops so `w`'s left end lifts and
        // `y`'s right end shoots upward like the corners of a warm grin while
        // keeping every rounded serif chunky and distortion-free.
        const leftSwoop = smoothstep(0.32, 0.0, uRaw) * k;
        const rightSwoop = smoothstep(0.75, 1.0, uRaw) * k;
        const leftTop = smoothstep(-26, 36, relY);
        const rightTop = smoothstep(-26, 36, relY);
        wx -= leftSwoop * (3 + 5 * leftTop);
        wy -= leftSwoop * (6 + 9 * leftTop);
        wx += rightSwoop * (5 + 11 * rightTop);
        wy -= rightSwoop * (9 + 18 * rightTop);

        // Give `y`'s rounded descender a gentle, flowing sweep hugging the grin.
        if (gi === lastGlyphIdx && !isB && relY < -20) {
          const tail = smoothstep(-20, -52, relY) * k;
          wx -= tail * 3;
          wy -= tail * 5;
        }

        // Gently soften the outer-left bottom of `w` into the curved smile arc.
        if (gi === 0 && !isB && relY < 2) {
          const foot = smoothstep(0.18, 0.0, uRaw) * smoothstep(2, -26, relY) * k;
          wy -= foot * 6;
        }

        xs[idx] = wx;
        ys[idx] = wy;
      }
    }

    return { t: k, xs, ys };
  };

  const kf0 = buildKeyframe(0);
  const kfMid = buildKeyframe(0.5);
  const kf1 = buildKeyframe(1.0);
  const kfOver = buildKeyframe(1.15);
  const morph = new PathMorph(flatShape, [kf0, kfMid, kf1, kfOver]);

  // Measure bounds across all keyframes so the SVG never clips (even on overshoot).
  let vbMinX = Infinity;
  let vbMaxX = -Infinity;
  let vbMinY = Infinity;
  let vbMaxY = -Infinity;
  let w1MinX = Infinity;
  let w1MaxX = -Infinity;
  let fMinY = Infinity;
  let fMaxY = -Infinity;
  let w1MinY = Infinity;
  let w1MaxY = -Infinity;

  for (const kf of [kf0, kfMid, kf1, kfOver]) {
    for (let i = 0; i < flatShape.totalPoints; i++) {
      const x = kf.xs[i];
      const y = kf.ys[i];
      if (x < vbMinX) vbMinX = x;
      if (x > vbMaxX) vbMaxX = x;
      if (y < vbMinY) vbMinY = y;
      if (y > vbMaxY) vbMaxY = y;
      if (kf === kf1) {
        if (x < w1MinX) w1MinX = x;
        if (x > w1MaxX) w1MaxX = x;
        if (y < w1MinY) w1MinY = y;
        if (y > w1MaxY) w1MaxY = y;
      }
      if (kf === kf0) {
        if (y < fMinY) fMinY = y;
        if (y > fMaxY) fMaxY = y;
      }
    }
  }

  const padX = 24;
  const padY = 20;
  const halfVbW = Math.ceil(Math.max(Math.abs(vbMinX), Math.abs(vbMaxX)) + padX);
  const vbY = Math.floor(vbMinY - padY);
  const vbH = Math.ceil(vbMaxY - vbMinY + padY * 2);
  const viewBox = {
    x: -halfVbW,
    y: vbY,
    width: halfVbW * 2,
    height: vbH,
  };

  const warpedWidth = Math.max(flatWidth, w1MaxX - w1MinX);
  const maxSag = Math.max(0, w1MaxY - fMaxY);
  const maxRise = Math.max(0, fMinY - w1MinY);
  const flatTopPad = Math.max(0, fMinY - vbY);
  const flatBottomPad = Math.max(0, vbY + vbH - fMaxY);

  morph.evaluate(0);
  const flatPathData = morph.toSvgPathData(false);
  morph.evaluate(1);
  const settledPathData = morph.toSvgPathData(true);

  const peakSigma = MESSAGE_CONFIG.beat6.gooPeakSigma;
  let lastKey = "";
  let lastSample: SmileMorphSample | null = null;

  const sample = (progress: number, reduced = false): SmileMorphSample => {
    const p = clamp01(progress);
    const quantKey = `${reduced ? "r" : "n"}:${Math.round(p * 1000)}`;
    if (lastSample && quantKey === lastKey) return lastSample;

    if (p <= 0.0005) {
      lastKey = quantKey;
      lastSample = {
        pathData: flatPathData,
        gooSigma: 0,
        gooSlope: 1,
        gooIntercept: 0,
        gooActive: false,
        smileAmount: 0,
        widthRatio: 1,
        sagUnits: 0,
        riseUnits: 0,
        warmth: 0,
      };
      return lastSample;
    }

    if (reduced) {
      const u = smoothstep(0, 1, p) * 0.72;
      morph.evaluate(u);
      lastKey = quantKey;
      lastSample = {
        pathData: morph.toSvgPathData(u > 0.3),
        gooSigma: 0,
        gooSlope: 1,
        gooIntercept: 0,
        gooActive: false,
        smileAmount: u,
        widthRatio: lerp(1, warpedWidth / flatWidth, u),
        sagUnits: maxSag * u,
        riseUnits: maxRise * u,
        warmth: clamp01(u),
      };
      return lastSample;
    }

    if (p >= 0.9995) {
      lastKey = quantKey;
      lastSample = {
        pathData: settledPathData,
        gooSigma: 0,
        gooSlope: 1,
        gooIntercept: 0,
        gooActive: false,
        smileAmount: 1,
        widthRatio: warpedWidth / flatWidth,
        sagUnits: maxSag,
        riseUnits: maxRise,
        warmth: 1,
      };
      return lastSample;
    }

    // Staggered per-point interpolation: middle sags early (noticeable at 30%),
    // ends curl up after, overshooting slightly (~1.14) before settling to 1.0.
    morph.evaluate((idx) => {
      const delay = pointDelay[idx];
      const absC = Math.abs(pointCenterNorm[idx]);
      // Center finishes its main sag slightly sooner for expressive stagger.
      const span = Math.max(0.2, 1 - delay - (1 - absC) * 0.12);
      const local = clamp01((p - delay) / span);
      const overshoot = 0.07 + 0.08 * absC;
      return easeSmileOvershoot(local, overshoot);
    });

    const centerAmt = easeSmileOvershoot(clamp01(p / 0.88), 0.07);
    const edgeAmt = easeSmileOvershoot(clamp01((p - 0.28) / 0.72), 0.15);
    const smileAmount = lerp(centerAmt, edgeAmt, 0.55);

    // Gooey merge peaks smoothly around p = 0.58..0.76 and settles cleanly to
    // crisp vector edges at p = 1.0. Crucially, ramp the color-matrix slope &
    // intercept proportionally with `gooEnv` so low-sigma frames stay silky
    // anti-aliased with ZERO jagged stair-stepping!
    const gooEnv = smoothstep(0.34, 0.62, p) * (1 - smoothstep(0.76, 0.95, p));
    const gooSigma = peakSigma * gooEnv;
    // Keep slope balanced with blur radius: crisp & gooey at mid-ramp, never blurry or jagged.
    const ramp = Math.pow(gooEnv, 0.85);
    const gooSlope = lerp(1, 13.5, ramp);
    const gooIntercept = lerp(0, -5.6, ramp);
    const gooActive = gooEnv > 0.05;

    const includeBridges = p > 0.3;
    const pathData = morph.toSvgPathData(includeBridges);

    lastKey = quantKey;
    lastSample = {
      pathData,
      gooSigma,
      gooSlope,
      gooIntercept,
      gooActive,
      smileAmount,
      widthRatio: lerp(1, warpedWidth / flatWidth, Math.max(0, edgeAmt)),
      sagUnits: maxSag * Math.max(0, centerAmt),
      riseUnits: maxRise * Math.max(0, edgeAmt),
      warmth: smoothstep(0.06, 0.78, p),
    };
    return lastSample;
  };

  return {
    word,
    morph,
    totalPoints: flatShape.totalPoints,
    contourCount: flatShape.contourCount,
    viewBox,
    flatWidth,
    flatHeight,
    flatTopPad,
    flatBottomPad,
    warpedWidth,
    pointCenterNorm,
    pointDelay,
    flatPathData,
    settledPathData,
    sample,
  };
}
