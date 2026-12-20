import { CONFIG } from "../config";
import { GOLDEN_BROWN } from "../songs/goldenBrown/config";
import type { BeatConfig } from "./types";

/**
 * ============================================================================
 *  MESSAGE SEQUENCE CONFIG — every line, placeholder, draft, colour and timing.
 *
 *  All times are in SECONDS relative to the song clock (Golden Brown starts at
 *  0, the message opens at 62.0, the recording ends at 206.78).
 *  Every line in `beats` preserves the author's exact casing, punctuation and
 *  spelling. Edit text or timings here without touching component code.
 * ============================================================================
 */

export interface DraftSpec {
  /** Text the cursor types into the composer box before deleting it. */
  text: string;
  /** Seconds to hesitate/read the completed draft before backspacing. */
  pauseAfterSec: number;
  /** Seconds of empty-box pause after deleting this draft. */
  pauseEmptySec: number;
}

export const MESSAGE_CONFIG = {
  /** Default window in the song (matches `src/songShell/timeline.ts`). */
  defaultStartTime: 62.0,
  defaultEndTime: 206.78,

  /** Dynamic scheduling constants. */
  scheduling: {
    /** Hold floor formula: `floorBaseSec + floorPerWordSec * wordCount`. */
    floorBaseSec: 0.9,
    floorPerWordSec: 0.3,
    /**
     * Tail reserved for beat 9 when a caller passes a non-default `endTime`.
     * At default (206.78 - 184.0 = 22.78s), beat 9 opens at 184.0s.
     */
    lastBeatTailSec: 206.78 - 184.0,
    /**
     * Minimum seconds after the song ends before a tap on beat 9 triggers
     * `onComplete()`. Set to 0 to accept any tap once the audio ends (still
     * guarded by `beat9TapGuardSec` so a skip into beat 9 cannot also dismiss it).
     */
    postEndTapDelaySec: 0,
    /** Guard (seconds) after entering beat 9 before a tap can complete it. */
    beat9TapGuardSec: 0.35,
    /** Cross-dissolve overlap between adjacent beats on natural advance. */
    crossfadeSec: 0.85,
    /** Quicker cross-dissolve when advancing via `skipBeat()`. */
    skipCrossfadeSec: 0.32,
  },

  /**
   * Palette — dark ground, warm gold, soft white/cream, plus ONE accent colour
   * already used in the project (the rose/wine family from `CONFIG.colors`).
   */
  palette: {
    black: "#000000",
    ink: "#080506",
    inkWarm: CONFIG.colors.ink, // #0B0708
    softWhite: "#FFF8EC",
    cream: CONFIG.colors.cream, // #F3E6D1
    gold: CONFIG.colors.gold, // #C9A24E
    goldLight: GOLDEN_BROWN.palette.light, // #FFD98A
    goldSea: GOLDEN_BROWN.act2.colors.waterGold, // #DFAA64
    goldDeep: GOLDEN_BROWN.palette.honeyDeep, // #9A6026
    // The single project accent: rose / wine (never neon).
    accent: CONFIG.colors.liquid, // #A8344F
    accentSoft: CONFIG.colors.liquidEdge, // #D9768E
    accentDeep: CONFIG.colors.wine, // #4A1020
  },

  /**
   * The nine beats. `sceneWeight` is tuned so that starting at 62.0s with
   * `lastBeatStart = 184.0s`, the dynamic weight formula
   * `(0.9 + 0.3 * wordCount + sceneWeight)` yields the exact default starts:
   * 62, 70, 79, 92, 107, 122, 140, 161, 184.
   */
  beats: [
    {
      number: 1,
      id: "this-song",
      text: "This song.",
      defaultStart: 62,
      sceneWeight: 6.5, // floor 1.5 + 6.5 = 8.0s (62 -> 70)
    },
    {
      number: 2,
      id: "divine",
      text: "It has such a divine vibe to it.",
      defaultStart: 70,
      sceneWeight: 5.7, // floor 3.3 + 5.7 = 9.0s (70 -> 79)
    },
    {
      number: 3,
      id: "our-song",
      text: 'Yk i really do feel that we made a great choice for choosing "our" song.',
      defaultStart: 79,
      sceneWeight: 7.6, // floor 5.4 + 7.6 = 13.0s (79 -> 92)
    },
    {
      number: 4,
      id: "month-one",
      text: "I still remember when you first mentioned this song on that cute para of yours on the first month.",
      defaultStart: 92,
      sceneWeight: 8.4, // floor 6.6 + 8.4 = 15.0s (92 -> 107)
    },
    {
      number: 5,
      id: "rewind",
      text: "every single time i hear this i go back into that moment.",
      defaultStart: 107,
      sceneWeight: 10.5, // floor 4.5 + 10.5 = 15.0s (107 -> 122, ends with rewind)
    },
    {
      number: 6,
      id: "metro",
      text: "On the metro smiling so widely like a big idiot.",
      defaultStart: 122,
      sceneWeight: 14.1, // floor 3.9 + 14.1 = 18.0s (122 -> 140)
    },
    {
      number: 7,
      id: "drafts",
      text: "desperately wanting to send you a message back, even sweeter than yours, even more lovelier than yours.",
      defaultStart: 140,
      sceneWeight: 15.0, // floor 6.0 + 15.0 = 21.0s (140 -> 161)
    },
    {
      number: 8,
      id: "overflow",
      text: "But not even words could contain how much love i felt for you.",
      defaultStart: 161,
      sceneWeight: 18.2, // floor 4.8 + 18.2 = 23.0s (161 -> 184)
    },
    {
      number: 9,
      id: "final",
      text: "Every single time i think the same thing.",
      defaultStart: 184,
      sceneWeight: 0, // holds until song ends and stays until tapped
    },
  ] as readonly BeatConfig[],

  /** Beat 1 — faint golden-sea afterglow fading out. */
  beat1: {
    afterglowFadeSec: 6.4,
    textDelaySec: 0.7,
    textFadeInSec: 2.1,
  },

  /** Beat 2 — glowing "divine" with a slow band of light passing through. */
  beat2: {
    highlightWord: "divine",
    textFadeInSec: 1.4,
    glowStartSec: 1.1,
    glowSwellSec: 2.4,
    sweepStartSec: 1.8,
    sweepDurationSec: 3.4,
    /** If skipped earlier and held long, repeat a gentle sweep on this interval. */
    sweepRepeatSec: 8.5,
  },

  /** Beat 3 — quotation marks around "our" dissolve and "our" glows warmly. */
  beat3: {
    quotedWord: "our",
    textFadeInSec: 1.4,
    dissolveStartSec: 3.2,
    dissolveDurationSec: 2.6,
  },

  /** Beat 4 — her blurred first-month paragraph in a chat bubble. */
  beat4: {
    timestamp: "month 1",
    /**
     * Placeholder for her real paragraph. Rendered intentionally blurred so it
     * stays private and evocative. Split around `highlightPhrase` so a faint
     * warm golden glint rests where the song was mentioned (still blurred).
     */
    paragraphBefore:
      "happy one month to us, i honestly cannot believe how quickly these weeks went by and how softly everything shifted the moment we started talking every single night. i keep catching myself rereading our little conversations and smiling over the smallest things you say, and earlier today when i was listening to ",
    highlightPhrase: "golden brown",
    paragraphAfter:
      " it suddenly made me think of you and how warm and calm everything feels with you around. thank you for being so gentle, so patient, and for making every ordinary day feel like something i want to keep forever. here is to the first of so many more months together.",
    blurPx: 3.9,
    textFadeInSec: 1.25,
    bubbleDelaySec: 0.85,
    bubbleFadeInSec: 1.65,
  },

  /** Beat 5 — hold, then PathMorph rewind finishing strictly at beat 6 start. */
  rewind: {
    /** Rewind duration in seconds (spec: 1.6–2.0s). Always ends at beat 6 start. */
    durationSec: 1.85,
    /** Total resampled outline points across the sentence. */
    pointBudget: 2400,
    /** Preferred line breaks for the default line (falls back to auto-wrap if edited). */
    desktopLines: ["every single time i hear this", "i go back into that moment."],
    mobileLines: ["every single time", "i hear this i go back", "into that moment."],
    /** Optional, very quiet, mutable WebAudio tape whisper during the rewind. */
    tapeAudio: {
      enabled: true,
      muted: false,
      /** Kept deliberately whisper-quiet so it never competes with the song. */
      volume: 0.022,
    },
  },

  /** Beat 6 — dark metro window, reflection, and the "widely" smile morph. */
  beat6: {
    morphWord: "widely",
    /** Total evenly spaced outline points for the "widely" morph. */
    pointBudget: 3000,
    /** When the smile morph begins (seconds after beat 6 starts, scaled if compressed). */
    morphDelaySec: 2.3,
    /** Duration of the flat -> overshoot -> settled smile morph (seconds). */
    morphDurationSec: 2.8,
    /** Subtle negative tracking (in canonical 112px font units) per adjacent pair when morphed. */
    pairTighten: [8.0, 7.0, 7.0, 6.5, 1.5] as readonly number[],
    /** Peak SVG goo-filter blur radius (in viewBox units) during the merge peak. */
    gooPeakSigma: 2.4,
    /** Leftward streak speed at entry (matches Beat 5 rewind exit) and settled cruise (px/s at 1440w). */
    entrySpeedPx: 2600,
    cruiseSpeedPx: 540,
    settleSpeedSec: 2.4,
  },

  /** Beat 7 — message composer typing and deleting drafts. */
  beat7: {
    placeholder: "Message",
    /** Drafts typed, paused on, and deleted in order. */
    drafts: [
      {
        text: "happy one month, that was the sweetest thing anyone has ever sent me",
        pauseAfterSec: 1.05,
        pauseEmptySec: 0.55,
      },
      {
        text: "you have no idea how much i'm smiling right now, you mean the whole world to me",
        pauseAfterSec: 1.15,
        pauseEmptySec: 0.55,
      },
      {
        text: "i want to send you something even more lovelier, like a thousand warm sunsets and",
        pauseAfterSec: 1.25,
        pauseEmptySec: 0.9,
      },
    ] as readonly DraftSpec[],
    /** Base typing speed (characters per second) and backspace speed. */
    typeCharsPerSec: 24,
    deleteCharsPerSec: 48,
    /** Delay before the first character starts typing. */
    startDelaySec: 1.35,
  },

  /** Beat 8 — the message box overflows with letters, quiets, empties, and fades out. */
  beat8: {
    /** Words/phrases poured into the box before overflowing and floating away. */
    overflowText:
      "i love you so much more than any sentence could ever hold every song every quiet night every smile on the metro all of it always yours so warmly so endlessly more than words could ever say",
    /** Max floating glyph count (real whole words filling & spilling, never particle spam). */
    maxFloatingGlyphs: 156,
    /** Target phase durations (seconds, compressed smoothly if beat is short). */
    fillStartSec: 0.7,
    fillEndSec: 4.2,
    spillStartSec: 3.75,
    spillEndSec: 12.2,
    quietHoldSec: 2.0,
    boxFadeOutSec: 2.6,
  },

  /** Beat 9 — plain text, identical treatment to beat 1, nothing else on screen. */
  beat9: {
    textDelaySec: 0.6,
    textFadeInSec: 2.1,
    /** Seconds after Beat 9 finishes fading in before transitioning to the shelf (if user doesn't tap first). */
    autoCompleteAfterSec: 4.5,
  },
} as const;

export type MessageConfig = typeof MESSAGE_CONFIG;
