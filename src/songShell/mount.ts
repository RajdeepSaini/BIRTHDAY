import "./shell.css";
import { clipPlayer } from "../audio/clipPlayer";
import { GOLDEN_BROWN_CLIP } from "../songs/goldenBrown/clip";
import { SongClock } from "./clock";
import { debugHudEnabled, isSongDebug, type SongDebug, type SongDebugState } from "./debug";
import { messageController } from "./messageController";
import { introScene, preloadStillCovers, verse1Scene, verse2Scene } from "./scenes/goldenBrown";
import { messageScene } from "./scenes/message";
import { outroScene } from "./scenes/outro";
import { SKIP_FADE_MS, clampToSong, currentPhase, skipTargetFor, type Phase } from "./timeline";
import type { SceneEntry, SceneInstance, SceneModule, SceneRegistry } from "./types";

/**
 * ============================================================================
 *  SONG SHELL — the audio decides what's on screen. This file just obeys.
 *
 *  One animation frame loop samples the clock, derives the phase with the
 *  pure currentPhase(t), and makes the mounted scene match. There is no
 *  timeline of phase changes anywhere, no setTimeout that knows about
 *  verses, and no state that remembers where playback was supposed to be.
 *  That's the whole trick, and it's why seeking can't desync anything:
 *  after a seek the shell doesn't repair the picture, it simply reads the
 *  new time on the next frame and the picture follows, the same way it does
 *  when a hidden tab comes back three minutes later.
 *
 *  Three decisions are worth stating plainly, because they aren't what a
 *  generic specification for this job would assume:
 *
 *  1. Natural playback doesn't remount the Golden Brown scene at 20.5 or
 *     39.5. The scene is one continuous piece, and 39.5 sits inside its
 *     meadow-to-sea wash, with the WebGL sea it began preparing at t=4
 *     already alive underneath. Restarting it there to satisfy a diagram
 *     would show the audience a still meadow while shaders recompiled.
 *     Scenes sharing a continuity key are adopted instead. A skip or a
 *     seek never adopts anything: those unmount the old scene completely
 *     and cold-mount the new one at its start time, every time.
 *
 *  2. Cleanup is scoped to the scene being replaced. gsap.killAll() sounds
 *     thorough and would in fact kill the turntable's endless steady spin
 *     and groove tracking underneath the song, plus the living backgrounds
 *     of the Wish scenes. Each scene's unmount() gives back its own
 *     timelines, listeners, canvases and WebGL context, which is both
 *     safer and more complete.
 *
 *  3. The watchdog runs in every phase, message and outro fade included.
 *     The intentional black is a mounted outro that has faded, or a mounted
 *     message on black — black with nothing mounted is always a bug, and
 *     the loop fixes it on the frame it notices.
 *
 *  Skipping goes through a small queue. One press is one step, steps run one
 *  at a time through the full fade-out / unmount / seek / cold-mount /
 *  fade-in sequence, and presses that arrive mid-transition are counted
 *  (up to four) rather than racing each other. Leftover presses are dropped
 *  when the message begins, because somebody hammering Skip to reach the
 *  message shouldn't find they've already skipped half of it.
 * ============================================================================
 */

/** Which module owns which phase. `done` keeps the message on screen. */
const REGISTRY: SceneRegistry = {
  intro: introScene,
  verse1: verse1Scene,
  verse2: verse2Scene,
  outro: outroScene,
  message: messageScene,
  done: messageScene,
};

/** What the Skip button says it's for, per phase. Done has no button. */
const SKIP_LABEL: Record<Phase, string | null> = {
  intro: "Skip to the first verse",
  verse1: "Skip to the second verse",
  verse2: "Skip to the outro",
  outro: "Skip to the message",
  message: "Next part of the message",
  done: null,
};

/** Presses remembered during a transition. Four steps cross the whole song. */
const MAX_PENDING_SKIPS = 4;

export interface SongShellOptions {
  /** Element the shell is appended to — the Wish stage, in the real site. */
  host: HTMLElement;
  zIndex?: number;
  /** Debug standalone only: open the shell at this song time. */
  startAt?: number;
  /**
   * Debug standalone only: the shell starts the clip itself. In the real
   * site the turntable has already started it on the needle drop, and the
   * shell must not start a second anything.
   */
  ownsAudio?: boolean;
  /** The message reached the end of the recording. */
  onComplete?: () => void;
}

export interface SongShellHandle {
  root: HTMLDivElement;
  /** What the Skip button does. Resolves when the queue has drained. */
  skip(): Promise<void>;
  getState(): SongDebugState;
  dispose(): void;
}

