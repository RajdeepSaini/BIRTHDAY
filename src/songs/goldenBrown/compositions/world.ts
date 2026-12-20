import { GOLDEN_BROWN as GB } from "../config";
import { drawGirl, girlHead } from "../characters/girl";
import { drawKnight, knightHand } from "../characters/knight";
import { drawGirlPlate, drawKnightPlate } from "../characters/meadowPlates";
import { Butterflies, FlowerField } from "../engine/flora";
import { GrassField } from "../engine/grass";
import { paintLayer } from "../engine/layers";
import { drawBeams, drawDapples, drawHaze, drawSun, type BeamSpec } from "../engine/lighting";
import { canopy, glowSprite, hill, leafyBlob, lin, rad, rgba, sky, trunk, mix } from "../engine/paint";
import { fbm1, Rng, smoothstep } from "../engine/rng";
import type { Cam, Drawable, Extents, Shot } from "../engine/types";
import { ambient, barkPal, canopyPal, clouds, grassTones, layer, live, meadowLooks, rectFor, sunLook, type BuildEnv } from "./common";

/**
 * THE WORLD — one continuous, wide scene (no cuts inside it):
 *
 *   [knight under his great tree] ── plain, grass, light ── [the girl]  → haze
 *        x = 0                                                 x = D
 *
 * LINE_1 frames the girl; LINE_2 starts on the knight and slides right along
 * his eyeline (past a foreground trunk) to arrive on her; LINE_3–4 pull back
 * and rise to show both, small, in the vast glowing world.
 */

export interface WorldInfo {
  D: number;
  knight: { x: number; y: number; h: number };
  girl: { x: number; y: number; h: number };
  head: { x: number; y: number };
  sun: { x: number; y: number };
  cams: { girlWide: Cam; knightA: Cam; knightB: Cam; arrive: Cam; wide: Cam };
  extents: Extents;
}

export const MEADOW_SKY_PARALLAX = 0.04;
export const MEADOW_HORIZON = 0.085;
const F_SKY = MEADOW_SKY_PARALLAX;

export function worldInfo(A: number): WorldInfo {
  const W = GB.world;
  const D = Math.max(W.minDistance, A * W.distancePerAspect);
  const knight = { x: 0, y: W.groundY, h: W.knightHeight };
  const girl = { x: D, y: W.girlGroundY, h: W.girlHeight };
  const head = girlHead(girl.x, girl.y, girl.h);

  const zg = W.girlWideZoom;
  const girlWide: Cam = { x: D, y: girl.y - (W.girlWideScreenY - 0.5) / zg, zoom: zg, push: 0 };
  const zk = W.knightZoom;
  const knightA: Cam = { x: knight.x + ((0.5 - W.knightScreenX) * A) / zk, y: knight.y - 0.2 / zk, zoom: zk, push: 0 };
  const zk2 = W.knightPushZoom;
  const knightB: Cam = { x: knight.x + ((0.5 - W.knightScreenX) * A * 0.85) / zk2, y: knightA.y * 0.6 + 0.06 * 0.4, zoom: zk2, push: 0 };
  const za = W.arriveZoom;
  const arrive: Cam = { x: D, y: girl.y - (W.arriveScreenY - 0.5) / za, zoom: za, push: 0 };
  const zw = Math.min(0.9, Math.max(0.18, (A * W.wideSpanFill) / D));
  const wide: Cam = { x: D / 2, y: W.groundY - (W.wideGroundScreenY - 0.5) / zw, zoom: zw, push: 0 };

  // the sun sits directly behind her head when the camera arrives
  const sun = { x: arrive.x * F_SKY + (head.x - arrive.x), y: arrive.y * F_SKY + (head.y - arrive.y) - 0.012 };
  const xs = [girlWide.x, knightA.x, knightB.x, arrive.x, wide.x];
  const ys = [girlWide.y, knightA.y, knightB.y, arrive.y, wide.y];
  const extents: Extents = {
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    y0: Math.min(...ys),
    y1: Math.max(...ys),
    zMin: zw * 0.97,
    look: GB.interaction.lookRange,
  };
  return { D, knight, girl, head, sun, cams: { girlWide, knightA, knightB, arrive, wide }, extents };
}

