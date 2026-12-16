import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { MESSAGE_CONFIG } from "../config";
import {
  clamp,
  clamp01,
  easeInCubic,
  easeOutCubic,
  hash1,
  invLerp,
  lerp,
  smootherstep,
  smoothstep,
} from "../easing";
import { getMorphAssets } from "../fonts";
import { drawMetroStreaks } from "../metroStreaks";
import { playQuietTapeRewind, type TapeSoundHandle } from "../tapeAudio";
import type { BeatComponentProps, BeatFrame, BeatHandle } from "../types";

/**
 * BEAT 5 — "every single time i hear this i go back into that moment."
 *
 * Holds quietly as crisp, exact Cormorant Garamond glyph outlines, then during
 * the final `rewind.durationSec` (1.85s, finishing EXACTLY at Beat 6's start):
 *   1. Glyph outlines morph via `PathMorph` into two solid left-pointing
 *      triangles with softly rounded corners, side by side and touching (◀◀).
 *   2. The double arrow stutters left in short pulses with faint VHS
 *      tracking-line flicker, while earlier lines (4 -> 3 -> 2 -> 1) flash
 *      past backwards in the background.
 *   3. The double arrow slides off left while Beat 6's exact leftward metro
 *      light streaks emerge seamlessly at the same velocity — zero visible cut.
 */

interface Beat5Props extends BeatComponentProps {
  muted?: boolean;
}

const EARLIER_LINES = [
  MESSAGE_CONFIG.beats[3].text, // 4
  MESSAGE_CONFIG.beats[2].text, // 3
  MESSAGE_CONFIG.beats[1].text, // 2
  MESSAGE_CONFIG.beats[0].text, // 1
] as const;

