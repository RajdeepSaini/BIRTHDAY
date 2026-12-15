import { CONFIG, type FontKey } from "../../config";
import { GOLDEN_BROWN_CLIP } from "./clip";

/**
 * ============================================================================
 *  GOLDEN BROWN — every timestamp, colour, size and cue for the song scene.
 *
 *  - ALL TIMES ARE SECONDS RELATIVE TO THE START OF THE TRIMMED CLIP
 *    (GOLDEN_BROWN_CLIP.startSec in ./clip.ts).
 *  - Use the tapper (open the site with #tapper) to record leadInBeats and
 *    lyric times, then paste its "Copy JSON" output over the values below.
 *  - Cues set to `null` are derived from the lyric times (see resolveCues).
 *
 *  The default timings were estimated by analysing the supplied recording
 *  (bar period ≈ 2.085 s, vocal entry ≈ 21.0 s). They are close but not
 *  tapped — tap them for frame-perfect sync.
 * ============================================================================
 */

const C = CONFIG.colors;

export type LineId = "LINE_1" | "LINE_2" | "LINE_3" | "LINE_4";

export interface LyricLine {
  id: LineId;
  /** Paste the line here exactly as it should appear. */
  text: string;
  start: number;
  end: number;
  /** Optional per-word start times (one per space-separated word). */
  words?: number[];
  /** Optional emphasis words (key = word without punctuation), rendered larger. */
  emphasis?: Record<string, { font?: FontKey }>;
}

/** Fractions of the viewport (0–1). */
export interface FracRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** "dark" = ink derived from the sky tone (for text over open sky);
 *  "light" = the sky's own light tone (for text over shade/leaves). */
export type InkMode = "dark" | "light";

export interface SceneTextSpec {
  lyricSafeRect: FracRect;
  ink: InkMode;
  /** Sky tone the ink is derived from. */
  sky: string;
}

