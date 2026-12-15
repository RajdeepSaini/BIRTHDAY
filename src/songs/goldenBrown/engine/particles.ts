import { glowSprite, petalSprite } from "./paint";
import { fbm1, mod, Rng } from "./rng";
import type { FrameCtx, Rect } from "./types";

/**
 * PARTICLES
 *  - Ambient: drifting petals and glowing pollen/motes. Each particle is a
 *    pure function of time (spawn + velocity · age, looping lifetimes), so the
 *    scene scrubs exactly and nothing is allocated per frame. Capped pools.
 *  - Swirl: motes orbit a point (the girl) with a strength from the timeline.
 *  - TapBursts: a small real-time pool for the gentle tap interaction.
 */

export interface AmbientSpec {
  kind: "petal" | "mote";
  count: number;
  area: Rect;
  seed: number;
  colors: readonly string[];
  size: readonly [number, number];
  drift: readonly [number, number]; // units / second
  life: readonly [number, number];
  sway: number;
  alpha?: number;
}

const ST = 9; // x0, y0, life, phase, size, color, spin, vx, vy

export interface Swirl {
  x: number;
  y: number;
  r: number;
  s: number;
}

export class Ambient {
  private p: Float32Array;
  private n: number;
  private sprites: HTMLCanvasElement[];
  private spec: AmbientSpec;

  constructor(spec: AmbientSpec) {
    this.spec = spec;
    this.n = spec.count;
    const r = new Rng(spec.seed);
    this.p = new Float32Array(this.n * ST);
    for (let i = 0; i < this.n; i++) {
      const o = i * ST;
      this.p[o] = r.range(spec.area.x, spec.area.x + spec.area.w);
      this.p[o + 1] = r.range(spec.area.y, spec.area.y + spec.area.h);
      this.p[o + 2] = r.range(spec.life[0], spec.life[1]);
      this.p[o + 3] = r.next();
      this.p[o + 4] = r.range(spec.size[0], spec.size[1]);
      this.p[o + 5] = r.int(0, spec.colors.length - 1);
      this.p[o + 6] = r.range(-1.6, 1.6);
      this.p[o + 7] = spec.drift[0] * r.range(0.6, 1.4);
      this.p[o + 8] = spec.drift[1] * r.range(0.6, 1.4);
    }
    this.sprites = spec.colors.map((c, i) =>
      spec.kind === "petal" ? petalSprite(c, spec.colors[(i + 1) % spec.colors.length], 40) : glowSprite(c, 64),
    );
  }

  draw(g: CanvasRenderingContext2D, fc: FrameCtx, frac = 1, swirl?: Swirl, base = 1) {
    const sp = this.spec;
    const p = this.p;
    const count = Math.floor(this.n * Math.min(1, frac * fc.q.particles));
    const t = fc.reduced ? fc.t * 0.35 : fc.t;
    const S = fc.view.S;
    const tx = fc.view.tx;
    const ty = fc.view.ty;
    const A = sp.area;
    const baseAlpha = (sp.alpha ?? 1) * base;
    const W = fc.view.W;
    const H = fc.view.H;
    for (let i = 0; i < count; i++) {
      const o = i * ST;
      const life = p[o + 2];
      const age = mod(t + p[o + 3] * life, life);
      const u = age / life;
      let x = p[o] + p[o + 7] * age + sp.sway * fbm1(i * 3.17 + t * 0.23);
      let y = p[o + 1] + p[o + 8] * age + sp.sway * 0.5 * fbm1(i * 5.3 + t * 0.31 + 40);
      x = A.x + mod(x - A.x, A.w);
      y = A.y + mod(y - A.y, A.h);
      if (swirl && swirl.s > 0.001) {
        const dx = x - swirl.x;
        const dy = y - swirl.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < swirl.r) {
          const k = 1 - dist / swirl.r;
          const ang = swirl.s * k * (t * 0.55 + p[o + 3] * 6.283);
          const c = Math.cos(ang);
          const s = Math.sin(ang);
          const pull = 1 - 0.25 * swirl.s * k;
          x = swirl.x + (dx * c - dy * s) * pull;
          y = swirl.y + (dx * s + dy * c) * pull * 0.7;
        }
      }
      const sx = tx + x * S;
      const sy = ty + y * S;
      if (sx < -60 || sy < -60 || sx > W + 60 || sy > H + 60) continue;
      const fade = Math.sin(Math.PI * u);
      const size = p[o + 4] * S;
      const spr = this.sprites[p[o + 5]];
      if (sp.kind === "petal") {
        const rot = p[o + 6] * t + p[o + 3] * 6.283;
        const flip = Math.cos(t * 1.7 + p[o + 3] * 9);
        const k = size / spr.width;
        const c = Math.cos(rot) * k;
        const s = Math.sin(rot) * k;
        g.globalAlpha = baseAlpha * Math.min(1, fade * 1.6);
        g.setTransform(c, s, -s * flip, c * flip, sx, sy);
        g.drawImage(spr, -spr.width / 2, -spr.height / 2);
      } else {
        const tw = 0.65 + 0.35 * Math.sin(t * 2.3 + p[o + 3] * 40);
        const r = size * tw;
        g.globalAlpha = baseAlpha * fade * tw;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(spr, sx - r, sy - r, r * 2, r * 2);
      }
    }
    g.globalAlpha = 1;
    g.setTransform(S, 0, 0, S, tx, ty);
  }
}

