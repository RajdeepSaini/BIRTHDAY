import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { MESSAGE_CONFIG } from "../config";
import {
  clamp,
  clamp01,
  createRng,
  easeInOutSine,
  easeOutCubic,
  invLerp,
  lerp,
  smootherstep,
  smoothstep,
} from "../easing";
import type { BeatComponentProps, BeatFrame, BeatHandle } from "../types";

/**
 * BEAT 8 — "But not even words could contain how much love i felt for you."
 *
 * The exact same message box from Beat 7 cannot hold it:
 *   1. Real, proportionally spaced, word-wrapped Cormorant Garamond words pour
 *      rapidly into the box, filling and crowding past its upper rim.
 *   2. The box glows and swells softly; its top edge yields and the letters
 *      spill over the rim and float away in graceful, buoyant, eased currents
 *      (parting cleanly around the headline — never particle spam).
 *   3. Everything goes quiet and the box sits completely empty.
 *   4. The empty box fades out fully, leaving the line resting softly at
 *      optical center in the quiet dark.
 */

interface OverflowGlyph {
  ch: string;
  wordIndex: number;
  charInWord: number;
  /** Normalised index in the overflow stream (0..1). */
  order: number;
  /** When this letter appears inside the box (0..1 of fill window). */
  appearAt: number;
  /** Release jitter (0..1) combined with row position so top/rim spills first. */
  releaseJitter: number;
  /** Flight duration as fraction of spill window. */
  lifeFrac: number;
  /** Outward horizontal drift target (reference px at 1000px width). */
  driftX: number;
  /** Vertical drift target (negative = rising, slight few spill gracefully sideways/down). */
  driftY: number;
  /** Gentle sinusoidal sway amplitude, frequency, and phase. */
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  /** Soft final rotation in radians. */
  rotEnd: number;
  /** Font size multiplier while drifting. */
  sizeMul: number;
  /** Colour triplet "r,g,b" (cream, warm gold, or sparse soft rose accent). */
  rgb: string;
  /** Subtle italic accent for a few drifting glyphs. */
  italic: boolean;
}

interface LaidOutSlot {
  x: number;
  y: number;
  rowNorm: number; // 0 = topmost (overflowing rim), 1 = bottom
  colNorm: number; // 0 = left, 1 = right
}

function buildOverflowGlyphs(): OverflowGlyph[] {
  const cfg = MESSAGE_CONFIG.beat8;
  const words = cfg.overflowText.trim().split(/\s+/);
  const rng = createRng(20261216);
  const palette = [
    "243, 230, 209", // soft cream
    "255, 226, 162", // sunlit gold
    "223, 170, 100", // warm amber gold
    "217, 118, 142", // sparse project rose accent
  ];

  const list: OverflowGlyph[] = [];
  for (let wi = 0; wi < words.length; wi++) {
    const word = words[wi];
    // Always stop cleanly on a whole-word boundary (never slice a trailing word).
    if (list.length > 0 && list.length + word.length > cfg.maxFloatingGlyphs) break;
    // Give each word a softly shared drift ribbon so letters feel like words
    // gently coming apart on a warm breeze, never random confetti!
    const wordSide = wi % 2 === 0 ? -1 : 1;
    const wordSpread = 0.42 + rng() * 0.88;
    const wordSpillDown = wi % 5 === 3;
    const wordDriftX = wordSide * (105 + wordSpread * 245);
    const wordDriftY = wordSpillDown ? lerp(35, 145, rng()) : -(125 + rng() * 215);
    const wordItalic = rng() < 0.18;
    const wordMid = (word.length - 1) * 0.5;

    for (let ci = 0; ci < word.length; ci++) {
      const ch = word[ci];
      const pick = rng();
      const rgb =
        pick < 0.44
          ? palette[0]
          : pick < 0.78
            ? palette[1]
            : pick < 0.91
              ? palette[2]
              : palette[3];

      // Fan letters of the same word gently apart so they never clump on one pixel.
      const fanX = (ci - wordMid) * 28 + (rng() - 0.5) * 34;
      const fanY = (ci - wordMid) * (wi % 2 === 0 ? -14 : 14) + (rng() - 0.5) * 52;

      list.push({
        ch,
        wordIndex: wi,
        charInWord: ci,
        order: 0,
        appearAt: 0,
        releaseJitter: rng(),
        lifeFrac: 0.44 + rng() * 0.24,
        driftX: wordDriftX + fanX,
        driftY: wordDriftY + fanY,
        swayAmp: 10 + rng() * 20,
        swayFreq: 1.2 + rng() * 1.1,
        swayPhase: rng() * Math.PI * 2,
        rotEnd: (rng() - 0.5) * 0.68,
        sizeMul: 0.92 + rng() * 0.36,
        rgb,
        italic: wordItalic,
      });
    }
  }

  const total = Math.max(1, list.length - 1);
  for (let i = 0; i < list.length; i++) {
    list[i].order = i / total;
    list[i].appearAt = clamp01((i / total) * 0.92);
  }
  return list;
}

