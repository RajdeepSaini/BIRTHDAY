import type { Path as OpenTypePath } from "opentype.js";
import { clamp, clamp01 } from "./easing";

/**
 * ============================================================================
 *  PathMorph — reusable glyph-outline flattening, uniform resampling, contour
 *  alignment, curve-spine warping, and zero-allocation morph interpolation.
 *
 *  Shared by:
 *    - Beat 6's "widely" Smile Morph (multi-keyframe 1:1 staggered warp)
 *    - Beat 5's Rewind Morph (many-contour sentence -> 2 rounded triangles)
 *
 *  All heavy geometry (Bezier flattening, arc-length resampling, winding
 *  normalisation, cyclic alignment, normal smoothing, keyframe buffers) is
 *  computed ONCE at load time into packed Float32Arrays. Per-frame calls only
 *  interpolate numbers into a pre-allocated scratch buffer.
 * ============================================================================
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface RawContour {
  points: Vec2[];
  /** Signed area in screen space (+y down): > 0 is clockwise (outer). */
  area: number;
  isHole: boolean;
  glyphIndex: number;
  /** Optional tag (e.g. "bridge") for auxiliary connecting contours. */
  tag?: string;
}

export interface ResampledShape {
  totalPoints: number;
  contourCount: number;
  xs: Float32Array;
  ys: Float32Array;
  /** Start point index of each contour inside `xs`/`ys`. */
  offsets: Uint32Array;
  /** Point count of each contour. */
  counts: Uint16Array;
  /** 1 if counter/hole contour, 0 if outer filled contour. */
  isHole: Uint8Array;
  /** Owning glyph index for each contour. */
  glyphIndex: Uint16Array;
  /** 1 if auxiliary bridge contour, 0 if original glyph contour. */
  isBridge: Uint8Array;
  bounds: Bounds;
}

export interface MorphKeyframe {
  /** Parameter value at which this keyframe sits (e.g. 0, 0.5, 1, 1.15). */
  t: number;
  xs: Float32Array;
  ys: Float32Array;
}

export interface BezierSample {
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** Unit normal pointing UP when tangent points right in +y-down space. */
  nx: number;
  ny: number;
}

export interface BezierLUT {
  samples: number;
  totalLength: number;
  x: Float32Array;
  y: Float32Array;
  tx: Float32Array;
  ty: Float32Array;
  len: Float32Array;
}

/** Decode a Vite `?inline` base64 data URL synchronously (zero network). */
export function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) {
    throw new Error("[PathMorph] Expected an inline base64 data URL for local font.");
  }
  const meta = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  if (!meta.includes(";base64")) {
    const decoded = decodeURIComponent(body);
    const bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i) & 0xff;
    return bytes.buffer;
  }
  const bin = atob(body);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** Signed area of a closed polygon in screen coords (+y down; CW > 0). */
export function signedArea(points: readonly Vec2[]): number {
  const n = points.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

export function signedAreaArrays(
  xs: Float32Array,
  ys: Float32Array,
  offset: number,
  count: number,
): number {
  if (count < 3) return 0;
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    sum += xs[offset + i] * ys[offset + j] - xs[offset + j] * ys[offset + i];
  }
  return sum * 0.5;
}

