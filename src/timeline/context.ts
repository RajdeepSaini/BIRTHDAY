import type { Confetti } from "../engine/confetti";
import type { Stage } from "../engine/stage";
import type { StageStore } from "../engine/store";

/** DOM nodes the beats animate. Queried once in IntroScene. */
export interface IntroRefs {
  scene: HTMLElement;
  ghost: HTMLElement; // wrapper of the giant faint headline
  ghostStack: HTMLElement; // glitch stack inside the ghost
  main: HTMLElement; // container of the main headline
  wordStacks: HTMLElement[]; // one glitch stack per word
  bars: HTMLElement[]; // one redaction bar per word
  ringsWrap: HTMLElement; // SVG concentric birthday rings + seal wrapper
  rings: HTMLElement[]; // each concentric ring group (rotated + staggered)
  seal: HTMLElement | null; // center seal disc framing HAPPY BIRTHDAY
}

/** Everything a beat needs. Beats never touch React. */
export interface IntroCtx {
  refs: IntroRefs;
  store: StageStore;
  stage: Stage;
  confetti: Confetti;
  reduced: boolean;
}
