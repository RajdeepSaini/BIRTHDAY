import { GOLDEN_BROWN as GB } from "../config";
import { FlowerField, Butterflies } from "../engine/flora";
import { GrassField } from "../engine/grass";
import { drawHaze, drawSun } from "../engine/lighting";
import { hill, sky, type Surface } from "../engine/paint";
import { Rng } from "../engine/rng";
import type { Drawable, Shot } from "../engine/types";
import { airborne, clouds, grassTones, introExtents, layer, live, meadowLooks, rectFor, ROLL_FROM, sunLook, type BuildEnv } from "./common";

/**
 * C1 — WIDE MEADOW. Sun low on the left, rolling hills in receding tones,
 * foreground wildflowers. Built taller than the viewport: the opening
 * roll-down starts in the glowing sky above and tilts down onto it.
 */
export function buildC1(env: BuildEnv): Shot {
  const { A, pal: p } = env;
  const hw = A / 2;
  const rng = new Rng(GB.seeds.c1);
  const ext = introExtents(ROLL_FROM);
  const d: Drawable[] = [];
  const fSky = 0.35;
  const sun = { x: -Math.max(0.1, hw * 0.58), y: -0.01 };

  const skyR = rectFor(env, ext, fSky);
  d.push(
    layer(env, skyR, fSky, 0.3, (g, r) =>
      sky(g, {
        top: r.y,
        bottom: r.y + r.h,
        x0: r.x,
        x1: r.x + r.w,
        horizon: 0.07,
        stops: [
          [0, p.skyZenith],
          [0.5, p.skyHigh],
          [0.78, p.skyPeach],
          [0.93, p.skyGold],
          [1, p.skyHorizon],
        ],
        below: p.skyHorizon,
        sun: { x: sun.x, y: sun.y, r: 0.035, core: p.sunCore, glow: p.sunGlow },
        glare: { x: 0.05, y: -0.88, r: 0.9, color: p.sunCore, alpha: 0.95 },
        cirrus: { count: 8, color: "#FFFFFF", rng, y0: -0.85, y1: -0.25 },
      }),
    ),
  );
  d.push(clouds(env, GB.seeds.c1 + 10, 0.4, { x: -hw - 0.45, y: -1.02, w: A + 0.9, h: 0.78 }, Math.round(4 + A * 2.5), [0.22, 0.46], 0.006));
  d.push(live(fSky, (g, fc, _v, a) => drawSun(g, fc, sun.x, sun.y, 0.035, sunLook(p), 0.5, a), { blend: "lighter" }));

  const farR = rectFor(env, ext, 0.55, -0.02);
  d.push(
    layer(env, farR, 0.55, 0.45, (g, r) => {
      const x0 = r.x;
      const x1 = r.x + r.w;
      const bottom = r.y + r.h;
      hill(g, { x0, x1, base: 0.06, bottom, waves: [[0.55, 0.02, 1.2], [1.6, 0.008, 2]], top: p.far1, low: p.far2, haze: { color: p.haze, alpha: 0.65, depth: 0.06 }, rng });
      hill(g, {
        x0,
        x1,
        base: 0.085,
        bottom,
        waves: [[0.8, 0.022, 3.1], [2.2, 0.007, 1]],
        top: p.far2,
        low: p.far3,
        haze: { color: p.haze, alpha: 0.45, depth: 0.06 },
        trees: { count: Math.round(5 + A * 6), size: [0.008, 0.016], colors: [p.far3, p.sage, p.sageLight], haze: p.haze, hazeAlpha: 0.3 },
        rng,
      });
    }),
  );
  d.push(live(0.55, (g, fc, v, a) => drawHaze(g, fc, v.x, v.x + v.w, 0.07, 0.06, p.haze, 0.55 * a), { blend: "lighter" }));

  const midR = rectFor(env, ext, 0.75, 0.05);
  d.push(
    layer(env, midR, 0.75, 0.6, (g, r) =>
      hill(g, {
        x0: r.x,
        x1: r.x + r.w,
        base: 0.15,
        bottom: r.y + r.h,
        waves: [[0.45, 0.035, 0.4], [1.3, 0.012, 2.2]],
        top: p.sageLight,
        low: p.sage,
        rim: { color: p.sunlit, width: 0.006, alpha: 0.7 },
        haze: { color: p.haze, alpha: 0.35, depth: 0.08 },
        texture: { density: 700, colors: [p.sage, p.leaf, p.sageLight], len: [0.006, 0.014], width: 0.0018, depth: 0.15 },
        trees: { count: Math.round(2 + A * 2), size: [0.025, 0.04], colors: [p.forest, p.leaf, p.sageLight], haze: p.haze, hazeAlpha: 0.18 },
        rng,
      }),
    ),
  );

  let near: Surface = () => 0.25;
  const nearR = rectFor(env, ext, 1, 0.17);
  d.push(
    layer(env, nearR, 1, 0.8, (g, r) => {
      near = hill(g, {
        x0: r.x,
        x1: r.x + r.w,
        base: 0.255,
        bottom: r.y + r.h,
        waves: [[0.5, 0.028, 2.4], [1.4, 0.01, 0.3]],
        top: p.lime,
        low: p.forest,
        rim: { color: p.sunlit, width: 0.008, alpha: 0.6 },
        texture: { density: 2400, colors: [p.leaf, p.forest, p.sage, p.lime], len: [0.01, 0.03], width: 0.0024, depth: 0.32 },
        rng,
      });
    }),
  );

  const tones = grassTones(p);
  const grass = new GrassField({ x0: -hw - 0.15, x1: hw + 0.15, y0: 0.29, y1: 0.62, density: 430, h: [0.03, 0.075], w: [0.0026, 0.0046], colors: tones.sunny, rng, avoid: (x, y) => y < near(x) + 0.01 });
  d.push(live(1, (g, fc, v) => grass.draw(g, fc, v)));
  const flowers = new FlowerField({ x0: -hw - 0.1, x1: hw + 0.1, y0: 0.34, y1: 0.6, density: 46, size: [0.026, 0.044], stem: [0.045, 0.1], looks: meadowLooks(p), stemColors: [p.forest, p.leaf], rng });
  d.push(live(1.08, (g, fc, v) => flowers.draw(g, fc, v)));
  const front = new GrassField({ x0: -hw - 0.3, x1: hw + 0.3, y0: 0.5, y1: 0.72, density: 260, h: [0.06, 0.13], w: [0.004, 0.007], colors: tones.deep, rng, amp: 0.22 });
  d.push(live(1.25, (g, fc, v) => front.draw(g, fc, v)));

  const bf = new Butterflies(GB.particles.butterflies, { x: -hw * 0.7, y: 0.18, w: hw * 1.4, h: 0.14 }, rng, [
    [p.petalCream, p.petalGold],
    [p.petalPink, p.petalBlush],
    [p.sunlit, p.petalGold],
  ]);
  d.push(live(1.05, (g, fc) => bf.draw(g, fc, 2), { secondary: true }));
  d.push(...airborne(env, GB.seeds.c1 + 50, hw, -0.3, 0.6));

  return { id: "C1", drawables: d, extents: ext };
}
