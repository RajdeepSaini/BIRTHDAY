import "./scene.css";
import { clipPlayer } from "../../audio/clipPlayer";
import { grainDataUri } from "../../engine/color";
import type { TL } from "../../wish/context";
import { GOLDEN_BROWN as GB, resolveCues, type ResolvedCues } from "./config";
import { createDevTools, isDev, type DevTools } from "./devtools";
import { createFrame, direct } from "./director";
import { drawShot, setDebugSkip, View } from "./engine/layers";
import { vignette } from "./engine/lighting";
import { TapBursts } from "./engine/particles";
import { LEVELS, QualityGovernor } from "./engine/quality";
import { clamp, hash01, wind } from "./engine/rng";
import type { Cam, FrameCtx, QualityLevel, Shot } from "./engine/types";
import { Interaction } from "./interaction";
import { buildLyrics } from "./lyrics";
import { peekBuilt, prepareGoldenBrown, type Built } from "./prepare";
import { buildMaster, createState } from "./timeline";

/**
 * ============================================================================
 *  GOLDEN BROWN — the song scene.
 *
 *  SYNC MODEL: the audio clock is the master clock. Every frame we read the
 *  clip's audible position, drive the paused GSAP master timeline with
 *  master.time(t), and render the scene as a pure function of t. There are no
 *  independent timers, so the visuals cannot drift from the music. If the clip
 *  is missing the scene runs on an internal fallback clock instead.
 * ============================================================================
 */

/**
 * ======================== NEXT-SECTION HOOK ========================
 * Called once when the scene has bloomed to white after LINE_4 (the clip has
 * faded out). The title card / message screen plug in here — they are NOT
 * built yet. Pass `onSceneComplete` to mountGoldenBrown, or listen for the
 * window event "goldenBrown:complete".
 * ===================================================================
 */
export function onSceneComplete(root: HTMLElement) {
  root.setAttribute("data-scene-complete", "true");
  window.dispatchEvent(new CustomEvent("goldenBrown:complete", { detail: { root } }));
}

export interface GoldenBrownOptions {
  /** Element the full-screen scene is appended to. */
  host: HTMLElement;
  zIndex?: number;
  /** Dev/standalone: the scene starts the clip itself (the Turntable normally does). */
  ownsAudio?: boolean;
  /** Dev: start at this clip time (seconds). */
  startAt?: number;
  /** The next-section hook (see onSceneComplete above). */
  onSceneComplete?: (root: HTMLElement) => void;
}

export interface GoldenBrownHandle {
  root: HTMLDivElement;
  dispose(): void;
}

let active: GoldenBrownHandle | null = null;

export function unmountGoldenBrown() {
  const a = active;
  active = null;
  a?.dispose();
}

function div(cls: string, parent: HTMLElement): HTMLDivElement {
  const d = document.createElement("div");
  d.className = cls;
  parent.appendChild(d);
  return d;
}