export function contourPerimeter(points: readonly Vec2[]): number {
  const n = points.length;
  if (n < 2) return 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

export function computeBounds(xs: Float32Array, ys: Float32Array): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/** Point-in-polygon test (ray casting) to classify true holes vs detached dots. */
function pointInPolygon(px: number, py: number, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Flatten an `opentype.js` glyph path into closed polyline contours and
 * normalise winding so EVERY outer contour is clockwise (`area > 0`) and
 * EVERY inner counter/hole is counter-clockwise (`area < 0`).
 * This guarantees overlapping glyphs fuse cleanly under `fill-rule="nonzero"`.
 */
export function extractGlyphContours(
  path: OpenTypePath,
  glyphIndex: number,
  maxStep = 1.6,
): RawContour[] {
  const polys: Vec2[][] = [];
  let cur: Vec2[] = [];
  let cx = 0;
  let cy = 0;

  const push = (x: number, y: number) => {
    const last = cur[cur.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) > 0.04) {
      cur.push({ x, y });
    }
  };

  const closeCurrent = () => {
    if (cur.length > 2) {
      const first = cur[0];
      const last = cur[cur.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < 0.05) {
        cur.pop();
      }
      if (cur.length >= 3 && Math.abs(signedArea(cur)) > 0.25) {
        polys.push(cur);
      }
    }
    cur = [];
  };

  for (const cmd of path.commands) {
    if (cmd.type === "M") {
      closeCurrent();
      cur = [{ x: cmd.x, y: cmd.y }];
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === "L") {
      const dist = Math.hypot(cmd.x - cx, cmd.y - cy);
      const steps = Math.max(1, Math.ceil(dist / maxStep));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        push(cx + (cmd.x - cx) * t, cy + (cmd.y - cy) * t);
      }
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === "Q") {
      const approx =
        Math.hypot(cmd.x1 - cx, cmd.y1 - cy) + Math.hypot(cmd.x - cmd.x1, cmd.y - cmd.y1);
      const steps = Math.max(4, Math.ceil(approx / maxStep));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        push(
          mt * mt * cx + 2 * mt * t * cmd.x1 + t * t * cmd.x,
          mt * mt * cy + 2 * mt * t * cmd.y1 + t * t * cmd.y,
        );
      }
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === "C") {
      const approx =
        Math.hypot(cmd.x1 - cx, cmd.y1 - cy) +
        Math.hypot(cmd.x2 - cmd.x1, cmd.y2 - cmd.y1) +
        Math.hypot(cmd.x - cmd.x2, cmd.y - cmd.y2);
      const steps = Math.max(6, Math.ceil(approx / maxStep));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        const mt2 = mt * mt;
        const t2 = t * t;
        push(
          mt2 * mt * cx + 3 * mt2 * t * cmd.x1 + 3 * mt * t2 * cmd.x2 + t2 * t * cmd.x,
          mt2 * mt * cy + 3 * mt2 * t * cmd.y1 + 3 * mt * t2 * cmd.y2 + t2 * t * cmd.y,
        );
      }
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === "Z") {
      closeCurrent();
    }
  }
  closeCurrent();

  // Determine the glyph's dominant outer winding sign (from its largest contour).
  // Variable-font-derived static fonts (like Fraunces) often contain overlapping
  // outer stroke contours (e.g. the two arms of `y` or `w`); checking a single
  // point would falsely treat an overlapping stroke as a hole. We require >= 85%
  // of sampled boundary points to lie inside the enclosing contour AND opposite
  // original winding (or 100% containment for mismatched-winding fonts).
  const rawAreas = polys.map((p) => signedArea(p));
  let largestIdx = 0;
  for (let i = 1; i < rawAreas.length; i++) {
    if (Math.abs(rawAreas[i]) > Math.abs(rawAreas[largestIdx])) largestIdx = i;
  }
  const outerSign = rawAreas.length > 0 && rawAreas[largestIdx] < 0 ? -1 : 1;

  const containmentFraction = (inner: readonly Vec2[], outer: readonly Vec2[]): number => {
    const samples = Math.min(16, inner.length);
    let inside = 0;
    for (let s = 0; s < samples; s++) {
      const pt = inner[Math.floor((s * inner.length) / samples)];
      if (pointInPolygon(pt.x, pt.y, outer)) inside += 1;
    }
    return inside / Math.max(1, samples);
  };

  return polys.map((pts, idx) => {
    const myArea = rawAreas[idx];
    const myAbs = Math.abs(myArea);
    const mySign = myArea < 0 ? -1 : 1;
    let depth = 0;
    for (let j = 0; j < polys.length; j++) {
      if (j === idx) continue;
      if (Math.abs(rawAreas[j]) <= myAbs) continue;
      if (containmentFraction(pts, polys[j]) >= 0.85) depth += 1;
    }
    // Opposite winding to the glyph's largest outer contour indicates a counter
    // when nested (and also catches counters enclosed by two overlapping strokes).
    const isHole = depth % 2 === 1 || (mySign !== outerSign && myAbs < Math.abs(rawAreas[largestIdx]) * 0.65);
    let area = myArea;
    const shouldBePositive = !isHole;
    let oriented = pts;
    if ((shouldBePositive && area < 0) || (!shouldBePositive && area > 0)) {
      oriented = [...pts].reverse();
      area = -area;
    }
    return { points: oriented, area, isHole, glyphIndex };
  });
}

