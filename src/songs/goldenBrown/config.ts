import { CONFIG, type FontKey } from "../../config";
import { GOLDEN_BROWN_CLIP } from "./clip";
import { lineId, lineText, lyricRows, type LineId } from "./lyricText";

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

export type { LineId } from "./lyricText";

export interface LyricTiming {
  id: LineId;
  start: number;
  end: number;
  /** Absolute clip times of phrase entrances after the first phrase. */
  phrases?: number[];
  /** Optional per-word start times (one per space-separated word). */
  words?: number[];
  /** Optional emphasis words (key = word without punctuation), rendered larger. */
  emphasis?: Record<string, { font?: FontKey }>;
}

export interface LyricLine extends LyricTiming {
  text: string;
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

export interface VoyageCamera {
  angle: number;
  radius: number;
  height: number;
  x: number;
  y: number;
  z: number;
  fov: number;
  /** Fractional lens shift, positive right/down. */
  sx: number;
  sy: number;
  portrait: number;
}

export type VoyageShot = "match" | "sailing" | "eyes" | "mast" | "smile" | "coast" | "hands" | "wind" | "hold";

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
   * Text lives in lyrics.txt. Rows without timings are available in the tapper
   * but aren't mounted by either act. The first four cues are unchanged.
   */
  lyrics: [
    { id: "LINE_1", start: 21.0, end: 24.3 },
    { id: "LINE_2", start: 24.75, end: 28.2 },
    { id: "LINE_3", start: 28.5, end: 32.4 },
    { id: "LINE_4", start: 32.6, end: 36.2 },
    { id: "LINE_5", start: 39.8, end: 43.32, phrases: [] },
    { id: "LINE_6", start: 43.86, end: 46.95, phrases: [45.38] },
    { id: "LINE_7", start: 47.72, end: 51.03, phrases: [49.48] },
    { id: "LINE_8", start: 51.51, end: 54.77, phrases: [] },
  ] as LyricTiming[],

