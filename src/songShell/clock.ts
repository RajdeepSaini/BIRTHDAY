import { clipPlayer, type ClipStatus } from "../audio/clipPlayer";
import { GOLDEN_BROWN_CLIP } from "../songs/goldenBrown/clip";
import { TIMELINE, clampToSong } from "./timeline";
import type { Clock } from "./types";

/**
 * ============================================================================
 *  THE CLOCK — one reading of the audio, shared by the shell and its scenes.
 *
 *  There is no <audio> element in this project to read currentTime from, and
 *  this shell does not invent one. The turntable starts the full recording
 *  once, on the needle drop, through clipPlayer (WebAudio, one decoded
 *  buffer, output-latency compensation), and the Golden Brown scene already
 *  follows clipPlayer.getAudibleTime() as its master clock. Replacing that
 *  with an element would mean rewriting the vinyl bridge and the scene's
 *  clock — the two things this work was told not to touch — to end up with a
 *  worse clock. So SongClock wraps the player the site already has, and
 *  "audio.currentTime" here is the audible position, which is better.
 *
 *  It mirrors the Golden Brown scene's own fallback rules on purpose
 *  (scene.ts now()): hold while the clip decodes, fall back to an internal
 *  clock if the file is missing or takes absurdly long. The shell and the
 *  scene then agree even with no audio at all, which matters more than
 *  either being clever on its own. As soon as the clip is playing, the
 *  fallback is discarded and the audio is the truth again.
 *
 *  Two smaller jobs live here too:
 *    - A natural `ended` reads as songEnd. The file holds 206.784 s of
 *      frames and decoders trim it differently, so waiting for the position
 *      to reach 206.78 exactly could leave `done` unreachable.
 *    - Small backwards jitter from the output timestamp is held, so a phase
 *      boundary can't flap. A large backwards move is reported instead: it
 *      means something seeked behind the shell's back (the dev scrubber, or
 *      the audio arriving after a long fallback), and the shell cold-mounts
 *      the correct scene for the new time.
 * ============================================================================
 */

/** How long the scene itself waits before its internal clock takes over. */
const LOADING_GRACE_MS = 7000;
const IDLE_GRACE_MS = 1200;
/** Backwards movement beyond this is a seek, not jitter. */
const BACKWARD_JUMP_SEC = 0.4;

export type ClockSource = "audio" | "fallback" | "holding";

export interface ClockSample {
  t: number;
  /** The position moved backwards far enough that scenes must cold-start. */
  jumpedBackward: boolean;
}

export class SongClock implements Clock {
  private listeners = new Set<(t: number) => void>();
  private last: number;
  private lastStatus: ClipStatus | null = null;
  private waitingSince = performance.now();
  private fallback: { base: number; perf: number } | null = null;
  private source: ClockSource = "holding";

  constructor(initial: number = TIMELINE.introStart) {
    this.last = clampToSong(initial);
  }

  now(): number {
    return this.sample().t;
  }

  subscribe(listener: (t: number) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Where the last sample came from. Reported by the debug state. */
  get clockSource(): ClockSource {
    return this.source;
  }

  get audioStatus(): ClipStatus {
    return clipPlayer.getStatus();
  }

  /** Sample the clock and notify scenes. Called once per shell frame. */
  tick(): ClockSample {
    const sampled = this.sample();
    // Scenes are notified by the shell after it has acted on the sample,
    // so a scene mounted this frame still receives this frame's time.
    return sampled;
  }

  /** Deliver a sampled time to every subscribed scene. */
  notify(t: number): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(t);
      } catch (error) {
        // One scene throwing must not stop the clock for the rest.
        console.error("[song-shell] clock listener threw", error);
      }
    }
  }

  /**
   * The shell has just seeked to `t` and mounted the scene for it. Hold
   * exactly there while the new source decodes or schedules, rather than
   * reading the player's reset position — stop() zeroes it, and a shell
   * that believed that reading would flash the intro on every skip.
   */
  holdAt(t: number): void {
    this.last = clampToSong(t);
    this.fallback = null;
    this.source = "holding";
    this.waitingSince = performance.now();
    this.lastStatus = clipPlayer.getStatus();
  }

  /** The seek couldn't start any audio, so time continues without it. */
  startFallback(t: number): void {
    this.last = clampToSong(t);
    this.fallback = { base: this.last, perf: performance.now() };
    this.source = "fallback";
  }

  private sample(): ClockSample {
    const status = clipPlayer.getStatus();
    if (status !== this.lastStatus) {
      this.lastStatus = status;
      this.waitingSince = performance.now();
    }

    let raw = this.last;
    if (status === "playing") {
      this.fallback = null;
      this.source = "audio";
      raw = clipPlayer.getAudibleTime() - GOLDEN_BROWN_CLIP.startSec;
    } else if (status === "ended") {
      this.fallback = null;
      this.source = "audio";
      raw = TIMELINE.songEnd;
    } else if (status === "failed") {
      raw = this.fallbackTime();
    } else {
      // idle or loading: hold through the decode, then keep the site moving.
      const grace = status === "loading" ? LOADING_GRACE_MS : IDLE_GRACE_MS;
      if (this.fallback || performance.now() - this.waitingSince > grace) {
        raw = this.fallbackTime();
      } else {
        this.source = "holding";
        raw = this.last;
      }
    }

    raw = clampToSong(raw);
    let jumpedBackward = false;
    if (raw < this.last) {
      if (this.last - raw > BACKWARD_JUMP_SEC) jumpedBackward = true;
      else raw = this.last; // output-timestamp jitter; boundaries must not flap
    }
    this.last = raw;
    return { t: raw, jumpedBackward };
  }

  private fallbackTime(): number {
    if (!this.fallback) {
      this.fallback = { base: this.last, perf: performance.now() };
    }
    this.source = "fallback";
    return this.fallback.base + (performance.now() - this.fallback.perf) / 1000;
  }
}
