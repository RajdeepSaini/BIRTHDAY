import type { Font } from "opentype.js";
import { MESSAGE_CONFIG } from "./config";
import { clamp, clamp01, easeInOutCubic, lerp } from "./easing";
import {
  PathMorph,
  alignContourInPlace,
  extractGlyphContours,
  makeRoundedLeftTriangle,
  resampleContour,
  resampleContoursByBudget,
  type RawContour,
  type Vec2,
} from "./pathMorph";

/**
 * ============================================================================
 *  REWIND MORPH — Beat 5 (sentence outlines -> ◀◀)
 *
 *  Re-uses `PathMorph` to extract the exact `Cormorant Garamond 500` glyph
 *  outlines of line 5 ("every single time i hear this i go back into that
 *  moment."), flatten and resample them to ~2,400 evenly spaced points, and
 *  morph them smoothly into TWO solid left-pointing triangles with softly
 *  rounded corners, side by side and touching (`◀◀`).
 *
 *  - Left half of the glyphs maps to the left rounded triangle; right half
 *    maps to the right rounded triangle.
 *  - The anchor glyphs of each half expand to the exact 100% rounded-triangle
 *    silhouette; surrounding glyphs fold into slightly staggered, concentric
 *    overlapping rounded-triangle silhouettes nestled inside (0.65..1.0) so
 *    the merge reads like sleek flowing ink converging into two crisp arrows,
 *    never chaotic spaghetti.
 *  - Inner hole contours (counters of e, o, a, g, b) smoothly collapse to
 *    their parent glyph's moving centroid, and each glyph is filled with
 *    `nonzero` independently so no counter ever punches a hole through a
 *    neighbouring glyph mid-flight.
 * ============================================================================
 */

export interface RewindMorphAsset {
  variant: "desktop" | "mobile";
  lines: string[];
  morph: PathMorph;
  totalPoints: number;
  contourCount: number;
  /** Canonical coordinate box centered at (0, 0). */
  fontSize: number;
  lineHeight: number;
  textWidth: number;
  textHeight: number;
  /** Dimensions of the two touching left-pointing triangles in canonical units. */
  iconWidth: number;
  iconHeight: number;
  /** Exact crisp SVG path of the resting sentence (for zero-jump hold). */
  restSvgPath: string;
  /** Exact crisp SVG path of the finished touching `◀◀` icon. */
  iconSvgPath: string;
  /** Per-contour normalised stagger delay (0..0.24) and hole flag. */
  contourDelay: Float32Array;
  /** Evaluate morph at `m` in `[0, 1]` and draw onto `ctx` (centered at 0,0). */
  evaluate(m: number): void;
  /** Exact 2-triangle polygon points for crisp final rendering. */
  leftTri: Vec2[];
  rightTri: Vec2[];
}

