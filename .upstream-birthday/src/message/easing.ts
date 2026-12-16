/** Pure, deterministic math and easing helpers. No Math.random() in frames. */

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const invLerp = (a: number, b: number, v: number): number =>
  Math.abs(b - a) < 1e-6 ? (v >= b ? 1 : 0) : clamp01((v - a) / (b - a));

export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = invLerp(edge0, edge1, x);
  return t * t * (3 - 2 * t);
};

export const smooth01 = (t: number): number => {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
};

export const smootherstep = (edge0: number, edge1: number, x: number): number => {
  const t = invLerp(edge0, edge1, x);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export const easeOutCubic = (t: number): number => {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
};

export const easeInCubic = (t: number): number => {
  const u = clamp01(t);
  return u * u * u;
};

export const easeInOutCubic = (t: number): number => {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};

export const easeOutQuart = (t: number): number => {
  const u = 1 - clamp01(t);
  return 1 - u * u * u * u;
};

export const easeOutQuint = (t: number): number => {
  const u = 1 - clamp01(t);
  return 1 - u * u * u * u * u;
};

export const easeInOutSine = (t: number): number =>
  -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;

/**
 * Smooth ease-in-out with a gentle, joyful overshoot and soft settle to 1.
 * `overshoot` controls how far past 1.0 the curve peaks (e.g. 0.14 -> ~1.14).
 */
export const easeSmileOvershoot = (t: number, overshoot = 0.14): number => {
  const u = clamp01(t);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  // Base rises smoothly to 1 around u=0.68, plus a soft bell peaking near u=0.70.
  const base = 1 - Math.pow(1 - u, 3.2);
  // Smooth start so there is no sudden jerk off flat at u=0.
  const startSoft = u * u * (3 - 2 * u);
  const blended = lerp(startSoft, base, smooth01(u * 1.4));
  // Overshoot bump peaking smoothly around u = 0.68 and decaying cleanly to 0 at u = 1.
  const bumpPhase = invLerp(0.28, 1.0, u);
  const bump = Math.sin(Math.PI * Math.pow(bumpPhase, 0.78));
  const bumpShaped = bump * bump * (1 - 0.15 * bumpPhase);
  return blended + overshoot * bumpShaped;
};

/** Deterministic mulberry32 PRNG for pre-computed layouts and streaks. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic scalar hash in [0, 1) for integer index. */
export function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}
