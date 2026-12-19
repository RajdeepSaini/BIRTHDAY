/**
 * ============================================================================
 *  INTRO CONFIG — every name, colour, font and timing lives in this file.
 *
 *  - All durations are in SECONDS.
 *  - Positions are fractions of the screen (0–1) unless noted.
 *  - Ball sizes are relative to the screen's shorter side (see `ball`).
 *  - Changing a value here is enough; no component code needs touching.
 * ============================================================================
 */

import { GOLDEN_BROWN_CLIP } from "./songs/goldenBrown/clip";

export type FontKey = "heavy" | "mono" | "serif";
export type SoundName = "thud" | "hum" | "pop" | "glitch" | "confetti";

export const CONFIG = {
  /** Her name. Shown on the start screen. */
  name: "YOU",

  copy: {
    kicker: "a gift for",
    tapToBegin: "tap to begin",
    headline: "HAPPY BIRTHDAY",
    teaser: "that's not the actual gift", // for the next section to mount
  },

  // ---------------------------------------------------------------- COLOURS
  colors: {
    ink: "#0B0708", // near-black start + dark placeholder
    ball: "#FFFFFF", // pure white ball
    liquid: "#A8344F", // rich reddish-pink liquid / background (not neon)
    liquidEdge: "#D9768E", // thin edge line while the flood is still spreading
    wine: "#4A1020", // deep wine: confetti + accents
    maroon: "#6E1C30", // redaction bars (deep maroon, not black)
    cream: "#F3E6D1", // headline + confetti
    white: "#FFFFFF", // confetti
    gold: "#C9A24E", // the ONE gold accent
    ballGlow: "255, 150, 175", // rgb triplet for the ball's tension glow
    groundGlow: "255, 255, 255", // rgb triplet for the ground contact light
  },

  // ------------------------------------------------------------------ FONTS
  // Three contrasting display faces. `finalFont` is the site's main font;
  // the glitch cycles through the other two before snapping to it.
  fonts: {
    heavy: { label: "Anton", family: "'Anton', 'Impact', sans-serif" },
    mono: { label: "Space Mono", family: "'Space Mono', ui-monospace, monospace" },
    serif: { label: "Cormorant Garamond", family: "'Cormorant Garamond', 'Times New Roman', serif" },
  } satisfies Record<FontKey, { label: string; family: string }>,
  finalFont: "serif" as FontKey,
  /** Fonts cycled during the handoff stutter (before finalFont). */
  glitchCycle: ["heavy", "mono", "heavy", "mono"] as FontKey[],

  // ------------------------------------------------------------------- BALL
  ball: {
    radius: 0.1, // ball radius as a fraction of min(width, height)
    minRadius: 34, // px floor for small phones
    groundAt: 0.5, // invisible floor at the vertical centre of the screen
  },

  /** Concentric kinetic typography rings framing the HAPPY BIRTHDAY reveal. */
  birthdayRings: {
    eyebrow: "FOR SUNISHKA",
    eyeRadius: 122, // radius in 1000x1000 viewBox
    orbitDuration: 7.5, // seconds for finite orbital sweep across handoff → redaction
    rings: [
      {
        r: 152,
        phrase: "HAPPY BIRTHDAY  ✦  ",
        repeats: 4,
        font: "heavy" as FontKey,
        fontSize: 23,
        color: "#F3E6D1",
        opacity: 0.92,
        spinDeg: 68,
        italic: false,
        tracking: 1.5,
      },
      {
        r: 192,
        phrase: "FOR SUNISHKA · CELEBRATE TODAY · ",
        repeats: 4,
        font: "mono" as FontKey,
        fontSize: 10.5,
        color: "#C9A24E",
        opacity: 0.85,
        spinDeg: -56,
        italic: false,
        tracking: 2.4,
      },
      {
        r: 238,
        phrase: "Happy Birthday  ·  ",
        repeats: 6,
        font: "serif" as FontKey,
        fontSize: 30,
        color: "#F3E6D1",
        opacity: 0.52,
        spinDeg: 46,
        italic: true,
        tracking: 1.2,
      },
      {
        r: 294,
        phrase: "HAPPY BIRTHDAY • ",
        repeats: 5,
        font: "heavy" as FontKey,
        fontSize: 40,
        color: "#4A1020",
        opacity: 0.48,
        spinDeg: -38,
        italic: false,
        tracking: 2.0,
      },
      {
        r: 356,
        phrase: "IT'S YOUR DAY · MAKE A WISH · CHEERS · ",
        repeats: 5,
        font: "mono" as FontKey,
        fontSize: 12,
        color: "#F3E6D1",
        opacity: 0.34,
        spinDeg: 30,
        italic: false,
        tracking: 2.8,
      },
      {
        r: 426,
        phrase: "HAPPY BIRTHDAY • ",
        repeats: 6,
        font: "heavy" as FontKey,
        fontSize: 48,
        color: "#6E1C30",
        opacity: 0.4,
        spinDeg: -24,
        italic: false,
        tracking: 2.2,
      },
    ],
  },

  // ----------------------------------------------------------------- TIMING
  timing: {
    /** Beat 1: the ball falls and bounces with real physics, then settles. */
    bounce: {
      gravity: 2.6, // screen-heights per second² (higher = faster fall)
      restitution: 0.58, // energy kept per bounce (height × e²)
      minBounce: 0.012, // stop bouncing when a bounce peaks below this (fraction of H)
      squash: 0.3, // how hard the ball squashes on impact (0–0.5)
      settle: 0.9, // lift from the ground into the centre
    },

    /** Beat 2: hold, then two swells. Second one is bigger. */
    tension: {
      hold: 1.0, // nothing happens
      gap: 0.35, // silence between swells
      preBurst: 0.45, // silent pause right before the burst
      swells: [
        // build: swell-up length · release: return-to-normal length
        // scale: size bump at peak · shake: jitter as fraction of radius
        // glow: 0–1 · pulseHz: scale pulse rate · hum: 0–1 hum level
        { build: 1.1, release: 0.45, scale: 0.2, shake: 0.12, glow: 0.45, pulseHz: 10, hum: 0.45 },
        { build: 1.4, release: 0.5, scale: 0.42, shake: 0.3, glow: 1, pulseHz: 18, hum: 1 },
      ],
    },

    /** Beat 3: the ball becomes the liquid and floods the screen. */
    burst: {
      expand: 1.25, // flood duration
      overshoot: 1.7, // back.out strength (higher = bigger overshoot)
      colorShift: 0.25, // white ball → pink liquid
      edgeFade: 0.35, // edge lines fade once the screen is covered
      settle: 0.5, // wobble decays to flat
    },

    /** Beat 4a/4b: ghost headline, then the main headline stutter. */
    ghost: {
      opacity: 0.085, // 6–10% reads as "very faint"
      fadeIn: 0.45,
      hold: 0.25, // 0.2–0.3s
      glitchOut: 0.12, // how long the ghost glitch-out takes
    },
    main: {
      glitchStep: 0.06, // seconds per font in the cycle
      glitchIntensity: [1, 0.75, 0.55, 0.4], // per font step (0–1)
    },

    /** Beat 5: the main text sits alone, then confetti + concentric ring bloom. */
    celebration: {
      hold: 0.45, // main text alone
      length: 3.8, // how long the celebration runs before fading
      pieces: 120, // confetti pieces (split across both corners)
      ringBurst: 56, // radial burst outward from the center rings
      ribbons: 16, // curling serpentine ribbons mixed into bursts
      sparkles: 24,
      floaters: 8,
      redactionAfter: 2.6, // seconds after confetti fires that the redaction starts
    },

    /** Beat 6: one maroon bar per word, right → left. */
    redaction: {
      sweep: 0.42, // bar sweep duration (next word starts when this one is covered)
      hold: 0.12, // pause once covered
      turn: 0.12, // maroon → cream
      retract: 0.42, // right end travels to the left end
    },

    /** Beat 7: liquid returns and drains off the bottom of the screen. */
    drain: {
      wave: 0.45, // surface starts rippling
      drain: 1.3, // time to drain off screen
    },
  },

  // ---------------------------------------------------------------- GLITCH
  glitch: {
    slices: 6, // horizontal strips per frame (max 6)
    shift: 46, // max horizontal slice displacement in px at intensity 1
    rgbSplit: 7, // max RGB-split offset in px at intensity 1
  },

  // ----------------------------------------------------------------- SOUND
  sound: {
    enabled: true,
    volume: 0.6, // master volume 0–1
    /**
     * Optional sample overrides. Leave "" to use the built-in WebAudio synth.
     * Drop files in /public/sounds/ and set e.g. thud: "/sounds/thud.mp3".
     * `hum` loops.
     */
    files: {
      thud: "",
      hum: "",
      pop: "",
      glitch: "",
      confetti: "",
    } as Record<SoundName, string>,
  },
} as const;