function autoWrapLines(font: Font, text: string, fontSize: number, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (cur && font.getAdvanceWidth(candidate, fontSize) > maxWidth) {
      lines.push(cur);
      cur = w;
    } else {
      cur = candidate;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function resolveLines(
  font: Font,
  text: string,
  variant: "desktop" | "mobile",
  fontSize: number,
): string[] {
  const preset =
    variant === "desktop"
      ? MESSAGE_CONFIG.rewind.desktopLines
      : MESSAGE_CONFIG.rewind.mobileLines;
  if (preset.join(" ") === text.trim()) {
    return [...preset];
  }
  return autoWrapLines(font, text, fontSize, variant === "desktop" ? 640 : 320);
}

function polyToSvg(pts: readonly Vec2[]): string {
  if (!pts.length) return "";
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += `L${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  }
  return `${d}Z`;
}

export function buildRewindMorph(
  font: Font,
  text: string,
  variant: "desktop" | "mobile",
): RewindMorphAsset {
  const fontSize = variant === "desktop" ? 56 : 42;
  const lineHeight = fontSize * 1.32;
  const scale = fontSize / font.unitsPerEm;
  const lines = resolveLines(font, text, variant, fontSize);

  // Measure each line to center it precisely around (0, 0).
  const allContours: RawContour[] = [];
  const restSvgParts: string[] = [];
  let glyphCounter = 0;
  let maxLineW = 0;

  const totalBlockH = (lines.length - 1) * lineHeight;
  // Offset baseline so optical center of the text block sits on y = 0.
  const firstBaselineY = -totalBlockH * 0.5 + fontSize * 0.28;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const lineW = font.getAdvanceWidth(line, fontSize);
    if (lineW > maxLineW) maxLineW = lineW;
    let penX = -lineW * 0.5;
    const baseY = firstBaselineY + li * lineHeight;
    const glyphs = font.stringToGlyphs(line);

    for (let gi = 0; gi < glyphs.length; gi++) {
      const g = glyphs[gi];
      if (gi > 0) penX += font.getKerningValue(glyphs[gi - 1], g) * scale;
      const p = g.getPath(penX, baseY, fontSize);
      const contours = extractGlyphContours(p, glyphCounter, 1.35);
      if (contours.length > 0) {
        restSvgParts.push(p.toPathData(1));
        for (const c of contours) allContours.push(c);
        glyphCounter += 1;
      }
      penX += (g.advanceWidth ?? font.unitsPerEm * 0.3) * scale;
    }
  }

  const budget = MESSAGE_CONFIG.rewind.pointBudget;
  const shape = resampleContoursByBudget(allContours, budget, 28);

  // Compute each contour's centroid & owning glyph's centroid.
  const cCount = shape.contourCount;
  const contourCx = new Float32Array(cCount);
  const contourCy = new Float32Array(cCount);
  const glyphSumX = new Float32Array(Math.max(1, glyphCounter));
  const glyphSumY = new Float32Array(Math.max(1, glyphCounter));
  const glyphPts = new Uint32Array(Math.max(1, glyphCounter));

  for (let c = 0; c < cCount; c++) {
    const off = shape.offsets[c];
    const n = shape.counts[c];
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i++) {
      sx += shape.xs[off + i];
      sy += shape.ys[off + i];
    }
    contourCx[c] = sx / Math.max(1, n);
    contourCy[c] = sy / Math.max(1, n);
    if (!shape.isHole[c]) {
      const g = shape.glyphIndex[c];
      glyphSumX[g] += sx;
      glyphSumY[g] += sy;
      glyphPts[g] += n;
    }
  }

  // Two solid, softly rounded left-pointing triangles, side by side and touching!
  // Slight 1.2-unit kiss ensures zero hairline anti-aliasing seam between them.
  const triW = variant === "desktop" ? 70 : 54;
  const triH = variant === "desktop" ? 80 : 62;
  const triR = variant === "desktop" ? 8.5 : 6.8;
  const overlap = 1.0;
  const iconWidth = triW * 2 - overlap;
  const iconHeight = triH;

  const leftTri = makeRoundedLeftTriangle(-iconWidth * 0.5, 0, triW, triH, triR, 16);
  const rightTri = makeRoundedLeftTriangle(-iconWidth * 0.5 + triW - overlap, 0, triW, triH, triR, 16);

  // Centroids of the two triangles (isosceles left-pointing: ~2/3 from apex).
  const leftCenterX = -iconWidth * 0.5 + triW * 0.62;
  const rightCenterX = -iconWidth * 0.5 + triW - overlap + triW * 0.62;

  // Build 3 keyframes: 0 (exact text), 0.45 (sheared/pulled-in curving mid-state),
  // 1.0 (exact solid touching ◀◀ double triangle).
  const midX = new Float32Array(shape.totalPoints);
  const midY = new Float32Array(shape.totalPoints);
  const dstX = new Float32Array(shape.totalPoints);
  const dstY = new Float32Array(shape.totalPoints);
  const contourDelay = new Float32Array(cCount);

  // Identify the 3 outer contours closest to each triangle center so they
  // definitely carry the full 1.00 silhouette (and all others nestle 0.72..1.0).
  const maxAbsX = Math.max(1, shape.bounds.width * 0.5);
  const leftOuters: Array<{ c: number; dist: number }> = [];
  const rightOuters: Array<{ c: number; dist: number }> = [];

  for (let c = 0; c < cCount; c++) {
    if (shape.isHole[c]) continue;
    const g = shape.glyphIndex[c];
    const gcx = glyphPts[g] > 0 ? glyphSumX[g] / glyphPts[g] : contourCx[c];
    const gcy = glyphPts[g] > 0 ? glyphSumY[g] / glyphPts[g] : contourCy[c];
    if (gcx < 0) {
      leftOuters.push({ c, dist: Math.hypot(gcx - leftCenterX, gcy) });
    } else {
      rightOuters.push({ c, dist: Math.hypot(gcx - rightCenterX, gcy) });
    }
  }
  leftOuters.sort((a, b) => a.dist - b.dist);
  rightOuters.sort((a, b) => a.dist - b.dist);

  const fullSet = new Set<number>();
  for (let i = 0; i < Math.min(4, leftOuters.length); i++) fullSet.add(leftOuters[i].c);
  for (let i = 0; i < Math.min(4, rightOuters.length); i++) fullSet.add(rightOuters[i].c);
  // Edge case: if all glyphs somehow fell on one side, ensure both triangles are covered.
  const forceRight = rightOuters.length === 0 && leftOuters.length > 1 ? leftOuters[leftOuters.length - 1].c : -1;
  const forceLeft = leftOuters.length === 0 && rightOuters.length > 1 ? rightOuters[0].c : -1;

  for (let c = 0; c < cCount; c++) {
    const off = shape.offsets[c];
    const n = shape.counts[c];
    const g = shape.glyphIndex[c];
    const gcx = glyphPts[g] > 0 ? glyphSumX[g] / glyphPts[g] : contourCx[c];
    const gcy = glyphPts[g] > 0 ? glyphSumY[g] / glyphPts[g] : contourCy[c];
    const goLeft = c === forceLeft ? true : c === forceRight ? false : gcx < 0;
    const tri = goLeft ? leftTri : rightTri;
    const tcx = goLeft ? leftCenterX : rightCenterX;

    // Gentle right-to-left rewind wave stagger so letters visibly fold into the
    // two triangles in a flowing, sculptural stream rather than popping at once.
    const distNorm = clamp01(Math.abs(gcx) / maxAbsX);
    const rightNorm = clamp01((gcx + maxAbsX) / (2 * maxAbsX));
    contourDelay[c] = (1 - rightNorm) * 0.14 + (1 - distNorm) * 0.1;

    if (shape.isHole[c]) {
      // Collapse holes smoothly inward to a single point inside the glyph/triangle
      // so they vanish cleanly well before the triangles lock in.
      const hcx = contourCx[c];
      const hcy = contourCy[c];
      const midCx = lerp(hcx, tcx, 0.52) - 10;
      const midCy = lerp(hcy, 0, 0.48);
      for (let i = 0; i < n; i++) {
        const idx = off + i;
        midX[idx] = midCx + (shape.xs[idx] - hcx) * 0.12;
        midY[idx] = midCy + (shape.ys[idx] - hcy) * 0.12;
        dstX[idx] = tcx;
        dstY[idx] = 0;
      }
      continue;
    }

    // Resample target rounded triangle to this contour's exact point count.
    const isFull = fullSet.has(c) || c === forceLeft || c === forceRight;
    const targetScale = isFull ? 1.0 : lerp(0.92, 0.58, distNorm);
    const scaledTri = tri.map((p) => ({
      x: tcx + (p.x - tcx) * targetScale,
      y: p.y * targetScale,
    }));
    resampleContour(scaledTri, n, dstX, dstY, off);
    alignContourInPlace(shape.xs, shape.ys, off, dstX, dstY, off, n);

    // Mid keyframe: funnel glyphs into two unmistakable left-pointing arrowhead
    // envelopes (narrower vertically toward each triangle's left apex, taller on
    // the right edge) while each glyph's outline bends smoothly into a triangle.
    const localU = goLeft
      ? clamp01((gcx + maxAbsX) / maxAbsX) // 0 = far left (apex), 1 = center (base)
      : clamp01(gcx / maxAbsX); // 0 = center (apex), 1 = far right (base)
    const funnelY = 0.16 + 0.84 * localU;
    const sidePad = goLeft ? -6 : 6;
    const midCx = lerp(gcx, tcx + (localU - 0.55) * triW * 0.36 + sidePad, 0.66) - 6 * (1 - localU);
    const midCy = gcy * 0.48 * funnelY;
    const midScale = isFull ? 0.9 : lerp(0.68, 0.5, distNorm);
    for (let i = 0; i < n; i++) {
      const idx = off + i;
      const srx = shape.xs[idx] - gcx;
      const sry = shape.ys[idx] - gcy;
      const shearedX = srx - sry * 0.26;
      const drx = (dstX[idx] - tcx) * midScale;
      const dry = dstY[idx] * midScale;
      midX[idx] = midCx + lerp(shearedX * 0.78, drx, 0.64);
      midY[idx] = midCy + lerp(sry * 0.78, dry, 0.64);
    }
  }

  const morph = new PathMorph(shape, [
    { t: 0, xs: shape.xs, ys: shape.ys },
    { t: 0.5, xs: midX, ys: midY },
    { t: 1, xs: dstX, ys: dstY },
  ]);

  const evaluate = (m: number) => {
    const p = clamp01(m);
    if (p <= 0.0005) {
      morph.evaluate(0);
      return;
    }
    if (p >= 0.9995) {
      morph.evaluate(1);
      return;
    }
    morph.evaluate((_idx, c) => {
      const d = contourDelay[c];
      const local = clamp((p - d) / Math.max(0.05, 1 - d), 0, 1);
      // Holes close gently ahead of outer contours without popping into dots early.
      if (shape.isHole[c]) return easeInOutCubic(clamp01(local * 1.22));
      return easeInOutCubic(local);
    });
  };

  return {
    variant,
    lines,
    morph,
    totalPoints: shape.totalPoints,
    contourCount: shape.contourCount,
    fontSize,
    lineHeight,
    textWidth: Math.max(1, maxLineW),
    textHeight: Math.max(fontSize, totalBlockH + fontSize * 1.15),
    iconWidth,
    iconHeight,
    restSvgPath: restSvgParts.join(" "),
    iconSvgPath: `${polyToSvg(leftTri)} ${polyToSvg(rightTri)}`,
    contourDelay,
    evaluate,
    leftTri,
    rightTri,
  };
}