export const GOLDEN_BROWN = {
  clip: GOLDEN_BROWN_CLIP,

  /** Beat-based changes (and lyric cuts) fire this many ms early to cover audio output latency. */
  earlyMs: 40,

  /**
   * One timestamp per bar: the extra lead-in beat before each group of three
   * regular beats. The landscape changes on each of these (until LINE_1).
   */
  leadInBeats: [0.65, 2.735, 4.82, 6.905, 8.99, 11.075, 13.16, 15.245, 17.33, 19.415] as number[],

  /**
   * Four lines. Replace each "LINE ONE" etc. with your text ([PASTE LINE HERE]).
   * `words` is optional; without it the words are spread evenly across the line.
   */
  lyrics: [
    { id: "LINE_1", text: "LINE ONE", start: 21.0, end: 24.3 },
    { id: "LINE_2", text: "LINE TWO", start: 24.75, end: 28.2 },
    { id: "LINE_3", text: "LINE THREE", start: 28.5, end: 32.4 },
    { id: "LINE_4", text: "LINE FOUR", start: 32.6, end: 36.2 },
  ] as LyricLine[],

  /** Share of a line over which words are spread when `words` is missing. */
  wordSpread: 0.8,

  // ------------------------------------------------------------------- CUES
  // null = derived from the lyric times (see resolveCues below).
  cues: {
    whiteFadeStart: 0, // the clip starts → overexposure blooms over the turntable
    whiteFadeDuration: 1.2,
    rollDownStart: 1.2, // camera begins tilting down from the glowing sky
    rollDownDuration: 3.6, // lands on C1 (≈ the 3rd lead-in beat by default)
    whiteRevealDuration: 1.25, // the white thins while the roll starts
    /** Lead-in beats before this time do not switch compositions (null = roll end + 0.4 s). */
    firstSwitchAfter: null as number | null,
    bloomMs: 180, // the cut transition: one consistent bloom of light
    bloomPeak: 0.86,
    holdPushIn: 0.03, // slow push-in during each hold (3 %)
    knightStart: null as number | null, // = LINE_2.start
    knightMidRatio: 0.5, // where within LINE_2 the camera slide begins
    slideDuration: null as number | null, // = LINE_2.end − midpoint (ends exactly on LINE_2.end)
    arrivalGlowLead: 0.9, // the halo/rays start swelling this long before arrival
    pullbackStart: null as number | null, // = LINE_3.start
    pullbackEnd: null as number | null, // = LINE_4.end
    honeyStart: null as number | null, // = LINE_3.start
    honeyDuration: 3.0,
    headTurnStart: null as number | null, // = LINE_3.start + 0.5
    headTurnDuration: 2.4,
    endBloom: null as number | null, // = clip.fadeOutMs / 1000
  },

  // ---------------------------------------------------------------- PALETTE
  // Tied to the site palette (CONFIG.colors): cream, gold, pink, wine, maroon.
  palette: {
    // Sky: warm cream → peach → soft gold.
    skyZenith: "#F4E8D4",
    skyHigh: "#F7DFC2",
    skyPeach: "#F6CBA4",
    skyGold: "#F2BF78",
    skyHorizon: "#FFE5AE",
    sunCore: "#FFFCF2",
    sunGlow: "#FFE09A",
    haze: "#FCEACB",
    cream: C.cream,
    gold: C.gold,
    pink: C.liquidEdge,
    rose: "#C8486A",
    wine: C.wine,
    maroon: C.maroon,
    // Greens: deep emerald → sage → sunlit lime-gold.
    emeraldDeep: "#113727",
    emerald: "#1D5539",
    forest: "#2D6741",
    leaf: "#4A8749",
    sage: "#8CAB78",
    sageLight: "#B5C58D",
    lime: "#D3D07B",
    sunlit: "#E8DD93",
    // Distant, atmospheric greens.
    far1: "#D9D6B0",
    far2: "#C3C99E",
    far3: "#A7BC8A",
    // Flowers.
    petalPink: "#EC9DB0",
    petalRose: "#D35C7D",
    petalCream: "#FFF5E3",
    petalGold: "#EDBE4E",
    petalWine: "#7E2340",
    petalBlush: "#F7CDD3",
    // Light.
    light: "#FFD98A",
    lightWarm: "#FFC468",
    shade: "#1E3328",
    // "Golden brown" honey grade (LINE_3–4).
    honey: "#D9A055",
    honeyDeep: "#9A6026",
    honeyGlow: "#FFB75C",
    // Characters.
    silhouette: "#231915",
    girlRim: "#FFE7B4",
    steel: "#1B2522",
    steelLight: "#56655B",
    knightRim: "#FFDFA0",
    cape: C.wine,
    plume: C.liquid,
  },

  // ----------------------------------------------------------- LYRIC SPACES
  // Text sits in negative space (sky), never over the characters.
  text: {
    girl: { lyricSafeRect: { x: 0.08, y: 0.07, w: 0.84, h: 0.3 }, ink: "dark", sky: "#F7DFC2" },
    knight: { lyricSafeRect: { x: 0.08, y: 0.05, w: 0.84, h: 0.24 }, ink: "light", sky: "#FFF1D2" },
    wide: { lyricSafeRect: { x: 0.36, y: 0.06, w: 0.58, h: 0.24 }, ink: "dark", sky: "#F3C88A" },
  } as Record<"girl" | "knight" | "wide", SceneTextSpec>,
  /** Which text spec each line uses. */
  lineText: { LINE_1: "girl", LINE_2: "knight", LINE_3: "wide", LINE_4: "wide" } as Record<LineId, "girl" | "knight" | "wide">,
  /** Lyric ink opacity (translucent, part of the world). */
  inkAlpha: 0.84,

  // -------------------------------------------------------------- THE WORLD
  // One wide world: knight under his tree on the left, the girl on the plain
  // to the right. Units: 1 = viewport height.
  world: {
    /** Knight → girl distance = max(minDistance, aspect × distancePerAspect). */
    minDistance: 1.3,
    distancePerAspect: 1.55,
    groundY: 0.36,
    knightHeight: 0.42,
    girlHeight: 0.235,
    girlGroundY: 0.345,
    /** Cameras (zoom = lens zoom; y = view centre). */
    girlWideZoom: 0.8,
    girlWideScreenY: 0.71, // where her base sits on screen (0 top – 1 bottom)
    knightZoom: 1.0,
    knightPushZoom: 1.09,
    knightScreenX: 0.3, // share of the width where he stands
    arriveZoom: 1.13,
    arriveScreenY: 0.75,
    /** Pull-back: how much of the screen width the knight→girl span fills. */
    wideSpanFill: 0.78,
    wideGroundScreenY: 0.76,
  },

  // ------------------------------------------------------------ INTERACTION
  interaction: {
    lookRange: 0.06, // ± share of the view the parallax camera can be shifted
    lookEase: 0.06, // per-frame follow (0–1)
    lookReturnSec: 3.5, // drifts home after the finger lifts
    tapBurst: 16, // petals per tap
    tiltGain: 1 / 28, // degrees → look offset
  },

  // -------------------------------------------------------------- PARTICLES
  particles: {
    petals: 34,
    motes: 64,
    swirlMotes: 48,
    butterflies: 3,
    tapPool: 96,
    reducedFactor: 0.3,
  },

  // ---------------------------------------------------------------- QUALITY
  quality: {
    renderDprCap: 2,
    layerDprCap: 1.5,
    /** Max pixels per pre-rendered layer canvas (soft layers are upscaled). */
    layerPixelBudget: 4_200_000,
    lowFps: 45,
    sampleFrames: 50,
  },

  seeds: { c1: 101, c2: 202, c3: 303, c4: 404, c5: 505, c6: 606, world: 707 },

  dev: {
    /** Dev tools (?t=…, scrubber) are on in `npm run dev`, or with ?dev in any build. */
    queryFlag: "dev",
  },
};

