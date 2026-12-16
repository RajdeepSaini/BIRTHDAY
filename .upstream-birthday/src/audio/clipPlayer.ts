import { sfx } from "./sfx";
import { publicMedia } from "../utils/publicMedia";

/**
 * Reusable WebAudio clip player.
 *
 * One clip at a time; every `play()` replaces the previous source. Playback is
 * a decoded AudioBufferSourceNode feeding a GainNode, so fades are real
 * scheduled AudioParam ramps (not a CSS or timer volume trick). All timing runs
 * on the AudioContext clock, which keeps it sample-accurate for lyric sync.
 *
 * The audio context is the one already unlocked by the existing tap-to-begin
 * (`sfx.graph`), so no new context or user gesture is required.
 */

export interface ClipPlayOptions {
  /** URL of the audio file. */
  src: string;
  /** Where the segment starts in the source clip, in seconds. Default 0. */
  startSec?: number;
  /** Where the segment ends in the source clip, in seconds (clamped to the buffer). */
  endSec?: number;
  /** Linear fade from silence over this many milliseconds. */
  fadeInMs?: number;
  /** Linear fade to silence over this many milliseconds, ending at the segment end. */
  fadeOutMs?: number;
  /** Playback level for this clip, 0–2. Default 1. */
  volume?: number;
  /** Optional destination bus; defaults to the shared SFX master output. */
  destination?: AudioNode;
}

export interface ClipTimeInfo {
  /** Full duration of the decoded source file, in seconds. */
  duration: number;
  /** Segment being played, on the source clip's timeline. */
  startSec: number;
  endSec: number;
  /** True until the source ends naturally, is stopped, or is replaced. */
  playing: boolean;
}

export type ClipTimeCallback = (currentTime: number, info: ClipTimeInfo) => void;

/** idle → loading → playing → ended; "failed" when the file is missing/undecodable. */
export type ClipStatus = "idle" | "loading" | "playing" | "ended" | "failed";