/**
 * Measure real proportional word-wrapped coordinates inside the composer box,
 * letting the later lines naturally crowd & brim slightly above the top rim
 * (like a cup overfilling with words!). Cached per `(innerW, innerH, fontPx)`.
 */
function layoutGlyphsInBox(
  ctx: CanvasRenderingContext2D,
  glyphs: readonly OverflowGlyph[],
  innerW: number,
  innerH: number,
  fontPx: number,
): LaidOutSlot[] {
  ctx.font = `500 ${fontPx}px "MsgCormorant", "Cormorant Garamond", Georgia, serif`;
  const spaceW = ctx.measureText(" ").width * 1.05;
  const lineH = fontPx * 1.18;

  // Group glyphs by wordIndex.
  const wordGroups: number[][] = [];
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    if (!wordGroups.length || glyphs[wordGroups[wordGroups.length - 1][0]].wordIndex !== g.wordIndex) {
      wordGroups.push([i]);
    } else {
      wordGroups[wordGroups.length - 1].push(i);
    }
  }

  const rawPos: Array<{ x: number; row: number }> = new Array(glyphs.length);
  let penX = 0;
  let row = 0;
  for (const grp of wordGroups) {
    const wordStr = grp.map((idx) => glyphs[idx].ch).join("");
    const ww = ctx.measureText(wordStr).width;
    if (penX > 0 && penX + ww > innerW) {
      penX = 0;
      row += 1;
    }
    let acc = 0;
    for (const idx of grp) {
      const cw = ctx.measureText(glyphs[idx].ch).width;
      rawPos[idx] = { x: penX + acc + cw * 0.5, row };
      acc += cw;
    }
    penX += ww + spaceW;
  }

  const totalRows = Math.max(1, row + 1);
  // Fit bottom rows inside the box; extra rows stack tightly & brim up over the top rim!
  const visibleRows = Math.max(3, Math.floor(innerH / (lineH * 0.88)));
  const compactLineH = totalRows > visibleRows ? Math.max(fontPx * 0.86, (innerH + 26) / totalRows) : lineH;
  const bottomY = innerH - fontPx * 0.35;
  const startY = Math.min(fontPx * 0.45, bottomY - (totalRows - 1) * compactLineH);

  return rawPos.map((p) => {
    const y = startY + p.row * compactLineH;
    return {
      x: p.x,
      y,
      rowNorm: totalRows > 1 ? p.row / (totalRows - 1) : 0.5,
      colNorm: clamp01(p.x / Math.max(1, innerW)),
    };
  });
}

