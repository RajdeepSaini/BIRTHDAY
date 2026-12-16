import { GOLDEN_BROWN as GB } from "../config";
import { FlowerField } from "../engine/flora";
import { GrassField } from "../engine/grass";
import { drawBeams, drawDapples, drawSun, type BeamSpec } from "../engine/lighting";
import { canopy, hill, rad, rgba, sky, trunk, type Surface } from "../engine/paint";
import { Rng } from "../engine/rng";
import type { Drawable, Shot } from "../engine/types";
import { airborne, barkPal, canopyPal, grassTones, introExtents, layer, live, meadowLooks, rectFor, sunLook, type BuildEnv } from "./common";

/**
 * C4 — A BIG LONE TREE ON A RISE at the left. The sun sits behind its crown,
 * shafts of light stream through the leaves, and the tree throws a long soft
 * shadow across the meadow.
 */
export function buildC4(env: BuildEnv): Shot {
  const { A, pal: p } = env;
  const hw = A / 2;
  const rng = new Rng(GB.seeds.c4);
  const ext = introExtents();
  const d: Drawable[] = [];
  const tx = -Math.max(0.1, hw * 0.55);
  const sun = { x: tx + 0.16, y: -0.27 };

  d.push(
    layer(env, rectFor(env, ext, 0.06), 0.06, 0.3, (g, r) =>
      sky(g, {
        top: r.y,
        bottom: r.y + r.h,
        x0: r.x,
        x1: r.x + r.w,
        horizon: 0.15,
        stops: [
          [0, p.skyHigh],
          [0.5, p.skyPeach],
          [0.85, p.skyGold],
          [1, p.skyHorizon],
        ],
        below: p.skyHorizon,
        sun: { x: sun.x, y: sun.y, r: 0.035, core: p.sunCore, glow: p.sunGlow, strength: 1.2 },
      }),
    ),
  );
  d.push(live(0.06, (g, fc, _v, a) => drawSun(g, fc, sun.x, sun.y, 0.035, sunLook(p), 0.7, a), { blend: "lighter" }));

  d.push(
    layer(env, rectFor(env, ext, 0.3, 0.08), 0.3, 0.4, (g, r) => {
      hill(g, { x0: r.x, x1: r.x + r.w, base: 0.14, bottom: r.y + r.h, waves: [[0.7, 0.015, 1], [1.7, 0.006, 3]], top: p.far1, low: p.far2, haze: { color: p.haze, alpha: 0.6, depth: 0.05 }, rng });
      hill(g, {
        x0: r.x,
        x1: r.x + r.w,
        base: 0.165,
        bottom: r.y + r.h,
        waves: [[0.5, 0.02, 2], [1.4, 0.006, 1]],
        top: p.far2,
        low: p.far3,
        haze: { color: p.haze, alpha: 0.4, depth: 0.05 },
        trees: { count: Math.round(3 + A * 4), size: [0.008, 0.015], colors: [p.far3, p.sage, p.sageLight], haze: p.haze, hazeAlpha: 0.3 },
        rng,
      });
    }),
  );

  // the rise + long soft shadow
  let rise: Surface = () => 0.28;
  d.push(
    layer(env, rectFor(env, ext, 0.8, 0.0), 0.8, 0.75, (g, r) => {
      rise = hill(g, {
        x0: r.x,
        x1: r.x + r.w,
        base: 0.29,
        bottom: r.y + r.h,
        waves: [[0.6, 0.01, 0.4]],
        bumps: [[tx, Math.max(0.32, hw * 0.75), 0.15]],
        top: p.lime,
        low: p.forest,
        rim: { color: p.sunCore, width: 0.006, alpha: 0.55 },
        texture: { density: 2300, colors: [p.leaf, p.sage, p.forest, p.lime], len: [0.008, 0.026], width: 0.0022, depth: 0.4 },
        rng,
      });
      const by = rise(tx);
      g.save();
      g.globalCompositeOperation = "multiply";
      g.setTransform(g.getTransform().scale(1, 0.12));
      const cxs = tx + 0.42;
      g.fillStyle = rad(g, cxs, (by + 0.03) / 0.12, 0.55, [
        [0, rgba(p.shade, 0.5)],
        [0.6, rgba(p.shade, 0.25)],
        [1, rgba(p.shade, 0)],
      ]);
      g.fillRect(cxs - 0.6, (by + 0.03) / 0.12 - 0.6, 1.2, 1.2);
      g.restore();
    }),
  );

  // the tree (trunk + crown painted once; the crown breathes with a subtle sway)
  const by = 0.29 - 0.15 + 0.004;
  const crown = { x: tx + 0.05, y: -0.27 };
  d.push(
    layer(env, { x: tx - 0.5, y: -0.7, w: 1.0, h: 1.0 }, 0.8, 0.8, (g) => {
      trunk(g, tx, by + 0.01, crown.y + 0.1, 0.075, 0.04, 0.02, barkPal(), 1, rng, 5);
      canopy(g, crown.x, crown.y, 0.36, 0.22, rng, canopyPal(p), 0.55, 0.5, 1.15);
    }),
  );

  const beams: BeamSpec[] = Array.from({ length: 6 }, (_, i) => ({
    x: crown.x - 0.12 + i * 0.075 + rng.range(-0.02, 0.02),
    y: crown.y + 0.05,
    angle: -0.42 + rng.range(-0.05, 0.05),
    length: rng.range(0.55, 0.85),
    width: rng.range(0.035, 0.08),
    alpha: rng.range(0.3, 0.55),
    phase: rng.range(0, 40),
  }));
  d.push(live(0.8, (g, fc, _v, a) => drawBeams(g, fc, beams, p.light, 0.75 * a), { blend: "lighter" }));
  const spots = new Float32Array(26 * 4);
  for (let i = 0; i < 26; i++) {
    const x = tx + rng.range(-0.22, 0.4);
    spots[i * 4] = x;
    spots[i * 4 + 1] = rise(x) + rng.range(0.005, 0.07);
    spots[i * 4 + 2] = rng.range(0.012, 0.03);
    spots[i * 4 + 3] = rng.range(0, 50);
  }
  d.push(live(0.8, (g, fc, _v, a) => drawDapples(g, fc, spots, p.light, 0.6 * a), { blend: "lighter", secondary: true }));

  const tones = grassTones(p);
  const grass = new GrassField({ x0: -hw - 0.15, x1: hw + 0.15, y0: 0.2, y1: 0.62, density: 360, h: [0.025, 0.07], w: [0.0022, 0.0045], colors: tones.sunny, rng, avoid: (x, y) => y < rise(x) + 0.008 });
  d.push(live(1.0, (g, fc, v) => grass.draw(g, fc, v)));
  const flowers = new FlowerField({ x0: -hw - 0.1, x1: hw + 0.1, y0: 0.22, y1: 0.6, density: 38, size: [0.022, 0.042], stem: [0.04, 0.09], looks: meadowLooks(p), stemColors: [p.forest, p.leaf], rng, avoid: (x, y) => y < rise(x) + 0.012 });
  d.push(live(1.05, (g, fc, v) => flowers.draw(g, fc, v)));
  const front = new GrassField({ x0: -hw - 0.3, x1: hw + 0.3, y0: 0.54, y1: 0.74, density: 200, h: [0.07, 0.14], w: [0.004, 0.007], colors: tones.deep, rng });
  d.push(live(1.25, (g, fc, v) => front.draw(g, fc, v)));
  d.push(...airborne(env, GB.seeds.c4 + 50, hw, -0.3, 0.55, 0.5, 1));

  return { id: "C4", drawables: d, extents: ext };
}