export type Config = typeof CONFIG;

/**
 * ============================================================================
 *  WISH SEQUENCE CONFIG — plays right after the intro's liquid drain.
 *
 *  - Structural timings are in BEATS of the audio bed (1 beat = 60 / bpm s),
 *    so scenes are cut to the music. Word-by-word timing is in `speech`.
 *  - Text is rendered exactly as written here (casing and spelling included).
 *  - `emphasis` keys are words without punctuation, e.g. "GREAT", "why".
 * ============================================================================
 */
const C = CONFIG.colors;
const BPM = 96; // 96 bpm → 8 beats = exactly 5 s (the "SO" riser)

export type SkipMode = "scene" | "end" | "off";
export type ThemeKey = "wine" | "ink" | "cream" | "red" | "white";
export type ResetKind = "fade" | "wipe" | "push" | "iris";
export type Dir = "left" | "right" | "up" | "down";
export interface ResetSpec {
  kind: ResetKind;
  from?: Dir; // side the next screen arrives from
}
export interface Emphasis {
  font?: FontKey; // "heavy" renders the word noticeably larger
}
export interface SentenceSpec {
  text: string;
  theme: ThemeKey;
  reset: ResetSpec; // how the screen clears before this sentence
  hold: number; // beats to rest after the last word
  emphasis: Record<string, Emphasis>;
}
export interface ScaleItemSpec {
  id: string;
  label: string;
  meters: number; // approximate characteristic size in meters
  sizeLabel: string; // readable size shown underneath the item's name
  ratioLabel?: string; // optional override for the step's ratio caption
}

