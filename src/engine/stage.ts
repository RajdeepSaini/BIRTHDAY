import { CONFIG } from "../config";
import { mixRgb, rgba } from "./color";
import type { StageStore } from "./store";

const TAU = Math.PI * 2;

/**
 * Single full-screen canvas that draws: the ground contact light, the liquid
 * (flood blob, flat field, or drain field) and the ball. GSAP only mutates
 * the store; this class only reads it.
 */
export class Stage {
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private t0 = performance.now();
  private dpr = 1;

  constructor(private canvas: HTMLCanvasElement, private store: StageStore) {
    this.ctx = canvas.getContext("2d")!;
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
    this.store.W = rect.width;
    this.store.H = rect.height;
  }

  play() {
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private frame = (now: number) => {
    this.draw((now - this.t0) / 1000);
    this.raf = requestAnimationFrame(this.frame);
  };

  private draw(t: number) {
    const { ctx, store: s, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, s.W, s.H);
    this.drawGround(s.ball);
    this.drawLiquid(t);
    this.drawBall(t);
  }

  private drawGround(b: StageStore["ball"]) {
    if (!b.visible || b.shadow < 0.01) return;
    const { ctx, store: s } = this;
    const rx = b.r * (1.5 + 1.2 * b.shadowW);
    ctx.save();
    ctx.globalAlpha = b.shadow * 0.9 * b.alpha;
    ctx.translate(b.x, s.ground);
    ctx.scale(1, 0.16);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(${CONFIG.colors.groundGlow}, 0.22)`);
    g.addColorStop(1, `rgba(${CONFIG.colors.groundGlow}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private drawLiquid(t: number) {
    const L = this.store.liquid;
    if (!L.on) return;
    const { ctx, store: s } = this;
    const W = s.W;
    const H = s.H;
    const cover = Math.hypot(W / 2, H / 2) * 1.02; // radius that covers the screen from centre

    ctx.save();
    ctx.globalAlpha = L.alpha;
    ctx.fillStyle = mixRgb(CONFIG.colors.ball, CONFIG.colors.liquid, L.mix);

    if (L.R >= cover || L.drainY > 0) {
      // Full-screen field: flat when still, rippling / draining when waveAmp/drainY change.
      ctx.beginPath();
      ctx.moveTo(0, H);
      const n = Math.max(12, Math.round(W / 12));
      for (let i = 0; i <= n; i++) {
        const x = (i / n) * W;
        const u = (x / W) * TAU;
        const y = L.drainY + L.waveAmp * (Math.sin(u * 1.5 + t * 2.6) + 0.45 * Math.sin(u * 3.1 - t * 1.9));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    } else if (L.R > 0.5) {
      // Metaball-style flood: a wobbling blob plus satellite droplets.
      const blob = () => {
        ctx.beginPath();
        const N = 96;
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * TAU;
          const n = 0.55 * Math.sin(3 * a + t * 2.1) + 0.3 * Math.sin(5 * a - t * 1.6 + 1.3) + 0.15 * Math.sin(8 * a + t * 3.1);
          const rr = L.R * (1 + L.wobble * n);
          const x = L.cx + Math.cos(a) * rr;
          const y = L.cy + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      };

      blob();
      ctx.fill();

      if (L.edge > 0.01) {
        ctx.strokeStyle = rgba(CONFIG.colors.liquidEdge, L.edge);
        ctx.lineWidth = Math.max(1.5, H * 0.0035);
        blob();
        ctx.stroke();
      }

      ctx.beginPath();
      for (const d of L.drops) {
        if (d.r > 0.5) {
          ctx.moveTo(d.x + d.r, d.y);
          ctx.arc(d.x, d.y, d.r, 0, TAU);
        }
      }
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBall(t: number) {
    const b = this.store.ball;
    if (!b.visible || b.alpha <= 0) return;
    const { ctx } = this;

    const pulse = 0.72 + 0.28 * Math.sin(t * TAU * b.hz);
    const scale = 1 + b.swell * pulse;
    const amp = Math.abs(b.shake) * b.r;
    const jx = amp * (Math.sin(t * 61.7) * 0.6 + Math.sin(t * 43.1 + 1.1) * 0.4);
    const jy = amp * (Math.cos(t * 57.3) * 0.6 + Math.sin(t * 37.9) * 0.4);
    const rx = b.r * scale * b.sx;
    const ry = b.r * scale * b.sy;

    ctx.save();
    ctx.globalAlpha = b.alpha;
    if (b.glow > 0.01) {
      ctx.shadowColor = `rgba(${CONFIG.colors.ballGlow}, ${Math.min(1, b.glow) * 0.9})`;
      ctx.shadowBlur = b.glow * b.r * 1.4;
    }
    ctx.fillStyle = CONFIG.colors.ball;
    ctx.beginPath();
    ctx.ellipse(b.x + jx, b.y + jy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
