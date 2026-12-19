import { CONFIG } from "../config";

/**
 * Physics confetti (paper + dots), gold/white sparkles and very faint floating
 * rings. Only the limited palette is used: cream, white, maroon, wine, gold.
 */

type Kind = "paper" | "dot" | "ribbon" | "spark" | "float";

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  flip: number; // 3D flip phase (paper is scaled by cos(flip))
  vflip: number;
  sway: number; // flutter phase
  color: string;
  age: number;
  life: number;
}

const PAPER = [CONFIG.colors.cream, CONFIG.colors.white, CONFIG.colors.maroon, CONFIG.colors.wine, CONFIG.colors.gold];
const SPARK = [CONFIG.colors.gold, CONFIG.colors.white, CONFIG.colors.cream];
const TAU = Math.PI * 2;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

export class Confetti {
  private ctx: CanvasRenderingContext2D;
  private parts: Particle[] = [];
  private raf = 0;
  private last = 0;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private unit = 8;
  private globalFade = 1;
  private fading = false;
  private fadeDur = 0.4;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.resize();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = r.width;
    this.H = r.height;
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.unit = Math.min(11, Math.max(5, Math.min(this.W, this.H) / 70));
  }

  /** Fires confetti from both bottom corners, split evenly. */
  fireCorners(total: number, ribbons = 0) {
    const per = Math.max(1, Math.round(total / 2));
    for (let i = 0; i < per; i++) {
      this.launch(true);
      this.launch(false);
    }
    for (let i = 0; i < ribbons; i++) {
      this.launchRibbon(i % 2 === 0);
    }
    this.kick();
  }

  /** Radial burst outward from the center circle / concentric birthday rings. */
  fireRingBurst(total: number, radiusPx: number) {
    const cx = this.W / 2;
    const cy = this.H / 2;
    const baseR = Math.max(40, radiusPx);
    for (let i = 0; i < total; i++) {
      const a = (i / Math.max(1, total)) * TAU + rand(-0.18, 0.18);
      const r = baseR * rand(0.9, 1.08);
      const speed = Math.min(this.W, this.H) * rand(0.55, 1.45);
      const isRibbon = i % 6 === 0;
      this.parts.push({
        kind: isRibbon ? "ribbon" : pick<Kind>(["paper", "paper", "dot"]),
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - this.H * 0.12,
        size: this.unit * rand(0.85, 2.0),
        rot: a,
        vrot: rand(-7, 7),
        flip: rand(0, TAU),
        vflip: rand(4, 10),
        sway: rand(0, TAU),
        color: pick(PAPER),
        age: 0,
        life: rand(2.2, 3.3),
      });
    }
    this.kick();
  }

  sparkles(n: number) {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        kind: "spark",
        x: rand(0.08, 0.92) * this.W,
        y: rand(0.12, 0.7) * this.H,
        vx: 0,
        vy: 0,
        size: this.unit * rand(0.8, 1.8),
        rot: 0,
        vrot: 0,
        flip: 0,
        vflip: 0,
        sway: rand(0, TAU),
        color: pick(SPARK),
        age: 0,
        life: rand(1.4, 2.4),
      });
    }
    this.kick();
  }

  floaters(n: number) {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        kind: "float",
        x: rand(0, this.W),
        y: rand(0.2, 1.1) * this.H,
        vx: rand(-6, 6),
        vy: rand(-16, -6),
        size: Math.min(this.W, this.H) * rand(0.12, 0.3),
        rot: 0,
        vrot: 0,
        flip: 0,
        vflip: 0,
        sway: 0,
        color: CONFIG.colors.cream,
        age: 0,
        life: rand(4, 6),
      });
    }
    this.kick();
  }

  /** Fades everything out over `seconds`, then clears the canvas. */
  fadeOut(seconds: number) {
    this.fading = true;
    this.fadeDur = seconds;
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.parts = [];
  }

  private launch(left: boolean) {
    const { W, H, unit } = this;
    const x = left ? -unit : W + unit;
    const y = H + unit;
    const a = left ? rand(-Math.PI * 0.44, -Math.PI * 0.2) : rand(-Math.PI * 0.8, -Math.PI * 0.56);
    const v = H * rand(1.6, 2.5);
    this.parts.push({
      kind: pick<Kind>(["paper", "paper", "paper", "dot"]),
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      size: unit * rand(0.8, 2.1),
      rot: rand(0, TAU),
      vrot: rand(-6, 6),
      flip: rand(0, TAU),
      vflip: rand(4, 11),
      sway: rand(0, TAU),
      color: pick(PAPER),
      age: 0,
      life: rand(3.2, 4.4),
    });
  }

  private launchRibbon(left: boolean) {
    const { W, H, unit } = this;
    const x = left ? -unit : W + unit;
    const y = H + unit;
    const a = left ? rand(-Math.PI * 0.42, -Math.PI * 0.24) : rand(-Math.PI * 0.76, -Math.PI * 0.58);
    const v = H * rand(1.4, 2.2);
    this.parts.push({
      kind: "ribbon",
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      size: unit * rand(1.3, 2.3),
      rot: rand(0, TAU),
      vrot: rand(-4.5, 4.5),
      flip: rand(0, TAU),
      vflip: rand(3, 7),
      sway: rand(0, TAU),
      color: pick([CONFIG.colors.gold, CONFIG.colors.cream, CONFIG.colors.wine]),
      age: 0,
      life: rand(3.3, 4.3),
    });
  }

  private kick() {
    if (this.fading) {
      this.fading = false;
      this.globalFade = 1;
    }
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    }
  }

  private loop = (now: number) => {
    const dt = Math.min(0.033, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
    this.draw();
    if (this.parts.length || this.fading) {
      this.raf = requestAnimationFrame(this.loop);
    } else {
      this.raf = 0;
      this.ctx.clearRect(0, 0, this.W, this.H);
    }
  };

  private step(dt: number) {
    const g = this.H * 0.55; // gravity, scaled to the screen
    for (const p of this.parts) {
      p.age += dt;
      if (p.kind === "paper" || p.kind === "dot" || p.kind === "ribbon") {
        const k = p.kind === "paper" ? 2.4 : p.kind === "ribbon" ? 2.1 : 1.5; // paper & ribbons float more
        p.vx *= Math.exp(-k * dt);
        p.vy = p.vy * Math.exp(-k * dt) + g * dt;
        p.sway += dt * 5;
        p.x += Math.cos(p.sway) * this.unit * 6 * dt * (p.kind === "dot" ? 0.3 : 1); // flutter
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        p.flip += p.vflip * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }
    this.parts = this.parts.filter(
      (p) => p.age < p.life && (p.kind !== "paper" && p.kind !== "dot" && p.kind !== "ribbon" ? true : p.y < this.H + 40),
    );

    if (this.fading) {
      this.globalFade -= dt / this.fadeDur;
      if (this.globalFade <= 0) {
        this.parts = [];
        this.fading = false;
        this.globalFade = 1;
      }
    }
  }

  private draw() {
    const { ctx, dpr, W, H } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    for (const p of this.parts) {
      const life = Math.min(1, p.age / p.life);
      const env = Math.sin(Math.PI * life); // soft in/out for floaters and sparkles
      const edge = life > 0.85 ? (1 - life) / 0.15 : 1; // paper fades at the end
      const a = this.globalFade;

      if (p.kind === "float") {
        ctx.globalAlpha = env * 0.075 * a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      } else if (p.kind === "spark") {
        const s = p.size * (0.55 + 0.45 * Math.abs(Math.sin(p.age * 9 + p.sway)));
        ctx.globalAlpha = Math.max(0, env) * a;
        ctx.fillStyle = p.color;
        star(ctx, p.x, p.y, s);
      } else if (p.kind === "ribbon") {
        const flipK = Math.cos(p.flip);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, edge) * a * (0.7 + 0.3 * Math.abs(flipK));
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, p.size * 0.16);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-p.size * 1.15, Math.sin(p.sway) * p.size * 0.35);
        ctx.bezierCurveTo(
          -p.size * 0.4,
          -p.size * 0.55 * flipK,
          p.size * 0.4,
          p.size * 0.55 * flipK,
          p.size * 1.15,
          -Math.sin(p.sway) * p.size * 0.35,
        );
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === "dot") {
        ctx.globalAlpha = Math.max(0, edge) * a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.38, 0, TAU);
        ctx.fill();
      } else {
        // paper: rotate in 2D, flip in 3D (scaleY by cos), darken when back-facing
        const flipK = Math.cos(p.flip);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.max(0.05, Math.abs(flipK)));
        ctx.globalAlpha = Math.max(0, edge) * a * (0.6 + 0.4 * Math.abs(flipK));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size * 0.28, p.size, p.size * 0.56);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Four-point sparkle built from concave quadratic curves. */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}