  act2: {
    leadInBeats: [39.11, 41.03, 42.98, 44.9, 46.83, 48.82, 50.74, 52.61, 54.59] as number[],
    timing: {
      prepareAt: 4, washLead: 0.48, washTail: 1.3, bloomIn: 0.09, bloomOut: 0.40,
      crossfade: 0.68, breathRate: 1.76, beatWidth: 0.32, establishArrival: 0.66,
      orbitWipeAt: 0.52, orbitPeek: 0.77, coastLead: 0.46, reachDuration: 0.62, windRise: 1.55,
      washCamera: 0.30, washAlign: 0.99, washLook: 0.84,
      boatReveal: [0.36, 0.83], eyesOut: [0.21, 0.53], smileIn: [0.48, 0.79],
      smileOut: [0.04, 0.37], coupleIn: [0.13, 0.47],
    },
    cameras: {
      match: { angle: 0.76, radius: 32, height: 4.1, x: 0, y: 2.75, z: 0, fov: 34, sx: 0.02, sy: 0.035, portrait: 1.08 },
      sail: { angle: 0.56, radius: 19.4, height: 5.3, x: 0, y: 3.15, z: 0, fov: 33, sx: 0.19, sy: 0.035, portrait: 1.62 },
      sailEnd: { angle: 0.90, radius: 17.8, height: 4.8, x: 0, y: 3.14, z: 0, fov: 33, sx: 0.17, sy: 0.03, portrait: 1.64 },
      eyes: { angle: 0.78 - Math.PI, radius: 3.38, height: 3.05, x: 0.0, y: 2.83, z: -1.47, fov: 33, sx: 0.15, sy: 0.087, portrait: 1.28 },
      eyesEnd: { angle: 0.78 - Math.PI, radius: 3.22, height: 3.03, x: 0.0, y: 2.85, z: -1.47, fov: 32, sx: 0.15, sy: 0.087, portrait: 1.31 },
      mast: { angle: 0.78 - Math.PI / 2, radius: 0.83, height: 3.02, x: 0, y: 2.97, z: 0, fov: 41, sx: 0, sy: 0, portrait: 1 },
      smile: { angle: 0.78, radius: 3.38, height: 2.97, x: 0, y: 2.75, z: 1.48, fov: 34, sx: 0.03, sy: 0.045, portrait: 1.29 },
      coast: { angle: 1.12, radius: 12.4, height: 4.36, x: 0.68, y: 2.81, z: 1.28, fov: 35, sx: 0.02, sy: 0.095, portrait: 1.37 },
      hands: { angle: 1.14, radius: 8.75, height: 3.55, x: 0.69, y: 2.65, z: 2.03, fov: 33, sx: 0.01, sy: 0.14, portrait: 1.29 },
      handsEnd: { angle: 1.19, radius: 8.18, height: 3.49, x: 0.69, y: 2.62, z: 2.04, fov: 32, sx: 0.013, sy: 0.152, portrait: 1.34 },
      hold: { angle: 1.31, radius: 7.64, height: 3.37, x: 0.69, y: 2.62, z: 2.04, fov: 32, sx: 0.015, sy: 0.168, portrait: 1.42 },
    } satisfies Record<string, VoyageCamera>,
    staging: {
      eyes: [0, 2.59, -1.47, 1.82] as const,
      smile: [0, 2.53, 1.48, 1.91] as const,
      couple: [0.70, 2.61, 2.08, 3.07] as const,
      closeSoftness: 0.73, lookAngle: 0.034, lookPitch: 0.020,
      sunAngle: 0.86, sunElevation: 0.09, sunRadius: 0.025, smileSunY: 0.34,
      handsSunY: 0.47, coastSunY: 0.42, haloX: 0.5,
    },
    optics: { near: 0.09, seaFarFactor: 2.2, portraitAt: [0.46, 1.15], shiftAt: [0.43, 1], heaveFollow: 0.46 },
    text: {
      wide: { lyricSafeRect: { x: 0.073, y: 0.068, w: 0.42, h: 0.145 }, ink: "dark", sky: "#F7DFC2" },
      close: { lyricSafeRect: { x: 0.071, y: 0.061, w: 0.42, h: 0.133 }, ink: "dark", sky: "#F7DFC2" },
      closePortrait: { lyricSafeRect: { x: 0.071, y: 0.063, w: 0.81, h: 0.136 }, ink: "dark", sky: "#F7DFC2" },
      pair: { lyricSafeRect: { x: 0.071, y: 0.068, w: 0.72, h: 0.141 }, ink: "dark", sky: "#F7DFC2" },
    } satisfies Record<string, SceneTextSpec>,
    wind: { base: 0.78, gust: 0.16, gustRates: [1.83, 0.51], strong: 1.91, matchGrass: 3.1, cape: 0.123, hair: 0.059, dress: 0.108 },
    swell: { base: 1, strong: 1.62, travel: 2.08, roll: 0.52, pitch: 0.60, heave: 0.55, horizonFade: 92 },
    sea: {
      extent: 1080,
      // direction (x, z), angular spatial frequency, amplitude, temporal frequency
      waves: [[0.46, 0.89, 0.55, 0.22, 1.24], [-0.77, 0.63, 0.91, 0.108, 1.7], [0.93, 0.37, 1.56, 0.049, 2.16], [-0.32, 0.95, 2.68, 0.022, 2.79]],
    },
    boat: {
      length: 8.9, halfBeam: 1.38, keel: -0.78, sheer: 1.06, bowRise: 0.66, sternRise: 0.39,
      rake: 0.48, stations: 64, strakes: 10, posts: 13, railHeight: 0.38, railRadius: 0.054,
      mastY: 7.11, mastRadius: 0.133, yardY: 6.06, yardSpan: 5.82,
      sailHeight: 3.31, sailTop: 5.40, sailFoot: 4.58, sailBelly: 1.14, sailPanels: 7,
      pennantLength: 2.04, pennantHeight: 0.38, bowsprit: 1.54, ropeSag: 0.32,
      barrelR: 0.26, barrelH: 0.62, lantern: [0.16, 1.94, -1.89] as const,
    },
    colors: {
      waterDeep: "#274f52", waterTeal: "#507870", waterGold: "#dfaa64", waterShade: "#213f48",
      foam: "#f6e7bd", cloud: "#ffeccd", cloudShade: "#d6ae8e", coast: "#afaf84", cliffs: "#dcc598",
      cedar: "#81482c", timber: "#b57945", grain: "#4c251b", tar: "#462b22",
      bronze: "#d6a660", rope: "#bda077", lantern: "#ffda8a", canvas: "#f5dbab", canvasShadow: "#b98b64",
      spray: "#fff1d3", bird: "#544439", lens: "#ffd791",
    },
    effects: {
      honey: 0.23, extraHoney: 0.20, cutBloom: 0.79, pulse: 0.046, rays: 0.26, gustRays: 0.29,
      spray: 68, petals: 33, birds: 22, tapPool: 96, tapCount: 18, seed: 196,
    },
    quality: { dprCap: 1.5, warmBudgetMs: 3, idleTimeout: 110, fps: 45, sampleFrames: 32,
      levels: [{ grid: 144, scale: 1, fx: 1 }, { grid: 96, scale: 0.81, fx: 0.66 }, { grid: 64, scale: 0.65, fx: 0.4 }],
    },
  },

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
  lineText: { LINE_1: "girl", LINE_2: "knight", LINE_3: "wide", LINE_4: "wide" } as Partial<Record<LineId, "girl" | "knight" | "wide">>,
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
  l5: LyricLine;
  l6: LyricLine;
  l7: LyricLine;
  l8: LyricLine;
  act2: {
    matchStart: number; matchEnd: number; eyesStart: number; turnStart: number;
    turnEnd: number; coastStart: number; handsStart: number; windStart: number; beats: number[];
  };
  complete: number;
  /** Every hard cut (for the bloom transition). */
  cuts: number[];
}

