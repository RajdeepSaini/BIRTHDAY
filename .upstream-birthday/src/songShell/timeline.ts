/**
 * ============================================================================
 *  SONG TIMELINE — the single source of truth for the audio-driven shell.
 *
 *  Times are seconds from the start of the Golden Brown clip
 *  (public/audio/golden-brown.mp3, GOLDEN_BROWN_CLIP.startSec included).
 *  The supplied file is 206.784 s of MP3 frames; browsers trim encoder
 *  delay/padding differently, so the clock also treats a natural `ended`
 *  as songEnd rather than trusting the decoder to land exactly here.
 *
 *  What is on screen is a pure function of these numbers and the audio
 *  position. Nothing in the shell counts time on its own: the loop reads
 *  the clock, derives the phase with currentPhase(t), and makes the mounted
 *  scene match. A seek therefore can't desync the picture, because the
 *  picture was never keeping its own score.
 *
 *  How the boundaries sit against the existing Golden Brown cues
 *  (src/songs/goldenBrown/config.ts, not edited by this shell):
 *    - verse1 20.5 lands just before LINE_1 (21.0), so a skip still gets
 *      the cut to the girl rather than arriving mid-word.
 *    - verse2 39.5 falls inside the meadow-to-sea wash (matchStart 39.32,
 *      matchEnd 41.1) and just before LINE_5 (39.8). That is exactly why
 *      natural playback must not remount the scene here — see mount.ts.
 *    - outroStart 55.0 is a breath after LINE_8 ends (54.77), while the
 *      existing hold (the couple, hands joined) is still on screen.
 *    - messageStart 62.0 gives the outro seven seconds to pull up and
 *      reach full black.
 * ============================================================================
 */

export const TIMELINE = {
  introStart: 0,
  verse1: 20.5,
  verse2: 39.5,
  outroStart: 55.0,
  messageStart: 62.0,
  songEnd: 206.78,
} as const;

/** Audio fade used on both sides of every skip/seek, in milliseconds. */
export const SKIP_FADE_MS = 150;

export type Phase = "intro" | "verse1" | "verse2" | "outro" | "message" | "done";

/** Phase order. The shell only ever walks this list forwards in normal play. */
export const PHASES: readonly Phase[] = ["intro", "verse1", "verse2", "outro", "message", "done"];

const PHASE_START: Record<Phase, number> = {
  intro: TIMELINE.introStart,
  verse1: TIMELINE.verse1,
  verse2: TIMELINE.verse2,
  outro: TIMELINE.outroStart,
  message: TIMELINE.messageStart,
  done: TIMELINE.songEnd,
};

/** Clamp any incoming time to the song. Non-finite input reads as the start. */
export function clampToSong(t: number): number {
  if (!Number.isFinite(t)) return TIMELINE.introStart;
  return Math.min(TIMELINE.songEnd, Math.max(TIMELINE.introStart, t));
}

/**
 * The phase at audio time `t`. Pure: same time in, same phase out, with no
 * memory of where playback has been. Boundaries belong to the phase they
 * open (t = 20.5 is verse1, t = 62.0 is message, t = 206.78 is done).
 */
export function currentPhase(t: number): Phase {
  const time = clampToSong(t);
  if (time >= TIMELINE.songEnd) return "done";
  if (time >= TIMELINE.messageStart) return "message";
  if (time >= TIMELINE.outroStart) return "outro";
  if (time >= TIMELINE.verse2) return "verse2";
  if (time >= TIMELINE.verse1) return "verse1";
  return "intro";
}

/** Start time of a phase, from the one config above. */
export function phaseStart(phase: Phase): number {
  return PHASE_START[phase];
}

/**
 * Where one Skip press seeks to, or null when Skip must not touch the audio.
 * Every seek target is the next phase's start, so a press can only ever
 * move forwards; message and done return null because the message owns
 * skipping from there (messageController.skipBeat) and the song simply
 * keeps playing underneath.
 */
export function skipTargetFor(phase: Phase): number | null {
  switch (phase) {
    case "intro":
      return TIMELINE.verse1;
    case "verse1":
      return TIMELINE.verse2;
    case "verse2":
      return TIMELINE.outroStart;
    case "outro":
      return TIMELINE.messageStart;
    case "message":
    case "done":
      return null;
  }
}
