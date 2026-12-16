import { GOLDEN_BROWN as GB } from "../config";
import { Butterflies, FlowerField } from "../engine/flora";
import { drawSun } from "../engine/lighting";
import { hill, lin, mix, rad, rgba, sky, sparkleSprite, streakSprite, type HillSpec } from "../engine/paint";
import { fbm1, gust, mod, Rng } from "../engine/rng";
import type { Drawable, Shot } from "../engine/types";
import { airborne, introExtents, layer, live, meadowLooks, rectFor, sunLook, type BuildEnv } from "./common";

/**
 * C6 — A STILL LAKE mirroring green hills and the sun, with reeds and
 * cattails in the foreground and glitter on the water.
 */
export function buildC6(env: BuildEnv): Shot {
  const { A, pal: p } = env;
  const hw = A / 2;
  const rng = new Rng(GB.seeds.c6);
  const ext = introExtents();
  const d: Drawable[] = [];
  const W = 0.04; // waterline
  const sun = { x: -hw * 0.28, y: -0.02 };

  const skyStops = [
    [0, p.skyZenith],
    [0.55, p.skyHigh],
    [0.85, p.skyPeach],
    [1, p.skyHorizon],
  ] as const;
  d.push(
    layer(env, rectFor(env, ext, 0.05), 0.05, 0.3, (g, r) =>
      sky(g, { top: r.y, bottom: r.y + r.h, x0: r.x, x1: r.x + r.w, horizon: W, stops: skyStops, below: p.skyHorizon, sun: { x: sun.x, y: sun.y, r: 0.032, core: p.sunCore, glow: p.sunGlow } }),
    ),
  );
  d.push(live(0.05, (g, fc, _v, a) => drawSun(g, fc, sun.x, sun.y, 0.032, sunLook(p), 0.45, a), { blend: "lighter" }));

  // hills + their mirror image, one layer so the reflection stays locked to them
  const hillSpecs = (x0: number, x1: number, bottom: number): Omit<HillSpec, "rng">[] => [
    { x0, x1, base: W - 0.002, bottom, waves: [[0.5, 0.03, 0.6], [1.5, 0.01, 2.1]], top: p.far1, low: p.far2, haze: { color: p.haze, alpha: 0.55, depth: 0.05 } },
    { x0, x1, base: W, bottom, waves: [[0.9, 0.018, 2.2], [2.4, 0.006, 0.4]], top: p.far3, low: p.sage, haze: { color: p.haze, alpha: 0.3, depth: 0.04 } },
  ];
  d.push(
    layer(env, rectFor(env, ext, 0.4, -0.15, 0.5), 0.4, 0.55, (g, r) => {
      const x0 = r.x;
      const x1 = r.x + r.w;
      // water body: the sky, mirrored
      g.fillStyle = lin(g, 0, W, 0, r.y + r.h, [
        [0, p.skyHorizon],
        [0.25, p.skyPeach],
        [0.7, mix(p.skyHigh, p.sage, 0.25)],
        [1, mix(p.sage, p.forest, 0.3)],
      ]);
      g.fillRect(x0, W, x1 - x0, r.y + r.h - W);
      // reflection (same seeds → same silhouettes), softened by haze
      g.save();
      g.translate(0, 2 * W);
      g.scale(1, -1);
      hillSpecs(x0, x1, W - 0.001).forEach((s, i) => hill(g, { ...s, top: mix(s.top, p.haze, 0.35), low: mix(s.low, p.haze, 0.25), rng: new Rng(GB.seeds.c6 * 7 + i) }));
      g.restore();
      g.fillStyle = lin(g, 0, W, 0, W + 0.12, [
        [0, rgba(p.haze, 0.25)],
        [1, rgba(p.haze, 0.05)],
      ]);
      g.fillRect(x0, W, x1 - x0, 0.12);
      // sun's reflection column
      g.save();
      g.globalCompositeOperation = "lighter";
      g.setTransform(g.getTransform().scale(0.18, 1));
      g.fillStyle = rad(g, sun.x / 0.18, W + 0.12, 0.3, [
        [0, rgba(p.sunCore, 0.6)],
        [0.5, rgba(p.light, 0.22)],
        [1, rgba(p.light, 0)],
      ]);
      g.fillRect(sun.x / 0.18 - 0.4, W - 0.2, 0.8, 0.6);
      g.restore();
      // ripple lines
      g.strokeStyle = rgba("#FFFFFF", 0.3);
      for (let i = 0; i < 90; i++) {
        const y = W + rng.pow(1.5) * 0.36;
        const x = rng.range(x0, x1);
        const w = rng.range(0.01, 0.06) * (0.5 + (y - W) * 3);
        g.lineWidth = 0.0008 + (y - W) * 0.004;
        g.beginPath();
        g.moveTo(x - w / 2, y);
        g.lineTo(x + w / 2, y);
        g.stroke();
      }
      // the real hills above the waterline
      hillSpecs(x0, x1, W + 0.002).forEach((s, i) => hill(g, { ...s, rng: new Rng(GB.seeds.c6 * 7 + i) }));
    }),
  );

  // glitter + slow ripples on the water
  const glints = Array.from({ length: 34 }, () => ({ x: sun.x + rng.bell() * 0.06, y: W + 0.01 + rng.pow(1.3) * 0.3, s: rng.range(0.008, 0.02), ph: rng.range(0, 60) }));
  d.push(
    live(
      0.4,
      (g, fc, _v, a) => {
        const sp = sparkleSprite(p.sunCore, 48);
        for (const s of glints) {
          const tw = Math.max(0, Math.sin(fc.t * 3.1 * (0.6 + 0.4 * fc.motion) + s.ph));
          const spread = 1 + (s.y - W) * 3;
          const x = s.x + 0.01 * fbm1(s.ph + fc.t * 0.3) * spread;
          g.globalAlpha = a * tw * tw;
          g.drawImage(sp, x - s.s, s.y - s.s, s.s * 2, s.s * 2);
        }
        const st = streakSprite(p.sunCore, 160, 18);
        for (let i = 0; i < 9; i++) {
          const y = W + 0.02 + i * 0.035;
          const x = -hw - 0.2 + mod(i * 0.37 + fc.t * 0.01 * fc.motion, A + 0.4);
          const w = 0.06 + i * 0.02;
          g.globalAlpha = a * 0.22;
          g.drawImage(st, x - w / 2, y - w * 0.04, w, w * 0.08);
        }
        g.globalAlpha = a;
      },
      { blend: "lighter" },
    ),
  );

  // the near shore
  d.push(
    layer(env, rectFor(env, ext, 0.95, 0.36), 0.95, 0.75, (g, r) =>
      hill(g, {
        x0: r.x,
        x1: r.x + r.w,
        base: 0.44,
        bottom: r.y + r.h,
        waves: [[0.6, 0.02, 1.2], [1.6, 0.008, 0.2]],
        top: p.lime,
        low: p.forest,
        rim: { color: p.sunlit, width: 0.006, alpha: 0.6 },
        texture: { density: 2000, colors: [p.leaf, p.sage, p.forest, p.lime], len: [0.01, 0.028], width: 0.0024, depth: 0.25 },
        rng,
      }),
    ),
  );
  const flowers = new FlowerField({ x0: -hw - 0.1, x1: hw + 0.1, y0: 0.46, y1: 0.62, density: 30, size: [0.025, 0.04], stem: [0.04, 0.08], looks: meadowLooks(p), stemColors: [p.forest, p.leaf], rng });
  d.push(live(1.0, (g, fc, v) => flowers.draw(g, fc, v)));

  // reeds and cattails, in clumps at both sides
  const reeds = Array.from({ length: Math.round(46 + A * 10) }, () => {
    const side = rng.chance(0.5) ? -1 : 1;
    const x = side * (hw * rng.range(0.45, 1.05) + rng.range(0, 0.06));
    return { x, y: rng.range(0.62, 0.74), h: rng.range(0.22, 0.5), w: rng.range(0.003, 0.006), head: rng.chance(0.35), ph: rng.range(0, 80), c: rng.int(0, 2) };
  });
  const reedCols = [p.emerald, p.forest, "#5E7A3E"];
  d.push(
    live(1.2, (g, fc, _v, a) => {
      const tipX = (r: (typeof reeds)[number]) => {
        const ang = (0.07 * fbm1(r.x * 2 + fc.t * 0.45 + r.ph) + 0.05 * gust(r.x, fc.t) * fc.wind) * fc.motion + 0.03;
        return [r.x + Math.sin(ang) * r.h, r.y - Math.cos(ang) * r.h] as const;
      };
      for (let c = 0; c < 3; c++) {
        g.fillStyle = reedCols[c];
        g.beginPath();
        for (const r of reeds) {
          if (r.c !== c) continue;
          const [tx, ty] = tipX(r);
          g.moveTo(r.x - r.w, r.y);
          g.quadraticCurveTo(r.x + (tx - r.x) * 0.3 - r.w * 0.4, r.y - r.h * 0.55, tx, ty);
          g.quadraticCurveTo(r.x + (tx - r.x) * 0.3 + r.w * 0.4, r.y - r.h * 0.55, r.x + r.w, r.y);
        }
        g.fill();
      }
      g.fillStyle = "#5A3A22";
      for (const r of reeds) {
        if (!r.head) continue;
        const [tx] = tipX(r);
        g.beginPath();
        g.ellipse(r.x + (tx - r.x) * 0.86, r.y - r.h * 0.84, 0.007, 0.03, (tx - r.x) * 2, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = a;
    }),
  );
  const bf = new Butterflies(1, { x: -hw * 0.3, y: 0.3, w: hw * 0.8, h: 0.1 }, rng, [[p.petalBlush, p.petalPink]]);
  d.push(live(1.05, (g, fc) => bf.draw(g, fc, 1), { secondary: true }));
  d.push(...airborne(env, GB.seeds.c6 + 50, hw, -0.25, 0.6, 0.35, 0.6));

  return { id: "C6", drawables: d, extents: ext };
}
