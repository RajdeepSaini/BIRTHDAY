import { MESSAGE_CONFIG } from "./config";
import { clamp01, createRng, lerp } from "./easing";

/**
 * Shared deterministic leftward-sliding metro light streaks.
 *
 * Parameterised by `dt = t - beat6Start` (negative during the last ~0.55s of
 * Beat 5's rewind, `>= 0` throughout Beat 6). Because both Beat 5's exit and
 * Beat 6's entrance evaluate the exact same continuous scroll function
 * `metroScrollAt(dt)`, the rewind's leftward slide flows directly into the
 * metro window's passing lights with zero visible cut.
 */

export interface MetroStreak {
  /** Normalised vertical position inside the viewport/window (0..1). */
  yFrac: number;
  /** Initial horizontal offset inside the repeating world strip (0..1). */
  xPhase: number;
  /** Length in reference pixels (at 1440px width). */
  length: number;
  /** Thickness in CSS pixels. */
  thickness: number;
  /** Parallax speed multiplier (distant = slow, near = fast). */
  speed: number;
  /** Base opacity (subtle & atmospheric, never harsh). */
  alpha: number;
  /** Colour triplet "r,g,b" — strictly warm gold, soft cream, or subtle rose accent. */
  rgb: string;
  /** Soft halo multiplier (0 for crisp distant filament, >0 for blurred lamp). */
  glow: number;
  /** Repeating period multiplier in reference pixels. */
  period: number;
}

const STREAK_COLORS = [
  "255, 217, 138", // warm gold light
  "223, 170, 100", // golden brown amber
  "243, 230, 209", // soft cream station fluorescent
  "201, 162, 78", // muted gold
  "217, 118, 142", // project rose accent (rare distant signal/taillight)
] as const;

function createStreaks(): MetroStreak[] {
  const rng = createRng(20260601);
  const list: MetroStreak[] = [];

  // 3 soft, wide distant tunnel-light bands (atmospheric depth, not clutter).
  const bandYs = [0.22, 0.44, 0.68];
  for (let i = 0; i < bandYs.length; i++) {
    list.push({
      yFrac: bandYs[i],
      xPhase: rng(),
      length: 520 + rng() * 340,
      thickness: 14 + rng() * 12,
      speed: 0.42 + i * 0.08,
      alpha: 0.045 + rng() * 0.025,
      rgb: i === 1 ? "255, 217, 138" : "223, 170, 100",
      glow: 2.2,
      period: 2400 + i * 380,
    });
  }

  // 28 refined, intentional horizontal passing-lamp streaks (no particle spam).
  for (let i = 0; i < 28; i++) {
    const depth = rng(); // 0 = far, 1 = close
    const isAccent = i === 5 || i === 16 || i === 24; // 3 faint rose tunnel signals
    const isCream = !isAccent && i % 4 === 0;
    const rgb = isAccent
      ? STREAK_COLORS[4]
      : isCream
        ? STREAK_COLORS[2]
        : STREAK_COLORS[i % 2 === 0 ? 0 : 1];

    // Cluster gently in realistic tunnel-lamp horizons (upper & mid-lower glass).
    const zone = i % 3;
    const yFrac =
      zone === 0
        ? 0.12 + rng() * 0.2
        : zone === 1
          ? 0.33 + rng() * 0.24
          : 0.6 + rng() * 0.22;

    list.push({
      yFrac,
      xPhase: rng(),
      length: lerp(120, 440, depth) * (isAccent ? 0.68 : 1),
      thickness: lerp(1.6, 4.6, depth),
      speed: lerp(0.52, 1.55, depth),
      alpha: lerp(0.16, 0.4, depth) * (isAccent ? 0.72 : 1),
      rgb,
      glow: lerp(2.8, 4.8, depth),
      period: lerp(1500, 2550, rng()),
    });
  }

  return list;
}

export const METRO_STREAKS: readonly MetroStreak[] = createStreaks();

/**
 * Closed-form integral of the leftward speed profile `v(dt)`:
 * - For `dt <= 0` (end of Beat 5 rewind): fast constant `entrySpeedPx`.
 * - For `0 < dt < settleSec`: smoothly decelerates from `entrySpeedPx` to `cruiseSpeedPx`.
 * - For `dt >= settleSec`: steady, dreamy `cruiseSpeedPx`.
 * Continuous in both position AND velocity at `dt = 0`!
 */