/** Resample a single closed polygon into `count` evenly spaced points by arc length. */
export function resampleContour(
  points: readonly Vec2[],
  count: number,
  outX: Float32Array,
  outY: Float32Array,
  offset = 0,
): void {
  const n = points.length;
  if (n === 0 || count <= 0) return;
  if (n === 1) {
    for (let i = 0; i < count; i++) {
      outX[offset + i] = points[0].x;
      outY[offset + i] = points[0].y;
    }
    return;
  }

  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const total = cum[n];
  if (total < 1e-6) {
    for (let i = 0; i < count; i++) {
      outX[offset + i] = points[0].x;
      outY[offset + i] = points[0].y;
    }
    return;
  }

  let seg = 0;
  for (let i = 0; i < count; i++) {
    const target = (i / count) * total;
    while (seg < n - 1 && cum[seg + 1] < target) seg += 1;
    const segLen = cum[seg + 1] - cum[seg];
    const f = segLen > 1e-9 ? (target - cum[seg]) / segLen : 0;
    const a = points[seg];
    const b = points[(seg + 1) % n];
    outX[offset + i] = a.x + (b.x - a.x) * f;
    outY[offset + i] = a.y + (b.y - a.y) * f;
  }
}

/**
 * Resample a list of contours to a total point budget, distributed
 * proportionally to perimeter with a minimum floor per contour.
 */
export function resampleContoursByBudget(
  contours: readonly RawContour[],
  totalBudget: number,
  minPerContour = 24,
  fixedCounts?: readonly number[],
): ResampledShape {
  const cCount = contours.length;
  const counts = new Uint16Array(cCount);
  const offsets = new Uint32Array(cCount);
  const isHole = new Uint8Array(cCount);
  const glyphIndex = new Uint16Array(cCount);
  const isBridge = new Uint8Array(cCount);

  if (fixedCounts && fixedCounts.length === cCount) {
    for (let i = 0; i < cCount; i++) counts[i] = Math.max(8, fixedCounts[i]);
  } else {
    const perims = contours.map((c) => Math.max(1, contourPerimeter(c.points)));
    const totalPerim = perims.reduce((s, p) => s + p, 0) || 1;
    const minTotal = cCount * minPerContour;
    const extra = Math.max(0, totalBudget - minTotal);
    for (let i = 0; i < cCount; i++) {
      counts[i] = minPerContour + Math.round((perims[i] / totalPerim) * extra);
    }
  }

  let totalPoints = 0;
  for (let i = 0; i < cCount; i++) {
    offsets[i] = totalPoints;
    totalPoints += counts[i];
    isHole[i] = contours[i].isHole ? 1 : 0;
    glyphIndex[i] = contours[i].glyphIndex;
    isBridge[i] = contours[i].tag === "bridge" ? 1 : 0;
  }

  const xs = new Float32Array(totalPoints);
  const ys = new Float32Array(totalPoints);
  for (let i = 0; i < cCount; i++) {
    resampleContour(contours[i].points, counts[i], xs, ys, offsets[i]);
  }

  return {
    totalPoints,
    contourCount: cCount,
    xs,
    ys,
    offsets,
    counts,
    isHole,
    glyphIndex,
    isBridge,
    bounds: computeBounds(xs, ys),
  };
}

/**
 * Compute smoothed ink-outward unit normals for every point in a ResampledShape.
 * Because outer contours are CW and holes are CCW in +y-down space, `(dy, -dx)`
 * always points away from the filled ink (expanding strokes, tightening holes).
 */
