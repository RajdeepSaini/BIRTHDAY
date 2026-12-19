import { CONFIG, WISH, type Emphasis, type SentenceSpec } from "../config";
import { E, el, makeScreen, onGrid, px, type Box, type Screen, type TL, type WishCtx } from "./context";
import { enterScreen } from "./resets";

/**
 * STACK TYPOGRAPHY ENGINE — editorial, left-aligned blocks.
 * A sentence is broken into short lines of 1–3 words. Each line gets its own
 * slight horizontal indent and its own size; emphasis words are noticeably
 * larger. Words appear one by one in speech rhythm and stay. The camera drifts
 * in very slowly while the block builds. Lines are always perfectly horizontal.
 */

const S = WISH.speech;
const T = WISH.type;
const HEAVY = CONFIG.fonts.heavy.family;

/** How long a word "takes to say": short words fast, emphasis slower, pauses at punctuation. */
export function wordTime(text: string, em?: Emphasis): number {
  const letters = text.replace(/[^A-Za-z]/g, "").length;
  let d = (S.base + S.perChar * letters) * (em ? S.emphasis : 1);
  if (/,$/.test(text)) d += S.comma;
  else if (/[.!?]$/.test(text)) d += S.stop;
  return d;
}

/** Natural text widths at 100px, read in a single layout pass. */
export function measure(host: HTMLElement, items: { text: string; family: string }[]): number[] {
  const box = el("div", "wish-measure", host);
  const spans = items.map((it) => {
    const s = el("span", "", box, it.text);
    s.style.fontFamily = it.family;
    s.style.fontSize = "100px";
    s.style.lineHeight = "1";
    return s;
  });
  const out = spans.map((s) => s.getBoundingClientRect().width || 46 * (s.textContent?.length ?? 1));
  box.remove();
  return out;
}

interface Tok {
  text: string;
  key: string;
  em?: Emphasis;
  w100: number; // natural width at 100px in the heavy font
}

/**
 * A timing cue for one word (keyed like `emphasis`). It changes WHEN the word
 * lands and how it arrives; it never changes where the word sits or its size.
 */
export interface WordCue {
  lead?: number; // extra seconds of pause before the word
  grid?: number; // hold the word for the audio grid: 1 = next beat, 2 = next half-beat
  from?: gsap.TweenVars; // replaces the word's default entrance start state
}

/** Where and when a word lands. `screen` is in screen px at that moment; `local` is inside the cluster. */
export interface WordSpot {
  el: HTMLSpanElement;
  time: number;
  fs: number; // font size, px (unscaled)
  scale: number; // the cluster's push-in at that moment
  local: Box;
  screen: Box;
}