export function buildWorld(env: BuildEnv): { shot: Shot; info: WorldInfo } {
  const { A, pal: p } = env;
  const rng = new Rng(GB.seeds.world);
  const info = worldInfo(A);
  const { D, knight, girl, head, sun } = info;
  const ext = info.extents;
  const d: Drawable[] = [];
  const HZ = MEADOW_HORIZON;

  // --------------------------------------------------------------- sky
  d.push(
    layer(env, rectFor(env, ext, F_SKY), F_SKY, 0.26, (g, r) =>
      sky(g, {
        top: r.y,
        bottom: r.y + r.h,
        x0: r.x,
        x1: r.x + r.w,
        horizon: HZ,
        stops: [
          [0, mix(p.skyZenith, "#FFFFFF", 0.1)],
          [0.55, p.skyZenith],
          [0.8, p.skyHigh],
          [0.92, p.skyPeach],
          [0.975, p.skyGold],
          [1, p.skyHorizon],
        ],
        below: p.skyHorizon,
        sun: { x: sun.x, y: sun.y, r: 0.04, core: p.sunCore, glow: p.sunGlow, strength: 1.25 },
        cirrus: { count: 14, color: "#FFFFFF", rng, y0: r.y + 0.2, y1: HZ - 0.25 },
      }),
    ),
  );
  d.push(live(F_SKY, (g, fc, _v, a) => drawSun(g, fc, sun.x, sun.y, 0.038, sunLook(p), 0.3 + 0.7 * fc.st.rays, a), { blend: "lighter" }));
  const skyR = rectFor(env, ext, 0.08);
  d.push(clouds(env, GB.seeds.world + 3, 0.08, { x: skyR.x, y: Math.max(skyR.y + 0.1, -1.6), w: skyR.w, h: Math.min(1.25, HZ - 0.32 - Math.max(skyR.y + 0.1, -1.6)) }, Math.round(5 + A * 3), [0.25, 0.55], 0.005));

  // ------------------------------------------------------ far + mid hills
  d.push(
    layer(env, rectFor(env, ext, 0.22, HZ - 0.12), 0.22, 0.42, (g, r) => {
      const x0 = r.x;
      const x1 = r.x + r.w;
      hill(g, { x0, x1, base: HZ - 0.004, bottom: r.y + r.h, waves: [[0.35, 0.022, 0.5], [1.1, 0.008, 2]], top: mix(p.far1, p.haze, 0.35), low: p.far2, haze: { color: p.haze, alpha: 0.8, depth: 0.05 }, rng });
      hill(g, {
        x0,
        x1,
        base: HZ + 0.012,
        bottom: r.y + r.h,
        waves: [[0.5, 0.018, 2.4], [1.6, 0.006, 0.4]],
        top: p.far2,
        low: p.far3,
        haze: { color: p.haze, alpha: 0.55, depth: 0.05 },
        trees: { count: Math.round(10 + A * 8), size: [0.007, 0.014], colors: [p.far3, p.sage, p.sageLight], haze: p.haze, hazeAlpha: 0.35 },
        rng,
      });
    }),
  );
  d.push(live(0.22, (g, fc, v, a) => drawHaze(g, fc, v.x, v.x + v.w, HZ + 0.005, 0.07, p.sunCore, (0.55 + 0.3 * fc.st.mist) * a), { blend: "lighter" }));
  d.push(
    layer(env, rectFor(env, ext, 0.45, HZ - 0.06), 0.45, 0.5, (g, r) =>
      hill(g, {
        x0: r.x,
        x1: r.x + r.w,
        base: HZ + 0.035,
        bottom: r.y + r.h,
        waves: [[0.3, 0.03, 1.4], [0.9, 0.012, 0.2]],
        top: p.sageLight,
        low: p.sage,
        rim: { color: p.sunlit, width: 0.005, alpha: 0.6 },
        haze: { color: p.haze, alpha: 0.5, depth: 0.08 },
        texture: { density: 600, colors: [p.sage, p.leaf, p.sageLight], len: [0.006, 0.014], width: 0.0018, depth: 0.2 },
        trees: { count: Math.round(5 + A * 3), size: [0.02, 0.035], colors: [p.forest, p.leaf, p.sageLight], haze: p.haze, hazeAlpha: 0.25 },
        rng,
      }),
    ),
  );
  d.push(live(0.45, (g, fc, v, a) => drawHaze(g, fc, v.x, v.x + v.w, HZ + 0.05, 0.06, p.haze, 0.5 * a), { blend: "lighter" }));

  // --------------------------------------------------------- the plain
  const PLAIN_TOP = 0.15;
  const hand = knightHand(knight.x, knight.y, knight.h);
  const trunkW = 0.085;
  const trunkX = hand.x - trunkW * 0.42;
  const crown = { x: trunkX + 0.1, y: -0.37 };
  const paintPlain = (g: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, near: boolean) => {
    const x0 = r.x;
    const x1 = r.x + r.w;
    const bottom = r.y + r.h;
    if (!near) {
      hill(g, {
        x0,
        x1,
        base: PLAIN_TOP,
        bottom,
        waves: [[0.25, 0.006, 1.1], [0.8, 0.003, 0.3]],
        top: mix(p.sunlit, p.haze, 0.45),
        low: mix(p.leaf, p.forest, 0.3),
        haze: { color: p.haze, alpha: 0.85, depth: 0.09 },
        texture: { density: 2600, colors: [p.sage, p.lime, p.leaf, p.sunlit], len: [0.004, 0.024], width: 0.0021, depth: 0.42 },
        rng,
      });
    } else {
      g.fillStyle = lin(g, 0, r.y, 0, bottom, [
        [0, mix(p.leaf, p.forest, 0.3)],
        [0.35, p.forest],
        [1, p.emerald],
      ]);
      g.fillRect(x0, r.y, r.w, r.h);
      g.lineCap = "round";
      g.lineWidth = 0.003;
      const cols = [p.leaf, p.forest, p.sage];
      for (let c = 0; c < cols.length; c++) {
        g.strokeStyle = cols[c];
        g.beginPath();
        const n = Math.ceil(r.w * 900);
        for (let i = 0; i < n; i++) {
          const x = rng.range(x0, x1);
          const y = rng.range(r.y, Math.min(bottom, r.y + 0.9));
          const len = rng.range(0.012, 0.035);
          g.moveTo(x, y);
          g.lineTo(x + len * 0.2, y - len);
        }
        g.stroke();
      }
    }
    // the great tree's shade (cool-warm) and the warm pool of light around her
    g.save();
    g.globalCompositeOperation = near ? "source-over" : "multiply";
    g.setTransform(g.getTransform().scale(1, 0.18));
    const sy = (knight.y + 0.02) / 0.18;
    g.fillStyle = rad(g, crown.x, sy, 0.62, [
      [0, rgba(p.shade, near ? 0.2 : 0.42)],
      [0.55, rgba(p.shade, near ? 0.1 : 0.22)],
      [1, rgba(p.shade, 0)],
    ]);
    g.fillRect(crown.x - 0.7, sy - 0.7, 1.4, 1.4);
    g.restore();
    if (!near) {
      g.save();
      g.globalCompositeOperation = "lighter";
      g.setTransform(g.getTransform().scale(1, 0.22));
      const gy = (girl.y + 0.01) / 0.22;
      g.fillStyle = rad(g, girl.x, gy, 0.45, [
        [0, rgba(p.light, 0.35)],
        [1, rgba(p.light, 0)],
      ]);
      g.fillRect(girl.x - 0.5, gy - 0.5, 1, 1);
      g.restore();
    }
  };
  d.push(layer(env, rectFor(env, ext, 1, PLAIN_TOP - 0.03, 0.58), 1, 0.85, (g, r) => paintPlain(g, r, false)));
  d.push(layer(env, rectFor(env, ext, 1, 0.56), 1, 0.45, (g, r) => paintPlain(g, r, true)));
  d.push(live(1, (g, fc, v, a) => drawHaze(g, fc, v.x, v.x + v.w, PLAIN_TOP + 0.012, 0.035 + 0.02 * fc.st.mist, p.sunCore, (0.35 + 0.45 * fc.st.mist) * a), { blend: "lighter" }));

  // --------------------------------------------------- the knight's tree
  d.push(
    layer(env, { x: trunkX - 0.45, y: crown.y - 0.1, w: 0.9, h: knight.y - crown.y + 0.16 }, 1, 0.85, (g) =>
      trunk(g, trunkX, knight.y + 0.012, crown.y + 0.16, trunkW * 1.25, trunkW * 0.7, 0.03, barkPal(), 1, rng, 5),
    ),
  );
  const spots = new Float32Array(30 * 4);
  for (let i = 0; i < 30; i++) {
    spots[i * 4] = crown.x + rng.range(-0.45, 0.5);
    spots[i * 4 + 1] = knight.y + rng.range(-0.02, 0.05);
    spots[i * 4 + 2] = rng.range(0.012, 0.032);
    spots[i * 4 + 3] = rng.range(0, 50);
  }
  d.push(live(1, (g, fc, _v, a) => drawDapples(g, fc, spots, p.light, 0.65 * a), { blend: "lighter", secondary: true }));

  // ----------------------------------------------------------- grass (behind)
  const tones = grassTones(p);
  const gx0 = ext.x0 - A / ext.zMin / 2 - 0.2;
  const gx1 = ext.x1 + A / ext.zMin / 2 + 0.2;
  const back = new GrassField({ x0: gx0, x1: gx1, y0: 0.2, y1: 0.345, density: 300, h: [0.02, 0.055], w: [0.0018, 0.0036], colors: tones.soft, rng, depthScale: 1.0 });
  d.push(live(1.0, (g, fc, v) => back.draw(g, fc, v)));

  // Soft sunlit rim-lit grass nestled right behind the girl's flowing hem
  const backlitRim = new GrassField({
    x0: girl.x - 0.32,
    x1: girl.x + 0.46,
    y0: 0.33,
    y1: 0.375,
    density: 110,
    h: [0.03, 0.068],
    w: [0.002, 0.0038],
    colors: tones.soft,
    rng,
    amp: 0.18,
    rim: { color: rgba(p.light, 0.85), dx: 0, widen: 1.45 },
  });
  d.push(live(1.0, (g, fc, v) => backlitRim.draw(g, fc, v)));

  // ------------------------------------------------------ halo behind her
  d.push(
    live(
      1,
      (g, fc, _v, a) => {
        const h = fc.st.halo;
        const r = 0.16 + 0.26 * h;
        g.globalAlpha = a * (0.35 + 0.65 * h);
        g.drawImage(glowSprite(p.sunCore, 256), head.x - r, head.y - r, r * 2, r * 2);
        const r2 = 0.5 + 0.4 * h;
        g.globalAlpha = a * (0.15 + 0.35 * h);
        g.drawImage(glowSprite(p.lightWarm, 256), head.x - r2, head.y - r2 * 0.75, r2 * 2, r2 * 1.5);
        g.globalAlpha = a;
      },
      { blend: "lighter" },
    ),
  );

  // ------------------------------------------------------- the characters
  d.push(
    live(1, (g, fc, v) => {
      if (knight.x < v.x - 0.55 || knight.x > v.x + v.w + 0.55) return;
      const drawn = drawKnightPlate(g, {
        x: knight.x,
        y: knight.y,
        height: knight.h,
        t: fc.t,
        wind: fc.wind,
        motion: fc.motion,
        shade: p.shade,
        rim: p.knightRim,
      });
      if (!drawn) {
        drawKnight(g, {
          x: knight.x,
          y: knight.y,
          height: knight.h,
          t: fc.t,
          wind: fc.wind,
          motion: fc.motion,
          steel: p.steel,
          steelLight: p.steelLight,
          rim: p.knightRim,
          rimAmount: 0.75,
          cape: p.cape,
          plume: p.plume,
          dapple: p.light,
          dappleAmount: 0.85,
        });
      }
    }),
  );
  d.push(
    live(1, (g, fc, v) => {
      if (girl.x < v.x - 0.55 || girl.x > v.x + v.w + 0.55) return;
      const drawn = drawGirlPlate(g, {
        x: girl.x,
        y: girl.y,
        height: girl.h,
        t: fc.t,
        wind: fc.wind,
        motion: fc.motion,
        shade: p.shade,
        rim: p.girlRim,
        halo: fc.st.halo,
      });
      if (!drawn) {
        drawGirl(g, {
          x: girl.x,
          y: girl.y,
          height: girl.h,
          t: fc.t,
          wind: fc.wind,
          motion: fc.motion,
          headTurn: fc.st.headTurn,
          color: p.silhouette,
          rim: p.girlRim,
          rimAmount: 0.45 + 0.55 * fc.st.halo,
        });
      }
    }),
  );

  // ------------------------------------------- canopy (sways), shafts, sprigs
  const canopyLayer = paintLayer({ x: crown.x - 0.66, y: crown.y - 0.42, w: 1.32, h: 0.84 }, 1, env.ppu * 0.8, env.budget, (g) => {
    canopy(g, crown.x, crown.y, 0.56, 0.32, rng, canopyPal(p), 0.75, 0.35, 1.5);
  });
  d.push(
    live(1, (g, fc, _v, a) => {
      const L = canopyLayer;
      const ang = 0.008 * fbm1(fc.t * 0.22) * fc.motion;
      const S = fc.view.S;
      const px = trunkX;
      const py = crown.y + 0.16;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      g.globalAlpha = a;
      g.setTransform(c * S, s * S, -s * S, c * S, fc.view.tx + px * S, fc.view.ty + py * S);
      g.drawImage(L.canvas, L.rect.x - px, L.rect.y - py, L.rect.w, L.rect.h);
      g.setTransform(S, 0, 0, S, fc.view.tx, fc.view.ty);
    }),
  );
  const beams: BeamSpec[] = Array.from({ length: 9 }, (_, i) => ({
    x: crown.x - 0.34 + i * 0.088 + rng.range(-0.025, 0.025),
    y: crown.y + 0.16,
    angle: 0.44 + rng.range(-0.06, 0.06),
    length: rng.range(0.46, 0.68),
    width: rng.range(0.032, 0.078),
    alpha: rng.range(0.3, 0.58),
    phase: rng.range(0, 30),
  }));
  d.push(live(1, (g, fc, _v, a) => drawBeams(g, fc, beams, p.light, 0.88 * a), { blend: "lighter" }));

  // Warm golden haze kissing the meadow horizon right behind both painted characters
  d.push(
    live(
      1,
      (g, fc, v, a) =>
        drawHaze(g, fc, v.x, v.x + v.w, 0.28, 0.14 + 0.04 * fc.st.honey, p.sunGlow, (0.24 + 0.2 * fc.st.halo) * a),
      { blend: "lighter" },
    ),
  );

  // ----------------------------------------------------- grass + flowers (front)
  const front = new GrassField({ x0: gx0, x1: gx1, y0: 0.34, y1: 0.64, density: 540, h: [0.03, 0.085], w: [0.0024, 0.0049], colors: tones.sunny, rng, maxBlades: 2800 });
  d.push(live(1.02, (g, fc, v) => front.draw(g, fc, v)));
  const flowers = new FlowerField({ x0: gx0, x1: gx1, y0: 0.36, y1: 0.62, density: 62, size: [0.024, 0.044], stem: [0.045, 0.1], looks: meadowLooks(p), stemColors: [p.forest, p.leaf], rng, max: 320 });
  d.push(live(1.04, (g, fc, v) => flowers.draw(g, fc, v)));
  const bf = new Butterflies(GB.particles.butterflies, { x: girl.x - 0.3, y: girl.y - 0.2, w: 0.6, h: 0.14 }, rng, [
    [p.petalCream, p.petalGold],
    [p.petalPink, p.petalBlush],
    [p.sunlit, p.petalGold],
  ]);
  d.push(live(1.03, (g, fc) => bf.draw(g, fc, 3), { secondary: true }));

  // ------------------------------------------------ air: motes, petals, swirl
  const swirlA = { x: head.x, y: head.y + 0.02, r: 0.42, s: 0 };
  const swirlB = { x: head.x, y: head.y + 0.03, r: 0.38, s: 0 };
  const swirl = (fc: { st: { swirl: number } }) => {
    swirlA.s = fc.st.swirl;
    return swirlA;
  };
  d.push(
    ambient(
      1,
      {
        kind: "mote",
        count: GB.particles.swirlMotes,
        area: { x: girl.x - 0.55, y: girl.y - 0.5, w: 1.1, h: 0.6 },
        seed: GB.seeds.world + 20,
        colors: [p.light, p.sunCore, p.lightWarm],
        size: [0.006, 0.016],
        drift: [0.01, -0.008],
        life: [5, 10],
        sway: 0.05,
      },
      { additive: true, swirl, boost: (fc) => 0.7 + 0.6 * fc.st.honey + 0.3 * fc.st.halo },
    ),
  );
  d.push(
    ambient(
      1,
      {
        kind: "mote",
        count: GB.particles.motes,
        area: { x: gx0, y: -0.6, w: gx1 - gx0, h: 1.1 },
        seed: GB.seeds.world + 21,
        colors: [p.light, p.sunCore],
        size: [0.005, 0.013],
        drift: [0.008, -0.005],
        life: [6, 12],
        sway: 0.05,
        alpha: 0.75,
      },
      { additive: true, boost: (fc) => 0.8 + 0.5 * fc.st.honey },
    ),
  );
  d.push(
    ambient(
      1.06,
      {
        kind: "petal",
        count: Math.round(GB.particles.petals * 0.5),
        area: { x: girl.x - 0.5, y: girl.y - 0.45, w: 1.0, h: 0.6 },
        seed: GB.seeds.world + 22,
        colors: [p.petalPink, p.petalCream, p.petalBlush, p.petalGold],
        size: [0.011, 0.02],
        drift: [0.02, 0.01],
        life: [6, 11],
        sway: 0.05,
      },
      {
        swirl: (fc) => {
          swirlB.s = fc.st.swirl * 0.8;
          return swirlB;
        },
      },
    ),
  );
  d.push(
    ambient(1.12, {
      kind: "petal",
      count: GB.particles.petals,
      area: { x: gx0, y: -0.4, w: gx1 - gx0, h: 1.0 },
      seed: GB.seeds.world + 23,
      colors: [p.petalPink, p.petalCream, p.petalBlush, p.petalGold],
      size: [0.012, 0.022],
      drift: [0.035, 0.014],
      life: [7, 13],
      sway: 0.06,
    }),
  );

  // ----------------------------------------- foreground (fades as we pull back)
  const fgAlpha = (fc: { cam: Cam }) => smoothstep(0.5, 0.78, fc.cam.zoom);
  const fgGrass = new GrassField({ x0: gx0 * 1.25, x1: gx1 * 1.25, y0: 0.52, y1: 0.8, density: 170, h: [0.07, 0.15], w: [0.0045, 0.008], colors: tones.deep, rng, amp: 0.22, maxBlades: 1400 });
  d.push(live(1.25, (g, fc, v) => fgGrass.draw(g, fc, v), { alpha: fgAlpha, minZoom: 0.48 }));

  const F_FG = 1.45;
  const fgX = F_FG * D * 0.48;
  const fgRect = { x: fgX - 0.38, y: -1.0, w: 0.76, h: 1.9 };
  d.push(
    layer(
      env,
      fgRect,
      F_FG,
      0.7,
      (g) => {
        trunk(g, fgX, 0.85, -1.0, 0.16, 0.11, -0.02, { dark: "#16110C", mid: "#2C2117", light: "#5C4630" }, 1, rng, 0);
        const fgPal = { deep: "#0E2A1C", dark: "#163D29", mid: "#22543A", light: "#3B7046", highlight: "#7FA066", dapple: p.sunlit };
        for (let i = 0; i < 5; i++) canopy(g, fgX + rng.range(-0.25, 0.3), -0.75 + rng.range(-0.15, 0.2), 0.16, 0.12, rng, fgPal, 0.7, 0.3, 0.5);
      },
      { alpha: fgAlpha, minZoom: 0.48 },
    ),
  );
  const sprigs = Array.from({ length: 9 }, (_, i) => {
    const r = new Rng(GB.seeds.world + 100 + i);
    return {
      x: fgX + 0.06 + i * 0.03 + rng.range(-0.02, 0.02),
      y: -0.6 + rng.range(-0.1, 0.1),
      len: rng.range(0.25, 0.45),
      ph: rng.range(0, 40),
      leaves: Array.from({ length: 7 }, () => ({ jx: r.range(-0.015, 0.015), size: 0.018 + r.range(0, 0.012), seed: r.int(1, 1e6) })),
    };
  });
  const leafCols = ["#163D29", "#22543A", "#3B7046"];
  const leafRng = new Rng(1);
  d.push(
    live(
      1.55,
      (g, fc, _v, a) => {
        for (const s of sprigs) {
          const sw = 0.04 * fbm1(s.ph + fc.t * 0.35) * fc.motion;
          for (let k = 0; k < 7; k++) {
            const L = s.leaves[k];
            const u = (k + 1) / 8;
            const x = s.x + sw * u * u + L.jx;
            const y = s.y + s.len * u;
            leafRng.reseed(L.seed);
            g.fillStyle = leafCols[k % 3];
            leafyBlob(g, x, y, L.size, leafRng, 0.14, 1.4);
            g.fill();
          }
        }
        g.globalAlpha = a;
      },
      { alpha: fgAlpha, minZoom: 0.48, secondary: true },
    ),
  );

  return { shot: { id: "WORLD", drawables: d, extents: ext }, info };
}
