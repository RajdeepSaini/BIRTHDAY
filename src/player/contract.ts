/**
 * ============================================================================
 *  SONG MODULE CONTRACT — the one seam every record plugs into.
 *
 *  A song is DATA + one imperative scene. The player shell owns the chrome
 *  (shelf, transition, top bar, wipes, persistence); a module owns its words,
 *  its colours and its Feel scene. Adding a real song means adding one file
 *  under src/player/songs/ and one line in src/player/songs/index.ts.
 *
 *  Rules the shell enforces / relies on:
 *  - Every timestamp is seconds. `lyrics[].t` is relative to `clip.start`.
 *  - Feel timing must be read from `ctx.audioClock()` (AudioContext time),
 *    never from setTimeout / setInterval / Date.now().
 *  - `feel.mount()` must return `{ unmount() }` that removes every listener,
 *    canvas, rAF and audio node it created. No state may leak between songs.
 *  - The module calls `ctx.complete()` exactly once when Feel is done.
 *
 *  See README-songs.md at the repo root for the full guide.
 * ============================================================================
 */

/** The record's colour world. Glows are drawn ONLY from these three values. */
export interface SongPalette {
  /** Page background while this record is centred / playing. */
  bg: string;
  /** Saturated ambient colour: shelf glow, stage wash, wipes, Read floor. */
  glow: string;
  /** Small highlights: lyric emphasis, dots of light, fine lines. */
  accent: string;
}

export interface SongClip {
  /** Public URL of the audio file ("" = silent placeholder, clock still runs). */
  src: string;
  /** Segment start inside the source file, seconds. */
  start: number;
  /** Segment end inside the source file, seconds. The shell fades out here. */
  end: number;
}

export interface SongMeta {
  id: string;
  title: string;
  artist: string;
  /** One italic serif line under the artist on the shelf. */
  teaser: string;
  palette: SongPalette;
  /** Sleeve art URL. A flat colour + inset border + title is a valid fallback. */
  sleeveArt: string;
  /** Optional standalone HTML lyric/visual edit URL played during the Listen stage. */
  editUrl?: string;
  /** Optional built-in full-screen scene mounted during the Listen stage. */
  customScene?: "golden-brown";
  clip: SongClip;
}

export interface LyricLine {
  /** Seconds within the clip (0 = clip.start). */
  t: number;
  text: string;
  /** Typographic weight of the line. Default "m". */
  size?: "s" | "m" | "l";
}

/** Everything a Feel scene is allowed to know about the shell. */
export interface FeelContext {
  /**
   * Seconds since the Feel stage mounted, on the AudioContext clock
   * (performance.now() only when audio is unavailable). Monotonic.
   */
  audioClock: () => number;
  palette: SongPalette;
  /** Call once when the scene is finished; the shell wipes to Read. */
  complete: () => void;
  /** Optional: ask the shell to advance immediately (same as complete). */
  skip: () => void;
  reducedMotion: boolean;
}

export interface FeelHandle {
  /** Must clean up timelines, listeners, canvases and audio nodes. */
  unmount(): void;
}

export interface FeelStage {
  mount(container: HTMLElement, ctx: FeelContext): FeelHandle;
}

export interface ReadBeat {
  /** Italic serif copy. Wrap `*word*` for accent, `^word^` for heavy punch, `~word~` for quiet aside. */
  text: string;
  /** Override the auto-advance hold (default 0.9s + 0.3s per word). */
  hold?: number;
  /** Optional bespoke kinetic typography + visual scene id rendered in Read stage. */
  scene?: string;
}

export interface SongModule {
  meta: SongMeta;
  lyrics: LyricLine[];
  feel: FeelStage;
  read: { beats: ReadBeat[] };
}