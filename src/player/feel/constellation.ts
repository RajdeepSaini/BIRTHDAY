import type { FeelContext, FeelStage } from "../contract";
import { sfx } from "../../audio/sfx";

/**
 * CONSTELLATION FEEL — the placeholder Feel scene every record ships with.
 *
 * Two warm lights on a field of stars. Draw a line from one light to the
 * other (drag), or simply tap — the line finds its way on its own. When the
 * lights are joined the scene breathes once and calls ctx.complete().
 *
 * Contract hygiene: one rAF for drawing, every timestamp read from
 * ctx.audioClock(), every listener / canvas removed in unmount().
 */

export interface ConstellationOptions {
  seed: string;
  hint: string;
  doneText: string;
  /** Normalised positions of the two lights. */
  a?: [number, number];
  b?: [number, number];
}

interface Star { x: number; y: number; r: number; tw: number; ph: number }

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const easeOut = (u: number) => 1 - Math.pow(1 - u, 3);

export function createConstellationFeel(opts: ConstellationOptions): FeelStage {
  return {
    mount(container: HTMLElement, ctx: FeelContext) {
      const reduced = ctx.reducedMotion;
      const canvas = document.createElement("canvas");
      canvas.className = "feel-canvas";
      const hint = document.createElement("p");
      hint.className = "feel-hint";
      hint.textContent = opts.hint;
      container.appendChild(canvas);
      container.appendChild(hint);
      container.tabIndex = 0;
      container.setAttribute("role", "button");
      container.setAttribute("aria-label", `${opts.hint}. Press Enter to continue.`);
      const g = canvas.getContext("2d");

      const rng = mulberry32(hashSeed(opts.seed));
      const stars: Star[] = Array.from({ length: 110 }, () => ({
        x: rng(), y: rng(), r: 0.5 + rng() * 1.2, tw: 0.6 + rng() * 1.6, ph: rng() * Math.PI * 2,
      }));
      const A = opts.a ?? [0.24, 0.27];
      const B = opts.b ?? [0.76, 0.7];

      let W = 0, H = 0, dpr = 1;
      const resize = () => {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        W = container.clientWidth || window.innerWidth;
        H = container.clientHeight || window.innerHeight;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = `${W}px`;
        canvas.style.height = `${H}px`;
      };
      resize();

      const lightPos = (which: 0 | 1, t: number): [number, number] => {
        const p = which === 0 ? A : B;
        const drift = reduced ? 0 : 5;
        return [
          p[0] * W + Math.sin(t * 0.5 + which * 2.4) * drift,
          p[1] * H + Math.cos(t * 0.38 + which * 1.7) * drift,
        ];
      };

      // Faint constellation chains around each light — brighter than a whisper.
      const chains: number[][] = [0, 1].map((which) => {
        const p = which === 0 ? A : B;
        const near = stars
          .map((s, i) => ({ i, d: (s.x - p[0]) ** 2 + (s.y - p[1]) ** 2 }))
          .sort((u, v) => u.d - v.d)
          .slice(0, 6)
          .map((o) => o.i);
        return near;
      });

      let mode: "idle" | "dragging" | "connecting" | "linked" = "idle";
      let from: 0 | 1 = 0;
      let px = 0, py = 0, downX = 0, downY = 0;
      let connectStart = 0, linkedAt = 0;
      let completed = false;
      let raf = 0;

      const link = () => {
        if (mode === "linked") return;
        mode = "linked";
        linkedAt = ctx.audioClock();
        hint.textContent = opts.doneText;
        hint.classList.add("is-done");
        try { sfx.pop(); } catch { /* audio locked — the light still joins */ }
        if (navigator.vibrate) navigator.vibrate(10);
      };

      const autoConnect = (start: 0 | 1) => {
        from = start;
        if (reduced) { link(); return; }
        mode = "connecting";
        connectStart = ctx.audioClock();
      };

      const local = (e: PointerEvent): [number, number] => {
        const r = canvas.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
      };
      const nearer = (x: number, y: number, t: number): 0 | 1 => {
        const [ax, ay] = lightPos(0, t);
        const [bx, by] = lightPos(1, t);
        return (x - ax) ** 2 + (y - ay) ** 2 <= (x - bx) ** 2 + (y - by) ** 2 ? 0 : 1;
      };

      const onDown = (e: PointerEvent) => {
        if (mode === "linked") return;
        [px, py] = local(e);
        downX = px; downY = py;
        from = nearer(px, py, ctx.audioClock());
        mode = "dragging";
        container.setPointerCapture?.(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        if (mode !== "dragging") return;
        [px, py] = local(e);
      };
      const onUp = (e: PointerEvent) => {
        if (mode !== "dragging") return;
        const [x, y] = local(e);
        const t = ctx.audioClock();
        const other: 0 | 1 = from === 0 ? 1 : 0;
        const [ox, oy] = lightPos(other, t);
        const reach = Math.max(64, Math.min(W, H) * 0.11);
        const travel = Math.hypot(x - downX, y - downY);
        if (Math.hypot(x - ox, y - oy) < reach) link();
        else if (travel < 10) autoConnect(nearer(x, y, t)); // a simple tap continues
        else mode = "idle";
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (mode === "idle") autoConnect(0);
        }
      };

      container.addEventListener("pointerdown", onDown);
      container.addEventListener("pointermove", onMove);
      container.addEventListener("pointerup", onUp);
      container.addEventListener("pointercancel", onUp);
      container.addEventListener("keydown", onKey);
      window.addEventListener("resize", resize);

      const drawLight = (x: number, y: number, t: number, boost: number) => {
        if (!g) return;
        const R = Math.min(W, H) * 0.11 * (1 + boost * 0.35);
        const grad = g.createRadialGradient(x, y, 0, x, y, R);
        grad.addColorStop(0, "rgba(255, 243, 214, 0.95)");
        grad.addColorStop(0.18, `rgba(232, 184, 102, ${0.5 + boost * 0.3})`);
        grad.addColorStop(0.55, hexA(ctx.palette.glow, 0.22 + boost * 0.15));
        grad.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grad;
        g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#FFF7E2";
        g.beginPath(); g.arc(x, y, 4.2 + boost * 2 + (reduced ? 0 : Math.sin(t * 2.1) * 0.6), 0, Math.PI * 2); g.fill();
      };

      const draw = () => {
        raf = requestAnimationFrame(draw);
        if (!g) return;
        const t = ctx.audioClock();
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);

        // star field
        for (const s of stars) {
          const a = reduced ? 0.55 : 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * s.tw + s.ph));
          g.fillStyle = `rgba(243, 236, 226, ${a.toFixed(3)})`;
          g.beginPath(); g.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2); g.fill();
        }

        const [ax, ay] = lightPos(0, t);
        const [bx, by] = lightPos(1, t);

        // constellation chains (kept legible — this was too faint before)
        g.strokeStyle = hexA(ctx.palette.accent, mode === "linked" ? 0.5 : 0.34);
        g.lineWidth = 1;
        g.setLineDash([3, 5]);
        for (let c = 0; c < 2; c++) {
          const [lx, ly] = c === 0 ? [ax, ay] : [bx, by];
          g.beginPath(); g.moveTo(lx, ly);
          for (const i of chains[c]) g.lineTo(stars[i].x * W, stars[i].y * H);
          g.stroke();
        }
        g.setLineDash([]);

        // the line between the lights
        if (mode === "dragging" || mode === "connecting" || mode === "linked") {
          const [sx, sy] = from === 0 ? [ax, ay] : [bx, by];
          let ex = px, ey = py;
          if (mode === "connecting") {
            const p = easeOut(Math.min(1, (t - connectStart) / 0.7));
            const [tx, ty] = from === 0 ? [bx, by] : [ax, ay];
            ex = sx + (tx - sx) * p; ey = sy + (ty - sy) * p;
            if (p >= 1) link();
          } else if (mode === "linked") {
            [ex, ey] = from === 0 ? [bx, by] : [ax, ay];
          }
          g.save();
          g.strokeStyle = "rgba(232, 184, 102, 0.92)";
          g.lineWidth = 1.6;
          g.shadowColor = "rgba(232, 184, 102, 0.9)";
          g.shadowBlur = 10;
          g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
          g.restore();
          if (mode !== "linked") {
            g.fillStyle = "#FFE9B8";
            g.beginPath(); g.arc(ex, ey, 3, 0, Math.PI * 2); g.fill();
          } else if (!reduced) {
            // sparks travelling the finished line
            for (let k = 0; k < 3; k++) {
              const u = ((t * 0.22 + k / 3) % 1);
              g.fillStyle = `rgba(255, 233, 184, ${(0.8 * Math.sin(u * Math.PI)).toFixed(3)})`;
              g.beginPath(); g.arc(sx + (ex - sx) * u, sy + (ey - sy) * u, 1.8, 0, Math.PI * 2); g.fill();
            }
          }
        }

        const sinceLink = mode === "linked" ? t - linkedAt : -1;
        const boost = sinceLink >= 0 ? Math.max(0, 1 - sinceLink / 1.2) : 0;
        drawLight(ax, ay, t, boost);
        drawLight(bx, by, t, boost);
        if (!reduced && sinceLink >= 0 && sinceLink < 1.2) {
          const p = sinceLink / 1.2;
          g.strokeStyle = `rgba(232, 184, 102, ${(0.55 * (1 - p)).toFixed(3)})`;
          g.lineWidth = 1.4;
          for (const [lx, ly] of [[ax, ay], [bx, by]] as const) {
            g.beginPath(); g.arc(lx, ly, 12 + p * Math.min(W, H) * 0.16, 0, Math.PI * 2); g.stroke();
          }
        }

        if (mode === "linked" && sinceLink > (reduced ? 0.6 : 1.5) && !completed) {
          completed = true;
          ctx.complete();
        }
      };
      raf = requestAnimationFrame(draw);

      return {
        unmount() {
          cancelAnimationFrame(raf);
          container.removeEventListener("pointerdown", onDown);
          container.removeEventListener("pointermove", onMove);
          container.removeEventListener("pointerup", onUp);
          container.removeEventListener("pointercancel", onUp);
          container.removeEventListener("keydown", onKey);
          window.removeEventListener("resize", resize);
          container.replaceChildren();
        },
      };
    },
  };
}

/** #rrggbb → rgba() string; anything else passes through at full alpha. */
function hexA(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}