interface MountedScene {
  module: SceneModule;
  instance: SceneInstance;
  container: HTMLDivElement;
  phase: Phase;
}

let active: SongShellHandle | null = null;

/** Remove the mounted shell, if any. Safe to call when nothing is mounted. */
export function unmountSongShell(): void {
  const handle = active;
  active = null;
  handle?.dispose();
}

export function mountSongShell(options: SongShellOptions): SongShellHandle {
  unmountSongShell();

  const startAt = clampToSong(
    options.startAt ??
      (clipPlayer.getStatus() === "playing" ? clipPlayer.getAudibleTime() - GOLDEN_BROWN_CLIP.startSec : 0),
  );
  const clock = new SongClock(startAt);

  // ------------------------------------------------------------------- DOM
  const root = document.createElement("div");
  root.className = "song-shell";
  root.dataset.songShell = "";
  root.style.zIndex = String(options.zIndex ?? 90);

  const scenesHost = document.createElement("div");
  scenesHost.className = "song-shell-scenes";
  root.appendChild(scenesHost);

  const skipButton = document.createElement("button");
  skipButton.type = "button";
  skipButton.className = "song-shell-skip";
  skipButton.textContent = "skip";
  root.appendChild(skipButton);

  let hud: HTMLDivElement | null = null;
  if (debugHudEnabled()) {
    hud = document.createElement("div");
    hud.className = "song-shell-debug";
    hud.dataset.songDebugHud = "";
    root.appendChild(hud);
  }
  options.host.appendChild(root);

  // ----------------------------------------------------------------- state
  let disposed = false;
  let mounted: MountedScene | null = null;
  let exiting: (MountedScene & { until: number }) | null = null;
  let busy = false;
  let pumpPromise: Promise<void> | null = null;
  let pendingSkips = 0;
  let pendingSeek: number | null = null;
  let audioGeneration = 0;
  let raf = 0;
  let lastUiKey = "";

  const onMessageComplete = () => {
    root.dataset.songComplete = "true";
    options.onComplete?.();
    window.dispatchEvent(new CustomEvent("songShell:complete", { detail: { root } }));
    syncUi(clock.now());
  };

  // --------------------------------------------------------- scene handling
  const unmountRecord = (record: MountedScene) => {
    try {
      record.instance.unmount();
    } catch (error) {
      console.error(`[song-shell] ${record.module.id} unmount threw`, error);
    }
    record.container.remove();
  };

  const clearExiting = () => {
    if (!exiting) return;
    const record = exiting;
    exiting = null;
    unmountRecord(record);
  };

  const mountScene = (phase: Phase, entry: SceneEntry, at: number): MountedScene => {
    const module = REGISTRY[phase];
    const container = document.createElement("div");
    container.className = "song-shell-layer";
    container.dataset.scene = module.id;
    container.dataset.phase = phase;
    // The curtain goes behind the scene before the scene exists, so there's
    // no frame in which a cold start could show whatever lives underneath.
    scenesHost.style.background = module.curtain(at);
    scenesHost.appendChild(container);

    let instance: SceneInstance;
    try {
      instance = module.mount(container, clock, { at, entry, onComplete: onMessageComplete });
    } catch (error) {
      // A scene that throws on mount leaves its curtain, not a hole, and it
      // isn't retried every frame by the watchdog.
      console.error(`[song-shell] ${module.id} failed to mount`, error);
      const cover = document.createElement("div");
      cover.className = "song-shell-backdrop";
      cover.dataset.sceneError = module.id;
      cover.style.background = module.curtain(at);
      container.appendChild(cover);
      instance = {
        id: module.id,
        unmount() {
          container.replaceChildren();
        },
      };
    }

    mounted = { module, instance, container, phase };
    return mounted;
  };

  /**
   * Natural arrival at a new phase. Same surface: adopt it and relabel, so
   * the meadow-to-sea wash plays through 39.5 untouched. Different surface:
   * mount the new scene, keeping the old one underneath only when the new
   * module asked for a clock-driven crossfade (the outro, briefly).
   */
  const showPhaseNaturally = (phase: Phase, at: number) => {
    const module = REGISTRY[phase];
    if (mounted && module.continuityKey === mounted.module.continuityKey) {
      mounted.module = module;
      mounted.phase = phase;
      mounted.container.dataset.scene = module.id;
      mounted.container.dataset.phase = phase;
      return;
    }
    clearExiting();
    const previous = mounted;
    mounted = null;
    const until = module.retainPreviousUntil;
    const retain = Boolean(previous && until !== undefined && at < until);
    if (previous && !retain) unmountRecord(previous);
    mountScene(phase, "natural", at);
    if (previous && retain && until !== undefined) exiting = { ...previous, until };
  };

  /** Unmount everything and cold-mount the scene for `at`. No adoption. */
  const coldMount = (at: number, entry: SceneEntry) => {
    clearExiting();
    if (mounted) {
      const previous = mounted;
      mounted = null;
      unmountRecord(previous);
    }
    mountScene(currentPhase(at), entry, at);
  };

  // ----------------------------------------------------------------- audio
  /**
   * If a seek or the debug start couldn't produce any audio, time carries
   * on without it. The generation check means a superseded request — the
   * normal result of skipping twice while the first decode is still
   * loading — can't drag the clock into fallback behind a healthy seek.
   */
  const watchAudioStart = (started: Promise<boolean>, target: number, generation: number) => {
    void started.then((ok) => {
      if (!ok && !disposed && generation === audioGeneration) clock.startFallback(target);
    });
  };

  /**
   * The one place the shell ever moves the audio, and the order matters:
   * fade the song out while the old picture is still up, take that picture
   * down completely, start the song at the target with its fade-in, then
   * cold-mount the new scene straight away rather than waiting on a decode
   * that may take seconds. The clock holds the target throughout, so the
   * new scene shows its correct first frame while the audio catches up.
   */
  const jumpTo = async (target: number, entry: "skip" | "seek") => {
    const generation = ++audioGeneration;
    await clipPlayer.fadeToSilence(SKIP_FADE_MS);
    if (disposed) return;

    delete root.dataset.songComplete;
    clearExiting();
    if (mounted) {
      const previous = mounted;
      mounted = null;
      scenesHost.style.background = REGISTRY[currentPhase(target)].curtain(target);
      unmountRecord(previous);
    }

    const started = clipPlayer.seekTo(GOLDEN_BROWN_CLIP.startSec + target, SKIP_FADE_MS);
    clock.holdAt(target);
    watchAudioStart(started, target, generation);
    mountScene(currentPhase(target), entry, target);
  };

  // ------------------------------------------------------------------ queue
  const runQueue = async () => {
    try {
      while (!disposed && (pendingSeek !== null || pendingSkips > 0)) {
        if (pendingSeek !== null) {
          const target = pendingSeek;
          pendingSeek = null;
          await jumpTo(target, "seek");
          continue;
        }
        pendingSkips -= 1;
        // The phase is read now, not when the press arrived. A press queued
        // during a transition therefore steps from where the song actually
        // is, which is what the person pressing it meant.
        const target = skipTargetFor(currentPhase(clock.now()));
        if (target === null) {
          pendingSkips = 0;
          break;
        }
        await jumpTo(target, "skip");
        // Presses aimed at the song must not bleed into the message.
        if (currentPhase(clock.now()) === "message") pendingSkips = 0;
      }
    } catch (error) {
      console.error("[song-shell] skip queue failed; the watchdog will restore the scene", error);
      pendingSkips = 0;
      pendingSeek = null;
    } finally {
      busy = false;
      pumpPromise = null;
      syncUi(clock.now());
      if (!disposed && (pendingSeek !== null || pendingSkips > 0)) void pump();
    }
  };

  const pump = (): Promise<void> => {
    if (!busy) {
      busy = true;
      syncUi(clock.now());
      pumpPromise = runQueue();
    }
    return pumpPromise ?? Promise.resolve();
  };

  const requestSkip = (): Promise<void> => {
    if (disposed) return Promise.resolve();
    if (!busy && pendingSeek === null) {
      const phase = currentPhase(clock.now());
      if (phase === "message") {
        // From here the audio is untouchable. The message owns its beats.
        messageController.skipBeat();
        syncUi(clock.now());
        return Promise.resolve();
      }
      if (phase === "done") return Promise.resolve();
    }
    pendingSkips = Math.min(MAX_PENDING_SKIPS, pendingSkips + 1);
    syncUi(clock.now());
    return pump();
  };

  /** Debug only. The latest seek wins, and it cancels queued skip steps. */
  const requestSeek = (sec: number): Promise<void> => {
    if (disposed) return Promise.resolve();
    pendingSeek = clampToSong(sec);
    pendingSkips = 0;
    syncUi(clock.now());
    return pump();
  };

  // -------------------------------------------------------------------- UI
  function syncUi(t: number) {
    const phase = currentPhase(t);
    const label = SKIP_LABEL[phase];
    const key = `${phase}|${busy}|${pendingSkips}|${messageController.beatsSkipped}`;
    if (key !== lastUiKey) {
      lastUiKey = key;
      skipButton.hidden = label === null;
      if (label) skipButton.setAttribute("aria-label", label);
      skipButton.dataset.busy = String(busy);
      skipButton.setAttribute("aria-busy", String(busy));
      skipButton.dataset.phase = phase;
    }
    if (hud) {
      hud.innerHTML =
        `<b>${phase}</b> ${t.toFixed(2)}s · ${mounted?.module.id ?? "—"}` +
        `${exiting ? ` (over ${exiting.module.id})` : ""}\n` +
        `${clock.audioStatus}/${clock.clockSource}${busy ? ` · skipping${pendingSkips ? ` +${pendingSkips}` : ""}` : ""}` +
        `${phase === "message" ? ` · beats ${messageController.beatsSkipped}` : ""}`;
    }
  }

  // The button sits above the scene, and its presses must not also land on
  // the Golden Brown interaction underneath as taps.
  const swallow = (event: Event) => event.stopPropagation();
  const onSkipClick = (event: Event) => {
    event.stopPropagation();
    void requestSkip();
  };
  skipButton.addEventListener("pointerdown", swallow);
  skipButton.addEventListener("touchstart", swallow, { passive: true });
  skipButton.addEventListener("click", onSkipClick);

  // ------------------------------------------------------------------- loop
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const { t, jumpedBackward } = clock.tick();

    // During a transition the queue owns the picture: it's mid fade, or it
    // has just cold-mounted the target. Reading phases here as well could
    // only fight it.
    if (!busy) {
      const phase = currentPhase(t);
      if (jumpedBackward) {
        // Something seeked behind the shell's back — the dev scrubber, or
        // late-arriving audio replacing a fallback clock. The old scene may
        // hold resources for a part of the song that no longer applies (the
        // sea releases the meadow textures, for one), so this is a cold
        // start, never an adoption.
        coldMount(t, "seek");
      } else if (!mounted) {
        mountScene(phase, "watchdog", t);
      } else if (mounted.phase !== phase) {
        showPhaseNaturally(phase, t);
      } else if (!mounted.container.isConnected || mounted.container.childElementCount === 0) {
        // The watchdog proper: a scene that vanished, or emptied itself,
        // is replaced on this frame with the correct one for the time.
        const broken = mounted;
        mounted = null;
        unmountRecord(broken);
        mountScene(phase, "watchdog", t);
      }

      if (exiting && t >= exiting.until) clearExiting();
    }

    clock.notify(t);
    syncUi(t);
  };

  const getState = (): SongDebugState => {
    const t = clock.now();
    return {
      phase: currentPhase(t),
      audioTime: t,
      mountedSceneId: mounted?.module.id ?? null,
      audioStatus: clock.audioStatus,
      clockSource: clock.clockSource,
      transitioning: busy,
      pendingSkips,
      messageBeatsSkipped: messageController.beatsSkipped,
      exitingSceneId: exiting?.module.id ?? null,
    };
  };

  // ------------------------------------------------------------------ start
  if (options.ownsAudio) {
    const generation = ++audioGeneration;
    const started = clipPlayer.play({
      src: GOLDEN_BROWN_CLIP.src,
      startSec: GOLDEN_BROWN_CLIP.startSec + startAt,
      endSec: GOLDEN_BROWN_CLIP.endSec,
      fadeInMs: startAt < 0.05 ? GOLDEN_BROWN_CLIP.fadeInMs : SKIP_FADE_MS,
      fadeOutMs: 0,
      volume: GOLDEN_BROWN_CLIP.volume,
    });
    clock.holdAt(startAt);
    watchAudioStart(started, startAt, generation);
  }

  mountScene(currentPhase(startAt), "initial", startAt);
  preloadStillCovers();
  syncUi(startAt);
  raf = requestAnimationFrame(frame);

  let debug: SongDebug | null = null;
  if (isSongDebug()) {
    debug = { seekTo: requestSeek, skipVerse: requestSkip, getState };
    window.__debug = debug;
  }

  const handle: SongShellHandle = {
    root,
    skip: requestSkip,
    getState,
    dispose() {
      if (disposed) return;
      disposed = true;
      audioGeneration += 1;
      cancelAnimationFrame(raf);
      pendingSkips = 0;
      pendingSeek = null;
      skipButton.removeEventListener("pointerdown", swallow);
      skipButton.removeEventListener("touchstart", swallow);
      skipButton.removeEventListener("click", onSkipClick);
      clearExiting();
      if (mounted) {
        const record = mounted;
        mounted = null;
        unmountRecord(record);
      }
      if (debug && window.__debug === debug) delete window.__debug;
      // The real site's clip belongs to the turntable, which stops it in its
      // own teardown. The shell stops audio only when it started it.
      if (options.ownsAudio) clipPlayer.stop();
      root.remove();
      if (active === handle) active = null;
    },
  };
  active = handle;
  return handle;
}
