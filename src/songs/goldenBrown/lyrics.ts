import gsap from "gsap";
import { rgba, textFromBg } from "../../engine/color";
import { E, type TL } from "../../wish/context";
import { buildStack } from "../../wish/stack";
import { GOLDEN_BROWN as GB, wordTimes, type ResolvedCues } from "./config";

/**
 * LYRICS — the site's own stacking kinetic-typography engine (src/wish/stack.ts):
 * heavy display font, left-weighted staggered lines, no tilting, word-by-word.
 * Each word is re-timed to its lyric time (tapped, or spread evenly), the ink
 * is derived from the scene's sky tone, and every line sits in its scene's
 * lyricSafeRect (open sky), then clears before the next line.
 */
export function buildLyrics(master: TL, host: HTMLElement, cues: ResolvedCues, size: { w: number; h: number }) {
  const lines = [cues.l1, cues.l2, cues.l3, cues.l4, cues.l5, cues.l6, cues.l7, cues.l8].sort((a, b) => a.start - b.start);
  lines.forEach((line, i) => {
    const words = line.text.split(" ").filter(Boolean);
    if (!words.length) return;
    const act1Spec=GB.lineText[line.id];
    const spec=act1Spec ? GB.text[act1Spec] : GB.act2.text[line.id==="LINE_5" ? "wide" : line.id==="LINE_6" ? (size.w<size.h?"closePortrait":"close") : "pair"];
    const r = spec.lyricSafeRect;
    const box = { x: r.x * size.w, y: r.y * size.h, w: r.w * size.w, h: r.h * size.h };
    const scratch = gsap.timeline();
    const stack = buildStack(scratch, line.start, host, words.join(" "), box, { emphasis: line.emphasis ?? {} });

    const ink = spec.ink === "dark" ? textFromBg(spec.sky, false, GB.inkAlpha) : rgba(spec.sky, GB.inkAlpha);
    const em = spec.ink === "dark" ? textFromBg(spec.sky, true, Math.min(1, GB.inkAlpha + 0.08)) : rgba("#FFFFFF", Math.min(1, GB.inkAlpha + 0.08));
    stack.el.style.setProperty("--wish-fg", ink);
    stack.el.style.setProperty("--wish-fg-em", em);
    stack.el.classList.add(spec.ink === "light" ? "gb-ink-light" : "gb-ink-dark");
    stack.el.dataset.line=line.id;

    // re-time each word to the lyric (keeps the engine's entrance look)
    const times = wordTimes(line);
    stack.words.forEach((w, k) => {
      const at = times[k] ?? line.start;
      scratch.getTweensOf(w).forEach((tw) => tw.startTime(at));
    });

    const next = lines[i + 1];
    const clearAt = next && line.id!=="LINE_4" ? Math.max(line.start + 0.5, Math.min(line.end + 0.45, next.start - 0.08)) : line.end + 0.6;
    scratch.to(stack.el, { opacity: 0, y: -12, duration: 0.3, ease: E.out }, clearAt - 0.3);
    master.add(scratch, 0);
  });
}