const Beat8Overflow = forwardRef<BeatHandle, BeatComponentProps>(function Beat8Overflow(
  { beat },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const ambientRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLParagraphElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const boxGlowRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastSizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const layoutCacheRef = useRef<{ key: string; slots: LaidOutSlot[] } | null>(null);
  const metricsRef = useRef({
    phase: "fill",
    visibleGlyphs: 0,
    boxOpacity: 1,
  });

  const glyphs = useMemo(() => buildOverflowGlyphs(), []);

  useImperativeHandle(ref, () => ({
    update(frame: BeatFrame) {
      const cfg = MESSAGE_CONFIG.beat8;
      const { elapsed, duration, layerOpacity, reduced, width, height } = frame;

      const naturalTotal = cfg.spillEndSec + cfg.quietHoldSec + cfg.boxFadeOutSec;
      const pace = Math.min(1, Math.max(0.22, (duration - 1.2) / naturalTotal));

      const fillStart = cfg.fillStartSec * pace;
      const fillEnd = cfg.fillEndSec * pace;
      const spillStart = cfg.spillStartSec * pace;
      const spillEnd = cfg.spillEndSec * pace;
      const quietEnd = spillEnd + cfg.quietHoldSec * pace;
      const fadeEnd = quietEnd + cfg.boxFadeOutSec * pace;

      if (rootRef.current) rootRef.current.style.opacity = layerOpacity.toFixed(4);

      const textIn = smootherstep(0.18, 0.18 + Math.max(0.45, 1.35 * pace), elapsed);
      // Once the empty box fades out fully, gently settle the line to optical center.
      const settle = smootherstep(quietEnd, fadeEnd + 2.2 * pace, elapsed);
      const isMobile = width < 680;
      const settleY = reduced ? 0 : settle * (isMobile ? 74 : 92);
      const enterLift = reduced ? 0 : (1 - easeOutCubic(clamp01(elapsed / (1.4 * pace + 0.1)))) * 8;

      if (lineRef.current) {
        lineRef.current.style.opacity = textIn.toFixed(4);
        lineRef.current.style.transform = `translate3d(0, ${(enterLift + settleY).toFixed(2)}px, 0)`;
      }

      // Box carries seamlessly from Beat 7 (opacity 1 immediately when seamless).
      const boxIn = frame.seamlessFromPrev ? 1 : smootherstep(0, 0.65 * pace, elapsed);
      const boxOut = 1 - smootherstep(quietEnd, fadeEnd, elapsed);
      const boxOpacity = clamp01(boxIn * boxOut);

      // Gentle pressure/swell as the box brims & overflows, then relaxes to quiet empty.
      const pressureIn = smoothstep(fillStart + 0.5 * pace, spillStart + 1.2 * pace, elapsed);
      const pressureOut = 1 - smoothstep(spillStart + 2.6 * pace, spillEnd * 0.8, elapsed);
      const pressure = reduced ? 0 : pressureIn * pressureOut;
      const rimOpen =
        smoothstep(spillStart - 1.15 * pace, spillStart + 0.35 * pace, elapsed) *
        (1 - smoothstep(spillEnd * 0.72, spillEnd, elapsed));

      if (boxRef.current) {
        boxRef.current.style.opacity = boxOpacity.toFixed(4);
        const sx = 1 + pressure * 0.03;
        const sy = 1 + pressure * 0.09;
        boxRef.current.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
        const borderAlpha = lerp(0.18, 0.58, pressure);
        const topAlpha = lerp(borderAlpha, 0.04, rimOpen);
        boxRef.current.style.borderColor = `rgba(255, 217, 138, ${borderAlpha.toFixed(3)})`;
        boxRef.current.style.borderTopColor = `rgba(255, 217, 138, ${topAlpha.toFixed(3)})`;
      }
      if (boxGlowRef.current) {
        boxGlowRef.current.style.opacity = (pressure * 0.95 * boxOpacity).toFixed(4);
      }
      if (sendRef.current) {
        const sendFade = 1 - smoothstep(fillStart + 1.2 * pace, spillStart + 1.0 * pace, elapsed);
        sendRef.current.style.opacity = (0.24 * sendFade).toFixed(3);
      }
      if (ambientRef.current) {
        const amb =
          (0.2 + pressure * 0.5) *
          (1 - smootherstep(quietEnd, fadeEnd + 1.2 * pace, elapsed));
        ambientRef.current.style.opacity = clamp01(amb).toFixed(4);
      }

      // Render overflowing & drifting serif letters on the full-stage canvas.
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(1, Math.round(width));
      const ch = Math.max(1, Math.round(height));
      const canvas = canvasRef.current;
      if (
        lastSizeRef.current.w !== cw ||
        lastSizeRef.current.h !== ch ||
        lastSizeRef.current.dpr !== dpr
      ) {
        lastSizeRef.current = { w: cw, h: ch, dpr };
        if (canvas) {
          canvas.width = Math.round(cw * dpr);
          canvas.height = Math.round(ch * dpr);
        }
      }

      let visibleGlyphs = 0;
      if (canvas && boxRef.current && rootRef.current) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, cw, ch);

          if (elapsed >= fillStart && elapsed <= spillEnd + 0.05) {
            const rootRect = rootRef.current.getBoundingClientRect();
            const boxRect = boxRef.current.getBoundingClientRect();
            const bx = boxRect.left - rootRect.left;
            const by = boxRect.top - rootRect.top;
            const bw = Math.max(140, boxRect.width);
            const bh = Math.max(64, boxRect.height);

            const lineRect = lineRef.current?.getBoundingClientRect();
            const lcx = lineRect ? (lineRect.left + lineRect.right) * 0.5 - rootRect.left : cw * 0.5;
            const lcy = lineRect ? (lineRect.top + lineRect.bottom) * 0.5 - rootRect.top : ch * 0.35;
            const lrx = lineRect ? lineRect.width * 0.5 + 34 : 260;
            const lry = lineRect ? lineRect.height * 0.5 + 24 : 70;

            const padX = isMobile ? 18 : 24;
            const padY = isMobile ? 16 : 18;
            const innerW = Math.max(80, bw - padX * 2 - 26);
            const innerH = Math.max(36, bh - padY * 2);
            const baseFontPx = isMobile ? 18 : 22;

            // Cache proportional word-wrapped layout (quantised to 8px so box-swell doesn't re-wrap!).
            const qW = Math.round(innerW / 16) * 16;
            const qH = Math.round(innerH / 16) * 16;
            const cacheKey = `${qW}x${qH}x${baseFontPx}`;
            if (!layoutCacheRef.current || layoutCacheRef.current.key !== cacheKey) {
              layoutCacheRef.current = {
                key: cacheKey,
                slots: layoutGlyphsInBox(ctx, glyphs, qW, qH, baseFontPx),
              };
            }
            const slots = layoutCacheRef.current.slots;

            const fillU = invLerp(fillStart, fillEnd, elapsed);
            const spillU = invLerp(spillStart, spillEnd, elapsed);
            const driftScaleX = clamp(cw / 960, 0.44, 1.32);
            const driftScaleY = clamp(ch / 820, 0.68, 1.25);

            ctx.textAlign = "center";
            ctx.textBaseline = "middle";

            for (let i = 0; i < glyphs.length; i++) {
              const g = glyphs[i];
              const slot = slots[i];
              const appear = smoothstep(g.appearAt, Math.min(1, g.appearAt + 0.06), fillU);
              if (appear <= 0.005) continue;

              // Start tucked inside the box, then get pushed up to brim over the
              // top rim as the final lines crowd in.
              const homeX = bx + padX + slot.x;
              const crowdIn = smoothstep(0.35, 1.0, fillU);
              const earlyInset = (1 - crowdIn) * Math.max(0, -slot.y + 8);
              const brimPush = crowdIn * (1 - slot.rowNorm) * (reduced ? 2 : 12);
              const homeY = by + padY + slot.y + earlyInset - brimPush;

              // Topmost & outer-rim letters spill first; deeper rows follow in a gentle wave.
              const edgeBias = Math.abs(slot.colNorm - 0.5) * 2;
              const releaseAt = clamp01(
                slot.rowNorm * 0.46 + (1 - edgeBias) * 0.1 + g.releaseJitter * 0.14,
              );
              const relEnd = Math.min(1, releaseAt + g.lifeFrac * 0.72);
              const flight = invLerp(releaseAt, relEnd, spillU);
              if (flight >= 0.999) continue;

              let x = homeX;
              let y = homeY;
              let rot = 0;
              let alpha = appear * 0.9;
              let scale = 1;

              // Subtle resting crowd shimmer just before spilling.
              if (flight <= 0 && !reduced && fillU > 0.5) {
                const buoy = smoothstep(0.5, 1, fillU) * (1 - slot.rowNorm);
                y -= Math.sin(elapsed * 2.1 + g.swayPhase) * 2.2 * buoy;
              }

              if (flight > 0) {
                if (reduced) {
                  const e = easeOutCubic(flight);
                  y -= e * 24;
                  alpha *= 1 - smoothstep(0.15, 1, flight);
                } else {
                  const eMove = easeOutCubic(flight);
                  const eOut = easeInOutSine(flight);
                  // Bias outward direction from the letter's actual side of the box
                  // so letters spill naturally over the left & right rims and upward!
                  const sideSign = slot.colNorm < 0.5 ? -1 : 1;
                  const targetDx =
                    sideSign * Math.abs(g.driftX) * (0.65 + 0.55 * edgeBias);
                  const rimLift = Math.sin(Math.min(1, flight * 2.1) * Math.PI * 0.5) * 28;
                  const sway =
                    Math.sin(flight * Math.PI * g.swayFreq + g.swayPhase) * g.swayAmp * eMove;
                  x = homeX + targetDx * driftScaleX * eOut + sway;
                  y = homeY - rimLift + g.driftY * driftScaleY * eMove;
                  rot = g.rotEnd * eOut;
                  scale = lerp(1, g.sizeMul * 1.15, eMove);
                  const escapeBoost = 1 + Math.sin(Math.min(1, flight * 2.8) * Math.PI) * 0.16;
                  const fadeOut = 1 - smootherstep(0.36, 1.0, flight);
                  alpha = clamp01(alpha * escapeBoost * fadeOut);
                }
              }

              // Smooth elliptical fade behind the main sentence + gentle viewport-edge fade
              // so drifting letters dissolve gracefully before ever clipping at a screen edge.
              if (flight > 0) {
                if (lineRect) {
                  const nx = (x - lcx) / Math.max(1, lrx);
                  const ny = (y - lcy) / Math.max(1, lry);
                  const d = Math.hypot(nx, ny);
                  if (d < 1.18) {
                    alpha *= lerp(0.1, 1, smoothstep(0.68, 1.18, d));
                  }
                }
                const edgeMargin = 48;
                const edgeFade =
                  smoothstep(6, edgeMargin, x) *
                  smoothstep(6, edgeMargin, cw - x) *
                  smoothstep(10, edgeMargin + 16, y) *
                  smoothstep(24, edgeMargin + 36, ch - y);
                alpha *= edgeFade;
              }

              if (alpha <= 0.008) continue;
              visibleGlyphs += 1;

              // Warm from uniform cream inside the box into gold/cream/rose as it lifts free.
              const colorStr =
                flight <= 0.02
                  ? `rgba(250, 238, 216, ${alpha.toFixed(3)})`
                  : `rgba(${g.rgb}, ${alpha.toFixed(3)})`;

              const px = Math.round(baseFontPx * scale);
              ctx.save();
              ctx.translate(x, y);
              if (rot !== 0) ctx.rotate(rot);
              ctx.font = `${g.italic && flight > 0.05 ? "italic " : ""}500 ${px}px "MsgCormorant", "Cormorant Garamond", Georgia, serif`;
              ctx.fillStyle = colorStr;
              ctx.fillText(g.ch, 0, 0);
              ctx.restore();
            }
          }
        }
      }

      const phase =
        elapsed < spillStart
          ? "fill"
          : elapsed < spillEnd
            ? "overflow"
            : elapsed < quietEnd
              ? "quiet-empty"
              : elapsed < fadeEnd
                ? "box-fading"
                : "still";

      metricsRef.current = {
        phase,
        visibleGlyphs,
        boxOpacity: Number(boxOpacity.toFixed(3)),
      };
    },
    getMetrics: () => metricsRef.current,
  }));

  return (
    <div ref={rootRef} className="msg-beat msg-beat-8" data-beat-id={beat.id} data-beat-number={beat.number}>
      <div ref={ambientRef} className="msg-overflow-ambient" aria-hidden="true" />

      {/* Shared composer stage — matches Beat 7's exact box position */}
      <div className="msg-composer-stage">
        <div className="msg-composer-headline">
          <p ref={lineRef} className="msg-line msg-line--prose">
            {beat.text}
          </p>
        </div>

        <div className="msg-composer-slot">
          <div ref={boxRef} className="msg-composer-box msg-composer-box--overflow" aria-hidden="true">
            <div ref={boxGlowRef} className="msg-composer-glow" />
            <div className="msg-composer-body" />
            <div ref={sendRef} className="msg-composer-send">
              <svg viewBox="0 0 20 20" width="15" height="15">
                <path
                  d="M10 15.5V4.5M10 4.5L5.5 9M10 4.5L14.5 9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Overflowing & drifting serif letters */}
      <canvas ref={canvasRef} className="msg-full-canvas msg-overflow-canvas" aria-hidden="true" />
    </div>
  );
});

export default Beat8Overflow;
