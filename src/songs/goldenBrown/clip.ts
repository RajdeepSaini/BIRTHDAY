/**
 * The Golden Brown clip — ONE source of truth, shared by:
 *   - the Turntable (src/config.ts → WISH.turntable.audio.clip), which starts it
 *     on the needle drop, and
 *   - the Golden Brown scene, which follows it as its master clock.
 *
 * This file has no imports so both configs can use it without an import cycle.
 *
 * ALL scene timestamps in ./config.ts are relative to `startSec` (the start of
 * the trimmed clip). Leave startSec at 0 to use the file from its first sample.
 */
export const GOLDEN_BROWN_CLIP = {
  src: "/audio/golden-brown.mp3",
  /** Trim start inside the source file (seconds). */
  startSec: 0,
  /**
   * Safety end inside the source file (seconds, clamped to the file length).
   * The scene itself fades the clip out at LINE_4.end, so this only matters if
   * the scene never reaches its ending.
   */
  endSec: 210,
  /** Fade-in when the needle drops. */
  fadeInMs: 600,
  /** Fade-out the scene applies at LINE_4.end (it also sets the white bloom length). */
  fadeOutMs: 2400,
  volume: 0.62,
};

export type GoldenBrownClip = typeof GOLDEN_BROWN_CLIP;
