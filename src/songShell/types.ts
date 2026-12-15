import type { Phase } from "./timeline";

/**
 * The contract between the shell and everything it mounts.
 *
 * A scene receives a container it owns outright and the clock. It renders
 * from clock time — through subscribe(), or by reading the same audio
 * player the clock reads, as the existing Golden Brown scene already does —
 * and it must give everything back in unmount(): timelines, listeners,
 * canvases, WebGL contexts, audio nodes. The shell never reaches inside.
 */

/** Audio time, in clip-relative seconds, plus a per-frame subscription. */
export interface Clock {
  /** Current song time. Sampling is cheap and safe to call any number of times. */
  now(): number;
  /**
   * Called once per shell animation frame with the sampled time, after the
   * shell has made the mounted scene match that time. Returns the
   * unsubscribe function; scenes call it in unmount().
   */
  subscribe(listener: (t: number) => void): () => void;
}

/**
 * How a scene came to be mounted. Natural entries may soften their first
 * moment (the outro crossfades from the live hold); a skip or seek is a
 * cold start and should simply be there, correct for its start time.
 */
export type SceneEntry = "initial" | "natural" | "skip" | "seek" | "watchdog";

export interface SceneMountOptions {
  /** Song time the scene is being mounted at. */
  at: number;
  entry: SceneEntry;
  /** Message only: called once when the clock reaches the end of the song. */
  onComplete?: () => void;
}

export interface SceneInstance {
  id: string;
  /** Total teardown. After this, the module can be mounted again as if new. */
  unmount(): void;
}

export interface SceneModule {
  /** Stable id, reported by __debug.getState(). */
  id: string;
  /**
   * Scenes sharing a continuity key are the same underlying surface.
   * Natural playback crossing between them keeps the mounted instance —
   * the existing Golden Brown scene is one continuous piece from the
   * needle drop to the sea hold, and restarting it mid-wash at 39.5 would
   * throw away the WebGL sea it prepared at t=4. A skip or seek never
   * adopts: those always unmount and cold-mount, whatever the key says.
   */
  continuityKey: string;
  /**
   * Keep the previous scene mounted underneath until this song time, for
   * a clock-driven crossfade. Only honoured on a natural entry; the shell
   * unmounts the old scene when the clock passes the time, or immediately
   * if any skip, seek, or teardown intervenes. No timer is involved.
   */
  retainPreviousUntil?: number;
  /**
   * What shows behind/while the scene mounts, as a CSS background. This is
   * half of the never-black-screen invariant: the other half is that a
   * scene is always mounted. The outro fade and the message are the only
   * intentional black, so they are the only modules allowed to say so.
   */
  curtain(at: number): string;
  mount(container: HTMLElement, clock: Clock, options: SceneMountOptions): SceneInstance;
}

/** Which module owns which phase is decided in mount.ts, next to the loop. */
export type SceneRegistry = Record<Phase, SceneModule>;
