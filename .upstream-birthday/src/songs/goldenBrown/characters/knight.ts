import { glowSprite, mix, rgba } from "../engine/paint";
import { fbm1, noise1 } from "../engine/rng";

/**
 * THE KNIGHT — side profile facing RIGHT (his eyeline points to the girl),
 * standing under the tree with his near (left) hand resting on the trunk
 * behind him. Silhouette armour with rim light and soft speculars: helmet with
 * a small plume moving in the wind, pauldron, cuirass, fauld, greaves, a cape
 * fluttering behind, and a sword at the hip. No face — only a visor glint.
 *
 * Drawn in a 100 × 200 box, feet at y = 198. Swap the paths below to restyle.
 */
export const KNIGHT_PATHS = {
  viewBox: { w: 100, h: 200 },
  anchor: { x: 50, y: 198 },
  /** Where the gauntlet touches the trunk (box coordinates). */
  hand: { x: 12, y: 72 },
  helmet: "M 45 24 C 44 12, 52 6, 60 9 C 65 11, 67 17, 67 23 L 70 27 C 70 31, 66 33, 62 33 L 60 40 L 47 40 C 44 35, 44 29, 45 24 Z",
  gorget: "M 46 38 L 61 38 L 62 46 L 45 46 Z",
  torso: "M 43 45 C 40 58, 41 76, 45 92 L 63 92 C 68 80, 69 62, 64 45 Z",
  fauld: "M 44 90 L 64 90 L 67 106 L 41 106 Z",
  backLeg: "M 44 104 L 54 104 L 53 150 L 50 188 L 51 198 L 38 198 L 38 193 L 43 188 L 45 150 Z",
  frontLeg: "M 53 104 L 63 104 L 64 150 L 68 188 L 76 193 L 76 198 L 58 198 L 57 188 L 55 150 Z",
  pauldron: "M 39 46 C 40 39, 55 37, 58 45 C 58 53, 51 58, 41 57 C 38 54, 37 50, 39 46 Z",
  arm: "M 47 52 L 39 50 L 27 69 L 16 65 L 11 68 L 10 76 L 18 79 L 30 80 L 37 76 L 49 60 Z",
  belt: "M 43 87 L 64 87 L 64 92 L 43 92 Z",
  scabbard: "M 46 95 L 50 98 L 27 151 L 23 149 Z",
  guard: "M 46 89 L 55 99 L 53 101 L 44 91 Z",
  grip: "M 51 93 L 59 84 L 62 86 L 54 95 Z",
  highlights: [
    "M 61 50 C 64 62, 64 76, 61 88",
    "M 49 13 C 54 9, 60 11, 63 17",
    "M 42 48 C 46 42, 53 41, 56 45",
    "M 60 108 L 62 148",
    "M 62 152 L 65 186",
    "M 30 72 L 38 77",
  ],
  visor: "M 57 22 L 68 24",
};

type Paths = Record<string, Path2D>;
let P: Paths | null = null;
let union: Path2D | null = null;
let highlights: Path2D[] = [];
let visor: Path2D | null = null;

function paths(): Paths {
  if (P) return P;
  const K = KNIGHT_PATHS;
  P = {
    helmet: new Path2D(K.helmet),
    gorget: new Path2D(K.gorget),
    torso: new Path2D(K.torso),
    fauld: new Path2D(K.fauld),
    backLeg: new Path2D(K.backLeg),
    frontLeg: new Path2D(K.frontLeg),
    pauldron: new Path2D(K.pauldron),
    arm: new Path2D(K.arm),
    belt: new Path2D(K.belt),
    scabbard: new Path2D(K.scabbard),
    guard: new Path2D(K.guard),
    grip: new Path2D(K.grip),
  };
  union = new Path2D();
  for (const k of Object.keys(P)) union.addPath(P[k]);
  highlights = K.highlights.map((h) => new Path2D(h));
  visor = new Path2D(K.visor);
  return P;
}

/** Traces the cape into a path target (canvas or Path2D) — no allocation. */
function cape(c: CanvasPath, t: number, wind: number, motion: number) {
  const w = (0.55 + 0.45 * wind) * motion;
  c.moveTo(44, 45);
  c.lineTo(41, 47);
  const n = 7;
  // trailing (left) edge, rippling more toward the hem
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    const y = 47 + u * 124;
    const flutter = (5 * fbm1(t * 0.9 - u * 2.2) + 2.5 * noise1(t * 2.1 - u * 3)) * w * u;
    const x = 40 - u * 22 - 6 * w * u + flutter;
    c.lineTo(x, y);
  }
  // hem, waving
  for (let i = 1; i <= 4; i++) {
    const u = i / 4;
    const x = 18 - 6 * w + u * 24;
    const y = 171 + 4 * noise1(t * 1.7 + u * 3) * w - u * 4;
    c.lineTo(x, y);
  }
  c.lineTo(44, 120);
  c.lineTo(45, 60);
  c.closePath();
}