export function computeContourNormals(
  shape: ResampledShape,
  smoothRadius = 3,
): { nx: Float32Array; ny: Float32Array } {
  const nx = new Float32Array(shape.totalPoints);
  const ny = new Float32Array(shape.totalPoints);

  for (let c = 0; c < shape.contourCount; c++) {
    const off = shape.offsets[c];
    const n = shape.counts[c];
    const r = Math.min(smoothRadius, Math.max(1, Math.floor(n / 6)));
    for (let i = 0; i < n; i++) {
      let sx = 0;
      let sy = 0;
      for (let k = 1; k <= r; k++) {
        const p = off + ((i - k + n) % n);
        const q = off + ((i + k) % n);
        const dx = shape.xs[q] - shape.xs[p];
        const dy = shape.ys[q] - shape.ys[p];
        const len = Math.hypot(dx, dy);
        if (len > 1e-6) {
          const w = 1 / k;
          sx += (dy / len) * w;
          sy += (-dx / len) * w;
        }
      }
      const l = Math.hypot(sx, sy) || 1;
      nx[off + i] = sx / l;
      ny[off + i] = sy / l;
    }
  }
  return { nx, ny };
}

/**
 * Align a destination closed contour (`dstX/dstY`) to a source contour
 * (`srcX/srcY`) of the same point count: matches winding direction and picks
 * the cyclic rotation minimising sum of squared centroid-relative distances
 * so contours never twist inside out during a morph.
 */
export function alignContourInPlace(
  srcX: Float32Array,
  srcY: Float32Array,
  srcOff: number,
  dstX: Float32Array,
  dstY: Float32Array,
  dstOff: number,
  count: number,
): void {
  if (count < 3) return;

  const srcArea = signedAreaArrays(srcX, srcY, srcOff, count);
  const dstArea = signedAreaArrays(dstX, dstY, dstOff, count);
  if ((srcArea >= 0) !== (dstArea >= 0)) {
    for (let i = 0, j = count - 1; i < j; i++, j--) {
      const tx = dstX[dstOff + i];
      const ty = dstY[dstOff + i];
      dstX[dstOff + i] = dstX[dstOff + j];
      dstY[dstOff + i] = dstY[dstOff + j];
      dstX[dstOff + j] = tx;
      dstY[dstOff + j] = ty;
    }
  }

  // Compare normalised centroid-relative shapes so a large translation doesn't
  // bias the angular matching.
  let scx = 0;
  let scy = 0;
  let dcx = 0;
  let dcy = 0;
  for (let i = 0; i < count; i++) {
    scx += srcX[srcOff + i];
    scy += srcY[srcOff + i];
    dcx += dstX[dstOff + i];
    dcy += dstY[dstOff + i];
  }
  scx /= count;
  scy /= count;
  dcx /= count;
  dcy /= count;

  let sScale = 0;
  let dScale = 0;
  for (let i = 0; i < count; i++) {
    sScale += (srcX[srcOff + i] - scx) ** 2 + (srcY[srcOff + i] - scy) ** 2;
    dScale += (dstX[dstOff + i] - dcx) ** 2 + (dstY[dstOff + i] - dcy) ** 2;
  }
  const sInv = 1 / Math.max(1e-4, Math.sqrt(sScale / count));
  const dInv = 1 / Math.max(1e-4, Math.sqrt(dScale / count));

  const stride = Math.max(1, Math.floor(count / 32));
  let bestShift = 0;
  let bestCost = Infinity;

  const evalShift = (shift: number, sampleStep: number): number => {
    let cost = 0;
    for (let i = 0; i < count; i += sampleStep) {
      const j = (i + shift) % count;
      const dx = (srcX[srcOff + i] - scx) * sInv - (dstX[dstOff + j] - dcx) * dInv;
      const dy = (srcY[srcOff + i] - scy) * sInv - (dstY[dstOff + j] - dcy) * dInv;
      cost += dx * dx + dy * dy;
    }
    return cost;
  };

  for (let s = 0; s < count; s += stride) {
    const c = evalShift(s, stride);
    if (c < bestCost) {
      bestCost = c;
      bestShift = s;
    }
  }

  // Fine refinement around the coarse winner.
  if (stride > 1) {
    let fineBest = bestShift;
    let fineCost = Infinity;
    for (let d = -stride; d <= stride; d++) {
      const s = (bestShift + d + count) % count;
      const c = evalShift(s, 1);
      if (c < fineCost) {
        fineCost = c;
        fineBest = s;
      }
    }
    bestShift = fineBest;
  }

  if (bestShift === 0) return;
  const tmpX = new Float32Array(count);
  const tmpY = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const j = (i + bestShift) % count;
    tmpX[i] = dstX[dstOff + j];
    tmpY[i] = dstY[dstOff + j];
  }
  dstX.set(tmpX, dstOff);
  dstY.set(tmpY, dstOff);
}

