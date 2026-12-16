import type { Clock } from "../songShell/types";

/**
 * Accepts the shell's exact `Clock` (`now()` + `subscribe()`), and also
 * supports callers passing an object with a `currentTime` getter/property.
 */
export type MessageClock =
  | Clock
  | {
      readonly currentTime: number;
      now?: () => number;
      subscribe?: (listener: (t: number) => void) => () => void;
    };

export interface MessageSequenceProps {
  /** Song timestamp (seconds) where the message window begins (default 62.0). */
  startTime: number;
  /** Song timestamp (seconds) where the recording ends (default 206.78). */
  endTime: number;
  /** Shared audio-driven clock from the player shell. */
  clock: MessageClock;
  /** Invoked once when the song has ended and the user taps on the final beat. */
  onComplete: () => void;
  /** Optional mute override for the very quiet rewind tape whisper. */
  muted?: boolean;
}

export type BeatId =
  | "this-song"
  | "divine"
  | "our-song"
  | "month-one"
  | "rewind"
  | "metro"
  | "drafts"
  | "overflow"
  | "final";

export interface BeatConfig {
  /** 1-based index for readability in logs and config. */
  number: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  id: BeatId;
  /** Exact line text (casing, spelling and punctuation preserved verbatim). */
  text: string;
  /** Default start time in song seconds when running uninterrupted from 62.0s. */
  defaultStart: number;
  /** Extra pacing weight added to `0.9 + 0.3 * wordCount` during redistribution. */
  sceneWeight: number;
}

export interface ScheduledBeat {
  index: number;
  config: BeatConfig;
  wordCount: number;
  /** Reading hold floor: `0.9 + 0.3 * wordCount` (seconds). */
  holdFloor: number;
  /** Minimum total duration (includes rewind tail for beat 5). */
  minDuration: number;
  /** Distribution weight: `0.9 + 0.3 * wordCount + sceneWeight`. */
  weight: number;
  /** Scheduled start time (song seconds, or post-end overtime if extended). */
  start: number;
  /** Scheduled end time (for beat 9, `Math.max(endTime, start + holdFloor)`). */
  end: number;
  /** Whether this beat was entered via `skipBeat()`. */
  enteredBySkip: boolean;
}

export interface BeatFrame {
  /** Effective song time (equals clock time while `t < endTime`, adds overtime after). */
  t: number;
  /** Raw clamped/unclamped clock reading. */
  rawClockTime: number;
  /** Seconds elapsed since this beat started. */
  elapsed: number;
  /** Scheduled duration of this beat (`end - start`). */
  duration: number;
  /** Seconds left until `end` (0 or negative when holding past `end` on beat 9). */
  remaining: number;
  /** Normalized progress within `[start, end]`, clamped to `[0, 1]`. */
  progress: number;
  /** Shared fade/envelope multiplier (1 while active, <1 during exit overlap). */
  layerOpacity: number;
  /** True when this beat instance is fading out behind the incoming beat. */
  isExiting: boolean;
  /** True when this beat was entered by skipping rather than natural playback. */
  enteredBySkip: boolean;
  /** True once the song clock has reached `endTime`. */
  songEnded: boolean;
  /** Seconds elapsed since the song clock first reached `endTime`. */
  postEndSec: number;
  /** True when `prefers-reduced-motion: reduce` is active (or forced via debug). */
  reduced: boolean;
  /** Viewport dimensions of the message stage in CSS pixels. */
  width: number;
  height: number;
  /** Optional debug override for the Beat 6 smile morph progress (`0..1`). */
  smileOverride: number | null;
  /** Optional debug override for the Beat 5 rewind progress (`0..1`). */
  rewindOverride: number | null;
  /** True if the previous beat naturally flowed into this one (e.g. 5->6, 7->8). */
  seamlessFromPrev: boolean;
  /** True when the clock is frozen via debug hook (suppresses one-shot audio). */
  isDebugFrozen: boolean;
}

export interface BeatHandle {
  update(frame: BeatFrame): void;
  /** Optional telemetry exposed to `window.__messageDebug.getState()`. */
  getMetrics?(): Record<string, number | string | boolean>;
}

export interface BeatComponentProps {
  beat: BeatConfig;
  reduced: boolean;
  onReady?: () => void;
}

export interface MessageDebugState {
  activeIndex: number;
  activeBeatNumber: number;
  activeBeatId: BeatId;
  rawClockTime: number;
  effectiveTime: number;
  frozenTime: number | null;
  startTime: number;
  endTime: number;
  lastBeatStart: number;
  songEnded: boolean;
  postEndSec: number;
  completed: boolean;
  skipCount: number;
  watchdogRemounts: number;
  reducedMotion: boolean;
  tapeMuted: boolean;
  fontsReady: boolean;
  morphStats: {
    smilePoints: number;
    smileContours: number;
    rewindDesktopPoints: number;
    rewindMobilePoints: number;
  };
  beatMetrics: Record<string, number | string | boolean>;
  schedule: Array<{
    number: number;
    id: BeatId;
    start: number;
    end: number;
    duration: number;
    holdFloor: number;
    minDuration: number;
    weight: number;
    wordCount: number;
  }>;
}

export interface MessageDebugApi {
  /** Freeze/set the component's virtual clock time (null returns to live clock). Never seeks audio. */
  setTime(sec: number | null, opts?: { postEndSec?: number }): void;
  /** Advance virtual clock monotonically by `deltaSec` (for fast natural-run tests). */
  stepTime(deltaSec: number): void;
  /** Reset schedule to fresh initial state (optionally starting/freezing at `atSec`). */
  reset(atSec?: number, opts?: { startTime?: number; endTime?: number; freeze?: boolean }): void;
  /** Call the exact same `skipBeat()` path as tap/click/Space/shell skip. */
  skipBeat(): void;
  /** Pin Beat 6's smile morph progress (0..1, or null for clock-driven). */
  setSmileProgress(p: number | null): void;
  /** Pin Beat 5's rewind progress (0..1, or null for clock-driven). */
  setRewindProgress(p: number | null): void;
  /** Override `prefers-reduced-motion` (null restores OS media query). */
  setReducedMotion(reduced: boolean | null): void;
  /** Mute/unmute the optional rewind tape sound. */
  setTapeMuted(muted: boolean): void;
  /** Remove the active beat DOM node to verify the never-black watchdog remounts it. */
  corruptActiveBeat(): void;
  /** Trigger one synchronous frame tick and return current state. */
  getState(): MessageDebugState;
}

declare global {
  interface Window {
    __messageDebug?: MessageDebugApi;
  }
}