export function metroMotionAt(
  dt: number,
  reduced = false,
): { scroll: number; speedRatio: number } {
  const cfg = MESSAGE_CONFIG.beat6;
  const v0 = reduced ? cfg.cruiseSpeedPx * 0.22 : cfg.entrySpeedPx;
  const v1 = reduced ? cfg.cruiseSpeedPx * 0.12 : cfg.cruiseSpeedPx;
  const T = cfg.settleSpeedSec;

  if (dt <= 0) {
    return { scroll: v0 * dt, speedRatio: reduced ? 0.35 : v0 / cfg.cruiseSpeedPx };
  }
  if (dt < T) {
    // v(s) = v1 + (v0 - v1) * (1 - s)^3, s = dt / T
    // Integral from 0..dt = v1 * dt + (v0 - v1) * T * (1 - (1 - s)^4) / 4
    const s = dt / T;
    const oneMinus = 1 - s;
    const scroll = v1 * dt + (v0 - v1) * T * (1 - Math.pow(oneMinus, 4)) * 0.25;
    const v = v1 + (v0 - v1) * Math.pow(oneMinus, 3);
    return { scroll, speedRatio: v / cfg.cruiseSpeedPx };
  }
  const settleDist = v1 * T + (v0 - v1) * T * 0.25;
  return {
    scroll: settleDist + v1 * (dt - T),
    speedRatio: v1 / cfg.cruiseSpeedPx,
  };
}

/**
 * Render the leftward-sliding streaks into `ctx` (sized `width` x `height` in CSS px).
 * `intensity` scales overall opacity (0..1); `stretchBoost` elongates streaks during
 * the high-speed rewind handoff.
 */
export function drawMetroStreaks(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dt: number,
  intensity: number,
  reduced = false,
  includePillars = true,
): void {
  if (intensity <= 0.002 || width <= 0 || height <= 0) return;

  const { scroll, speedRatio } = metroMotionAt(dt, reduced);
  const scaleX = Math.max(0.55, Math.min(1.15, width / 1200));
  const stretch = reduced ? 1 : lerp(1, 2.35, clamp01((speedRatio - 1) / 3.4));

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < METRO_STREAKS.length; i++) {
    const s = METRO_STREAKS[i];
    const period = s.period * scaleX;
    const len = s.length * scaleX * stretch;
    const raw = s.xPhase * period - scroll * s.speed * scaleX;
    const wrapped = ((raw % period) + period) % period;
    // Draw moving right -> left, spanning smoothly past both edges.
    const x = wrapped - len;
    if (x > width + 40 || x + len < -40) continue;

    const y = s.yFrac * height;
    const a = s.alpha * intensity;

    // Tapered horizontal streak gradient: soft tail on right, brighter head on left.
    const grad = ctx.createLinearGradient(x, y, x + len, y);
    grad.addColorStop(0, `rgba(${s.rgb}, 0)`);
    grad.addColorStop(0.18, `rgba(${s.rgb}, ${(a * 0.95).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(${s.rgb}, ${(a * 0.55).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${s.rgb}, 0)`);

    // Soft outer glow band (cheap rect, no expensive ctx.shadowBlur).
    if (s.glow > 0) {
      const gh = s.thickness * s.glow * 2.1;
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = grad;
      ctx.fillRect(x, y - gh * 0.5, len, gh);
    }

    // Crisp luminous core filament.
    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.fillRect(x, y - s.thickness * 0.5, len, s.thickness);
  }

  ctx.restore();

  // Softly feathered passing dark tunnel pillars (motion-blurred edges, never hard bars).
  if (includePillars && !reduced) {
    const pillarPeriod = 1120 * scaleX;
    const pillarW = 130 * scaleX;
    const raw = -scroll * 1.18 * scaleX;
    const first = (((raw % pillarPeriod) + pillarPeriod) % pillarPeriod) - pillarPeriod;
    const pa = (0.48 * intensity).toFixed(3);
    ctx.save();
    for (let px = first; px < width + pillarW; px += pillarPeriod) {
      if (px + pillarW < 0) continue;
      const pg = ctx.createLinearGradient(px, 0, px + pillarW, 0);
      pg.addColorStop(0, "rgba(4, 3, 4, 0)");
      pg.addColorStop(0.32, `rgba(4, 3, 4, ${pa})`);
      pg.addColorStop(0.68, `rgba(4, 3, 4, ${pa})`);
      pg.addColorStop(1, "rgba(4, 3, 4, 0)");
      ctx.fillStyle = pg;
      ctx.fillRect(px, 0, pillarW, height);
    }
    ctx.restore();
  }
}