export interface CreditItem {
  role: string;
  name: string;
}

export type FakeEndingConfig = typeof WISH.fakeEnding;

export const WISH = {
  // ------------------------------------------------------------------ AUDIO
  audio: {
    bed: "", // URL of an instrumental loop, e.g. "/sounds/bed.mp3". "" = synth pad
    bpm: BPM, // if you swap in a file, set its tempo here so cuts stay on the beat
    volume: 0.5,
    tail: 2.4, // seconds the bed takes to fade once the sequence ends
    /** Pad chords as MIDI notes, one bar each, looped. */
    chords: [
      [45, 60, 64, 67],
      [41, 57, 60, 64],
      [48, 55, 59, 64],
      [43, 59, 62, 65],
    ],
  },
  beat: 60 / BPM,

  // ------------------------------------------------------------------- SKIP
  skip: {
    mode: "scene" as SkipMode, // "scene" = jump to next scene · "end" = jump to teaser · "off" = hidden
    label: "skip",
  },

  // ------------------------------------------------------------ SHARED EASES
  ease: {
    enter: "back.out(1.8)", // every word / small element arriving
    hit: "back.out(3.2)", // emphasis hits
    move: "expo.inOut", // camera-like moves and resets
    settle: "power3.out",
    out: "power3.in",
    soft: "sine.inOut",
    train: "power2.in",
    rise: "power1.out", // thrown upward (true gravity curve)
    fall: "power1.in", // falling back down
    bounce: "bounce.out", // something landing
    blast: "expo.out", // debris: instant, then drifting
  },

  /** Base colours for each theme (all within the pink / wine / coral family, plus white). */
  themes: {
    wine: { bg: C.wine },
    ink: { bg: C.ink },
    cream: { bg: "#E9C9B8" }, // warm blush, stays in the coral family
    red: { bg: C.liquid },
    white: { bg: C.white },
  } as Record<ThemeKey, { bg: string }>,

  /** "Alive" background: slow hue/tonal drift + a drifting gradient + fine grain. */
  life: {
    hue: 10, // max hue shift, degrees
    sat: 0.06, // max saturation shift
    light: 0.06, // max lightness shift
    period: 14, // seconds for a full drift cycle
    angle: 18, // max gradient angle drift, degrees
    shift: 8, // max gradient focal shift, percent
    grain: 0.045, // grain opacity
  },

  // ------------------------------------------------------- STACK TYPOGRAPHY
  speech: {
    base: 0.15, // seconds every word takes
    perChar: 0.03, // extra seconds per letter (short words go faster)
    comma: 0.26, // pause after a comma
    stop: 0.42, // pause after . ! ?
    emphasis: 1.9, // emphasis words take this many times longer
    wordIn: 0.42, // entry tween length (overshoot lives in ease.enter)
  },
  type: {
    pad: 0.07, // screen padding as a fraction of the shorter side
    indent: 0, // all lines align flush on the same left vertical line
    gap: 0.22, // space between words, in em
    lead: 0.88, // glyph box height in em (keeps baseline/capMid exact)
    rowGap: 0.24, // extra vertical breathing room between stacked lines, in em
    drift: 1.025, // very slow camera push-in over a sentence
    baseline: 0.864, // where the heavy font's baseline sits in a row, in em from the row's top
    capMid: 0.434, // vertical middle of its capitals, in em from the row's top
  },
  resetBeats: 1, // length of every reset transition

  // ---------------------------------------------------------------- SCENE 1
  onceAgain: {
    text: "Once again, Happy Birthday!!!", // the three marks are split off and animated one by one
    theme: "wine" as ThemeKey,
    emphasis: { Happy: { font: "heavy" }, Birthday: { font: "heavy" } } as Record<string, Emphasis>,
    /** Line breaks for the editorial, staggered block (1–3 words per line). */
    lines: [["Once", "again,"], ["Happy"], ["Birthday!!!"]],
    box: { w: 0.88, h: 0.68 }, // cluster area (fraction of screen)
    markFirstEm: 0.11, // horizontal gap between "BIRTHDAY" and the first "!"
    markGapEm: 0.13, // horizontal gap base between consecutive "!" marks
    marks: [
      { opacity: 0.4, scale: 1.0 },
      { opacity: 0.62, scale: 1.16 },
      { opacity: 0.88, scale: 1.34 },
    ],
    markGap: 0.5, // beats between marks
    holdBeats: 1.5, // rest after the third mark
    dockBeats: 1.5, // length of the shrink + 90° turn
    dockScale: 0.62,
    dockMaxWidth: 0.24, // ghost may use at most this share of the screen width
    ghostOpacity: 0.13,
  },

  // ---------------------------------------------------------------- SCENE 2
  greatDay: {
    text: "I hope you have a GREAT day and i hope we can spend some good time together today.",
    theme: "wine",
    reset: { kind: "fade" }, // unused: this sentence shares scene 1's screen
    hold: 2,
    emphasis: { GREAT: { font: "heavy" } },
  } as SentenceSpec,

  // ---------------------------------------------------------------- SCENE 3
  hopes: {
    a: {
      text: "I hope its so good that it's the greatest day of your life.",
      theme: "cream",
      reset: { kind: "wipe", from: "right" },
      hold: 2,
      emphasis: { greatest: { font: "heavy" } },
    } as SentenceSpec,
    b: {
      text: "And I hope I get to be a part of the reason why.",
      theme: "wine",
      reset: { kind: "push", from: "down" },
      hold: 2,
      emphasis: { reason: { font: "heavy" }, why: { font: "heavy" } },
    } as SentenceSpec,
    c: {
      text: "I hope you smile a lot and send me photus and bhideos of yourself being happy.",
      theme: "ink",
      reset: { kind: "fade" },
      hold: 2,
      emphasis: { smile: { font: "heavy" }, happy: { font: "heavy" } },
    } as SentenceSpec,
  },

  // ---------------------------------------------------------------- SCENE 4
  and: {
    text: "ANDDDDDDDDDDDDDD",
    lead: 3, // the first N letters ("AND") fill the screen
    theme: "red" as ThemeKey,
    reset: { kind: "iris" } as ResetSpec,
    fillW: 0.94, // share of the width "AND" covers
    fillH: 0.8, // share of the height it is stretched to
    maxStretch: 2.6,
    holdBeats: 1.5, // beats it sits before the train leaves
    slideBeats: 3.5, // beats the train takes to leave
  },

  // ---------------------------------------------------------------- SCENE 5
  remember: {
    a: {
      text: "just remember that I always love you and I'm rooting for you to have another banger year.",
      theme: "ink",
      reset: { kind: "push", from: "right" },
      hold: 2,
      emphasis: { always: { font: "heavy" }, banger: { font: "heavy" } },
    } as SentenceSpec,
    b: {
      text: "I hope you achieve all your goals and we can stay a little more Happier this year.",
      theme: "wine",
      reset: { kind: "wipe", from: "down" },
      hold: 2,
      emphasis: { goals: { font: "heavy" }, Happier: { font: "heavy" } },
    } as SentenceSpec,
  },

  // ---------------------------------------------------------------- SCENE 6
  loveYouSo: {
    words: ["I", "LOVE", "YOU", "SO"],
    loveColor: "#C83258", // rich rose-berry pink tuned to pop cleanly on white
    loveSoft: C.liquidEdge, // soft blush accent for rings & secondary petals/hearts
    loveAccent: C.gold, // warm gold spark accents around "LOVE"
    letter: "O",
    theme: "white" as ThemeKey,
    reset: { kind: "iris" } as ResetSpec,
    wordBeats: 1, // one word per beat
    oBeats: 8, // how long the O's keep coming (8 beats = 5 s)
    count: 220, // O's emitted in total; higher = faster finish
    linear: 0.06, // share of constant speed mixed into the acceleration
    tailAt: 0.7, // screen x (fraction) where new O's appear
    blurStretch: 6, // horizontal smear at top speed
    silenceBeats: 1, // empty white, bed muted
  },

  // ---------------------------------------------------------------- SCENE 7
  scale: {
    introHold: 1.0, // seconds the proton sits alone before the first zoom-out
    zoomDuration: 1.2, // seconds per continuous logarithmic zoom-out step
    holdDuration: 1.0, // seconds the two items sit side by side so the ratio can be read
    finalHold: 1.8, // seconds the final heart holds beside the universe before handoff
    markerBelowPx: 8, // below ~8px true size, draw as a tiny dot + thin ring marker
    heartLabel: "MY LOVE FOR YOU",
    heartColor: "#C83258",
    /**
     * Approximate real sizes in meters (characteristic diameter / height / length),
     * verified against standard physics & astronomy references:
     */
    items: [
      // CODATA proton charge diameter (~1.68–1.7 fm)
      { id: "proton", label: "proton", meters: 1.7e-15, sizeLabel: "1.7 × 10^-15 m" },
      // Typical neutral atom diameter (~1 Ångström = 0.1 nm)
      { id: "atom", label: "atom", meters: 1e-10, sizeLabel: "10^-10 m · 0.1 nm" },
      // B-DNA double-helix diameter (~2 nm)
      { id: "dna", label: "DNA double helix", meters: 2e-9, sizeLabel: "2 × 10^-9 m · 2 nm" },
      // Typical human eukaryotic cell diameter (~20 µm)
      { id: "cell", label: "cell", meters: 2e-5, sizeLabel: "2 × 10^-5 m · 20 µm" },
      // Common worker ant body length (~5 mm)
      { id: "ant", label: "ant", meters: 5e-3, sizeLabel: "5 × 10^-3 m · 5 mm" },
      // Adult human brain length (~17 cm)
      { id: "brain", label: "human brain", meters: 0.17, sizeLabel: "0.17 m · 17 cm" },
      // Average adult human height (~1.7 m)
      { id: "person", label: "person", meters: 1.7, sizeLabel: "1.7 m" },
      // Typical two-story house height (~10 m)
      { id: "house", label: "house", meters: 10, sizeLabel: "10 m" },
      // Empire State Building roof + spire tip height (443.2 m)
      { id: "empire", label: "Empire State Building", meters: 443, sizeLabel: "443 m" },
      // Mount Everest official elevation (8,848.86 m)
      { id: "everest", label: "Mount Everest", meters: 8849, sizeLabel: "8,849 m" },
      // Earth mean diameter (12,742 km)
      { id: "earth", label: "Earth", meters: 1.27e7, sizeLabel: "1.27 × 10^7 m · 12,742 km" },
      // Jupiter mean diameter (139,820 km)
      { id: "jupiter", label: "Jupiter", meters: 1.4e8, sizeLabel: "1.4 × 10^8 m · 140,000 km" },
      // Solar diameter (1.3927 million km)
      { id: "sun", label: "the Sun", meters: 1.39e9, sizeLabel: "1.39 × 10^9 m · 1.39M km" },
      // Stephenson 2-18 (~2,150 solar radii ≈ 3.0 billion km diameter)
      { id: "star", label: "biggest known star", meters: 3e12, sizeLabel: "3 × 10^12 m · 3B km" },
      // TON 618 supermassive black hole event horizon diameter (~390 billion km / ~2,600 AU)
      { id: "blackhole", label: "biggest known black hole", meters: 3.9e14, sizeLabel: "3.9 × 10^14 m · 2,600 AU" },
      // Milky Way stellar disk diameter (~100,000 light-years)
      { id: "galaxy", label: "a galaxy", meters: 9.5e20, sizeLabel: "9.5 × 10^20 m · 100,000 ly" },
      // Rich galaxy cluster diameter (~32 million light-years / ~10 Mpc)
      { id: "cluster", label: "galaxy cluster", meters: 3e23, sizeLabel: "3 × 10^23 m · 32M ly" },
      // Comoving observable universe diameter (~88–93 billion light-years)
      { id: "universe", label: "the observable universe", meters: 8.3e26, sizeLabel: "8.3 × 10^26 m · ~88B ly" },
      // Finale item: appears just like every other item, larger than the observable universe beside it
      {
        id: "heart",
        label: "MY LOVE FOR YOU",
        meters: 4.5e27,
        sizeLabel: "immeasurable",
        ratioLabel: "bigger than all of it",
      },
    ] as ScaleItemSpec[],
  },

  outroBeats: 2, // fade from the heart to the teaser hook

  // ------------------------------------------------------------ FAKE ENDING
  // Cinematic end-credits interruption and film countdown sequence.
  fakeEnding: {
    names: {
      herName: "Sunishka",
      yourName: "Rajdeep",
    },
    // Beat 1: Transition In (heart fades to pure black)
    transition: {
      fadeDuration: 1.2, // seconds for scale scene to fade cleanly to black
      holdBlackDuration: 1.0, // seconds of pure black and near-silence
    },
    // Beat 2: End Credits (classic monochrome movie crawl)
    credits: {
      title: "THE END",
      scrollDuration: 13.5, // full scroll duration if uninterrupted (~12-15s)
      glitchAtRatio: 0.74, // glitch hits at ~74% through the scroll
      fontFamily: "'Cormorant Garamond', 'Times New Roman', serif",
      items: [
        { role: "STARRING", name: "Sunishka, as herself" },
        { role: "DIRECTED BY", name: "Rajdeep (who has no idea what he's doing)" },
        { role: "PRODUCED BY", name: "Rajdeep" },
        { role: "WRITTEN BY", name: "Rajdeep (3am drafts)" },
        { role: "CINEMATOGRAPHY BY", name: "Rajdeep (mostly of her)" },
        { role: "MUSIC SUPERVISOR", name: "Rajdeep" },
        { role: "STUNTS", name: "Rajdeep (fell for her, no safety harness)" },
        { role: "SPECIAL THANKS", name: "Sunishka, for existing" },
      ],
    },
    // Beat 3: Glitch + Rewind
    rewind: {
      glitchDuration: 0.38, // horizontal tearing & audio glitch before rewind
      speedMultiplier: 2.0, // rewinds back down at 2x speed
      whooshDuration: 1.4, // audio rewind whoosh length
    },
    // Beat 4: Interruption Text
    interruption: {
      holdBlackBefore: 1.0, // 1s full black & silence
      lines: [
        { text: "You really thought?", fadeIn: 0.5, hold: 1.5, fadeOut: 0.5 },
        { text: "That was just the opening scene.", fadeIn: 0.5, hold: 1.5, fadeOut: 0.5 },
      ],
      gap: 0.35,
    },
    // Beat 5: Film Countdown (35mm leader matching reference image)
    countdown: {
      numbers: [3, 2, 1],
      numberDuration: 0.7, // seconds per number (~2.1s total)
      finalBlackHold: 0.45, // brief black frame after "1" before stopping
      bgColor: "#737574",
      darkColor: "#171818",
      circleColor: "#EAEAEA",
      crosshairColor: "#2A2A2A",
    },
    // Audio options (synthesized WebAudio with optional mp3 file overrides)
    audio: {
      creditsMusic: "", // file URL override, e.g. "/sounds/credits.mp3"
      volume: 0.5,
    },
  },

  // ------------------------------------------------------------- TURNTABLE
  // After the countdown's "1" cuts to black, the Turntable sequence mounts from
  // the existing onCountdownComplete hook. This section builds only up to the
  // record playing; the next section mounts at `onPlaybackStarted`.
  //
  // - Timings are SECONDS unless marked px.
  // - Sizes are design units in a 1000 x 1000 top-down drawing, unless marked px.
  // - Colours reuse the palette above; the extra shades are members of those
  //   same wine / cream / near-black / pink / gold families.
  turntable: {
    palette: {
      pureBlack: "#000000",
      pureWhite: "#FFFFFF",
      ink: C.ink,
      wine: C.wine,
      maroon: C.maroon,
      cream: C.cream,
      gold: C.gold,
      accent: C.liquid,
      accentSoft: C.liquidEdge,

      // The backdrop "colour returns" into.
      backdropCore: "#2B0F19",
      backdropMid: "#180A0F",
      backdropEdge: C.ink,

      // Rounded plinth: a warm dark wine face with a light bevel.
      plinthTop: "#3E1A25",
      plinthMid: "#271019",
      plinthBase: "#190B10",
      plinthRimLight: "rgba(243, 230, 209, 0.30)",
      plinthRimDark: "rgba(11, 7, 8, 0.9)",
      plinthBevel: "rgba(243, 230, 209, 0.07)",
      plinthShadow: "#000000",

      // Platter and strobe marks.
      platterInner: "#24161B",
      platterMid: "#100B0D",
      platterEdge: "#060505",
      platterRim: "rgba(243, 230, 209, 0.20)",
      platterRimDark: "rgba(11, 7, 8, 0.9)",

      // Vinyl + grooves (the grooves are near-white lines kept very faint).
      vinylInner: "#1B1B1C", // neutral near-black so the cast beat stays monochrome
      vinylMid: "#0F0F10",
      vinylEdge: "#070708",
      groove: "#FFFFFF",
      contactShadow: "#000000",

      // Label.
      labelCream: C.cream,
      labelCreamDark: "#E3CDB4",
      labelInk: C.wine,
      labelPink: C.liquid,
      labelPinkSoft: C.liquidEdge,
      labelGold: C.gold,

      // Tonearm, headshell and controls (cream-family metal, wine shells).
      metalLight: "#E3D0B9",
      metalMid: "#B29A87",
      metalDark: "#6D5950",
      shellLight: "#4B1D2A",
      shellDark: "#24101A",
      armShadow: "#000000",
      controlBody: "#120A0E",
      controlRim: "rgba(243, 230, 209, 0.22)",
      indicator: C.cream,
      knob: "#190C11",
    },

    layout: {
      widthRatio: 0.92, // plinth width as a share of screen width on portrait phones
      maxHeightRatio: 0.88, // never taller than this share of the screen
      maxPx: 660, // hard ceiling for very large screens
    },

    geometry: {
      viewBox: 1000,
      center: { x: 500, y: 500 },
      recordRadius: 358,
      platterRadius: 386,
      platterRimWidth: 2.2,
      labelRadius: 121,
      labelGoldRingRadius: 26,
      spindleRadius: 15,
      grooves: {
        count: 34,
        startInset: 9, // first groove starts this far outside the label edge
        endInset: 9, // last groove ends this far inside the record edge
        opacityMin: 0.05,
        opacityMax: 0.19,
        strokeMin: 0.95,
        strokeMax: 1.8,
        jitter: 0.28, // organic spacing wobble as a fraction of one groove gap
      },
      strobe: { radius: 374, count: 24, dotRadius: 2.2, opacity: 0.22 },
      pivot: { x: 750, y: 160 }, // top-right tonearm pivot, design units
      pivotRadius: 46,
      armLength: 340, // pivot to needle tip — a long arm that still rests inside the plinth
      restAngleDeg: 48, // rest direction (degrees clockwise from +x): toward the right shoulder
      restPostDistance: 152, // cradle position along the arm at rest
      landingRadiusRatio: 0.925, // needle meets the outer groove
      controls: {
        speedX: 160,
        speedY: 900,
        speedSlotW: 136,
        speedSlotH: 40,
        powerX: 850,
        powerY: 900,
        powerRadius: 37,
        powerTicks: 11,
      },
    },

    // THE CIRCLE SURVIVES → grooves.
    cast: {
      // Final record radius / the countdown's outer circle radius. On portrait
      // phones this keeps the plinth at ~92% of the viewport width.
      expansion: 1.13,
      countdownSource: {
        // Mirrors buildCountdown's hard-coded geometry so the first frame is
        // pixel-identical to the circle that was just on screen.
        outerWidthRatio: 0.29,
        outerHeightRatio: 0.25,
        maxOuterPx: 136,
        ringGapPx: 14,
        strokeOuterPx: 3.2,
        strokeInnerPx: 2.6,
      },
      holdBeforeExpandSec: 0.2,
      expandSec: 1.15,
      ringStartDelaySec: 0.3,
      ringStaggerSec: 0.015,
      ringFadeSec: 0.9,
      ringStartScale: 0.88, // each fine circle grows outward from this fraction
      bodyFadeDelaySec: 0.3,
      bodyFadeSec: 0.7,
      castFadeStartSec: 1.02,
      castFadeSec: 0.5,
      tailSec: 0.08,
    },

    beats: {
      // Total pure black + silence after "1" (the existing countdown already
      // holds `WISH.fakeEnding.countdown.finalBlackHold`; the turntable adds the
      // remainder, so the circle appears ~0.6 s after "1").
      blackAfterOneSec: 0.6,

      // COLOR RETURNS SLOWLY + scene assembles around the centred record.
      color: {
        bgFadeSec: 2.0,
        assembleDelaySec: 0.1,
        assembleSec: 1.55,
        plinthScaleFrom: 0.985,
        platterDelaySec: 0.22,
        platterFadeSec: 1.05,
        detailsDelaySec: 0.5,
        detailsSec: 0.9,
        settleDelaySec: 2.18, // keep >= bgFadeSec; when the record settles
      },

      // a. The record (already centred) drops the last few pixels onto the platter.
      settle: {
        preLiftSec: 0.34, // barely rises before it is released, so the drop has no pop
        dropHeight: 15,
        dropSec: 0.4,
        spinDelaySec: 0.1,
        shadowFrom: 0.18,
        shadowTo: 0.55,
        shadowScaleFrom: 0.96,
      },

      // b. Platter spin-up: constant-torque ramp, a small wobble, then 33⅓ RPM.
      spin: {
        upSec: 1.8,
        periodSec: 1.8, // one full rotation every 1.8 s = 33⅓ RPM
        wobbleScale: 0.004,
        wobbleCycles: 4,
        wobbleHalfSec: 0.16,
        wobbleStartDelaySec: 0.05,
        sheenDelaySec: 0.25,
        sheenFadeSec: 1.2,
      },

      // c. Tonearm: lift off the cradle, swing on its arc, hover, lower.
      arm: {
        startDelaySec: 0.1,
        liftSec: 0.36,
        liftScale: 1.012,
        liftKickDeg: 0.4,
        swingSec: 1.05,
        hoverSec: 0.34,
        hoverScale: 1.014,
        lowerSec: 0.42,
        shadowRest: 0.24,
        shadowLift: 0.4,
        shadowHover: 0.44,
        shadowLower: 0.26,
      },

      // d. NEEDLE DROP: soft thump → quiet crackle → clip.
      needle: {
        crackleStartDelaySec: 0.07,
        clipStartDelaySec: 0.2,
        trackingDelaySec: 0.35,
      },

      // e. The arm drifts gently inward while the groove turns.
      tracking: {
        durationSec: 28,
        inwardFraction: 0.028, // of the record radius, toward the label
      },
    },

    // Conic highlight. The gradient stays fixed in screen space while the
    // record/label rotate underneath it (the rotor lives in the SVG below).
    sheen: {
      opacity: 0.82,
      angleDeg: 208,
      maskInnerPct: 36.5,
      maskOuterPct: 97,
      stops: [
        [0, "rgba(255, 255, 255, 0)"],
        [22, "rgba(243, 230, 209, 0.17)"],
        [54, "rgba(255, 255, 255, 0)"],
        [146, "rgba(255, 255, 255, 0)"],
        [170, "rgba(243, 230, 209, 0.1)"],
        [196, "rgba(255, 255, 255, 0)"],
        [360, "rgba(255, 255, 255, 0)"],
      ] as [number, string][],
    },

    // Tiny invented label copy — no real label, artist or brand.
    label: {
      image: "/img/golden-brown-label.jpg",
      title: "VELVET HOURS",
      side: "SIDE A · 33.3 RPM",
      footer: "for you, always",
    },

    audio: {
      busGain: 1,
      // First clip. Drop the file at public/audio/golden-brown.mp3; both ends
      // are editable positions on the source clip. Set fadeOutMs to 0 for a
      // hard segment end; it is the fade applied as the segment ends.
      // Shared with the Golden Brown scene (src/songs/goldenBrown/clip.ts):
      // edit src/startSec/endSec/fades there so both sections stay in sync.
      clip: { ...GOLDEN_BROWN_CLIP },
      // Soft motor hum — sustained partials through a low-pass, faded in during spin-up.
      motor: {
        gain: 0.055,
        fadeInMs: 1500,
        lowpassHz: 520,
        partials: [
          { hz: 55, type: "sine", gain: 0.55 },
          { hz: 110, type: "triangle", gain: 0.22 },
          { hz: 165, type: "sine", gain: 0.08 },
          { hz: 220, type: "sine", gain: 0.03 },
        ] as { hz: number; type: OscillatorType; gain: number }[],
      },
      // Needle contact: a short low thump with a tiny dust tick.
      needle: {
        thumpHzStart: 92,
        thumpHzEnd: 44,
        thumpDurationMs: 240,
        thumpGain: 0.26,
        tickHighpassHz: 1600,
        tickGain: 0.035,
        tickDurationMs: 14,
      },
      // Light vinyl surface noise + intermittent noise bursts, looped quietly.
      crackle: {
        bedGain: 0.085,
        bedFadeInMs: 380,
        bedDurationSec: 2.8,
        hiss: 0.012,
        popsPerSecond: 16,
        highpassHz: 650,
        lowpassHz: 6200,
        burstIntervalMs: 180,
        burstChance: 0.55,
        burstGain: 0.085,
        burstHighpassHz: 1400,
        burstLowpassHz: 5200,
        burstDurationMs: 18,
      },
    },
  },

  // ---------------------------------------------------------------- VISUALS
  // The only illustrated moments in the sequence. The drawings live in
  // src/wish/visuals/art.ts; each one's motion is in its own file next to it.
  // "Beats" are beats of the audio bed: the key moment of every visual (the
  // fingertips touching, the flash, the word landing, the bang) is on a beat.
  visuals: {
    /** Two hands form a heart while the screen changes after "…the reason why." */
    hands: {
      enterBeats: 2, // glide in; the fingertips touch exactly on a beat
      holdBeats: 2, // how long the heart is held (2 beats = 1.25 s)
      pulseBeat: 1, // beats after contact that the pulse lands
      exitBeats: 1, // withdrawal
      wordsAt: 0.85, // share of the withdrawal after which the next sentence starts
      span: 1.15, // wrist-to-wrist width as a share of the screen width (over 1 = wrists just off-screen)…
      maxHeight: 0.5, // …but the hands never get taller than this share of the height
      at: 0.47, // vertical position of the heart (share of the screen height)
      tilt: 13, // degrees the hands are opened while they travel
      press: 5, // how far the fingertips push into each other on contact (design units)
      pulse: 1.05, // size of the pulse
      skin: C.cream,
      shade: C.liquidEdge, // skin is shaded toward this
      sleeve: C.liquid,
      cuff: C.maroon,
    },
    /** A camera is tossed up beside "photus"; the word appears as the flash fires. */
    camera: {
      word: "photus",
      size: 0.3, // camera width as a share of the shorter screen side
      minSize: 96, // px
      riseBeats: 1, // launch → apex (the flash is on the beat, the toss one beat earlier)
      hang: 0.16, // seconds it hangs at the apex after the flash
      fall: 0.5, // seconds to drop back out
      spin: 200, // degrees it turns on the way up
      drift: 0.5, // sideways travel over the whole toss, as a share of the screen width
      flash: 0.85, // peak opacity of the white flash
      flashOut: 0.36, // seconds the flash takes to clear
      clickSound: true, // quiet synthesized shutter click with the flash
    },
    /** A film reel rolls across under "bhideos"; the word lands as it passes. */
    reel: {
      word: "bhideos",
      lead: 0.25, // extra seconds before the word, so the reel has room after the camera
      size: 0.24, // reel diameter as a share of the shorter screen side…
      minEm: 1.5, // …but never smaller than this many em of the word
      duration: 1.7, // seconds for the reel and its film to cross and leave
      accel: 0.4, // 0 = constant speed · higher = slower in, faster out
      segments: 3, // lengths of film trailing behind
      hop: 0.16, // hop as it passes the word (share of the diameter)
    },
    /** A burst goes off behind "banger"; the word comes out of it. */
    burst: {
      word: "banger",
      anticipate: 0.1, // seconds the spark gathers before the bang
      life: 0.42, // seconds from the bang until everything has faded
      radius: 0.75, // final ring radius as a share of the word's width…
      maxRadius: 2.2, // …capped at this many em
      shards: 16,
    },
  },
};
