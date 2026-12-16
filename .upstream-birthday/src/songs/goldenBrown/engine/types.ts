import type { Layer, View } from "./layers";

/** World units: 1 = viewport height. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Camera centre (for parallax factor 1), lens zoom and push-in (scales near layers more). */
export interface Cam {
  x: number;
  y: number;
  zoom: number;
  push: number;
}

/** The range a shot's camera can travel (f = 1 coordinates), used to size layers. */
export interface Extents {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  zMin: number;
  look: number;
}

/** Values tweened by the master GSAP timeline (driven by the audio clock). */
export interface SceneState {
  white: number;
  roll: number;
  girlPush: number;
  knightPush: number;
  slide: number;
  pull: number;
  honey: number;
  headTurn: number;
  halo: number;
  rays: number;
  swirl: number;
  look: number;
  endWhite: number;
  mist: number;
}

export interface QualityLevel {
  level: number;
  particles: number;
  grass: number;
  flowers: number;
  secondary: boolean;
  renderScale: number;
}

export interface FrameCtx {
  t: number; // scene time (seconds, clip-relative)
  lt: number; // time since the current shot was cut in
  cam: Cam;
  view: View;
  st: SceneState;
  q: QualityLevel;
  reduced: boolean;
  motion: number; // ambient motion amplitude (1, or small when reduced)
  wind: number;
}

export type DrawFn = (g: CanvasRenderingContext2D, fc: FrameCtx, vis: Rect, alpha: number) => void;

export interface LayerDrawable {
  kind: "layer";
  layer: Layer;
  alpha?: (fc: FrameCtx) => number;
  blend?: GlobalCompositeOperation;
  minZoom?: number;
}

export interface LiveDrawable {
  kind: "live";
  f: number;
  draw: DrawFn;
  alpha?: (fc: FrameCtx) => number;
  blend?: GlobalCompositeOperation;
  minZoom?: number;
  /** Skipped at the lowest quality level. */
  secondary?: boolean;
}

export type Drawable = LayerDrawable | LiveDrawable;

export interface Shot {
  id: string;
  drawables: Drawable[];
  extents: Extents;
}