const PX = new Float32Array(9);
const PY = new Float32Array(9);
const PT = new Float32Array(9);
/** Traces the plume (a tapered ribbon) — no allocation. */
function plume(p: CanvasPath, t: number, wind: number, motion: number) {
  const w = (0.6 + 0.4 * wind) * motion;
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    const wave = (3 * fbm1(t * 1.4 - u * 2.5) + 1.2 * noise1(t * 3 - u * 4)) * w * u;
    PX[i] = 55 - u * 26 - u * u * 6 * w;
    PY[i] = 8 - Math.sin(u * 2.4) * 5 + u * u * 9 + wave;
    PT[i] = 2.6 * (1 - u * 0.8);
  }
  p.moveTo(PX[0], PY[0] - PT[0]);
  for (let i = 1; i <= 8; i++) p.lineTo(PX[i], PY[i] - PT[i]);
  for (let i = 8; i >= 0; i--) p.lineTo(PX[i], PY[i] + PT[i]);
  p.closePath();
}

export interface KnightPose {
  x: number; // feet (world units)
  y: number;
  height: number;
  t: number;
  wind: number;
  motion: number;
  steel: string;
  steelLight: string;
  rim: string;
  rimAmount: number;
  cape: string;
  plume: string;
  /** Dappled light spots playing on the armour. */
  dapple: string;
  dappleAmount: number;
}

/** World position of the knight's hand (to place the trunk). */
export function knightHand(x: number, y: number, height: number) {
  const k = height / KNIGHT_PATHS.viewBox.h;
  return { x: x + (KNIGHT_PATHS.hand.x - KNIGHT_PATHS.anchor.x) * k, y: y + (KNIGHT_PATHS.hand.y - KNIGHT_PATHS.anchor.y) * k };
}

export function drawKnight(g: CanvasRenderingContext2D, k: KnightPose) {
  const p = paths();
  const s = k.height / KNIGHT_PATHS.viewBox.h;
  const base = g.globalAlpha;

  g.save();
  g.translate(k.x, k.y);
  g.scale(s, s);
  g.translate(-KNIGHT_PATHS.anchor.x, -KNIGHT_PATHS.anchor.y);

  // rim light from the right (the low sun he is looking toward)
  if (k.rimAmount > 0.01) {
    g.globalAlpha = base * Math.min(1, k.rimAmount);
    g.fillStyle = rgba(k.rim, 0.95);
    g.save();
    g.translate(1.3, -0.9);
    g.beginPath();
    cape(g, k.t, k.wind, k.motion);
    plume(g, k.t, k.wind, k.motion);
    g.fill();
    g.fill(union as Path2D);
    g.restore();
    g.globalAlpha = base;
  }

  const capeCol = mix(k.cape, "#0A0506", 0.45);
  g.fillStyle = capeCol;
  g.beginPath();
  cape(g, k.t, k.wind, k.motion);
  g.fill();
  g.fillStyle = mix(k.plume, "#120608", 0.4);
  g.beginPath();
  plume(g, k.t, k.wind, k.motion);
  g.fill();

  const steel = k.steel;
  const steelMid = mix(k.steel, k.steelLight, 0.35);
  g.fillStyle = mix(steel, "#000000", 0.25);
  g.fill(p.backLeg);
  g.fillStyle = steel;
  g.fill(p.frontLeg);
  g.fill(p.fauld);
  g.fill(p.torso);
  g.fill(p.gorget);
  g.fill(p.helmet);
  g.fillStyle = steelMid;
  g.fill(p.pauldron);
  g.fillStyle = steel;
  g.fill(p.arm);
  g.fillStyle = mix(steel, "#3A2A1C", 0.5);
  g.fill(p.belt);
  g.fillStyle = mix(steel, "#2A1A12", 0.4);
  g.fill(p.scabbard);
  g.fillStyle = steelMid;
  g.fill(p.guard);
  g.fill(p.grip);
  g.beginPath();
  g.arc(62, 84, 2.6, 0, Math.PI * 2);
  g.fill();

  // soft speculars along the lit edges
  g.strokeStyle = rgba(k.steelLight, 0.85);
  g.lineCap = "round";
  g.lineWidth = 1.1;
  for (const h of highlights) g.stroke(h);
  g.strokeStyle = rgba(k.rim, 0.55);
  g.lineWidth = 0.9;
  g.stroke(visor as Path2D);
  // pauldron plate lines
  g.strokeStyle = rgba("#000000", 0.35);
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(40, 51);
  g.quadraticCurveTo(48, 47, 57, 49);
  g.moveTo(41, 55);
  g.quadraticCurveTo(48, 52, 56, 53);
  g.stroke();

  // dappled light drifting over the armour (clipped to his silhouette)
  if (k.dappleAmount > 0.01) {
    g.save();
    g.clip(union as Path2D);
    g.globalCompositeOperation = "lighter";
    const spr = glowSprite(k.dapple, 64);
    for (let i = 0; i < 7; i++) {
      const x = 46 + 14 * noise1(k.t * 0.35 + i * 7.3) + (i % 3) * 3;
      const y = 30 + i * 22 + 6 * noise1(k.t * 0.3 + i * 3.1);
      const r = 6 + 4 * (0.5 + 0.5 * noise1(k.t * 0.8 + i));
      g.globalAlpha = base * k.dappleAmount * (0.35 + 0.35 * (0.5 + 0.5 * noise1(k.t + i * 5)));
      g.drawImage(spr, x - r, y - r * 0.7, r * 2, r * 1.4);
    }
    g.restore();
  }
  g.globalAlpha = base;
  g.restore();
}