const byId = (cfg: GoldenBrownConfig, id: LineId): LyricLine => {
  const i = Number(id.slice(5)) - 1;
  return { ...(cfg.lyrics.find((l) => l.id === id) ?? { id, start: 20 + i * 4, end: 23.5 + i * 4 }), text: lineText(id) };
};

/** Untimed rows remain selectable, and are exported only once marked. */
export const tapperRows = Array.from({ length: Math.max(lyricRows.length, 8) }, (_, i) => byId(GOLDEN_BROWN, lineId(i + 1)));

/** Turns the editable cues into absolute times. Pure; safe to call on every rebuild. */
export function resolveCues(cfg: GoldenBrownConfig = GOLDEN_BROWN): ResolvedCues {
  const c = cfg.cues;
  const early = Math.max(0, cfg.earlyMs) / 1000;
  const l1 = byId(cfg, "LINE_1");
  const l2 = byId(cfg, "LINE_2");
  const l3 = byId(cfg, "LINE_3");
  const l4 = byId(cfg, "LINE_4");
  const l5 = byId(cfg, "LINE_5");
  const l6 = byId(cfg, "LINE_6");
  const l7 = byId(cfg, "LINE_7");
  const l8 = byId(cfg, "LINE_8");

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
    l5,
    l6,
    l7,
    l8,
    act2: {
      matchStart: Math.max(endStart, l5.start - cfg.act2.timing.washLead),
      matchEnd: Math.min(l6.start - early, l5.start + cfg.act2.timing.washTail),
      eyesStart: l6.start - early,
      turnStart: phraseTime(l6),
      turnEnd: l6.end,
      coastStart: l7.start,
      handsStart: phraseTime(l7),
      windStart: l8.start,
      beats: cfg.act2.leadInBeats.map((beat) => beat - early).sort((a, b) => a - b),
    },
    complete: l8.end,
    cuts: [...beats, cutL1, knightStart - early],
  };
}

function phraseTime(line: LyricLine): number {
  const split = line.phrases?.[0];
  return split != null && split > line.start && split < line.end ? split : (line.start + line.end) / 2;
}

/** Per-word start times: tapped values when present, otherwise spread evenly. */
export function wordTimes(line: LyricLine, spread = GOLDEN_BROWN.wordSpread): number[] {
  const words = line.text.split(" ").filter(Boolean);
  if (line.words && line.words.length >= words.length) return line.words.slice(0, words.length);
  if(line.phrases?.length){
    const commas=words.flatMap((word,i)=>word.endsWith(",")&&i+1<words.length?[i+1]:[]);
    const slices=Math.min(commas.length,line.phrases.length);
    const result:number[]=[];
    let word=0, start=line.start;
    for(let i=0;i<=slices;i++){
      const end=i===slices?line.end:Math.max(start,Math.min(line.end,line.phrases[i]));
      const last=i===slices?words.length:commas[i];
      for(let j=word;j<last;j++) result.push(start+(end-start)*spread*(j-word)/Math.max(1,last-word));
      word=last;start=end;
    }
    return result;
  }
  const span = Math.max(0.2, (line.end - line.start) * spread);
  return words.map((_, k) => line.start + (span * k) / Math.max(1, words.length));
}