/** Build an arc-length-parameterised lookup table for a cubic Bezier curve. */
export function buildCubicBezierLUT(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  samples = 512,
): BezierLUT {
  const x = new Float32Array(samples + 1);
  const y = new Float32Array(samples + 1);
  const tx = new Float32Array(samples + 1);
  const ty = new Float32Array(samples + 1);
  const len = new Float32Array(samples + 1);

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    x[i] = mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x;
    y[i] = mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y;

    const dx =
      3 * mt2 * (p1.x - p0.x) + 6 * mt * t * (p2.x - p1.x) + 3 * t2 * (p3.x - p2.x);
    const dy =
      3 * mt2 * (p1.y - p0.y) + 6 * mt * t * (p2.y - p1.y) + 3 * t2 * (p3.y - p2.y);
    const dl = Math.hypot(dx, dy) || 1;
    tx[i] = dx / dl;
    ty[i] = dy / dl;

    if (i > 0) {
      len[i] = len[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
    }
  }

  return { samples, totalLength: len[samples], x, y, tx, ty, len };
}

/** Sample a `BezierLUT` uniformly by normalised arc length `u` in `[0, 1]`. */
export function sampleBezierLUT(lut: BezierLUT, u: number): BezierSample {
  const uc = clamp01(u);
  const target = uc * lut.totalLength;
  let lo = 0;
  let hi = lut.samples;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (lut.len[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) {
    return {
      x: lut.x[0],
      y: lut.y[0],
      tx: lut.tx[0],
      ty: lut.ty[0],
      nx: lut.ty[0],
      ny: -lut.tx[0],
    };
  }
  const seg = lut.len[lo] - lut.len[lo - 1];
  const f = seg > 1e-7 ? (target - lut.len[lo - 1]) / seg : 0;
  const rx = lut.x[lo - 1] + (lut.x[lo] - lut.x[lo - 1]) * f;
  const ry = lut.y[lo - 1] + (lut.y[lo] - lut.y[lo - 1]) * f;
  const rtx = lut.tx[lo - 1] + (lut.tx[lo] - lut.tx[lo - 1]) * f;
  const rty = lut.ty[lo - 1] + (lut.ty[lo] - lut.ty[lo - 1]) * f;
  const rl = Math.hypot(rtx, rty) || 1;
  const ntx = rtx / rl;
  const nty = rty / rl;
  return { x: rx, y: ry, tx: ntx, ty: nty, nx: nty, ny: -ntx };
}

/**
 * Construct a clockwise left-pointing isosceles triangle with true circular-arc
 * softly rounded corners. `leftX` is the exact leftmost pixel of the rounded
 * apex, and `leftX + width` is the exact rightmost vertical edge — so two
 * triangles placed at `leftX` and `leftX + width` touch cleanly with zero gap.
 */
export function makeRoundedLeftTriangle(
  leftX: number,
  centerY: number,
  width: number,
  height: number,
  cornerRadius: number,
  arcSteps = 14,
): Vec2[] {
  const halfH = height * 0.5;
  // Raw sharp vertices in CW screen order: apex -> top-right -> bottom-right.
  const raw: Vec2[] = [
    { x: 0, y: 0 },
    { x: width, y: -halfH },
    { x: width, y: halfH },
  ];
  const r = clamp(cornerRadius, 0.5, Math.min(width, height) * 0.28);
  const pts: Vec2[] = [];

  for (let i = 0; i < 3; i++) {
    const prev = raw[(i + 2) % 3];
    const curr = raw[i];
    const next = raw[(i + 1) % 3];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const l1 = Math.hypot(v1x, v1y);
    const u1x = v1x / l1;
    const u1y = v1y / l1;

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const l2 = Math.hypot(v2x, v2y);
    const u2x = v2x / l2;
    const u2y = v2y / l2;

    const cosA = clamp(u1x * u2x + u1y * u2y, -0.999, 0.999);
    const halfAngle = Math.acos(cosA) * 0.5;
    const tanHalf = Math.tan(halfAngle);
    const maxCut = Math.min(l1, l2) * 0.44;
    const cut = Math.min(r / Math.max(0.05, tanHalf), maxCut);
    const effR = cut * tanHalf;

    const t1x = curr.x + u1x * cut;
    const t1y = curr.y + u1y * cut;
    const t2x = curr.x + u2x * cut;
    const t2y = curr.y + u2y * cut;

    const bx = u1x + u2x;
    const by = u1y + u2y;
    const bl = Math.hypot(bx, by) || 1;
    const distToCenter = effR / Math.sin(halfAngle);
    const cx = curr.x + (bx / bl) * distToCenter;
    const cy = curr.y + (by / bl) * distToCenter;

    const a1 = Math.atan2(t1y - cy, t1x - cx);
    let a2 = Math.atan2(t2y - cy, t2x - cx);
    // Clockwise in +y-down means increasing angle (shortest positive sweep).
    let delta = a2 - a1;
    while (delta < 0) delta += Math.PI * 2;
    if (delta > Math.PI) delta -= Math.PI * 2;
    a2 = a1 + delta;

    for (let s = 0; s <= arcSteps; s++) {
      const a = a1 + (a2 - a1) * (s / arcSteps);
      pts.push({ x: cx + Math.cos(a) * effR, y: cy + Math.sin(a) * effR });
    }
  }

  // Normalise exact horizontal bounds to [leftX, leftX + width] so adjacent
  // triangles kiss precisely even after corner rounding pulls the apex inward.
  let minX = Infinity;
  let maxX = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
  }
  const sx = width / Math.max(1e-4, maxX - minX);
  const out = pts.map((p) => ({
    x: leftX + (p.x - minX) * sx,
    y: centerY + p.y,
  }));
  if (signedArea(out) < 0) out.reverse();
  return out;
}

