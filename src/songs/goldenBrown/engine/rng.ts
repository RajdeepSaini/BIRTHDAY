/**
 * Deterministic randomness + noise. Every composition is built from a seeded
 * Rng so it is identical on every load; every animation reads noise as a pure
 * function of time so scrubbing is exact.
 */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  private r: () => number;
  constructor(seed: number) {
    this.r = mulberry32(seed);
  }
  /** Restart the sequence (used to replay the same shapes every frame). */
  reseed(seed: number) {
    let a = seed >>> 0;
    this.r = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  next(): number {
    return this.r();
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.r();
  }
  int(a: number, b: number): number {
    return Math.min(b, Math.floor(a + (b - a + 1) * this.r()));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.min(arr.length - 1, Math.floor(this.r() * arr.length))];
  }
  chance(p: number): boolean {
    return this.r() < p;
  }
  /** Roughly normal in [-1, 1]. */
  bell(): number {
    return (this.r() + this.r() + this.r()) / 1.5 - 1;
  }
  /** Biased toward 0 (power > 1) or 1 (power < 1). */
  pow(p: number): number {
    return Math.pow(this.r(), p);
  }
}

/** Stateless hash → [0, 1). */
export function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

const SIZE = 1024;
const TABLE = (() => {
  const r = mulberry32(0x9e3779b9);
  const t = new Float32Array(SIZE);
  for (let i = 0; i < SIZE; i++) t[i] = r();
  return t;
})();

/** Smooth 1D value noise in [-1, 1]. Allocation-free. */
export function noise1(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = TABLE[i & (SIZE - 1)];
  const b = TABLE[(i + 1) & (SIZE - 1)];
  const u = f * f * (3 - 2 * f);
  return (a + (b - a) * u) * 2 - 1;
}

/** Two octaves: organic, never periodic-looking. */
export function fbm1(x: number): number {
  return noise1(x) * 0.66 + noise1(x * 2.17 + 19.3) * 0.34;
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mod = (a: number, n: number) => ((a % n) + n) % n;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeOutSine = (t: number) => Math.sin((clamp01(t) * Math.PI) / 2);
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
export const easeInOutCubic = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/** Global breeze: a slow gust envelope shared by grass, flowers, hair, cape and particles. */
export function wind(t: number): number {
  return 0.62 + 0.38 * noise1(t * 0.11 + 3.7) + 0.12 * noise1(t * 0.53 + 41);
}

/** A gust front travelling across the world (x in world units). */
export function gust(x: number, t: number): number {
  return noise1(x * 0.9 - t * 0.85) * 0.7 + noise1(x * 2.3 - t * 1.6 + 7) * 0.3;
}
