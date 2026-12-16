import { GOLDEN_BROWN as GB } from "../config";
import { flowerHead, FlowerField, type FlowerLook } from "../engine/flora";
import { GrassField } from "../engine/grass";
import { drawFlare, drawSun } from "../engine/lighting";
import { bokehSprite, hill, sky, rgba } from "../engine/paint";
import { fbm1, mod, Rng } from "../engine/rng";
import type { Drawable, Shot } from "../engine/types";
import { airborne, grassTones, introExtents, layer, live, meadowLooks, rectFor, sunLook, type BuildEnv } from "./common";

/**
 * C2 — EXTREME CLOSE FOREGROUND FLOWERS. Huge, soft, out-of-focus blossoms
 * frame the shot; a small band of distant hills; the sun flares at centre.
 * The shallow depth of field is faked with pre-softened sprites and a
 * low-resolution (naturally soft) mid-ground.
 */
export function buildC2(env: BuildEnv): Shot {
  const { A, pal: p } = env;
  const hw = A / 2;
  const rng = new Rng(GB.seeds.c2);
  const ext = introExtents();
  const d: Drawable[] = [];
  const sun = { x: 0, y: 0.055 };

  d.push(
    layer(env, rectFor(env, ext, 0.1), 0.1, 0.3, (g, r) =>
      sky(g, {
        top: r.y,
        bottom: r.y + r.h,
        x0: r.x,
        x1: r.x + r.w,
        horizon: 0.115,
        stops: [
          [0, p.skyHigh],
          [0.55, p.skyPeach],
          [0.85, p.skyGold],
          [1, p.skyHorizon],
        ],
        below: p.skyHorizon,
        sun: { x: sun.x, y: sun.y, r: 0.045, core: p.sunCore, glow: p.sunGlow, strength: 1.3 },
      }),
    ),
  );
  d.push(live(0.1, (g, fc, _v, a) => drawSun(g, fc, sun.x, sun.y, 0.042, sunLook(p), 0.85, a), { blend: "lighter" }));

  d.push(
    layer(env, rectFor(env, ext, 0.3, 0.06), 0.3, 0.35, (g, r) =>
      hill(g, { x0: r.x, x1: r.x + r.w, base: 0.11, bottom: r.y + r.h, waves: [[0.7, 0.012, 0.5], [1.9, 0.005, 2]], top: p.far1, low: p.far2, haze: { color: p.haze, alpha: 0.7, depth: 0.05 }, rng }),
    ),
  );
  // the meadow beyond the flowers, deliberately low-res = soft focus
  d.push(
    layer(env, rectFor(env, ext, 0.55, 0.1), 0.55, 0.28, (g, r) =>
      hill(g, {
        x0: r.x,
        x1: r.x + r.w,
        base: 0.135,
        bottom: r.y + r.h,
        waves: [[0.5, 0.01, 1], [1.5, 0.005, 0.2]],
        top: p.sunlit,
        low: p.leaf,
        texture: { density: 900, colors: [p.sage, p.lime, p.leaf], len: [0.01, 0.025], width: 0.004, depth: 0.25 },
        rng,
      }),
    ),
  );

  // a band of small, in-focus flowers and grass at the focal plane
  const midGrass = new GrassField({ x0: -hw - 0.1, x1: hw + 0.1, y0: 0.2, y1: 0.34, density: 380, h: [0.02, 0.05], w: [0.0018, 0.003], colors: grassTones(p).soft, rng, amp: 0.2 });
  d.push(live(0.8, (g, fc, v) => midGrass.draw(g, fc, v)));
  const midFlowers = new FlowerField({ x0: -hw - 0.05, x1: hw + 0.05, y0: 0.21, y1: 0.33, density: 70, size: [0.012, 0.02], stem: [0.025, 0.05], looks: meadowLooks(p), stemColors: [p.leaf, p.sage], rng, amp: 0.12 });
  d.push(live(0.82, (g, fc, v) => midFlowers.draw(g, fc, v)));

  // floating bokeh discs
  const bokehCols = [p.sunCore, p.petalBlush, p.light];
  const bokeh = Array.from({ length: 14 }, (_, i) => ({ x: rng.range(-hw - 0.1, hw + 0.1), y: rng.range(-0.35, 0.4), r: rng.range(0.025, 0.085), c: bokehCols[i % 3], ph: rng.range(0, 50), a: rng.range(0.25, 0.6) }));
  d.push(
    live(
      1.2,
      (g, fc, _v, a) => {
        for (const b of bokeh) {
          const x = -hw - 0.2 + mod(b.x + hw + 0.2 + fc.t * 0.006 * fc.motion, A + 0.4);
          const y = b.y + 0.02 * fbm1(b.ph + fc.t * 0.2);
          g.globalAlpha = a * b.a * (0.7 + 0.3 * Math.sin(fc.t * 0.8 + b.ph));
          g.drawImage(bokehSprite(b.c, 128), x - b.r, y - b.r, b.r * 2, b.r * 2);
        }
        g.globalAlpha = a;
      },
      { blend: "lighter", secondary: true },
    ),
  );

  // huge soft foreground flowers framing the shot
  const soft = (look: FlowerLook) => flowerHead({ ...look, soft: 1 });
  const L = meadowLooks(p);
  const big = [
    { x: -hw - 0.04, y: 0.2, s: 0.46, look: soft(L[1]), stem: 0.5, ph: 1 },
    { x: hw + 0.03, y: 0.3, s: 0.5, look: soft(L[0]), stem: 0.45, ph: 2 },
    { x: -hw * 0.25, y: 0.56, s: 0.36, look: soft(L[3]), stem: 0.3, ph: 3 },
    { x: hw * 0.55, y: 0.58, s: 0.32, look: soft(L[2]), stem: 0.3, ph: 4 },
    { x: -hw * 0.85, y: -0.38, s: 0.3, look: soft(L[4]), stem: 0.0, ph: 5 },
    { x: hw * 0.9, y: -0.3, s: 0.26, look: soft(L[6]), stem: 0.0, ph: 6 },
  ];
  const fg = new GrassField({ x0: -hw - 0.3, x1: hw + 0.3, y0: 0.56, y1: 0.75, density: 110, h: [0.12, 0.28], w: [0.008, 0.016], colors: [rgba(p.leaf, 0.55), rgba(p.forest, 0.6), rgba(p.sage, 0.5)], rng, amp: 0.18 });
  d.push(
    live(1.45, (g, fc, v, a) => {
      fg.draw(g, fc, v);
      const S = fc.view.S;
      for (const b of big) {
        const sway = 0.05 * fbm1(b.ph * 7 + fc.t * 0.35) * fc.motion;
        if (b.stem > 0) {
          g.strokeStyle = rgba(p.forest, 0.5);
          g.lineWidth = 0.022;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(b.x - sway * 0.2, b.y + b.stem);
          g.quadraticCurveTo(b.x, b.y + b.stem * 0.5, b.x + sway * b.stem, b.y);
          g.stroke();
        }
        const cs = Math.cos(sway) * S;
        const sn = Math.sin(sway) * S;
        g.globalAlpha = a * 0.95;
        g.setTransform(cs, sn, -sn, cs, fc.view.tx + (b.x + sway * b.stem) * S, fc.view.ty + b.y * S);
        g.drawImage(b.look, -b.s / 2, -b.s / 2, b.s, b.s);
        g.setTransform(S, 0, 0, S, fc.view.tx, fc.view.ty);
      }
      g.globalAlpha = a;
    }),
  );

  d.push(...airborne(env, GB.seeds.c2 + 50, hw, -0.25, 0.55, 0.45, 0.6));
  d.push(live(0.1, (g, fc, _v, a) => drawFlare(g, fc, sun.x, sun.y, [p.light, p.petalBlush, p.sunCore], 0.55 * a), { blend: "lighter", secondary: true }));

  return { id: "C2", drawables: d, extents: ext };
}
