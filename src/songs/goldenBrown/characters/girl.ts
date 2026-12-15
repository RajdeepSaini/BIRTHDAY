import { GIRL_SILHOUETTE as G } from "./girlSilhouette";
import { fbm1, noise1 } from "../engine/rng";
import { rgba } from "../engine/paint";

/**
 * Draws the girl from the single silhouette path, with idle life:
 * slow breathing, loose hair strands and the dress hem moving in the breeze,
 * a rim light around hair and shoulders, and a subtle head turn (the head
 * region rotates about the neck and a small profile appears).
 */

let body: Path2D | null = null;
let profile: Path2D | null = null;

export interface GirlPose {
  x: number; // ground position (world units)
  y: number;
  height: number;
  t: number;
  wind: number;
  motion: number;
  headTurn: number; // 0 looking away … 1 profile toward the knight (her left)
  color: string;
  rim: string;
  rimAmount: number; // 0–1
}

/** World position of her head centre (for the halo / sun alignment). */
export function girlHead(x: number, y: number, height: number): { x: number; y: number } {
  const k = height / G.viewBox.h;
  return { x: x + (G.head.x - G.anchor.x) * k, y: y + (G.head.y - G.anchor.y) * k };
}

/** A few soft wisps that fall along her back and lift a little in the breeze. */
function strands(g: CanvasRenderingContext2D, p: GirlPose, swing: number) {
  const t = p.t;
  const w = (0.55 + 0.45 * p.wind) * p.motion;
  g.beginPath();
  for (let i = 0; i < G.hairRoots.length; i += 2) {
    const r = G.hairRoots[i];
    const sway = (1.6 * fbm1(i * 4.1 + t * 0.6) + 0.9 * noise1(t * 1.2 + i)) * w;
    const len = 10 + i * 1.2;
    const lift = 2.2 * w + swing * 3.5;
    const bx = r.x + 1.2;
    const tipX = bx - 2.5 - lift + sway;
    const tipY = r.y + len - lift * 0.4;
    const th = 1.15 - i * 0.06;
    g.moveTo(bx + 0.4, r.y - th);
    g.quadraticCurveTo(bx - 1.2 - lift * 0.5 + sway * 0.4, r.y + len * 0.45, tipX, tipY);
    g.quadraticCurveTo(bx - 0.2 - lift * 0.3 + sway * 0.3, r.y + len * 0.5, bx + 0.6, r.y + th);
  }
  g.fill();
}

function hem(g: CanvasRenderingContext2D, p: GirlPose) {
  const t = p.t;
  const w = (0.5 + 0.5 * p.wind) * p.motion;
  g.beginPath();
  g.moveTo(G.hem.x0, G.hem.y + 2);
  for (let i = 0; i <= 4; i++) {
    const x = G.hem.x0 + ((G.hem.x1 - G.hem.x0) * i) / 4;
    const lift = (1.2 + 1.8 * (0.5 + 0.5 * noise1(t * 1.6 + i * 1.7))) * w;
    g.quadraticCurveTo(x + 1.2, G.hem.y - lift * 0.6 - 1, x + 2.4 + lift * 0.8, G.hem.y + 1.5 - lift * 0.3);
  }
  g.lineTo(G.hem.x0, G.hem.y + 2);
  g.fill();
}

export function drawGirl(g: CanvasRenderingContext2D, p: GirlPose) {
  if (!body) {
    body = new Path2D(G.d);
    profile = G.profile ? new Path2D(G.profile) : null;
  }
  const k = p.height / G.viewBox.h;
  const breath = 1 + 0.009 * Math.sin((p.t * Math.PI * 2) / 4.4) * p.motion;
  const turn = Math.max(0, Math.min(1, p.headTurn));
  const swing = Math.sin(turn * Math.PI);
  const ang = -turn * 0.17;

  g.save();
  g.translate(p.x, p.y);
  g.scale(k, k * breath);
  g.translate(-G.anchor.x, -G.anchor.y);

  const drawAll = (fill: string, grow: number) => {
    g.fillStyle = fill;
    // body below the neck
    g.save();
    g.beginPath();
    g.rect(-20, G.neck.y - 0.6, 160, 140);
    g.clip();
    if (grow) {
      g.translate(50, 70);
      g.scale(1 + grow, 1 + grow * 0.6);
      g.translate(-50, -70);
    }
    g.fill(body as Path2D);
    g.restore();
    // head (rotates about the neck as she turns toward the knight)
    g.save();
    g.translate(G.neck.x, G.neck.y);
    g.rotate(ang);
    g.translate(-G.neck.x - turn * 1.2, -G.neck.y);
    g.beginPath();
    g.rect(-20, -20, 160, G.neck.y + 20.8);
    g.clip();
    if (grow) {
      g.translate(G.head.x, G.head.y);
      g.scale(1 + grow * 1.6, 1 + grow * 1.6);
      g.translate(-G.head.x, -G.head.y);
    }
    g.fill(body as Path2D);
    if (profile && turn > 0.02) {
      g.globalAlpha *= Math.min(1, turn * 1.4);
      g.fill(profile);
    }
    g.restore();
    strands(g, p, swing);
    hem(g, p);
  };

  // rim light: a slightly larger, light copy behind (reads as a glowing edge)
  if (p.rimAmount > 0.01) {
    const a = g.globalAlpha;
    g.globalAlpha = a * Math.min(1, p.rimAmount);
    drawAll(rgba(p.rim, 0.95), 0.028);
    g.globalAlpha = a;
  }
  drawAll(p.color, 0);
  g.restore();
}