/** Real-time burst pool for taps (screen space, device pixels). */
export class TapBursts {
  private s: Float32Array; // x, y, vx, vy, age, life, rot, spin, size, kind(0 petal / 1 mote), color
  private cap: number;
  private head = 0;
  private petals: HTMLCanvasElement[];
  private motes: HTMLCanvasElement[];

  constructor(cap: number, petalColors: readonly string[], moteColor: string) {
    this.cap = cap;
    this.s = new Float32Array(cap * 11);
    for (let i = 0; i < cap; i++) this.s[i * 11 + 4] = 1e9;
    this.petals = petalColors.map((c, i) => petalSprite(c, petalColors[(i + 1) % petalColors.length], 40));
    this.motes = [glowSprite(moteColor, 64)];
  }

  spawn(x: number, y: number, n: number, scale: number) {
    for (let k = 0; k < n; k++) {
      const o = this.head * 11;
      this.head = (this.head + 1) % this.cap;
      const a = Math.random() * Math.PI * 2;
      const v = (40 + Math.random() * 140) * scale;
      this.s[o] = x;
      this.s[o + 1] = y;
      this.s[o + 2] = Math.cos(a) * v;
      this.s[o + 3] = Math.sin(a) * v - 60 * scale;
      this.s[o + 4] = 0;
      this.s[o + 5] = 1.4 + Math.random() * 1.4;
      this.s[o + 6] = Math.random() * 6.28;
      this.s[o + 7] = (Math.random() - 0.5) * 6;
      this.s[o + 8] = (10 + Math.random() * 12) * scale;
      this.s[o + 9] = k % 3 === 0 ? 1 : 0;
      this.s[o + 10] = Math.floor(Math.random() * this.petals.length);
    }
  }

  update(dt: number, scale: number) {
    const s = this.s;
    for (let i = 0; i < this.cap; i++) {
      const o = i * 11;
      if (s[o + 4] > s[o + 5]) continue;
      s[o + 4] += dt;
      s[o + 2] *= 1 - 1.6 * dt;
      s[o + 3] = s[o + 3] * (1 - 1.6 * dt) + 22 * scale * dt;
      s[o] += s[o + 2] * dt + Math.sin(s[o + 4] * 3 + i) * 8 * scale * dt;
      s[o + 1] += s[o + 3] * dt;
      s[o + 6] += s[o + 7] * dt;
    }
  }

  draw(g: CanvasRenderingContext2D) {
    const s = this.s;
    for (let i = 0; i < this.cap; i++) {
      const o = i * 11;
      const age = s[o + 4];
      const life = s[o + 5];
      if (age > life) continue;
      const fade = Math.min(1, age * 6) * (1 - age / life);
      if (s[o + 9] > 0.5) {
        const spr = this.motes[0];
        const r = s[o + 8] * 0.9;
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = fade;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(spr, s[o] - r, s[o + 1] - r, r * 2, r * 2);
      } else {
        const spr = this.petals[s[o + 10]];
        const k = s[o + 8] / spr.width;
        const c = Math.cos(s[o + 6]) * k;
        const sn = Math.sin(s[o + 6]) * k;
        const flip = Math.cos(age * 5 + i);
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = fade;
        g.setTransform(c, sn, -sn * flip, c * flip, s[o], s[o + 1]);
        g.drawImage(spr, -spr.width / 2, -spr.height / 2);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
}