export interface Stack {
  el: HTMLDivElement;
  words: HTMLSpanElement[];
  end: number;
  timeOf: (key: string) => number;
  spot: (key: string) => WordSpot | null;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function keyOf(t: string) {
  return t.replace(/[^A-Za-z']/g, "");
}

/** Break words into short lines of 1–3 words for an editorial, staggered feel. */
function autoLines(toks: Tok[], portrait = false): Tok[][] {
  const out: Tok[][] = [];
  let i = 0;
  while (i < toks.length) {
    const a = toks[i];
    const b = toks[i + 1];
    const c = toks[i + 2];
    const left = toks.length - i;
    let take = left <= 3 ? left : 2;
    if (a.em && left > 1 && (portrait || (b && !b.em))) take = 1; // let emphasis words own their line in portrait
    else if (b?.em && left > 2 && portrait) take = 1; // don't pair a setup word onto the next emphasis line in portrait
    else if (left === 4) take = 2; // avoid a single trailing word
    else if (!portrait && b && c && !a.em && !b.em && !c.em && (a.text + b.text + c.text).length <= 15) take = 3;
    out.push(toks.slice(i, i + take));
    i += take;
  }
  return out;
}

const INDENTS = [0];
const SIZES = [1];

export interface BuildStackOpts {
  emphasis: Record<string, Emphasis>;
  /** Override the automatic 1–3 word line breaking (e.g. scene 1). */
  lines?: string[][];
  /** Base size multiplier (used when the block shares a screen). */
  scale?: number;
  /** Per-word timing cues, for words that wait on a visual. */
  cues?: Record<string, WordCue>;
  /** Snaps a scene-local time to the audio grid (needed by cues that use `grid`). */
  snap?: (t: number, div: number) => number;
}

export function buildStack(
  tl: TL,
  at: number,
  host: HTMLElement,
  text: string,
  box: Box,
  opts: BuildStackOpts,
): Stack {
  const toks: Tok[] = text.split(" ").map((t) => {
    const key = keyOf(t);
    return { text: t, key, em: opts.emphasis[key], w100: 0 };
  });

  // measure every word exactly as it will be drawn: same class as the real words, so capitals,
  // tracking and weight are included (natural width at 100px; the spans are invisible and removed)
  const spans = toks.map((t) => {
    const s = el("span", "wish-word", host, t.text);
    s.style.fontFamily = HEAVY;
    s.style.fontSize = "100px";
    return s;
  });
  spans.forEach((s, i) => {
    const raw = s.getBoundingClientRect().width || 46 * toks[i].text.length;
    // reserve horizontal room when trailing "!!!" will be split & spaced out
    toks[i].w100 = raw + (/!{2,}$/.test(toks[i].text) ? 46 : 0);
  });
  spans.forEach((s) => s.remove());

  const portrait = box.h > box.w * 1.15;
  // resolve line groups: explicit (e.g. scene 1) or automatic 1–3 word breaks
  let resolved: Tok[][];
  if (opts.lines) {
    const pool = [...toks];
    resolved = opts.lines.map((line) =>
      line.map((w) => {
        const i = pool.findIndex((t) => t.text === w);
        return i >= 0 ? pool.splice(i, 1)[0] : { text: w, key: keyOf(w), em: opts.emphasis[keyOf(w)], w100: 46 * w.length };
      }),
    );
  } else {
    resolved = autoLines(toks, portrait);
  }

  const indentStep = box.w * T.indent;
  const scale = opts.scale ?? 1;
  const rowGap = portrait ? T.rowGap * 1.35 : T.rowGap;

  // compute a base font size so the widest line fills box.w cleanly AND total height fits box.h
  let base = (box.w / 8) * scale;
  const targetW = box.w * (portrait ? 0.94 : 0.96) * scale;
  for (let iter = 0; iter < 2; iter++) {
    let lineMaxW = 0;
    resolved.forEach((line, li) => {
      const ls = base * SIZES[li % SIZES.length];
      const indent = INDENTS[li % INDENTS.length] * indentStep;
      const w = line.reduce((a, tok, i) => a + (tok.w100 * (tok.em ? ls * 1.35 : ls)) / 100 + (i ? T.gap * ls : 0), 0);
      lineMaxW = Math.max(lineMaxW, indent + w);
    });
    if (lineMaxW > 0) base *= Math.min(2.4, targetW / lineMaxW);
  }
  const unitH = resolved.reduce((acc, line, li) => {
    const maxMul = line.some((tok) => tok.em) ? 1.35 : 1;
    const maxFs1 = SIZES[li % SIZES.length] * maxMul;
    return acc + maxFs1 * T.lead + (li < resolved.length - 1 ? maxFs1 * rowGap : 0);
  }, 0);
  if (unitH > 0 && base * unitH > box.h) base = box.h / unitH;

  const cluster = el("div", "wish-cluster", host);
  cluster.style.transformOrigin = "0% 0%";

  const words: HTMLSpanElement[] = [];
  const times: number[] = [];
  const spots: { key: string; el: HTMLSpanElement; time: number; fs: number; x: number; y: number; w: number }[] = [];
  let y = 0;
  let t = 0;
  let maxW = 0;

  resolved.forEach((line, li) => {
    const ls = base * SIZES[li % SIZES.length];
    const indent = INDENTS[li % INDENTS.length] * indentStep;
    const maxFs = ls * (line.some((tok) => tok.em) ? 1.35 : 1);
    const lineH = maxFs * T.lead;
    let x = indent;
    line.forEach((tok) => {
      const em = tok.em;
      const fs = em ? ls * 1.35 : ls;
      const wordY = y + (maxFs - fs) * T.baseline;
      const w = el("span", "wish-word", cluster, tok.text);
      Object.assign(w.style, {
        left: px(x),
        top: px(wordY),
        fontSize: px(fs),
        lineHeight: px(fs * T.lead),
        fontFamily: HEAVY,
        color: "var(--wish-fg)",
      });
      if (em) {
        w.style.color = "var(--wish-fg-em)";
        w.dataset.em = "1";
      }
      const wordX = x;
      x += (tok.w100 * fs) / 100 + T.gap * fs;

      // a cue can make a word wait (for a visual, for the beat); without one the timing is unchanged
      const cue = opts.cues?.[tok.key];
      let t0 = at + t + (em ? 0.05 : 0) + (cue?.lead ?? 0);
      if (cue?.grid && opts.snap) t0 = opts.snap(t0, cue.grid);
      tl.fromTo(w, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "none" }, t0);
      tl.fromTo(
        w,
        cue?.from ?? (em ? { scale: 1.35, yPercent: 8 } : { scale: 0.88, yPercent: 30 }),
        { scale: 1, yPercent: 0, duration: S.wordIn * (em ? 1.2 : 1), ease: em ? E.hit : E.enter },
        t0,
      );
      words.push(w);
      times.push(t0);
      spots.push({ key: tok.key, el: w, time: t0, fs, x: wordX, y: wordY, w: (tok.w100 * fs) / 100 });
      t = t0 - at + wordTime(tok.text, em);
    });
    maxW = Math.max(maxW, x);
    y += lineH + (li < resolved.length - 1 ? maxFs * rowGap : 0);
  });

  const cw = Math.min(maxW, box.w);
  const ch = y;
  // In portrait, centre the block when narrower than box.w; in landscape keep the editorial left anchor
  const left = box.x + (portrait ? Math.max(0, (box.w - cw) / 2) : 0);
  const top = box.y + Math.max(0, (box.h - ch) / 2);
  Object.assign(cluster.style, { left: px(left), top: px(top), width: px(cw), height: px(ch) });

  // very slow camera drift / push-in while the block builds (transform only)
  const dur = Math.max(1, t);
  tl.fromTo(cluster, { scale: 1 }, { scale: T.drift, duration: dur, ease: "none" }, at);

  const spot = (key: string): WordSpot | null => {
    const s = spots.find((r) => r.key === key);
    if (!s) return null;
    const w = s.el.offsetWidth || s.w; // the width as rendered, when the browser can tell us
    const k = 1 + (T.drift - 1) * Math.min(1, Math.max(0, (s.time - at) / dur)); // push-in at that moment
    const h = s.fs * T.lead;
    return {
      el: s.el,
      time: s.time,
      fs: s.fs,
      scale: k,
      local: { x: s.x, y: s.y, w, h },
      screen: { x: left + s.x * k, y: top + s.y * k, w: w * k, h: h * k },
    };
  };

  return {
    el: cluster,
    words,
    end: at + t,
    timeOf: (key) => times[toks.findIndex((k) => k.key === key)] ?? at,
    spot,
    w: cw,
    h: ch,
    cx: left + cw / 2,
    cy: top + ch / 2,
  };
}

export interface SentenceOpts {
  /** Scene-local time of the first word (default: just before the reset finishes). */
  wordsAt?: number;
  /** Words that wait on a visual. */
  cues?: Record<string, WordCue>;
}

/**
 * One sentence = one screen: reset in, stack the words, then rest.
 * Words start before the reset has finished, so there are no dead frames.
 */
export function sentenceScreen(
  ctx: WishCtx,
  tl: TL,
  at: number,
  spec: SentenceSpec,
  opts: SentenceOpts = {},
): { end: number; screen: Screen; stack: Stack } {
  const screen = makeScreen(ctx, spec.theme);
  const d = enterScreen(ctx, tl, at, screen, spec.reset);
  const p = ctx.pad;
  const start = opts.wordsAt ?? at + d * 0.55;
  const portrait = ctx.H > ctx.W * 1.15;
  const box = portrait
    ? { x: p, y: p * 1.3, w: ctx.W - p * 2, h: ctx.H - p * 3.5 }
    : { x: p, y: p * 1.6, w: ctx.W - p * 2, h: ctx.H - p * 3.2 };
  const stack = buildStack(tl, start, screen.inner, spec.text, box, {
    emphasis: spec.emphasis,
    cues: opts.cues,
    snap: (t, div) => onGrid(ctx, t, div),
  });
  return { end: stack.end + spec.hold * ctx.beat, screen, stack };
}
