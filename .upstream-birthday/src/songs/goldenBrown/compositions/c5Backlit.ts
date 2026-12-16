import { GOLDEN_BROWN as GB } from "../config";
import { FlowerField } from "../engine/flora";
import { GrassField } from "../engine/grass";
import { drawHaze, drawSun } from "../engine/lighting";
import { glowSprite, hill, mix, rgba, sky } from "../engine/paint";
import { Rng } from "../engine/rng";
import type { Drawable, Shot } from "../engine/types";
import { airborne, introExtents, layer, live, rectFor, sunLook, type BuildEnv } from "./common";

/**
 * C5 — TALL GRASS AND FLOWERS BACKLIT BY A LOW SUN. Blades and petals become
 * dark shapes with glowing rims; the air is full of golden haze and motes.
 */
export function buildC5(env: BuildEnv): Shot {
  const { A, pal: p } = env;
  const hw = A / 2;
  const rng = new Rng(GB.seeds.c5);
  const ext = introExtents();
  const d: Drawable[] = [];
  const HZ = 0.17;
  const sun = { x: hw * 0.22, y: 0.115 };

  d.push(
    layer(env, rectFor(env, ext, 0.06), 0.06, 0.3, (g, r) =>
      sky(g, {
        top: r.y,
        bottom: r.y + r.h,
        x0: r.x,
        x1: r.x + r.w,
        horizon: HZ,
        stops: [
          [0, p.skyPeach],
          [0.45, p.skyGold],
          [0.85, p.light],
          [1, p.sunCore],
        ],
        below: p.skyHorizon,
        sun: { x: sun.x, y: sun.y, r: 0.05, core: p.sunCore, glow: p.lightWarm, strength: 1.5 },
      }),
    ),
  );
  d.push(live(0.06, (g, fc, _v, a) => drawSun(g, fc, sun.x, sun.y, 0.05, sunLook(p), 0.9, a), { blend: "lighter" }));
  d.push(
    layer(env, rectFor(env, ext, 0.3, 0.1), 0.3, 0.35, (g, r) =>
      hill(g, { x0: r.x, x1: r.x + r.w, base: HZ - 0.005, bottom: r.y + r.h, waves: [[0.6, 0.02, 0.8], [1.7, 0.007, 2]], top: mix(p.far2, p.light, 0.35), low: mix(p.sage, p.light, 0.25), haze: { color: p.sunCore, alpha: 0.7, depth: 0.05 }, rng }),
    ),
  );
  d.push(
    layer(env, rectFor(env, ext, 0.6, 0.12), 0.6, 0.45, (g, r) =>
      hill(g, {
        x0: r.x,
        x1: r.x + r.w,
        base: HZ + 0.025,
        bottom: r.y + r.h,
        waves: [[0.45, 0.012, 2.6]],
        top: mix(p.sage, p.light, 0.3),
        low: p.forest,
        rim: { color: p.sunCore, width: 0.006, alpha: 0.8 },
        texture: { density: 1600, colors: ["#4C6A3E", "#3A5934", p.sage], len: [0.008, 0.03], width: 0.0024, depth: 0.4 },
        rng,
      }),
    ),
  );
  // glowing haze in front of the far meadow
  d.push(live(0.6, (g, fc, v, a) => drawHaze(g, fc, v.x, v.x + v.w, HZ + 0.03, 0.1, p.light, 0.75 * a), { blend: "lighter" }));
  d.push(
    live(
      0.4,
      (g, fc, _v, a) => {
        const r = 0.75 + 0.03 * Math.sin(fc.t * 0.5);
        g.globalAlpha = a * 0.55;
        g.drawImage(glowSprite(p.lightWarm, 256), sun.x - r, sun.y - r * 0.7, r * 2, r * 1.4);
        g.globalAlpha = a;
      },
      { blend: "lighter" },
    ),
  );

  const dark = ["#2E4A2C", "#26412A", "#1F3826"] as const;
  const tall = new GrassField({
    x0: -hw - 0.2,
    x1: hw + 0.2,
    y0: 0.4,
    y1: 0.66,
    density: 320,
    h: [0.16, 0.42],
    w: [0.0028, 0.006],
    colors: dark,
    rng,
    amp: 0.2,
    rim: { color: rgba(p.light, 0.95), dx: 0, widen: 1.55 },
  });
  d.push(live(1.0, (g, fc, v) => tall.draw(g, fc, v)));
  const rimLooks = [
    { kind: "daisy" as const, petal: p.petalCream, petal2: p.petalCream, center: p.petalGold, rimlit: p.sunCore },
    { kind: "poppy" as const, petal: p.petalRose, petal2: p.petalRose, center: p.petalWine, rimlit: p.petalBlush },
    { kind: "tulip" as const, petal: p.petalPink, petal2: p.petalPink, center: p.petalPink, rimlit: p.light },
    { kind: "cluster" as const, petal: p.petalBlush, petal2: p.petalGold, center: p.petalGold, rimlit: p.sunCore },
  ];
  const flowers = new FlowerField({ x0: -hw - 0.1, x1: hw + 0.1, y0: 0.44, y1: 0.66, density: 26, size: [0.035, 0.06], stem: [0.16, 0.36], looks: rimLooks, stemColors: ["#25402A"], rng, amp: 0.12 });
  d.push(live(1.05, (g, fc, v) => flowers.draw(g, fc, v)));
  // rim glow kissing the flower heads (additive)
  d.push(...airborne(env, GB.seeds.c5 + 50, hw, -0.2, 0.55, 0.35, 1.2));
  const front = new GrassField({ x0: -hw - 0.3, x1: hw + 0.3, y0: 0.62, y1: 0.8, density: 160, h: [0.18, 0.4], w: [0.006, 0.011], colors: ["#1B2F20", "#203824"], rng, amp: 0.16, rim: { color: rgba(p.lightWarm, 0.8), dx: 0, widen: 1.4 } });
  d.push(live(1.3, (g, fc, v) => front.draw(g, fc, v)));

  return { id: "C5", drawables: d, extents: ext };
}
