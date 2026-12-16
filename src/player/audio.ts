import { CONFIG } from "../config";
import { sfx } from "../audio/sfx";
import { PLAYER } from "./config";

/**
 * PLAYER AUDIO — one mute switch for the whole site, and the audio clock.
 *
 * Everything on this site already routes through sfx.graph.out (intro sfx,
 * the wish bed, the turntable bus, the clip player). Muting that single gain
 * therefore mutes EVERYTHING in one action, which is exactly the contract
 * the top-bar speaker icon promises.
 */

let muted = false;
try {
  muted = window.localStorage.getItem(PLAYER.muteKey) === "1";
} catch {
  /* private mode */
}

const listeners = new Set<() => void>();

/** Ramp the shared master to the stored preference. Safe before unlock. */
export function applyStoredMute(): void {
  const g = sfx.graph;
  if (!g) return;
  g.out.gain.setTargetAtTime(muted ? 0 : CONFIG.sound.volume, g.ctx.currentTime, 0.03);
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean): void {
  if (muted === next) return;
  muted = next;
  try {
    window.localStorage.setItem(PLAYER.muteKey, next ? "1" : "0");
  } catch {
    /* ignore */
  }
  applyStoredMute();
  listeners.forEach((l) => l());
}

export function toggleMuted(): void {
  setMuted(!muted);
}

export function subscribeMute(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * The player's monotonic clock, in seconds. AudioContext.currentTime when the
 * graph exists (the same clock the clip plays on), performance.now() only as
 * a silent fallback. Never Date.now(), never setInterval.
 */
export function audioNow(): number {
  const g = sfx.graph;
  return g ? g.ctx.currentTime : performance.now() / 1000;
}