const Beat5Rewind = forwardRef<BeatHandle, Beat5Props>(function Beat5Rewind(
  { beat, muted = false },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streakCanvasRef = useRef<HTMLCanvasElement>(null);
  const vhsRef = useRef<HTMLDivElement>(null);
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const flashRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const fallbackRef = useRef<HTMLParagraphElement>(null);
  const tapeRef = useRef<TapeSoundHandle | null>(null);
  const tapePlayedRef = useRef(false);
  const lastSizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const restPathCacheRef = useRef<{ desktop?: Path2D; mobile?: Path2D }>({});
  const metricsRef = useRef({
    rewindProgress: 0,
    morphProgress: 0,
    iconOffsetX: 0,
    variant: "desktop",
    inRewind: false,
  });

  const assets = useMemo(() => getMorphAssets(), []);

  useEffect(() => {
    return () => {
      tapeRef.current?.stop();
      tapeRef.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    update(frame: BeatFrame) {
      const { elapsed, duration, remaining, layerOpacity, reduced, width, height } = frame;
      const rwDur = Math.min(
        MESSAGE_CONFIG.rewind.durationSec,
        Math.max(0.8, duration * 0.65),
      );

      // Rewind finishes strictly at `remaining === 0` (exact Beat 6 start).
      const naturalR =
        remaining <= rwDur ? clamp01((rwDur - remaining) / Math.max(0.01, rwDur)) : 0;
      const r = frame.rewindOverride !== null ? clamp01(frame.rewindOverride) : naturalR;
      const inRewind = r > 0.0001;

      // Optional, very quiet, mutable tape whisper — triggered once on live entry.
      if (
        inRewind &&
        !tapePlayedRef.current &&
        !frame.isDebugFrozen &&
        !frame.isExiting &&
        !reduced &&
        r < 0.35
      ) {
        tapePlayedRef.current = true;
        tapeRef.current = playQuietTapeRewind(rwDur * (1 - r), muted);
      } else if (!inRewind && tapePlayedRef.current) {
        tapePlayedRef.current = false;
        tapeRef.current?.stop();
        tapeRef.current = null;
      }

      if (rootRef.current) {
        // On natural exit into Beat 6, Beat 5 hands off cleanly at r=1.
        rootRef.current.style.opacity = layerOpacity.toFixed(4);
      }

      const holdDur = Math.max(0.6, duration - rwDur);
      const fadeIn = Math.min(1.5, holdDur * 0.45);
      const textIn =
        frame.rewindOverride !== null ? 1 : smootherstep(0.08, 0.08 + fadeIn, elapsed);
      const lift =
        reduced || inRewind
          ? 0
          : (1 - easeOutCubic(clamp01(elapsed / Math.max(0.4, fadeIn * 1.2)))) * 8;

      const isMobile = width < 680;
      const variant = isMobile ? "mobile" : "desktop";
      const asset = assets ? (isMobile ? assets.rewindMobile : assets.rewindDesktop) : null;

      // Rewind sub-phases across r in [0, 1]:
      //   0.00 -> 0.44 : glyph outlines morph via PathMorph into crisp ◀◀
      //   0.38 -> 0.78 : ◀◀ stutters left in 4 crisp pulses + VHS flicker + earlier lines
      //   0.74 -> 1.00 : ◀◀ accelerates off the left edge; metro streaks slide in leftward
      const morphP = reduced ? smoothstep(0.0, 0.45, r) : invLerp(0.0, 0.44, r);

      // Short leftward stutter pulses (stepped-with-snap feel, zero randomness).
      let stutterX = 0;
      let pulseGlow = 0;
      let pulseScaleX = 1;
      if (!reduced && r > 0.36) {
        const pulseSpan = invLerp(0.36, 0.78, r);
        const pulseCount = 4;
        const stepUnit = isMobile ? 16 : 28;
        const raw = pulseSpan * pulseCount;
        const idx = Math.min(pulseCount - 1, Math.floor(raw));
        const frac = raw - idx;
        // Quick sharp snap left, brief elastic recoil, hold, next snap.
        const snap = easeOutCubic(clamp01(frac / 0.42));
        const recoil = Math.sin(Math.PI * clamp01((frac - 0.35) / 0.65)) * 0.16;
        const completed = pulseSpan >= 1 ? pulseCount : idx + snap - recoil;
        stutterX = -completed * stepUnit;
        pulseGlow =
          pulseSpan < 1 ? Math.pow(Math.max(0, 1 - frac * 1.8), 1.6) * 0.85 : 0;
        pulseScaleX = 1 + pulseGlow * 0.08;
      }

      // Slide completely off the left edge by r = 0.96 so Beat 6 opens seamlessly.
      const exitU = invLerp(0.74, 0.98, r);
      const exitDist = width * 0.68 + 180;
      const slideOffX = reduced ? 0 : -easeInCubic(exitU) * exitDist;
      const iconAlpha = reduced
        ? textIn * (1 - smoothstep(0.72, 0.98, r))
        : textIn * (1 - smoothstep(0.92, 1.0, r));
      const totalOffsetX = stutterX + slideOffX;

      // Resize canvases cleanly only when viewport/DPR changes.
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(1, Math.round(width));
      const ch = Math.max(1, Math.round(height));
      const canvas = canvasRef.current;
      const streakCanvas = streakCanvasRef.current;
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
        if (streakCanvas) {
          streakCanvas.width = Math.round(cw * dpr);
          streakCanvas.height = Math.round(ch * dpr);
        }
      }

      // 1. Incoming leftward metro light streaks during the final slide-off,
      //    evaluated at `dt = -(1 - r) * rwDur` so `dt = 0` matches Beat 6 frame 0!
      if (streakCanvas) {
        const sctx = streakCanvas.getContext("2d");
        if (sctx) {
          sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          sctx.clearRect(0, 0, cw, ch);
          const streakIn = smoothstep(0.68, 0.99, r);
          if (streakIn > 0.002) {
            const dt = -(1 - r) * rwDur;
            drawMetroStreaks(sctx, cw, ch, dt, streakIn * 0.95, reduced, false);
          }
        }
      }

      // 2. Earlier lines of the message (4 -> 3 -> 2 -> 1) flashing past backwards.
      const flashStart = 0.28;
      const flashEnd = 0.86;
      const slotSpan = (flashEnd - flashStart) / EARLIER_LINES.length;
      for (let i = 0; i < EARLIER_LINES.length; i++) {
        const el = flashRefs.current[i];
        if (!el) continue;
        if (reduced || r < flashStart || r > flashEnd + 0.05) {
          el.style.opacity = "0";
          continue;
        }
        const s0 = flashStart + i * slotSpan * 0.92;
        const s1 = s0 + slotSpan * 1.25;
        const u = (r - s0) / (s1 - s0);
        if (u <= 0 || u >= 1) {
          el.style.opacity = "0";
          continue;
        }
        const env = Math.sin(Math.PI * u);
        const alpha = Math.pow(env, 0.72) * 0.44;
        // Alternate above and below the center rewind icon, sweeping cleanly leftward
        // (matching the rewind arrow and carrying straight into Beat 6's streaks).
        const yPct = i % 2 === 0 ? -22 - (i === 0 ? 3 : 0) : 22 + (i === 1 ? 3 : 0);
        const xShift = lerp(width * 0.2, -width * 0.24, u);
        const blur = lerp(1.1, 3.4, Math.abs(u - 0.5) * 2);
        el.style.opacity = alpha.toFixed(4);
        el.style.transform = `translate3d(${xShift.toFixed(1)}px, ${yPct}vh, 0) scaleX(${(1.04 + Math.abs(u - 0.5) * 0.14).toFixed(3)})`;
        el.style.filter = `blur(${blur.toFixed(1)}px)`;
      }

      // 3. Faint VHS tracking-line flicker (deterministic, tasteful, never harsh).
      if (vhsRef.current) {
        const vhsEnv = reduced
          ? 0
          : smoothstep(0.14, 0.34, r) * (1 - smoothstep(0.84, 0.99, r));
        const tick = Math.floor(r * 38);
        const flicker = 0.72 + 0.28 * hash1(tick + 11);
        vhsRef.current.style.opacity = (vhsEnv * flicker).toFixed(4);

        for (let b = 0; b < 3; b++) {
          const bar = barRefs.current[b];
          if (!bar) continue;
          // Drift tracking bands slowly vertically with subtle discrete VHS jitter.
          const baseY = ((b * 0.34 + r * (b === 1 ? -0.9 : 0.75) + hash1(tick * 3 + b) * 0.08) % 1 + 1) % 1;
          const barAlpha = (0.35 + 0.65 * hash1(tick * 7 + b * 13)) * (b === 0 ? 0.9 : 0.55);
          bar.style.transform = `translate3d(0, ${(baseY * ch).toFixed(1)}px, 0)`;
          bar.style.opacity = barAlpha.toFixed(3);
        }
      }

      // 4. Render exact opentype.js glyph outlines -> PathMorph -> touching ◀◀.
      if (canvas && asset) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, cw, ch);

          if (iconAlpha > 0.002) {
            // Scale canonical text cleanly to match project prose size and never overflow.
            const maxW = cw - (isMobile ? 52 : 140);
            const targetFontPx = isMobile
              ? clamp(cw * 0.082, 27, 34)
              : clamp(cw * 0.033, 36, 48);
            const desiredScale = targetFontPx / asset.fontSize;
            const fitScale = maxW / asset.textWidth;
            const scale = Math.min(desiredScale, fitScale);

            // Slightly enlarge the finished ◀◀ icon so it reads with poised weight.
            const iconBoost = lerp(1, isMobile ? 1.18 : 1.24, smoothstep(0.35, 1, morphP));
            const drawScale = scale * iconBoost;

            // Subtle horizontal VHS slip during the rewind morph & stutter.
            const vhsTick = Math.floor(r * 42);
            const jitterX =
              reduced || !inRewind || r > 0.86
                ? 0
                : (hash1(vhsTick + 3) - 0.5) * 4.5 * smoothstep(0.18, 0.45, r);

            // Warm colour shift from soft cream (#F3E6D1) toward sunlit gold (#FFE09E).
            const goldMix = smoothstep(0.15, 0.65, morphP);
            const cr = Math.round(lerp(243, 255, goldMix));
            const cg = Math.round(lerp(230, 224, goldMix));
            const cb = Math.round(lerp(209, 160, goldMix));

            // Evaluate the PathMorph buffer at most once per frame (reused for echoes).
            const isRest = morphP <= 0.0005;
            const isDone = morphP >= 0.999;
            if (!isRest && !isDone) {
              asset.evaluate(morphP);
            } else if (isRest) {
              asset.evaluate(0);
            }

            const drawShape = () => {
              if (isRest && typeof Path2D !== "undefined") {
                // Cached native Bezier glyph outlines at rest; zero-alloc, zero-jump handoff.
                let cachedPath = restPathCacheRef.current[variant];
                if (!cachedPath) {
                  cachedPath = new Path2D(asset.restSvgPath);
                  restPathCacheRef.current[variant] = cachedPath;
                }
                ctx.fill(cachedPath, "nonzero");
              } else if (isDone) {
                // Draw the two exact softly-rounded touching triangles with zero seam.
                ctx.beginPath();
                for (const tri of [asset.leftTri, asset.rightTri]) {
                  ctx.moveTo(tri[0].x, tri[0].y);
                  for (let i = 1; i < tri.length; i++) ctx.lineTo(tri[i].x, tri[i].y);
                  ctx.closePath();
                }
                ctx.fill("nonzero");
              } else {
                asset.morph.fillCanvas(ctx, true);
              }
            };

            const cx = cw * 0.5 + totalOffsetX + jitterX;
            const cy = ch * 0.5 + lift;

            // Smooth 4-step tapering motion-trail echoes (warm gold + whisper rose VHS fringe).
            if (!reduced && (pulseGlow > 0.04 || exitU > 0.02 || (morphP > 0.12 && morphP < 0.98))) {
              const trailStrength = Math.max(
                pulseGlow * 0.32,
                Math.sin(Math.PI * clamp01(exitU)) * 0.34,
                Math.sin(Math.PI * clamp01(morphP)) * 0.18,
              );
              const maxTrail = 10 + pulseGlow * 18 + exitU * 76;
              for (let s = 4; s >= 1; s--) {
                const f = s / 4;
                const isOuter = s === 4;
                ctx.save();
                ctx.translate(cx + maxTrail * f, cy);
                ctx.scale(drawScale * pulseScaleX * (1 + exitU * 0.28 * f), drawScale);
                ctx.globalAlpha = iconAlpha * trailStrength * Math.pow(1 - f * 0.72, 1.35);
                ctx.fillStyle = isOuter
                  ? "rgba(217, 118, 142, 0.65)"
                  : "rgba(255, 217, 138, 0.78)";
                drawShape();
                ctx.restore();
              }
            }

            // Soft radial glow behind the formed ◀◀ icon (no costly per-glyph shadowBlur).
            if (goldMix > 0.05) {
              const gr = (isMobile ? 95 : 135) * (0.9 + pulseGlow * 0.25);
              const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, gr);
              grad.addColorStop(0, `rgba(255, 217, 138, ${(0.22 * goldMix * iconAlpha * (1 + pulseGlow * 0.5)).toFixed(3)})`);
              grad.addColorStop(0.55, `rgba(201, 162, 78, ${(0.07 * goldMix * iconAlpha).toFixed(3)})`);
              grad.addColorStop(1, "rgba(201, 162, 78, 0)");
              ctx.fillStyle = grad;
              ctx.fillRect(cx - gr, cy - gr, gr * 2, gr * 2);
            }

            // Main crisp morphing glyph/triangle silhouette.
            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(drawScale * pulseScaleX * (1 + exitU * 0.16), drawScale);
            ctx.globalAlpha = iconAlpha;
            ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
            drawShape();
            ctx.restore();
          }
        }
      } else if (fallbackRef.current) {
        fallbackRef.current.style.opacity = iconAlpha.toFixed(4);
      }

      metricsRef.current = {
        rewindProgress: Number(r.toFixed(3)),
        morphProgress: Number(morphP.toFixed(3)),
        iconOffsetX: Number(totalOffsetX.toFixed(1)),
        variant,
        inRewind,
      };
    },
    getMetrics: () => metricsRef.current,
  }));

  return (
    <div ref={rootRef} className="msg-beat msg-beat-5" data-beat-id={beat.id} data-beat-number={beat.number}>
      {/* Seamless leftward streaks emerging at the tail of the rewind into Beat 6 */}
      <canvas ref={streakCanvasRef} className="msg-full-canvas" aria-hidden="true" />

      {/* Earlier lines flashing past backwards in the background (4 -> 3 -> 2 -> 1) */}
      <div className="msg-rewind-flashes" aria-hidden="true">
        {EARLIER_LINES.map((line, i) => (
          <p
            key={i}
            ref={(el) => {
              flashRefs.current[i] = el;
            }}
            className="msg-rewind-flash"
          >
            {line}
          </p>
        ))}
      </div>

      {/* Main PathMorph canvas (exact glyph outlines -> touching ◀◀) */}
      {assets ? (
        <canvas ref={canvasRef} className="msg-full-canvas msg-rewind-canvas" aria-hidden="true" />
      ) : (
        <div className="msg-center">
          <p ref={fallbackRef} className="msg-line msg-line--prose">
            {beat.text}
          </p>
        </div>
      )}

      {/* Faint VHS tracking-line flicker */}
      <div ref={vhsRef} className="msg-vhs" aria-hidden="true">
        <div className="msg-vhs-scanlines" />
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            ref={(el) => {
              barRefs.current[i] = el;
            }}
            className={`msg-vhs-bar msg-vhs-bar--${i}`}
          />
        ))}
      </div>

      {/* Screen-reader accessible verbatim text */}
      <p className="sr-only">{beat.text}</p>
    </div>
  );
});

export default Beat5Rewind;
