import "./scene.css";
import { clipPlayer } from "../../audio/clipPlayer";
import { grainDataUri } from "../../engine/color";
import type { TL } from "../../wish/context";
import type { MatchPoints, VoyageSurface } from "./act2/contracts";
import { matchMeadow, meadowWash } from "./act2/match";
import { worldInfo } from "./compositions/world";
import { GOLDEN_BROWN as GB, resolveCues, type ResolvedCues } from "./config";
import { createDevTools, isDev, type DevTools } from "./devtools";
import { createFrame, createVoyageFrame, direct, directVoyage } from "./director";
import { drawShot, setDebugSkip, View } from "./engine/layers";
import { vignette } from "./engine/lighting";
import { TapBursts } from "./engine/particles";
import { LEVELS, QualityGovernor } from "./engine/quality";
import { clamp, hash01, lerp, smoothstep, wind } from "./engine/rng";
import type { Cam, FrameCtx, QualityLevel, Shot } from "./engine/types";
import { Interaction } from "./interaction";
import { buildLyrics } from "./lyrics";
import { peekBuilt, prepareGoldenBrown, releaseGoldenBrown, type Built } from "./prepare";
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

/** Legacy completion signal used by DevStandalone only. */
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
  /** Whether to show the dev scrubber/controls bar (default true in dev). */
  showDevTools?: boolean;
  onActComplete?: (act: 1 | 2) => void;
  /** Legacy standalone callback, called when the final built act reaches its hold. */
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
  const seaHost=div("gb-act2",root);
  seaHost.style.visibility="hidden";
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

  const g = canvas.getContext("2d") as CanvasRenderingContext2D;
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
  const voyageFrame=createVoyageFrame();
  const match:MatchPoints={horizon:.54,sunX:.5,sunY:.45,radius:.024};
  const wash=meadowWash();
  const seaAbort=new AbortController();
  let sea:VoyageSurface|null=null;
  let preparingSea=false,usingStills=reduced,seaVisible=false,seaOnly=false;
  let fallbackWarned=false;
  let built: Built | null = null;
  let buildingKey="";
  let cssW = 1;
  let cssH = 1;
  let disposed = false;

  const sizeCanvas = () => {
    cssW = root.clientWidth || window.innerWidth;
    cssH = root.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, GB.quality.renderDprCap) * q.renderScale;
    view.resize(cssW, cssH, dpr);
    if(!seaOnly){
      canvas.width = view.W;
      canvas.height = view.H;
      buffer.width = view.W;
      buffer.height = view.H;
    }
    const info=worldInfo(view.A);
    matchMeadow(match,info.cams.wide,info,view.A);
    sea?.resize(cssW,cssH);
  };

  const rebuildTimeline = () => {
    master.kill();
    lyricsHost.replaceChildren();
    master = buildMaster(cues, st);
    buildLyrics(master, lyricsHost, cues, { w: cssW, h: cssH });
  };

  const ensureBuilt = () => {
    if(seaOnly)return;
    const ready = peekBuilt(cssW, cssH);
    if (ready) {
      built = ready;
      return;
    }
    const w = cssW;
    const h = cssH;
    const key=`${w}x${h}`;
    if(key===buildingKey)return;
    buildingKey=key;
    void prepareGoldenBrown(w, h).then((b) => {
      if(buildingKey===key)buildingKey="";
      if (!disposed && !seaOnly && Math.round(w) === Math.round(cssW) && Math.round(h) === Math.round(cssH)) built = b;
      else if(!disposed && seaOnly)releaseGoldenBrown(b);
    });
  };

  const mountSea=(surface: VoyageSurface)=>{
    if(disposed){surface.dispose();return;}
    sea=surface;
    sea.resize(cssW,cssH);
    root.dataset.sea=usingStills?"stills":"webgl";
  };
  const fallbackSea=(why?: unknown)=>{
    if(disposed)return;
    if(why && !fallbackWarned){fallbackWarned=true;console.warn("[golden-brown] Live sea unavailable; using the illustrated stills.",why);}
    usingStills=true;
    sea?.dispose();
    sea=null;
    void import("./act2/stills").then(({prepareStills})=>prepareStills(seaHost,seaAbort.signal)).then(mountSea).catch(error=>{
      if(!disposed)console.warn("[golden-brown] Could not prepare the static sea.",error);
    });
  };
  const prepareSea=()=>{
    if(preparingSea)return;
    preparingSea=true;
    if(reduced){fallbackSea();return;}
    void import("./act2/runtime").then(({prepareVoyage})=>prepareVoyage({
      host:seaHost,signal:seaAbort.signal,onContextLost:()=>{if(sea&&!usingStills)fallbackSea("WebGL context lost");},
    })).then(mountSea).catch(error=>{if(!disposed)fallbackSea(error);});
  };

  seaOnly=(opts.startAt??0)>=cues.act2.matchEnd;
  sizeCanvas();
  rebuildTimeline();
  if(seaOnly)prepareSea(); else ensureBuilt();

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

  let act1Complete = (opts.startAt ?? 0) > cues.endStart;
  let act2Complete = false;

  const announceAct = (act: 1 | 2) => {
    opts.onActComplete?.(act);
    window.dispatchEvent(new CustomEvent("goldenBrown:actComplete", { detail: { act, root } }));
    if (act === 2 && opts.onSceneComplete) {
      opts.onSceneComplete(root);
      onSceneComplete(root);
    }
  };

  const seek = (t: number, play=true) => {
    lastT = t;
    fbBase = t;
    fbPerf = performance.now();
    fallback = false;
    waitingSince = performance.now();
    sea?.clearTaps();
    if (t<cues.act2.matchEnd && seaOnly){ seaOnly=false;sizeCanvas();ensureBuilt(); }
    if(!play){if(clipPlayer.getStatus()!=="idle")clipPlayer.stop();return;}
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
    if(sea && lastT>=cues.act2.matchStart){sea.tap(x,y,lastT-cues.act2.matchStart);return;}
    taps.spawn(x * view.dpr, y * view.dpr, reduced ? 6 : GB.interaction.tapBurst, (view.dpr * view.cssH) / 820);
  });

  let devtools: DevTools | null = null;
  if (dev && (opts.showDevTools ?? true)) {
    const skip = new URLSearchParams(window.location.search).get("skip");
    setDebugSkip(skip ? new Set(skip.split(",").map(Number).filter((n) => Number.isFinite(n))) : null);
    devtools = createDevTools(
      root,
      cues,
      (t, play) => {
        paused = !play;
        seek(t,play);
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
  let lastPausedT=NaN;
  let grainFrame=-1;
  const overlayGrain=(t:number)=>{
    if(reduced)return;
    const n=Math.floor(t*18);
    if(n===grainFrame)return;
    grainFrame=n;
    grain.style.transform=`translate3d(${(hash01(n)*80-40).toFixed(1)}px, ${(hash01(n+7)*80-40).toFixed(1)}px, 0)`;
  };
  const loop = (ts: number) => {
    raf = requestAnimationFrame(loop);
    const dtMs = lastTs ? ts - lastTs : 16.7;
    lastTs = ts;
    const t = now();
    if (!paused && !seaOnly && !reduced && governor.sample(dtMs, ts)) {
      q = effQ();
      sizeCanvas();
    }
    if(t>=GB.act2.timing.prepareAt)prepareSea();
    master.time(clamp(t, 0, master.duration()));
    const dt = Math.min(0.1, dtMs / 1000);

    const inSea=Boolean(sea)&&t>=cues.act2.matchStart;
    if(inSea!==seaVisible){
      seaVisible=inSea;seaHost.style.visibility=inSea?"visible":"hidden";
      root.dataset.act=inSea?"2":"1";
    }
    const activeSea=inSea && t>=cues.act2.matchEnd;
    if(activeSea && sea){
      if(!seaOnly || built){
        seaOnly=true;
        if(built)releaseGoldenBrown(built);
        built=null;
        canvas.width=canvas.height=buffer.width=buffer.height=1;
      }
      if(last.canvas!=="0"){last.canvas="0";canvas.style.opacity="0";}
      directVoyage(voyageFrame,t,cues);
      interaction.update(dt,!usingStills && voyageFrame.look>.001);
      sea.render(voyageFrame,match,interaction.look.x,interaction.look.y,paused?250:dtMs);
      setOpacity(white,"white",0);
      setOpacity(bloom,"bloom",usingStills?0:voyageFrame.bloom);
      setOpacity(honey,"honey",voyageFrame.honey);
      setOpacity(glow,"glow",.21+voyageFrame.gust*.13+voyageFrame.pulse*GB.act2.effects.pulse);
      overlayGrain(t);
      devtools?.update(t,voyageFrame.shot,sea.quality);
      if(!act1Complete){act1Complete=true;announceAct(1);}
      if(!act2Complete&&t>=cues.complete){act2Complete=true;announceAct(2);}
      return;
    }

    if (!built) {
      // A direct seek into Act 2 never borrows the opening act's white reveal.
      const waitingForSea=t>=cues.act2.matchStart;
      setOpacity(white, "white", !waitingForSea&&t>=cues.whiteStart ? Math.max(st.white, Math.min(1, (t - cues.whiteStart) / 0.6)) : 0);
      devtools?.update(t,waitingForSea?"preparing sea":"preparing",governor.level);
      return;
    }

    if(paused && lastPausedT===t && !inSea && Math.abs(interaction.look.x)+Math.abs(interaction.look.y)<.0001)return;
    lastPausedT=paused?t:NaN;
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
    if(inSea&&sea){
      directVoyage(voyageFrame,t,cues);
      matchMeadow(match,frame.cam,built.world.info,view.A);
      fc.wind*=1+GB.act2.wind.matchGrass*Math.sin(voyageFrame.wash*Math.PI);
      sea.render(voyageFrame,match,0,0,paused?250:dtMs);
    }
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
    if(inSea)wash(g,bg,view.W,view.H,match,voyageFrame.wash,voyageFrame.t,reduced,q.secondary);

    // overlays (opacity only)
    setOpacity(white, "white", frame.white);
    setOpacity(bloom, "bloom", frame.bloom);
    const gradeMix=inSea?smoothstep(0,1,voyageFrame.wash):0;
    setOpacity(honey, "honey", lerp(st.honey*0.46,voyageFrame.honey,gradeMix));
    setOpacity(glow, "glow", lerp(0.08 + 0.22 * st.halo * (frame.section === "intro" ? 0 : 1) + 0.3 * st.honey,.21,gradeMix));
    overlayGrain(t);

    if (!act1Complete && t >= cues.endStart) {
      act1Complete = true;
      announceAct(1);
    }
    devtools?.update(t,inSea?"match":`${frame.section}${frame.section === "intro" ? ` C${frame.compIndex + 1}` : ""}`,inSea&&sea?sea.quality:governor.level);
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
      lastPausedT=NaN;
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
      seaAbort.abort();
      sea?.dispose();
      devtools?.dispose();
      master.kill();
      if (opts.ownsAudio) clipPlayer.stop();
      root.remove();
      if (active === handle) active = null;
    },
  };
  active = handle;
  return handle;
}

export { prepareGoldenBrown };