export type GoldenBrownConfig = typeof GOLDEN_BROWN;
export type Palette = typeof GOLDEN_BROWN.palette;

export interface ResolvedCues {
  early: number;
  beats: number[]; // effective switch times (already early-shifted), within the intro
  whiteStart: number;
  whiteFull: number;
  rollStart: number;
  rollEnd: number;
  whiteRevealEnd: number;
  firstSwitchAfter: number;
  bloom: number;
  bloomPeak: number;
  holdPushIn: number;
  l1: LyricLine;
  l2: LyricLine;
  l3: LyricLine;
  l4: LyricLine;
  cutL1: number; // early-shifted
  cutL2: number;
  knightStart: number;
  mid: number;
  slideEnd: number;
  arrivalGlowStart: number;
  pullStart: number;
  pullEnd: number;
  honeyStart: number;
  honeyDuration: number;
  headTurnStart: number;
  headTurnDuration: number;
  endStart: number;
  endBloom: number;
  complete: number;
  /** Every hard cut (for the bloom transition). */
  cuts: number[];
}

const byId = (cfg: GoldenBrownConfig, id: LineId): LyricLine => {
  const line = cfg.lyrics.find((l) => l.id === id);
  if (line) return line;
  const i = Number(id.slice(-1)) - 1;
  return cfg.lyrics[i] ?? { id, text: id, start: 20 + i * 4, end: 23.5 + i * 4 };
};

/** Turns the editable cues into absolute times. Pure; safe to call on every rebuild. */
export function resolveCues(cfg: GoldenBrownConfig = GOLDEN_BROWN): ResolvedCues {
  const c = cfg.cues;
  const early = Math.max(0, cfg.earlyMs) / 1000;
  const l1 = byId(cfg, "LINE_1");
  const l2 = byId(cfg, "LINE_2");
  const l3 = byId(cfg, "LINE_3");
  const l4 = byId(cfg, "LINE_4");

  const rollStart = c.rollDownStart;
  const rollEnd = rollStart + Math.max(0.3, c.rollDownDuration);
  const firstSwitchAfter = c.firstSwitchAfter ?? rollEnd + 0.4;
  const cutL1 = l1.start - early;
  const beats = [...cfg.leadInBeats]
    .sort((a, b) => a - b)
    .map((b) => b - early)
    .filter((b) => b >= firstSwitchAfter && b < cutL1 - 0.25);

  const knightStart = c.knightStart ?? l2.start;
  const l2Dur = Math.max(0.4, l2.end - knightStart);
  let mid = knightStart + l2Dur * Math.min(0.9, Math.max(0.1, c.knightMidRatio));
  if (c.slideDuration != null) mid = Math.max(knightStart + 0.2, l2.end - c.slideDuration);
  const slideEnd = l2.end;

  const pullStart = c.pullbackStart ?? l3.start;
  const pullEnd = Math.max(pullStart + 0.5, c.pullbackEnd ?? l4.end);
  const endStart = l4.end;
  const endBloom = c.endBloom ?? cfg.clip.fadeOutMs / 1000;

  return {
    early,
    beats,
    whiteStart: c.whiteFadeStart,
    whiteFull: c.whiteFadeStart + c.whiteFadeDuration,
    rollStart,
    rollEnd,
    whiteRevealEnd: rollStart + c.whiteRevealDuration,
    firstSwitchAfter,
    bloom: c.bloomMs / 1000,
    bloomPeak: c.bloomPeak,
    holdPushIn: c.holdPushIn,
    l1,
    l2,
    l3,
    l4,
    cutL1,
    cutL2: knightStart - early,
    knightStart,
    mid,
    slideEnd,
    arrivalGlowStart: slideEnd - c.arrivalGlowLead,
    pullStart,
    pullEnd,
    honeyStart: c.honeyStart ?? l3.start,
    honeyDuration: c.honeyDuration,
    headTurnStart: c.headTurnStart ?? l3.start + 0.5,
    headTurnDuration: c.headTurnDuration,
    endStart,
    endBloom,
    complete: endStart + endBloom,
    cuts: [...beats, cutL1, knightStart - early],
  };
}

/** Per-word start times: tapped values when present, otherwise spread evenly. */
export function wordTimes(line: LyricLine, spread = GOLDEN_BROWN.wordSpread): number[] {
  const words = line.text.split(" ").filter(Boolean);
  if (line.words && line.words.length >= words.length) return line.words.slice(0, words.length);
  const span = Math.max(0.2, (line.end - line.start) * spread);
  return words.map((_, k) => line.start + (span * k) / Math.max(1, words.length));
}