interface BufferCache {
  buffers: Map<string, Promise<AudioBuffer>>;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class ClipPlayer {
  /** One buffer cache per AudioContext; a missing/failed fetch is retried next time. */
  private caches = new WeakMap<BaseAudioContext, BufferCache>();
  private listeners = new Set<ClipTimeCallback>();

  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;

  private token = 0;
  private status: ClipStatus = "idle";
  private playing = false;
  private clockStart = 0;
  private startSec = 0;
  private endSec = 0;
  private fadeInSec = 0;
  private fadeOutSec = 0;
  private level = 1;
  private sourceDuration = 0;

  /** A manual fadeOut() takes over from the scheduled envelope at this clock time. */
  private manualFadeStartClock = 0;
  private manualFadeEndClock = 0;
  private manualFadeFromLevel = 0;

  /** Last known position on the source clip's timeline (includes startSec). */
  private lastPosition = 0;
  private raf = 0;

  /**
   * The options of the most recent play() request, remembered so seekTo()
   * can replay the same clip through the same graph — the turntable routes
   * the song through its own bus, and a seek must not quietly move the song
   * to a different bus or level. Kept while loading and after a natural end
   * (a debug seek back from `done` needs it); cleared by stop(), so nothing
   * can resurrect a clip whose owner has been torn down.
   */
  private current: ClipPlayOptions | null = null;

  private cacheFor(ctx: BaseAudioContext): BufferCache {
    let cache = this.caches.get(ctx);
    if (!cache) {
      cache = { buffers: new Map() };
      this.caches.set(ctx, cache);
    }
    return cache;
  }

  private getBuffer(ctx: AudioContext, src: string): Promise<AudioBuffer> {
    const cache = this.cacheFor(ctx);
    const existing = cache.buffers.get(src);
    if (existing) return existing;

    const request = (async () => {
      const response = await fetch(publicMedia(src));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = await response.arrayBuffer();
      return await ctx.decodeAudioData(bytes);
    })();

    cache.buffers.set(src, request);
    request.catch(() => {
      // Do not cache a failure — a later attempt should be able to retry.
      if (cache.buffers.get(src) === request) cache.buffers.delete(src);
    });
    return request;
  }

  /**
   * Warm the decode cache before the drop (optional). Resolves null when the
   * file is missing/undecodable; never rejects.
   */
  preload(src: string): Promise<AudioBuffer | null> {
    const g = sfx.graph;
    if (!g) return Promise.resolve(null);
    return this.getBuffer(g.ctx, src).catch(() => null);
  }

  /**
   * Load (if needed) and play a clip segment. Resolves true once the source is
   * scheduled, false if the file is unavailable, the audio graph is locked, or
   * another play/stop superseded this call. It never throws and never logs —
   * callers decide how to report a missing clip.
   */
  async play(options: ClipPlayOptions): Promise<boolean> {
    this.stop();
    this.current = { ...options };
    this.status = "loading";
    const before = this.token;
    const started = await this.startSource(options);
    // Only the most recent request may mark the player as failed.
    if (!started && this.token === before + 1 && this.status === "loading") this.status = "failed";
    return started;
  }

  /** Current lifecycle state (used by sections that follow the clip as a clock). */
  getStatus(): ClipStatus {
    return this.status;
  }

  /**
   * Ramp the playing source to silence over `ms`, and leave it running.
   *
   * This is the first half of a seek, and it deliberately differs from
   * fadeOut(): the source is not scheduled to stop and the player does not
   * finish, so the clock stays valid on the old position for the whole fade
   * while the old picture is still on screen. Resolves when the ramp has
   * had its time; resolving a little late (a throttled hidden tab) is safe,
   * because the gain is already at zero on the audio clock.
   *
   * With nothing playing — still decoding, ended, or failed — there is
   * nothing to fade and this resolves immediately.
   */
  fadeToSilence(ms: number): Promise<void> {
    const ctx = this.ctx;
    const gain = this.gain;
    if (!ctx || !gain || !this.playing || !(ms > 0)) return Promise.resolve();

    const now = ctx.currentTime;
    const current = this.gainAt(now);
    const fadeEndClock = now + ms / 1000;
    const envelope = gain.gain;
    try {
      // Hold the exact current level, discard old automation, ramp to zero.
      if (typeof envelope.cancelAndHoldAtTime === "function") {
        envelope.cancelAndHoldAtTime(now);
      } else {
        envelope.cancelScheduledValues(now);
      }
    } catch {
      envelope.cancelScheduledValues(now);
    }
    envelope.setValueAtTime(current, now);
    envelope.linearRampToValueAtTime(0, fadeEndClock);

    // Recorded so gainAt() — and the de-click in stop() — agree with what
    // the envelope is actually doing.
    this.manualFadeStartClock = now;
    this.manualFadeEndClock = fadeEndClock;
    this.manualFadeFromLevel = current;

    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  /**
   * Seek the current clip to `sec` on the source timeline, fading the new
   * source in over `fadeInMs`.
   *
   * Honest about the medium: an AudioBufferSourceNode cannot change
   * position, so a WebAudio seek replaces the source node at an offset into
   * the same decoded buffer. The clip, the bus, the level, and the end of
   * the segment all carry over from the original play(); only the position
   * changes. Callers who want a clean cut call fadeToSilence() first — the
   * shell does, then swaps the picture between the two fades.
   *
   * Returns false without touching anything when there is no clip to seek,
   * or when the clip already failed to load (retrying a missing file on
   * every skip would just stall each transition on a fetch). While the
   * first decode is still loading, the newest seek simply supersedes it:
   * the token check in startSource() sees to that.
   */
  seekTo(sec: number, fadeInMs = 150): Promise<boolean> {
    const current = this.current;
    if (!current || this.status === "failed" || !Number.isFinite(sec)) {
      return Promise.resolve(false);
    }
    return this.play({
      ...current,
      startSec: Math.max(0, sec),
      fadeInMs,
      // A seek must never inherit a fade over the end of the recording.
      fadeOutMs: 0,
    });
  }

  /**
   * Position on the source clip's timeline that is AUDIBLE right now: uses the
   * context's output timestamp (compensating output latency) when available,
   * falling back to getCurrentTime(). Best clock for visual sync.
   */
  getAudibleTime(): number {
    if (!this.playing || !this.ctx) return this.lastPosition;
    const ctx = this.ctx;
    let now = ctx.currentTime;
    if (typeof ctx.getOutputTimestamp === "function") {
      const ts = ctx.getOutputTimestamp();
      if (ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0) {
        const estimate = ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
        if (Math.abs(estimate - now) < 0.5) now = estimate;
      }
    }
    return clamp(this.startSec + (now - this.clockStart), this.startSec, this.endSec);
  }

  private async startSource(options: ClipPlayOptions): Promise<boolean> {
    const g = sfx.graph;
    if (!g) return false;
    const ctx = g.ctx;
    const requestToken = ++this.token;

    let buffer: AudioBuffer;
    try {
      buffer = await this.getBuffer(ctx, options.src);
    } catch {
      return false;
    }
    if (requestToken !== this.token) return false;

    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (requestToken !== this.token) return false;

    const duration = buffer.duration;
    const requestedStart = options.startSec ?? 0;
    const rawStart = Number.isFinite(requestedStart) ? clamp(requestedStart, 0, duration) : 0;
    const startSec = Math.min(rawStart, Math.max(0, duration - 0.02));
    const requestedEnd = options.endSec ?? duration;
    const rawEnd = Number.isFinite(requestedEnd) && requestedEnd > 0 ? requestedEnd : duration;
    const endSec = clamp(rawEnd, startSec + 0.02, duration);
    const segment = endSec - startSec;
    if (!(segment >= 0.03)) return false;

    const fadeIn = clamp((options.fadeInMs ?? 0) / 1000, 0, segment);
    // The end fade is carved out after the fade-in, never on top of it.
    const fadeOut = clamp((options.fadeOutMs ?? 0) / 1000, 0, segment - fadeIn);
    const volume = clamp(options.volume ?? 1, 0, 2);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(options.destination ?? g.out);

    const t0 = ctx.currentTime + 0.02;
    const envelope = gain.gain;
    envelope.setValueAtTime(0, t0);
    if (fadeIn > 0) {
      envelope.linearRampToValueAtTime(volume, t0 + fadeIn);
    } else {
      envelope.setValueAtTime(volume, t0);
    }
    if (fadeOut > 0) {
      const fadeStart = t0 + segment - fadeOut;
      envelope.setValueAtTime(volume, fadeStart);
      envelope.linearRampToValueAtTime(0, fadeStart + fadeOut);
    }

    source.onended = () => {
      if (requestToken === this.token) this.finishNaturally();
    };

    this.ctx = ctx;
    this.source = source;
    this.gain = gain;
    this.playing = true;
    this.clockStart = t0;
    this.manualFadeStartClock = 0;
    this.manualFadeEndClock = 0;
    this.manualFadeFromLevel = 0;
    this.startSec = startSec;
    this.endSec = endSec;
    this.fadeInSec = fadeIn;
    this.fadeOutSec = fadeOut;
    this.level = volume;
    this.sourceDuration = duration;
    this.lastPosition = startSec;

    // The third argument to start() makes the source stop at segment end.
    this.status = "playing";
    source.start(t0, startSec, segment);
    this.scheduleTick();
    return true;
  }

  /**
   * Current position on the source clip's timeline (so it already includes
   * startSec) — the value to use for lyrics or subtitles. Returns the last
   * position after a natural end, and 0 after stop().
   */
  getCurrentTime(): number {
    if (!this.playing || !this.ctx) return this.lastPosition;
    const elapsed = this.ctx.currentTime - this.clockStart;
    return clamp(this.startSec + elapsed, this.startSec, this.endSec);
  }

  /** Subscribe to position updates (one callback per animation frame while a clip runs). */
  onTimeUpdate(callback: ClipTimeCallback): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  /** Fade the currently playing clip to silence over `ms`, then let its source end. */
  fadeOut(ms = 0): void {
    const ctx = this.ctx;
    const gain = this.gain;
    const source = this.source;
    if (!ctx || !gain || !source || !this.playing) return;

    const now = ctx.currentTime;
    const current = this.gainAt(now);
    if (current <= 0.0002) {
      this.finishNaturally();
      return;
    }

    const segmentEndClock = this.clockStart + (this.endSec - this.startSec);
    const fadeEndClock = Math.min(
      segmentEndClock,
      Math.max(now + 0.01, now + Math.max(0, ms) / 1000),
    );

    const envelope = gain.gain;
    try {
      // Hold the exact current level, discard old automation, ramp to zero.
      if (typeof envelope.cancelAndHoldAtTime === "function") {
        envelope.cancelAndHoldAtTime(now);
      } else {
        envelope.cancelScheduledValues(now);
      }
    } catch {
      envelope.cancelScheduledValues(now);
    }
    envelope.setValueAtTime(current, now);
    envelope.linearRampToValueAtTime(0, fadeEndClock);

    this.manualFadeStartClock = now;
    this.manualFadeEndClock = fadeEndClock;
    this.manualFadeFromLevel = current;

    try {
      source.stop(fadeEndClock + 0.02);
    } catch {
      /* already stopped */
    }
  }

  /** Hard stop with a tiny de-click ramp (20 ms). Position resets to 0. */
  stop(): void {
    const ctx = this.ctx;
    const source = this.source;
    const gain = this.gain;
    const now = ctx?.currentTime ?? 0;
    const current = ctx && gain ? this.gainAt(now) : 0;

    this.token += 1;
    this.status = "idle";
    this.playing = false;
    this.current = null; // play() re-arms this right after its own stop()
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;

    this.ctx = null;
    this.source = null;
    this.gain = null;

    if (ctx) {
      if (gain) {
        try {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(current, now);
          gain.gain.linearRampToValueAtTime(0, now + 0.02);
        } catch {
          /* the graph may already be gone */
        }
      }
      if (source) {
        source.onended = () => {
          try {
            source.disconnect();
            gain?.disconnect();
          } catch {
            /* ignore */
          }
        };
        try {
          source.stop(now + 0.03);
        } catch {
          /* already stopped */
        }
      } else {
        gain?.disconnect();
      }
    }

    this.lastPosition = 0;
    this.clockStart = 0;
    this.startSec = 0;
    this.endSec = 0;
    this.fadeInSec = 0;
    this.fadeOutSec = 0;
    this.manualFadeStartClock = 0;
    this.manualFadeEndClock = 0;
    this.manualFadeFromLevel = 0;
  }

  private gainAt(time: number): number {
    if (!this.playing) return 0;
    if (this.manualFadeEndClock > 0 && time >= this.manualFadeStartClock) {
      if (time >= this.manualFadeEndClock) return 0;
      return (
        this.manualFadeFromLevel *
        ((this.manualFadeEndClock - time) / (this.manualFadeEndClock - this.manualFadeStartClock))
      );
    }
    const elapsed = time - this.clockStart;
    const segment = this.endSec - this.startSec;
    if (elapsed <= 0 || elapsed >= segment) return 0;
    let g = this.level;
    if (this.fadeInSec > 0 && elapsed < this.fadeInSec) g *= elapsed / this.fadeInSec;
    if (this.fadeOutSec > 0) {
      const fadeStart = segment - this.fadeOutSec;
      if (elapsed > fadeStart) g *= Math.max(0, (segment - elapsed) / this.fadeOutSec);
    }
    return g;
  }

  private scheduleTick = (): void => {
    if (!this.playing) {
      this.raf = 0;
      return;
    }
    const position = this.getCurrentTime();
    this.lastPosition = position;
    if (this.listeners.size) {
      const info: ClipTimeInfo = {
        duration: this.sourceDuration,
        startSec: this.startSec,
        endSec: this.endSec,
        playing: true,
      };
      this.listeners.forEach((listener) => {
        try {
          listener(position, info);
        } catch {
          /* a bad listener must not stop the clock */
        }
      });
    }
    this.raf = requestAnimationFrame(this.scheduleTick);
  };

  private finishNaturally(): void {
    if (!this.playing) return;
    const ctx = this.ctx;
    const finalPosition = ctx
      ? clamp(this.startSec + (ctx.currentTime - this.clockStart), this.startSec, this.endSec)
      : this.lastPosition;
    this.playing = false;
    this.status = "ended";
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;

    const info: ClipTimeInfo = {
      duration: this.sourceDuration,
      startSec: this.startSec,
      endSec: this.endSec,
      playing: false,
    };
    this.lastPosition = finalPosition;
    this.listeners.forEach((listener) => {
      try {
        listener(finalPosition, info);
      } catch {
        /* ignore */
      }
    });

    const source = this.source;
    const gain = this.gain;
    this.source = null;
    this.gain = null;
    this.ctx = null;
    if (source) {
      source.onended = null;
      try {
        source.disconnect();
        gain?.disconnect();
      } catch {
        /* ignore */
      }
    }
  }
}

/** Shared player so later sections can subscribe to the same clip clock. */
export const clipPlayer = new ClipPlayer();

export default clipPlayer;
