import type { ClipPlayer } from "../../audio/clipPlayer";
import { clipPlayer } from "../../audio/clipPlayer";
import { WISH } from "../../config";
import { TurntableAudio } from "./audio";
import {
  applyInitialState,
  applyReducedState,
  buildReducedTurntable,
  buildTurntable,
} from "./buildTurntable";
import { computeGeometry, computeSchedule } from "./geometry";
import { loadTurntableCover, queryTurntableElements, renderTurntableScene } from "./scene";
import type { TurntableCtx, TurntableRuntime } from "./types";
import type { TL } from "../context";

export interface TurntableMountOptions {
  /** The existing `.wish-stage`; the overlay is appended as its top child. */
  stage: HTMLElement;
  /** Stacking order inside the stage. Defaults to 80 (above every existing scene). */
  zIndex?: number;
  /**
   * ============================ NEXT-SECTION HOOK ============================
   * onPlaybackStarted(player)
   *
   * Called exactly once, at the cue where the record is playing (needle down,
   * crackle running, clip cued). Fires even if the placeholder clip file is
   * missing, so the visuals continue. `player` is the shared ClipPlayer, so the
   * next section can use player.onTimeUpdate(...) / getCurrentTime() for lyric
   * or title-card sync.
   *
   * NOTHING AFTER THIS POINT IS BUILT HERE: no title card, no lyrics, no record
   * crate. Pass this option from the mount point in `wish/master.ts` when that
   * section is added. The hook is intentionally absent right now.
   * ============================================================================
   */
  onPlaybackStarted?: (player: ClipPlayer) => void;
}

export interface TurntableHandle {
  timeline: TL;
  root: HTMLDivElement;
  dispose(fadeMs?: number): void;
}

let activeHandle: TurntableHandle | null = null;

/** Remove the currently mounted turntable and stop (or fade over `fadeMs`) its sound. */
export function unmountTurntable(fadeMs = 0): void {
  const handle = activeHandle;
  activeHandle = null;
  handle?.dispose(fadeMs);
}

/**
 * MOUNT POINT FOR THE SECTION AFTER THE COUNTDOWN.
 * The existing countdown callback (`onCountdownComplete`) has just fired on the
 * hard cut to black. This builds the flat top-down turntable layer over the
 * stage, measures the countdown circle's geometry at this viewport, and starts
 * the Turntable master timeline. Idempotent: remounting disposes the old one.
 */
export function mountTurntable(options: TurntableMountOptions): TurntableHandle {
  unmountTurntable();

  const cfg = WISH.turntable;
  const root = document.createElement("div");
  root.className = "wish-turntable";
  root.setAttribute("data-wish-turntable", "");
  root.setAttribute("aria-hidden", "true");
  root.style.zIndex = String(options.zIndex ?? 80);
  options.stage.appendChild(root);

  const readSize = () => {
    const rect = root.getBoundingClientRect();
    const W = rect.width > 0 ? rect.width : options.stage.clientWidth || window.innerWidth;
    const H = rect.height > 0 ? rect.height : options.stage.clientHeight || window.innerHeight;
    return { W: Math.max(1, W), H: Math.max(1, H) };
  };

  let disposed = false;
  const viewport = readSize();
  const geo = computeGeometry(cfg, viewport.W, viewport.H);
  root.innerHTML = renderTurntableScene(cfg, geo);
  loadTurntableCover(root, cfg.label.image);
  const els = queryTurntableElements(root);

  const audio = new TurntableAudio(cfg.audio);
  audio.prepare();

  const reduced =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

  const runtime: TurntableRuntime = { spin: null };
  const onPlaybackStarted = options.onPlaybackStarted
    ? () => {
        try {
          options.onPlaybackStarted?.(clipPlayer);
        } catch (error) {
          console.error("[turntable] onPlaybackStarted hook threw", error);
        }
      }
    : undefined;

  const ctx: TurntableCtx = {
    cfg,
    els,
    geo,
    schedule: computeSchedule(cfg),
    audio,
    reduced,
    runtime,
    onPlaybackStarted,
  };

  applyInitialState(ctx);
  if (reduced) applyReducedState(ctx);

  const timeline = reduced ? buildReducedTurntable(ctx) : buildTurntable(ctx);

  // The overlay is sized from the viewport once; a resize only rescales the
  // drawing (the countdown match-cut radii are already established).
  const onResize = () => {
    if (disposed) return;
    const next = readSize();
    const nextGeo = computeGeometry(cfg, next.W, next.H);
    els.unit.style.width = `${nextGeo.U}px`;
    els.unit.style.height = `${nextGeo.U}px`;
  };
  window.addEventListener("resize", onResize);

  timeline.play(0);

  let handle: TurntableHandle | null = null;
  const dispose = (fadeMs = 0) => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener("resize", onResize);
    timeline.kill();
    runtime.spin?.kill();
    runtime.spin = null;
    audio.dispose(fadeMs);
    root.remove();
    if (handle && activeHandle === handle) activeHandle = null;
  };

  handle = { timeline, root, dispose };
  activeHandle = handle;
  return handle;
}