/**
 * Reusable pre-allocated multi-keyframe contour morpher.
 * Supports smooth per-point parameter arrays (for staggered easing & overshoot)
 * and outputs either a single SVG path string or draws straight to Canvas2D.
 */
export class PathMorph {
  readonly shape: ResampledShape;
  readonly keyframes: readonly MorphKeyframe[];
  readonly outX: Float32Array;
  readonly outY: Float32Array;
  private readonly chunks: string[];

  constructor(shape: ResampledShape, keyframes: readonly MorphKeyframe[]) {
    if (keyframes.length < 2) {
      throw new Error("[PathMorph] At least 2 keyframes are required.");
    }
    this.shape = shape;
    this.keyframes = [...keyframes].sort((a, b) => a.t - b.t);
    this.outX = new Float32Array(shape.totalPoints);
    this.outY = new Float32Array(shape.totalPoints);
    // Pre-size token array: 1 token per point + 1 "Z" per contour.
    this.chunks = new Array<string>(shape.totalPoints + shape.contourCount);
  }

  /**
   * Evaluate the morph with a per-point parameter `u` (or uniform scalar `u`).
   * Uses smooth piecewise-linear / quadratic interpolation across sorted
   * keyframes and supports slight overshoot beyond `t = 1` when an overshoot
   * keyframe (e.g. `t = 1.16`) is supplied.
   */
  evaluate(uOrFn: number | ((pointIndex: number, contourIndex: number) => number)): void {
    const kfs = this.keyframes;
    const kLen = kfs.length;
    const outX = this.outX;
    const outY = this.outY;
    const { contourCount, offsets, counts } = this.shape;
    const isScalar = typeof uOrFn === "number";

    for (let c = 0; c < contourCount; c++) {
      const off = offsets[c];
      const end = off + counts[c];
      for (let i = off; i < end; i++) {
        const u = isScalar ? uOrFn : uOrFn(i, c);
        if (kLen === 2) {
          const k0 = kfs[0];
          const k1 = kfs[1];
          const f = (u - k0.t) / (k1.t - k0.t || 1);
          outX[i] = k0.xs[i] + (k1.xs[i] - k0.xs[i]) * f;
          outY[i] = k0.ys[i] + (k1.ys[i] - k0.ys[i]) * f;
          continue;
        }

        // Locate bracketing segment [seg, seg + 1] (clamping/extrapolating gently at ends).
        let seg = 0;
        while (seg < kLen - 2 && u > kfs[seg + 1].t) seg += 1;
        const k0 = kfs[seg];
        const k1 = kfs[seg + 1];
        const span = k1.t - k0.t || 1;
        const f = clamp((u - k0.t) / span, -0.15, 1.15);

        // Catmull-Rom-like Hermite blend across 3+ keyframes for C1-smooth arcs.
        const km = seg > 0 ? kfs[seg - 1] : null;
        const kp = seg + 2 < kLen ? kfs[seg + 2] : null;
        const x0 = k0.xs[i];
        const y0 = k0.ys[i];
        const x1 = k1.xs[i];
        const y1 = k1.ys[i];

        const m0x = km ? ((x1 - km.xs[i]) / (k1.t - km.t)) * span : x1 - x0;
        const m0y = km ? ((y1 - km.ys[i]) / (k1.t - km.t)) * span : y1 - y0;
        const m1x = kp ? ((kp.xs[i] - x0) / (kp.t - k0.t)) * span : x1 - x0;
        const m1y = kp ? ((kp.ys[i] - y0) / (kp.t - k0.t)) * span : y1 - y0;

        const f2 = f * f;
        const f3 = f2 * f;
        const h00 = 2 * f3 - 3 * f2 + 1;
        const h10 = f3 - 2 * f2 + f;
        const h01 = -2 * f3 + 3 * f2;
        const h11 = f3 - f2;

        outX[i] = h00 * x0 + h10 * m0x + h01 * x1 + h11 * m1x;
        outY[i] = h00 * y0 + h10 * m0y + h01 * y1 + h11 * m1y;
      }
    }
  }

