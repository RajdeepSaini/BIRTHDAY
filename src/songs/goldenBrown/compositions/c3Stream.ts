import { GOLDEN_BROWN as GB } from "../config";
import { Butterflies, FlowerField } from "../engine/flora";
import { GrassField } from "../engine/grass";
import { drawHaze, drawSun } from "../engine/lighting";
import { canopy, hill, leafyBlob, lin, rad, rgba, sky, streakSprite, trunk } from "../engine/paint";
import { fbm1, mod, Rng } from "../engine/rng";
import type { Drawable, Shot } from "../engine/types";
import { airborne, barkPal, canopyPal, grassTones, introExtents, layer, live, meadowLooks, rectFor, sunLook, type BuildEnv } from "./common";

/**
 * C3 — A WINDING STREAM through the meadow toward a luminous horizon, with a
 * willow-like tree on the right whose long strands sway in the breeze.
 */
export function buildC3(env: BuildEnv): Shot {
  const { A, pal: p } = env;
  const hw = A / 2;
  const rng = new Rng(GB.seeds.c3);
  const ext = introExtents();
  const d: Drawable[] = [];
  const HZ = 0.075;
  const sun = { x: hw * 0.06, y: 0.045 };

  // stream centreline and half-width as functions of depth v (0 = horizon, 1 = bottom)
  const yOf = (v: number) => HZ + 0.012 + Math.pow(v, 1.7) * 0.62;
  const cx = (v: number) => 0.015 + Math.sin(v * 3.3 + 0.4) * (0.03 + 0.2 * v) * Math.max(0.6, Math.min(1.4, A));
  const hwOf = (v: number) => 0.003 + Math.pow(v, 1.45) * 0.17 * Math.max(0.75, Math.min(1.5, A));
  const vOfY = (y: number) => Math.pow(Math.max(0, (y - HZ - 0.012) / 0.62), 1 / 1.7);
  const inStream = (x: number, y: number) => {
    if (y < HZ) return false;
    const v = vOfY(y);
    return Math.abs(x - cx(v)) < hwOf(v) + 0.012;
  };

  d.push(
    layer(env, rectFor(env, ext, 0.07), 0.07, 0.3, (g, r) =>
      sky(g, {
        top: r.y,
        bottom: r.y + r.h,
        x0: r.x,
        x1: r.x + r.w,
        horizon: HZ,
        stops: [
          [0, p.skyZenith],
          [0.6, p.skyHigh],
          [0.86, p.skyPeach],
          [1, p.skyHorizon],
        ],
        below: p.skyHorizon,
        sun: { x: sun.x, y: sun.y, r: 0.03, core: p.sunCore, glow: p.sunGlow, strength: 1.1 },
        glare: { x: 0.02, y: HZ, r: Math.max(0.5, hw * 1.2), color: p.sunCore, alpha: 0.5 },
      }),
    ),
  );
  d.push(live(0.07, (g, fc, _v, a) => drawSun(g, fc, sun.x, sun.y, 0.03, sunLook(p), 0.45, a), { blend: "lighter" }));

  d.push(
    layer(env, rectFor(env, ext, 0.3, 0.02), 0.3, 0.4, (g, r) =>
      hill(g, { x0: r.x, x1: r.x + r.w, base: HZ - 0.004, bottom: r.y + r.h, waves: [[0.6, 0.01, 2], [1.8, 0.004, 0.5]], top: p.far1, low: p.far2, haze: { color: p.haze, alpha: 0.75, depth: 0.04 }, rng }),
    ),
  );
  d.push(live(0.3, (g, fc, v, a) => drawHaze(g, fc, v.x, v.x + v.w, HZ, 0.045, p.sunCore, 0.6 * a), { blend: "lighter" }));

  // meadow + stream
  d.push(
    layer(env, rectFor(env, ext, 0.75, HZ - 0.01), 0.75, 0.75, (g, r) => {
      const x0 = r.x;
      const x1 = r.x + r.w;
      const bottom = r.y + r.h;
      hill(g, {
        x0,
        x1,
        base: HZ + 0.005,
        bottom,
        waves: [[0.4, 0.004, 0.2]],
        top: p.sageLight,
        low: p.leaf,
        haze: { color: p.haze, alpha: 0.6, depth: 0.12 },
        texture: { density: 2200, colors: [p.sage, p.leaf, p.lime, p.forest], len: [0.004, 0.026], width: 0.002, depth: 0.6 },
        rng,
      });
      // banks (darker rim) then water reflecting the luminous sky
      const N = 80;
      const bank = new Path2D();
      const water = new Path2D();
      for (const [path, extra] of [
        [bank, 0.012],
        [water, 0],
      ] as const) {
        for (let i = 0; i <= N; i++) {
          const v = i / N;
          const x = cx(v) - hwOf(v) - extra * v;
          if (i) path.lineTo(x, yOf(v));
          else path.moveTo(x, yOf(v));
        }
        for (let i = N; i >= 0; i--) {
          const v = i / N;
          path.lineTo(cx(v) + hwOf(v) + extra * v, yOf(v));
        }
        path.closePath();
      }
      g.fillStyle = lin(g, 0, HZ, 0, bottom, [
        [0, p.forest],
        [1, p.emeraldDeep],
      ]);
      g.fill(bank);
      g.fillStyle = lin(g, 0, HZ, 0, yOf(1), [
        [0, p.sunCore],
        [0.25, p.skyHorizon],
        [0.6, p.skyPeach],
        [1, "#C9C3A0"],
      ]);
      g.fill(water);
      g.save();
      g.clip(water);
      g.strokeStyle = rgba("#FFFFFF", 0.35);
      for (let i = 0; i < 70; i++) {
        const v = rng.pow(0.8);
        const y = yOf(v);
        const w = hwOf(v) * rng.range(0.2, 0.9);
        const x = cx(v) + rng.range(-1, 1) * hwOf(v) * 0.6;
        g.lineWidth = 0.001 + v * 0.003;
        g.beginPath();
        g.moveTo(x - w / 2, y);
        g.lineTo(x + w / 2, y);
        g.stroke();
      }
      g.restore();
    }),
  );

  // shimmer travelling downstream
  const glints = Array.from({ length: 22 }, () => ({ v: rng.next(), off: rng.range(-0.7, 0.7), ph: rng.range(0, 40) }));
  d.push(
    live(
      0.75,
      (g, fc, _v, a) => {
        const spr = streakSprite(p.sunCore, 160, 18);
        for (const s of glints) {
          const v = mod(s.v + fc.t * 0.025 * fc.motion, 1);
          const y = yOf(v);
          const x = cx(v) + s.off * hwOf(v);
          const w = 0.01 + hwOf(v) * 0.5;
          g.globalAlpha = a * (0.25 + 0.75 * Math.max(0, Math.sin(fc.t * 2.2 + s.ph))) * (0.4 + v * 0.6);
          g.drawImage(spr, x - w / 2, y - w * 0.06, w, w * 0.12);
        }
        g.globalAlpha = a;
      },
      { blend: "lighter" },
    ),
  );

  // willow on the right
  const wx = Math.max(0.12, hw * 0.62);
  const wBase = 0.31;
  const crown = { x: wx - 0.04, y: -0.12 };
  d.push(
    layer(env, { x: wx - 0.42, y: -0.5, w: 0.84, h: 0.86 }, 0.85, 0.8, (g) => {
      trunk(g, wx, wBase, crown.y + 0.04, 0.05, 0.03, -0.03, barkPal(), -1, rng, 4);
      canopy(g, crown.x, crown.y, 0.27, 0.15, rng, canopyPal(p), -0.6, -0.5, 0.9);
    }),
  );
  const strands = Array.from({ length: 52 }, () => {
    const a = rng.range(-Math.PI, 0);
    return {
      x: crown.x + Math.cos(a) * 0.27 * rng.range(0.3, 1),
      y: crown.y + 0.04 + Math.abs(Math.sin(a)) * 0.05 + rng.range(0, 0.06),
      len: rng.range(0.14, 0.32),
      c: rng.int(0, 2),
      ph: rng.range(0, 60),
    };
  });
  const strandCols = [p.emerald, p.forest, p.leaf];
  d.push(
    live(0.86, (g, fc, _v, a) => {
      g.lineCap = "round";
      g.setLineDash([0.007, 0.004]);
      for (let c = 0; c < 3; c++) {
        g.strokeStyle = strandCols[c];
        g.lineWidth = 0.006;
        g.beginPath();
        for (const s of strands) {
          if (s.c !== c) continue;
          const sw = (0.03 * fbm1(s.ph + fc.t * 0.4) + 0.02 * fc.wind) * fc.motion;
          g.moveTo(s.x, s.y);
          g.quadraticCurveTo(s.x + sw * 0.4, s.y + s.len * 0.5, s.x + sw, s.y + s.len);
        }
        g.stroke();
      }
      g.setLineDash([]);
      g.globalAlpha = a;
    }),
  );
  // a few leafy clumps hanging lowest (keeps the willow silhouette soft)
  d.push(
    layer(env, { x: crown.x - 0.32, y: crown.y - 0.05, w: 0.64, h: 0.2 }, 0.85, 0.8, (g) => {
      for (let i = 0; i < 9; i++) {
        const x = crown.x + rng.range(-0.25, 0.22);
        const y = crown.y + rng.range(0.04, 0.1);
        const r = rng.range(0.02, 0.04);
        g.fillStyle = rad(g, x, y, r, [
          [0, p.leaf],
          [1, p.emerald],
        ], x - r * 0.3, y - r * 0.4);
        leafyBlob(g, x, y, r, rng, 0.12, 1.3);
        g.fill();
      }
    }),
  );

  const tones = grassTones(p);
  const grass = new GrassField({ x0: -hw - 0.15, x1: hw + 0.15, y0: 0.16, y1: 0.62, density: 380, h: [0.018, 0.07], w: [0.0018, 0.0042], colors: tones.sunny, rng, avoid: inStream, depthScale: 1.1 });
  d.push(live(0.95, (g, fc, v) => grass.draw(g, fc, v)));
  const flowers = new FlowerField({ x0: -hw - 0.1, x1: hw + 0.1, y0: 0.2, y1: 0.6, density: 40, size: [0.018, 0.04], stem: [0.03, 0.09], looks: meadowLooks(p), stemColors: [p.forest, p.leaf], rng, avoid: inStream });
  d.push(live(1.0, (g, fc, v) => flowers.draw(g, fc, v)));
  const front = new GrassField({ x0: -hw - 0.3, x1: hw + 0.3, y0: 0.56, y1: 0.74, density: 180, h: [0.07, 0.14], w: [0.004, 0.007], colors: tones.deep, rng, avoid: (x, y) => inStream(x, Math.min(y, 0.62)) });
  d.push(live(1.25, (g, fc, v) => front.draw(g, fc, v)));
  const bf = new Butterflies(1, { x: -hw * 0.6, y: 0.12, w: hw * 1.0, h: 0.12 }, rng, [[p.petalCream, p.petalGold]]);
  d.push(live(1.0, (g, fc) => bf.draw(g, fc, 1), { secondary: true }));
  d.push(...airborne(env, GB.seeds.c3 + 50, hw, -0.25, 0.55));

  return { id: "C3", drawables: d, extents: ext };
}
