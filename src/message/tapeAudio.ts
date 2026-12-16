import { sfx } from "../audio/sfx";
import { MESSAGE_CONFIG } from "./config";

/**
 * Optional, whisper-quiet, mutable tape-rewind sound for the end of Beat 5.
 *
 * Uses the project's already-unlocked `sfx.graph` strictly read-only — never
 * creates a new AudioContext, never touches `clipPlayer`, and never pauses,
 * fades, or seeks the song.
 */

let userMuted: boolean = MESSAGE_CONFIG.rewind.tapeAudio.muted;

export function setTapeMuted(muted: boolean): void {
  userMuted = Boolean(muted);
}

export function isTapeMuted(): boolean {
  return userMuted || !MESSAGE_CONFIG.rewind.tapeAudio.enabled;
}

export interface TapeSoundHandle {
  stop(): void;
}

export function playQuietTapeRewind(
  durationSec: number,
  propMuted = false,
): TapeSoundHandle | null {
  const cfg = MESSAGE_CONFIG.rewind.tapeAudio;
  if (!cfg.enabled || userMuted || propMuted || cfg.volume <= 0) return null;

  const graph = sfx.graph;
  if (!graph || graph.ctx.state !== "running") return null;

  const { ctx, out } = graph;
  const dur = Math.max(0.25, Math.min(2.4, durationSec));
  const now = ctx.currentTime;
  const peak = Math.min(0.06, cfg.volume);

  try {
    // Soft, short, deterministic-ish filtered noise buffer (warm tape hiss).
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.6));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 0x51f15e;
    let last = 0;
    for (let i = 0; i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 4294967296) * 2 - 1;
      // Gentle 1-pole smoothing for warm cassette texture, not harsh static.
      last = last * 0.72 + white * 0.28;
      data[i] = last * 2.2;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.9;
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + dur * 0.55);
    filter.frequency.exponentialRampToValueAtTime(640, now + dur);

    // Subtle flutter envelope matching the 3 rewind stutter pulses.
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak * 0.55, now + dur * 0.22);
    gain.gain.linearRampToValueAtTime(peak, now + dur * 0.45);
    gain.gain.linearRampToValueAtTime(peak * 0.5, now + dur * 0.54);
    gain.gain.linearRampToValueAtTime(peak * 0.95, now + dur * 0.63);
    gain.gain.linearRampToValueAtTime(peak * 0.48, now + dur * 0.71);
    gain.gain.linearRampToValueAtTime(peak * 0.85, now + dur * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    let stopped = false;
    const cleanup = () => {
      if (stopped) return;
      stopped = true;
      try {
        src.stop();
      } catch {
        // already stopped
      }
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // already disconnected
      }
    };

    src.onended = cleanup;
    src.start(now);
    src.stop(now + dur + 0.04);

    return {
      stop() {
        if (stopped) return;
        try {
          const t = ctx.currentTime;
          gain.gain.cancelScheduledValues(t);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
          src.stop(t + 0.05);
        } catch {
          cleanup();
        }
      },
    };
  } catch {
    return null;
  }
}