  /** Serialise the current `outX`/`outY` into ONE unified SVG `d` string. */
  toSvgPathData(includeBridges = true): string {
    const { contourCount, offsets, counts, isBridge } = this.shape;
    const xs = this.outX;
    const ys = this.outY;
    const chunks = this.chunks;
    let w = 0;

    for (let c = 0; c < contourCount; c++) {
      if (!includeBridges && isBridge[c] === 1) continue;
      const off = offsets[c];
      const n = counts[c];
      if (n < 3) continue;
      // Round to 0.1 unit for compact, crisp SVG strings and fast parsing.
      chunks[w++] = `M${Math.round(xs[off] * 10) / 10} ${Math.round(ys[off] * 10) / 10}`;
      for (let i = 1; i < n; i++) {
        const idx = off + i;
        chunks[w++] = `L${Math.round(xs[idx] * 10) / 10} ${Math.round(ys[idx] * 10) / 10}`;
      }
      chunks[w++] = "Z";
    }

    if (w === chunks.length) return chunks.join("");
    return chunks.slice(0, w).join("");
  }

  /**
   * Draw the current `outX`/`outY` onto a 2D canvas.
   * When `perGlyph` is true, each glyph is filled independently with `nonzero`
   * so one glyph's counter can never punch a hole through a different glyph
   * while they slide across one another.
   */
  fillCanvas(ctx: CanvasRenderingContext2D, perGlyph = false): void {
    const { contourCount, offsets, counts, glyphIndex } = this.shape;
    const xs = this.outX;
    const ys = this.outY;

    if (!perGlyph) {
      ctx.beginPath();
      for (let c = 0; c < contourCount; c++) {
        const off = offsets[c];
        const n = counts[c];
        if (n < 3) continue;
        ctx.moveTo(xs[off], ys[off]);
        for (let i = 1; i < n; i++) ctx.lineTo(xs[off + i], ys[off + i]);
        ctx.closePath();
      }
      ctx.fill("nonzero");
      return;
    }

    let c = 0;
    while (c < contourCount) {
      const g = glyphIndex[c];
      ctx.beginPath();
      while (c < contourCount && glyphIndex[c] === g) {
        const off = offsets[c];
        const n = counts[c];
        if (n >= 3) {
          ctx.moveTo(xs[off], ys[off]);
          for (let i = 1; i < n; i++) ctx.lineTo(xs[off + i], ys[off + i]);
          ctx.closePath();
        }
        c += 1;
      }
      ctx.fill("nonzero");
    }
  }
}