export function mountGoldenBrown(opts: GoldenBrownOptions): GoldenBrownHandle {
  unmountGoldenBrown();
  const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dev = isDev();
  const clip = GB.clip;

  // ------------------------------------------------------------------ DOM
  const root = document.createElement("div");
  root.className = "gb-root";
  root.setAttribute("data-golden-brown", "");
  root.style.zIndex = String(opts.zIndex ?? 90);
  const canvas = document.createElement("canvas");
  canvas.className = "gb-canvas";
  root.appendChild(canvas);
  const honey = div("gb-honey", root);
  const glow = div("gb-glow", root);
  const lyricsHost = div("gb-lyrics", root);
  const grain = div("gb-grain", root);
  grain.style.backgroundImage = grainDataUri(0.07);
  const bloom = div("gb-bloom", root);
  const white = div("gb-white", root);
  opts.host.appendChild(root);

  const g = canvas.getContext("2d", { alpha: false }) as CanvasRenderingContext2D;
  const buffer = document.createElement("canvas");
  const bg = buffer.getContext("2d", { alpha: false }) as CanvasRenderingContext2D;

  // ----------------------------------------------------------- state
  const view = new View();
  const governor = new QualityGovernor(GB.quality.lowFps, GB.quality.sampleFrames, 0);
  const effQ = (): QualityLevel => {
    const base = LEVELS[governor.level];
    return reduced ? { ...base, particles: base.particles * GB.particles.reducedFactor, secondary: false } : base;
  };
  let q = effQ();
  const st = createState();
  let cues: ResolvedCues = resolveCues();
  let master: TL = buildMaster(cues, st);
  const frame = createFrame();
  let built: Built | null = null;
  let cssW = 1;
  let cssH = 1;
  let disposed = false;

  const sizeCanvas = () => {
    cssW = root.clientWidth || window.innerWidth;
    cssH = root.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, GB.quality.renderDprCap) * q.renderScale;
    view.resize(cssW, cssH, dpr);
    canvas.width = view.W;
    canvas.height = view.H;
    buffer.width = view.W;
    buffer.height = view.H;
  };

  const rebuildTimeline = () => {
    master.kill();
    lyricsHost.replaceChildren();
    master = buildMaster(cues, st);
    buildLyrics(master, lyricsHost, cues, { w: cssW, h: cssH });
  };

  const ensureBuilt = () => {
    const ready = peekBuilt(cssW, cssH);
    if (ready) {
      built = ready;
      return;
    }
    const w = cssW;
    const h = cssH;
    void prepareGoldenBrown(w, h).then((b) => {
      if (!disposed && Math.round(w) === Math.round(cssW) && Math.round(h) === Math.round(cssH)) built = b;
    });
  };

  sizeCanvas();
  rebuildTimeline();
  ensureBuilt();

  // ----------------------------------------------------------- clock
  let lastT = opts.startAt ?? 0;
  let fbBase = lastT;
  let fbPerf = performance.now();
  let fallback = false;
  let waitingSince = performance.now();
  let paused = false;
  let warned = false;

  const enterFallback = (why: string) => {
    if (fallback) return;
    fallback = true;
    fbBase = lastT;
    fbPerf = performance.now();
    if (!warned) {
      warned = true;
      const msg = `[golden-brown] ${why} — the visuals continue on an internal clock. Add the clip at public${clip.src}.`;
      if (opts.ownsAudio) console.warn(msg);
      else console.info(msg);
    }
  };

  const now = (): number => {
    if (paused) return lastT;
    const status = clipPlayer.getStatus();
    if (status === "playing") {
      fallback = false;
      let t = clipPlayer.getAudibleTime() - clip.startSec;
      if (t < lastT && lastT - t < 0.06) t = lastT; // ignore sub-frame jitter backwards
      lastT = t;
      return t;
    }
    if (status === "failed") enterFallback("Audio clip unavailable");
    else if (status === "loading" && performance.now() - waitingSince > 7000) enterFallback("Audio clip is taking too long to load");
    else if (status === "ended" || (status === "idle" && performance.now() - waitingSince > 1200)) {
      if (!fallback) {
        fallback = true;
        fbBase = lastT;
        fbPerf = performance.now();
      }
    }
    if (fallback) {
      lastT = fbBase + (performance.now() - fbPerf) / 1000;
    }
    return lastT;
  };

  let fadeIssued = false;
  let completed = false;

  const seek = (t: number) => {
    lastT = t;
    fbBase = t;
    fbPerf = performance.now();
    fallback = false;
    waitingSince = performance.now();
    fadeIssued = t >= cues.endStart;
    completed = t >= cues.complete;
    void clipPlayer.play({
      src: clip.src,
      startSec: clip.startSec + t,
      endSec: clip.endSec,
      fadeInMs: t < 0.05 ? clip.fadeInMs : 40,
      fadeOutMs: 0,
      volume: clip.volume,
    });
  };
  if (opts.ownsAudio) seek(opts.startAt ?? 0);

  // ----------------------------------------------------------- interaction
  const taps = new TapBursts(GB.particles.tapPool, [GB.palette.petalPink, GB.palette.petalCream, GB.palette.petalBlush, GB.palette.petalGold], GB.palette.light);
  const interaction = new Interaction(root, (x, y) => {
    taps.spawn(x * view.dpr, y * view.dpr, reduced ? 6 : GB.interaction.tapBurst, (view.dpr * view.cssH) / 820);
  });

  let devtools: DevTools | null = null;
  if (dev) {
    const skip = new URLSearchParams(window.location.search).get("skip");
    setDebugSkip(skip ? new Set(skip.split(",").map(Number).filter((n) => Number.isFinite(n))) : null);
    devtools = createDevTools(
      root,
      cues,
      (t) => {
        paused = false;
        seek(t);
      },
      (p) => {
        paused = p;
        if (p) clipPlayer.stop();
        else seek(lastT);
      },
    );
  }

  // ----------------------------------------------------------- rendering
  const fc: FrameCtx = { t: 0, lt: 0, cam: frame.cam, view, st, q, reduced, motion: reduced ? 0.12 : 1, wind: 0 };
  const renderShot = (ctx: CanvasRenderingContext2D, shot: Shot, cam: Cam) => {
    fc.cam = cam;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = GB.palette.skyHorizon;
    ctx.fillRect(0, 0, view.W, view.H);
    drawShot(ctx, view, shot, fc);
  };

  const last = { white: -1, bloom: -1, honey: -1, glow: -1, canvas: "" };
  const setOpacity = (el: HTMLElement, key: "white" | "bloom" | "honey" | "glow", v: number) => {
    const r = Math.round(v * 1000) / 1000;
    if (r !== last[key]) {
      last[key] = r;
      el.style.opacity = String(r);
    }
  };

  let raf = 0;
  let lastTs = 0;
  let stopAt = 0;
  const loop = (ts: number) => {
    raf = requestAnimationFrame(loop);
    const dtMs = lastTs ? ts - lastTs : 16.7;
    lastTs = ts;
    if (!reduced && governor.sample(dtMs, ts)) {
      q = effQ();
      sizeCanvas();
    }
    const t = now();
    master.time(clamp(t, 0, master.duration()));
    const dt = Math.min(0.1, dtMs / 1000);

    if (!built) {
      // still pre-rendering (only if the ritual was skipped): hold on white once the clip has started
      setOpacity(white, "white", t >= cues.whiteStart ? Math.max(st.white, Math.min(1, (t - cues.whiteStart) / 0.6)) : 0);
      devtools?.update(t, "preparing", governor.level);
      return;
    }

    direct(frame, t, st, cues, built.comps, built.world.shot, built.world.info, reduced);
    interaction.update(dt, !reduced && frame.lookEnabled && st.look > 0.01);
    if (!reduced) {
      const k = GB.interaction.lookRange * st.look;
      frame.cam.x += (interaction.look.x * k * view.A) / frame.cam.zoom;
      frame.cam.y += (interaction.look.y * k * 0.7) / frame.cam.zoom;
    }
    fc.t = t;
    fc.lt = t - frame.since;
    fc.wind = wind(t);
    fc.q = q;

    const showCanvas = frame.section !== "pre" || t >= cues.whiteFull - 0.05 ? "1" : "0";
    if (showCanvas !== last.canvas) {
      last.canvas = showCanvas;
      canvas.style.opacity = showCanvas;
    }

    if (frame.white < 0.999 && frame.shot) {
      renderShot(g, frame.shot, frame.cam);
      if (frame.next && frame.mix > 0.001) {
        renderShot(bg, frame.next, frame.nextCam);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = frame.mix;
        g.drawImage(buffer, 0, 0);
        g.globalAlpha = 1;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(vignette(view.W, view.H, "#3A1A0C", 0.42), 0, 0, view.W, view.H);
    }
    taps.update(dt, (view.dpr * view.cssH) / 820);
    taps.draw(g);

    // overlays (opacity only)
    setOpacity(white, "white", frame.white);
    setOpacity(bloom, "bloom", frame.bloom);
    setOpacity(honey, "honey", st.honey * 0.46);
    setOpacity(glow, "glow", 0.08 + 0.22 * st.halo * (frame.section === "intro" ? 0 : 1) + 0.3 * st.honey);
    if (!reduced) {
      const n = Math.floor(t * 18);
      grain.style.transform = `translate3d(${(hash01(n) * 80 - 40).toFixed(1)}px, ${(hash01(n + 7) * 80 - 40).toFixed(1)}px, 0)`;
    }

    // the ending: fade the clip out at LINE_4.end, bloom to white, then hand off
    if (!fadeIssued && t >= cues.endStart) {
      fadeIssued = true;
      clipPlayer.fadeOut(clip.fadeOutMs);
    }
    if (!completed && t >= cues.complete) {
      completed = true;
      opts.onSceneComplete?.(root);
      onSceneComplete(root);
      if (!dev) stopAt = ts + 800;
    }
    if (stopAt && ts > stopAt) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    devtools?.update(t, `${frame.section}${frame.section === "intro" ? ` C${frame.compIndex + 1}` : ""}`, governor.level);
  };
  raf = requestAnimationFrame(loop);

  // ----------------------------------------------------------- resize
  let resizeTimer = 0;
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (disposed) return;
      const w = root.clientWidth;
      const h = root.clientHeight;
      if (Math.abs(w - cssW) < 2 && Math.abs(h - cssH) < 2) return;
      sizeCanvas();
      cues = resolveCues();
      rebuildTimeline();
      devtools?.setCues(cues);
      ensureBuilt();
    }, 250);
  };
  window.addEventListener("resize", onResize);

  const handle: GoldenBrownHandle = {
    root,
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      interaction.dispose();
      devtools?.dispose();
      master.kill();
      root.remove();
      if (active === handle) active = null;
    },
  };
  active = handle;
  return handle;
}

export { prepareGoldenBrown };
