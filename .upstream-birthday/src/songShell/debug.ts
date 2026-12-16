import { clampToSong } from "./timeline";

/**
 * ?debug=1 — testing access to the shell, and nothing else.
 *
 * window.__debug = { seekTo(sec), skipVerse(), getState() }
 *
 * seekTo is the one call in the whole site allowed to move the audio
 * backwards, which is why it lives behind a query flag rather than on the
 * shell's public handle. Skip presses still only ever go forwards.
 *
 * This is separate from the existing ?dev scrubber in
 * songs/goldenBrown/devtools.ts, on purpose. That scrubber is an artistic
 * tool that seeks the scene directly, and it keeps working exactly as it
 * did. ?debug=1&t=39.5 opens the shell itself at that time, so the timeline
 * and the skip system can be driven without sitting through the opening,
 * the countdown and the turntable first. Add &hud=0 for a clean frame.
 */

export interface SongDebugState {
  phase: string;
  audioTime: number;
  mountedSceneId: string | null;
  /** Extras, because "it's broken" is rarely the whole question. */
  audioStatus: string;
  clockSource: string;
  transitioning: boolean;
  pendingSkips: number;
  messageBeatsSkipped: number;
  exitingSceneId: string | null;
}

export interface SongDebug {
  /** Seek anywhere in the song, backwards included. Testing only. */
  seekTo(sec: number): Promise<void>;
  /** Exactly what the Skip button does, message beats included. */
  skipVerse(): Promise<void>;
  getState(): SongDebugState;
}

declare global {
  interface Window {
    __debug?: SongDebug;
  }
}

function params(): URLSearchParams | null {
  try {
    return new URLSearchParams(window.location.search);
  } catch {
    return null;
  }
}

export function isSongDebug(): boolean {
  return params()?.get("debug") === "1";
}

export function debugHudEnabled(): boolean {
  return isSongDebug() && params()?.get("hud") !== "0";
}

/** ?debug=1&t=… opens the shell directly at that song time, after the tap. */
export function debugStartTime(): number | null {
  if (!isSongDebug()) return null;
  const raw = params()?.get("t");
  if (raw == null) return null;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? clampToSong(n) : null;
}
