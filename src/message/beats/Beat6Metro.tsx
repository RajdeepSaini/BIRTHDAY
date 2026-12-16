import { forwardRef, useId, useImperativeHandle, useMemo, useRef } from "react";
import { MESSAGE_CONFIG } from "../config";
import { clamp, clamp01, easeOutCubic, invLerp, lerp, smootherstep, smoothstep } from "../easing";
import { getMorphAssets } from "../fonts";
import { drawMetroStreaks } from "../metroStreaks";
import type { BeatComponentProps, BeatFrame, BeatHandle } from "../types";

/**
 * BEAT 6 — "On the metro smiling so widely like a big idiot."
 *
 * - Dark metro window with leftward-sliding light streaks continuing Beat 5's
 *   rewind exit motion seamlessly (same continuous `drawMetroStreaks` curve).
 * - Faint, cinematic, painterly reflection of someone smiling in the dark
 *   glass — soft tousled hair with subtle overhead-lamp rim light, hoodie/coat
 *   shoulders dissolving naturally into the lower glass, delicate warm upward
 *   phone glow on the chin and cheeks, and a tender human smile + gentle eye
 *   crinkle that widens in exact sync with "widely".
 * - On "widely", runs the pre-computed `opentype.js` + `PathMorph` SMILE MORPH
 *   (one continuous SVG path, staggered middle-sag then corner-curl, slight
 *   overshoot, smoothly ramped gooey merge at peak, settling to crisp edges).
 * - The rest of the sentence stays flat and rearranges cleanly around "widely".
 */
const Beat6Metro = forwardRef<BeatHandle, BeatComponentProps>(function Beat6Metro(
  { beat },
  ref,
) {
  const uid = useId().replace(/:/g, "");
  const gooFilterId = `msg-smile-goo-${uid}`;
  const gradId = `msg-smile-grad-${uid}`;
  const reflSoftId = `msg-refl-soft-${uid}`;
  const reflHeavyId = `msg-refl-heavy-${uid}`;
  const reflPhoneId = `msg-refl-phone-${uid}`;
  const reflSkinId = `msg-refl-skin-${uid}`;
  const reflCoatId = `msg-refl-coat-${uid}`;
  const reflHairId = `msg-refl-hair-${uid}`;
  const reflCheekId = `msg-refl-cheek-${uid}`;
  const reflMaskId = `msg-refl-mask-${uid}`;
  const reflMaskGradId = `msg-refl-maskg-${uid}`;

  const rootRef = useRef<HTMLDivElement>(null);
  const streakCanvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const reflectionRef = useRef<HTMLDivElement>(null);
  const reflSmileRef = useRef<SVGPathElement>(null);
  const reflSmileTeethRef = useRef<SVGPathElement>(null);
  const reflLowerLipRef = useRef<SVGPathElement>(null);
  const reflLeftEyeRef = useRef<SVGPathElement>(null);
  const reflRightEyeRef = useRef<SVGPathElement>(null);
  const reflLeftLidRef = useRef<SVGPathElement>(null);
  const reflRightLidRef = useRef<SVGPathElement>(null);
  const reflLeftCheekRef = useRef<SVGEllipseElement>(null);
  const reflRightCheekRef = useRef<SVGEllipseElement>(null);
  const reflLeftFoldRef = useRef<SVGPathElement>(null);
  const reflRightFoldRef = useRef<SVGPathElement>(null);
  const reflPhoneGlowRef = useRef<SVGEllipseElement>(null);

  const sentenceRef = useRef<HTMLDivElement>(null);
  const topLineRef = useRef<HTMLSpanElement>(null);
  const leftPartRef = useRef<HTMLSpanElement>(null);
  const rightPartRef = useRef<HTMLSpanElement>(null);
  const smileSvgRef = useRef<SVGSVGElement>(null);
  const smilePathRef = useRef<SVGPathElement>(null);
  const smileGlowRef = useRef<HTMLDivElement>(null);
  const gooBlurRef = useRef<SVGFEGaussianBlurElement>(null);
  const gooMatrixRef = useRef<SVGFEColorMatrixElement>(null);
  const gradStop0Ref = useRef<SVGStopElement>(null);
  const gradStop1Ref = useRef<SVGStopElement>(null);
  const gradStop2Ref = useRef<SVGStopElement>(null);

  const lastSizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const lastPathRef = useRef("");
  const lastGooRef = useRef(false);
  const metricsRef = useRef({
    smileProgress: 0,
    smileAmount: 0,
    gooSigma: 0,
    gooActive: false,
    widthRatio: 1,
    layout: "desktop",
  });

  const assets = useMemo(() => getMorphAssets(), []);
  const smile = assets?.smile ?? null;

  const textParts = useMemo(() => {
    const word = MESSAGE_CONFIG.beat6.morphWord;
    const idx = beat.text.indexOf(word);
    if (idx < 0) {
      return { top: "", before: beat.text, word: "", after: "", fullBefore: beat.text };
    }
    const fullBefore = beat.text.slice(0, idx).trim();
    const after = beat.text.slice(idx + word.length).trim();
    const splitMarker = "smiling so";
    if (fullBefore.endsWith(splitMarker) && fullBefore.length > splitMarker.length) {
      return {
        top: fullBefore.slice(0, fullBefore.length - splitMarker.length).trim(),
        before: splitMarker,
        word,
        after,
        fullBefore,
      };
    }
    return { top: "", before: fullBefore, word, after, fullBefore };
  }, [beat.text]);

  useImperativeHandle(ref, () => ({
    update(frame: BeatFrame) {
      const cfg = MESSAGE_CONFIG.beat6;
      const { elapsed, duration, layerOpacity, reduced, width, height } = frame;
      const isCompact = width < 900;
      const pace = Math.min(1, duration / 12.0);

      if (rootRef.current) {
        rootRef.current.style.opacity = layerOpacity.toFixed(4);
      }

      // 1. Continuous leftward metro light streaks (dt = elapsed matches Beat 5's end at dt = 0).
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(1, Math.round(width));
      const ch = Math.max(1, Math.round(height));
      const canvas = streakCanvasRef.current;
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
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, cw, ch);
          const streakIn = frame.seamlessFromPrev
            ? lerp(0.95, 1, smoothstep(0, 0.5, elapsed))
            : smoothstep(0, 0.7, elapsed);
          const streakFade = frame.smileOverride !== null ? 1 : streakIn;
          drawMetroStreaks(ctx, cw, ch, elapsed, streakFade, reduced, true);
        }
      }

      // 2. Metro window frame settles in softly right after the streak handoff.
      const frameIn =
        frame.smileOverride !== null ? 1 : smootherstep(0.0, 1.05 * pace, elapsed);
      if (frameRef.current) {
        frameRef.current.style.opacity = frameIn.toFixed(4);
        const swayY = reduced
          ? 0
          : Math.sin(elapsed * 1.35) * 1.5 + Math.sin(elapsed * 2.9) * 0.5;
        frameRef.current.style.transform = `translate3d(0, ${swayY.toFixed(2)}px, 0)`;
      }

      // 3. Smile morph progress (0 -> 1).
      const mDelay = cfg.morphDelaySec * pace;
      const mDur = Math.max(1.2, cfg.morphDurationSec * pace);
      const naturalP = invLerp(mDelay, mDelay + mDur, elapsed);
      const smileP = frame.smileOverride !== null ? clamp01(frame.smileOverride) : naturalP;

      const sample = smile ? smile.sample(smileP, reduced) : null;
      const settledBreath =
        reduced || smileP < 1 || frame.smileOverride !== null
          ? 0
          : Math.sin((elapsed - (mDelay + mDur)) * 0.9) * 0.025;
      const smileAmt = (sample?.smileAmount ?? smileP) + settledBreath;
      const warmth = sample?.warmth ?? smileP;

      // 4. Update the single-path SVG smile morph + smoothly ramped peak goo filter.
      if (smile && sample && smilePathRef.current) {
        if (sample.pathData !== lastPathRef.current) {
          lastPathRef.current = sample.pathData;
          smilePathRef.current.setAttribute("d", sample.pathData);
        }
        if (sample.gooActive) {
          gooBlurRef.current?.setAttribute("stdDeviation", sample.gooSigma.toFixed(2));
          gooMatrixRef.current?.setAttribute(
            "values",
            `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${sample.gooSlope.toFixed(2)} ${sample.gooIntercept.toFixed(2)}`,
          );
          if (!lastGooRef.current) {
            smilePathRef.current.setAttribute("filter", `url(#${gooFilterId})`);
            lastGooRef.current = true;
          }
        } else if (lastGooRef.current) {
          smilePathRef.current.removeAttribute("filter");
          lastGooRef.current = false;
        }

        // Warm from soft cream (#F3E6D1) into radiant sunlit gold (#FFE8B6 / #FFD37A).
        if (gradStop0Ref.current && gradStop1Ref.current && gradStop2Ref.current) {
          const r0 = Math.round(lerp(243, 255, warmth));
          const g0 = Math.round(lerp(230, 234, warmth));
          const b0 = Math.round(lerp(209, 184, warmth));
          const r1 = Math.round(lerp(243, 255, warmth));
          const g1 = Math.round(lerp(230, 214, warmth));
          const b1 = Math.round(lerp(209, 132, warmth));
          const r2 = Math.round(lerp(243, 255, warmth));
          const g2 = Math.round(lerp(230, 238, warmth));
          const b2 = Math.round(lerp(209, 192, warmth));
          gradStop0Ref.current.setAttribute("stop-color", `rgb(${r0},${g0},${b0})`);
          gradStop1Ref.current.setAttribute("stop-color", `rgb(${r1},${g1},${b1})`);
          gradStop2Ref.current.setAttribute("stop-color", `rgb(${r2},${g2},${b2})`);
        }
      }

      if (smileGlowRef.current) {
        const gAlpha = clamp01(warmth * 0.65 + Math.max(0, smileAmt - 1) * 0.45);
        smileGlowRef.current.style.opacity = gAlpha.toFixed(4);
        const gs = lerp(0.85, 1.22, clamp(smileAmt, 0, 1.2));
        smileGlowRef.current.style.transform = `translate(-50%, -50%) scale(${gs.toFixed(3)}, ${(gs * 0.88).toFixed(3)})`;
      }

      // 5. Rearrange the flat surrounding sentence cleanly around "widely".
      const textIn =
        frame.smileOverride !== null
          ? 1
          : smootherstep(0.45 * pace, (0.45 + 1.25) * pace, elapsed);
      const textLift =
        reduced || frame.smileOverride !== null
          ? 0
          : (1 - easeOutCubic(clamp01((elapsed - 0.45 * pace) / 1.4))) * 10;

      if (sentenceRef.current) {
        sentenceRef.current.style.opacity = textIn.toFixed(4);
        sentenceRef.current.style.transform = `translate3d(0, ${textLift.toFixed(2)}px, 0)`;
      }

      if (smile && sample && smileSvgRef.current) {
        const svgW = smileSvgRef.current.getBoundingClientRect().width || (isCompact ? 320 : 420);
        const pxPerUnit = svgW / smile.viewBox.width;
        const flatPx = smile.flatWidth * pxPerUnit;
        const curPx = flatPx * sample.widthRatio;
        const extraHalf = (curPx - flatPx) * 0.5;
        const slackHalf = Math.max(0, (svgW - flatPx) * 0.5);
        const topPadPx = smile.flatTopPad * pxPerUnit;
        const botPadPx = smile.flatBottomPad * pxPerUnit;
        const risePx = sample.riseUnits * pxPerUnit;
        const sagPx = sample.sagUnits * pxPerUnit;

        if (isCompact) {
          // Hug the flat word snugly at 0%, then open smoothly up & down as it smiles!
          const topBase = Math.max(0, topPadPx - 14);
          const topShift = topBase - (reduced ? risePx * 0.45 : risePx * 0.68);
          const botBase = -Math.max(0, botPadPx - 10);
          const botShift = botBase + (reduced ? sagPx * 0.45 : sagPx * 0.72);
          if (topLineRef.current) {
            topLineRef.current.style.transform = `translate3d(0, ${topShift.toFixed(2)}px, 0)`;
          }
          if (leftPartRef.current) leftPartRef.current.style.transform = "";
          if (rightPartRef.current) {
            rightPartRef.current.style.transform = `translate3d(0, ${botShift.toFixed(2)}px, 0)`;
          }
        } else {
          // Desktop: `On the metro` sits comfortably close above the flat word,
          // then rises slightly as the smile corners swoop up; `smiling so` and
          // `like a big idiot.` sit on the optical midline and glide outward!
          const topBase = Math.max(0, topPadPx - 16);
          const topShift = topBase - (reduced ? risePx * 0.25 : risePx * 0.48);
          const gap = 20;
          const pullIn = Math.max(0, slackHalf - gap);
          const sideOffset = pullIn - extraHalf - clamp(smileAmt, 0, 1.2) * 10;
          // Vertically align side text with flat word's y = 0 inside the asymmetric viewBox.
          const vbMidY = smile.viewBox.y + smile.viewBox.height * 0.5;
          const flatMidOffsetPx = (0 - vbMidY) * pxPerUnit;
          if (topLineRef.current) {
            topLineRef.current.style.transform = `translate3d(0, ${topShift.toFixed(2)}px, 0)`;
          }
          if (leftPartRef.current) {
            leftPartRef.current.style.transform = `translate3d(${sideOffset.toFixed(2)}px, ${flatMidOffsetPx.toFixed(2)}px, 0)`;
          }
          if (rightPartRef.current) {
            rightPartRef.current.style.transform = `translate3d(${(-sideOffset).toFixed(2)}px, ${flatMidOffsetPx.toFixed(2)}px, 0)`;
          }
        }
      }

      // 6. Faint, human, atmospheric reflection in the dark metro glass.
      //    Smile, soft cheek-plane warmth, and gentle eye-crinkle widen in sync!
      const reflIn =
        frame.smileOverride !== null ? 1 : smootherstep(0.35 * pace, 1.9 * pace, elapsed);
      const s = clamp(smileAmt, 0, 1.2);
      const s01 = clamp01(s);

      if (reflectionRef.current) {
        const passGlow = reduced ? 0 : Math.sin(elapsed * 0.85) * 0.035;
        const rAlpha = reflIn * (0.78 + 0.14 * s01 + passGlow);
        reflectionRef.current.style.opacity = clamp01(rAlpha).toFixed(4);
        const headBob = reduced ? 0 : Math.sin(elapsed * 1.35 + 0.5) * 2.0;
        const headTilt = reduced ? 0 : lerp(-1.2, -3.0, s01) + Math.sin(elapsed * 0.5) * 0.5;
        reflectionRef.current.style.transform = `translate3d(-50%, ${headBob.toFixed(2)}px, 0) rotate(${headTilt.toFixed(2)}deg)`;
      }

      // Portrait viewBox 360x420; face centered at x=180, eyes y~148, mouth y~196.
      const mHalfW = lerp(11.0, 26.0, s);
      const mCornerY = lerp(196.0, 186.5, s);
      const mBellyY = lerp(199.0, 208.5, s);
      const mUpperY = lerp(197.0, 193.5, s);
      const rLift = lerp(0.5, 2.2, s); // gentle natural asymmetry matching "widely"

      if (reflSmileRef.current) {
        // Subtle dark-warm parted smile line framed by soft phone-lit lower lip.
        const d = `M ${(180 - mHalfW).toFixed(2)} ${mCornerY.toFixed(2)} Q 180 ${mBellyY.toFixed(2)} ${(180 + mHalfW).toFixed(2)} ${(mCornerY - rLift).toFixed(2)}`;
        reflSmileRef.current.setAttribute("d", d);
        reflSmileRef.current.setAttribute("stroke-opacity", lerp(0.32, 0.58, s01).toFixed(3));
        reflSmileRef.current.setAttribute("stroke-width", lerp(1.8, 2.4, s01).toFixed(2));
      }
      if (reflSmileTeethRef.current) {
        // Soft, diffused warm glint of a genuine wide grin (never a glowing neon strip).
        const openAmt = smoothstep(0.26, 0.92, s);
        const lx = 180 - mHalfW * 0.88;
        const rx = 180 + mHalfW * 0.88;
        const d = `M ${lx.toFixed(2)} ${(mCornerY + 1.2).toFixed(2)} Q 180 ${mUpperY.toFixed(2)} ${rx.toFixed(2)} ${(mCornerY - rLift + 1.2).toFixed(2)} Q 180 ${(mBellyY - 1.2).toFixed(2)} ${lx.toFixed(2)} ${(mCornerY + 1.2).toFixed(2)} Z`;
        reflSmileTeethRef.current.setAttribute("d", d);
        reflSmileTeethRef.current.setAttribute("fill-opacity", (openAmt * 0.36).toFixed(3));
      }
      if (reflLowerLipRef.current) {
        const lw = lerp(9, 17, s01);
        const ly = lerp(203, 212.5, s01);
        reflLowerLipRef.current.setAttribute(
          "d",
          `M ${(180 - lw).toFixed(1)} ${(ly - 1.5).toFixed(1)} Q 180 ${(ly + 2).toFixed(1)} ${(180 + lw).toFixed(1)} ${(ly - 2).toFixed(1)}`,
        );
        reflLowerLipRef.current.setAttribute("stroke-opacity", lerp(0.16, 0.28, s01).toFixed(3));
      }

      // Soft smile-line cheek shadows (natural human laugh lines, very delicate).
      const foldOp = smoothstep(0.3, 1.0, s) * 0.24;
      if (reflLeftFoldRef.current) {
        const lx = 180 - mHalfW - 3.5;
        reflLeftFoldRef.current.setAttribute(
          "d",
          `M ${(lx + 5).toFixed(1)} ${(mCornerY - 9).toFixed(1)} Q ${(lx - 3).toFixed(1)} ${(mCornerY - 0.5).toFixed(1)} ${(lx + 2).toFixed(1)} ${(mCornerY + 7).toFixed(1)}`,
        );
        reflLeftFoldRef.current.setAttribute("stroke-opacity", foldOp.toFixed(3));
      }
      if (reflRightFoldRef.current) {
        const rx = 180 + mHalfW + 3.5;
        const ry = mCornerY - rLift;
        reflRightFoldRef.current.setAttribute(
          "d",
          `M ${(rx - 5).toFixed(1)} ${(ry - 9).toFixed(1)} Q ${(rx + 3).toFixed(1)} ${(ry - 0.5).toFixed(1)} ${(rx - 2).toFixed(1)} ${(ry + 7).toFixed(1)}`,
        );
        reflRightFoldRef.current.setAttribute("stroke-opacity", foldOp.toFixed(3));
      }

      // Eyes: softly shadowed, glancing slightly down at phone, gently crinkling up with the grin.
      const upperArch = lerp(149.5, 143.5, s01);
      const lowerArch = lerp(154.0, 149.5, s01);
      if (reflLeftEyeRef.current) {
        reflLeftEyeRef.current.setAttribute("d", `M 145 150 Q 156 ${upperArch.toFixed(1)} 166 150.5`);
      }
      if (reflRightEyeRef.current) {
        reflRightEyeRef.current.setAttribute("d", `M 194 150.5 Q 204 ${upperArch.toFixed(1)} 215 150`);
      }
      if (reflLeftLidRef.current) {
        reflLeftLidRef.current.setAttribute("d", `M 147 152.5 Q 156 ${lowerArch.toFixed(1)} 164 152.5`);
        reflLeftLidRef.current.setAttribute("stroke-opacity", lerp(0.1, 0.28, s01).toFixed(3));
      }
      if (reflRightLidRef.current) {
        reflRightLidRef.current.setAttribute("d", `M 196 152.5 Q 204 ${lowerArch.toFixed(1)} 213 152.5`);
        reflRightLidRef.current.setAttribute("stroke-opacity", lerp(0.1, 0.28, s01).toFixed(3));
      }

      // Ultra-soft warm phone-lit cheekbone lift (no cartoon blush circles!).
      const cheekOp = lerp(0.14, 0.34, s01);
      const cheekY = lerp(174, 169, s01);
      if (reflLeftCheekRef.current) {
        reflLeftCheekRef.current.setAttribute("fill-opacity", cheekOp.toFixed(3));
        reflLeftCheekRef.current.setAttribute("cy", cheekY.toFixed(1));
      }
      if (reflRightCheekRef.current) {
        reflRightCheekRef.current.setAttribute("fill-opacity", cheekOp.toFixed(3));
        reflRightCheekRef.current.setAttribute("cy", cheekY.toFixed(1));
      }
      if (reflPhoneGlowRef.current) {
        reflPhoneGlowRef.current.setAttribute("fill-opacity", lerp(0.28, 0.42, s01).toFixed(3));
      }

      metricsRef.current = {
        smileProgress: Number(smileP.toFixed(3)),
        smileAmount: Number(smileAmt.toFixed(3)),
        gooSigma: Number((sample?.gooSigma ?? 0).toFixed(2)),
        gooActive: Boolean(sample?.gooActive),
        widthRatio: Number((sample?.widthRatio ?? 1).toFixed(3)),
        layout: isCompact ? "compact" : "desktop",
      };
    },
    getMetrics: () => metricsRef.current,
  }));

  const vb = smile?.viewBox ?? { x: -260, y: -140, width: 520, height: 260 };

  return (
    <div ref={rootRef} className="msg-beat msg-beat-6" data-beat-id={beat.id} data-beat-number={beat.number}>
      {/* Deep dark tunnel + passing leftward light streaks */}
      <canvas ref={streakCanvasRef} className="msg-full-canvas" aria-hidden="true" />

      {/* Metro carriage window frame, glass sheen & faint smiling reflection */}
      <div ref={frameRef} className="msg-metro-shell" aria-hidden="true">
        <div className="msg-metro-glass">
          {/* Faint reflected overhead carriage lamp strip */}
          <div className="msg-metro-lamp" />
          {/* Subtle diagonal glass sheen */}
          <div className="msg-metro-sheen" />

          {/* Faint, atmospheric, painterly reflection of someone smiling in the glass */}
          <div ref={reflectionRef} className="msg-metro-reflection">
            <svg viewBox="0 0 360 420" className="msg-metro-refl-svg">
              <defs>
                <filter
                  id={reflSoftId}
                  x="-25%"
                  y="-25%"
                  width="150%"
                  height="150%"
                  colorInterpolationFilters="sRGB"
                >
                  <feGaussianBlur stdDeviation="2.6" />
                </filter>
                <filter
                  id={reflHeavyId}
                  x="-35%"
                  y="-35%"
                  width="170%"
                  height="170%"
                  colorInterpolationFilters="sRGB"
                >
                  <feGaussianBlur stdDeviation="9" />
                </filter>
                <radialGradient id={reflPhoneId} cx="50%" cy="62%" r="52%">
                  <stop offset="0%" stopColor="#FFE3AA" stopOpacity="0.48" />
                  <stop offset="48%" stopColor="#DFAA64" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#DFAA64" stopOpacity="0" />
                </radialGradient>
                {/* Soft upward phone-lit face plane: dark forehead, warm lit cheeks & jaw */}
                <radialGradient id={reflSkinId} cx="50%" cy="76%" r="68%">
                  <stop offset="0%" stopColor="#FFE0A6" stopOpacity="0.34" />
                  <stop offset="46%" stopColor="#E9C79B" stopOpacity="0.2" />
                  <stop offset="82%" stopColor="#B89270" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#402C24" stopOpacity="0.02" />
                </radialGradient>
                <linearGradient id={reflHairId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#241813" stopOpacity="0.55" />
                  <stop offset="55%" stopColor="#160E0C" stopOpacity="0.62" />
                  <stop offset="100%" stopColor="#0E0808" stopOpacity="0.48" />
                </linearGradient>
                <linearGradient id={reflCoatId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2A1E1B" stopOpacity="0.62" />
                  <stop offset="55%" stopColor="#1A1212" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#0A0708" stopOpacity="0" />
                </linearGradient>
                <radialGradient id={reflCheekId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFD79E" stopOpacity="0.55" />
                  <stop offset="55%" stopColor="#D9768E" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#D9768E" stopOpacity="0" />
                </radialGradient>
                <linearGradient id={reflMaskGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fff" stopOpacity="0.95" />
                  <stop offset="68%" stopColor="#fff" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#fff" stopOpacity="0" />
                </linearGradient>
                <mask id={reflMaskId}>
                  <rect x="0" y="0" width="360" height="420" fill={`url(#${reflMaskGradId})`} />
                </mask>
              </defs>

              <g mask={`url(#${reflMaskId})`}>
                {/* Wide, diffused warm glow from the phone held below */}
                <g filter={`url(#${reflHeavyId})`}>
                  <ellipse
                    ref={reflPhoneGlowRef}
                    cx="180"
                    cy="252"
                    rx="126"
                    ry="135"
                    fill={`url(#${reflPhoneId})`}
                    fillOpacity="0.28"
                  />
                </g>

                <g filter={`url(#${reflSoftId})`}>
                  {/* Natural broad jacket/hoodie shoulders fading down into the dark glass */}
                  <path
                    d="M 18 418 C 22 330, 62 282, 134 264 L 148 232 L 212 232 L 226 264 C 298 282, 338 330, 342 418 Z"
                    fill={`url(#${reflCoatId})`}
                  />
                  {/* Soft overhead-lamp rim along the shoulders & subtle open collar */}
                  <path
                    d="M 46 344 C 66 300, 98 276, 138 265 M 222 265 C 262 276, 294 300, 314 344"
                    fill="none"
                    stroke="#F3E6D1"
                    strokeOpacity="0.095"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 144 262 C 155 284, 168 295, 180 299 C 192 295, 205 284, 216 262"
                    fill="none"
                    stroke="#FFE2A8"
                    strokeOpacity="0.1"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  {/* Neck in soft shadow with faint warm bounce */}
                  <path
                    d="M 153 218 L 150 264 Q 180 282 210 264 L 207 218 Z"
                    fill="#DFAA64"
                    fillOpacity="0.09"
                  />

                  {/* Subtle ears tucked beside the head */}
                  <ellipse cx="123" cy="158" rx="7" ry="15" fill="#E6C396" fillOpacity="0.12" />
                  <ellipse cx="237" cy="158" rx="7" ry="15" fill="#E6C396" fillOpacity="0.12" />
                  {/* Whisper-faint earbud glint (listening to the song on the metro) */}
                  <circle cx="125" cy="162" r="2.2" fill="#FFF2D6" fillOpacity="0.22" />
                  <circle cx="235" cy="162" r="2.2" fill="#FFF2D6" fillOpacity="0.22" />

                  {/* Natural face silhouette lit softly from below (no hard mask outline!) */}
                  <path
                    d="M 125 142 C 125 100, 146 78, 180 78 C 214 78, 235 100, 235 142 C 235 178, 222 206, 202 221 C 193 228, 186 230, 180 230 C 174 230, 167 228, 158 221 C 138 206, 125 178, 125 142 Z"
                    fill={`url(#${reflSkinId})`}
                  />

                  {/* Softly tousled, slightly wavy, asymmetric dark hair (natural organic crown) */}
                  <path
                    d="M 120 150 C 113 122, 118 96, 132 78 C 141 66, 152 62, 162 56 C 174 49, 189 52, 202 55 C 216 58, 228 70, 236 86 C 244 104, 246 126, 240 150 C 236 132, 231 116, 219 106 C 206 98, 194 94, 182 100 C 170 107, 157 112, 146 105 C 135 112, 126 128, 120 150 Z"
                    fill={`url(#${reflHairId})`}
                  />
                  {/* Soft, wispy overhead carriage-lamp sheen across the tousled hair */}
                  <ellipse
                    cx="178"
                    cy="66"
                    rx="36"
                    ry="10"
                    fill="#FFE6B4"
                    fillOpacity="0.055"
                    filter={`url(#${reflHeavyId})`}
                  />
                  <path
                    d="M 148 66 C 160 57, 173 54, 186 56 M 196 59 C 207 63, 216 71, 223 81"
                    fill="none"
                    stroke="#FFE6B4"
                    strokeOpacity="0.095"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 135 84 C 141 74, 149 67, 158 64"
                    fill="none"
                    stroke="#FFE6B4"
                    strokeOpacity="0.065"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  {/* Soft shadowed eye sockets for genuine human depth */}
                  <ellipse cx="155" cy="150" rx="16" ry="9" fill="#0B0607" fillOpacity="0.28" />
                  <ellipse cx="205" cy="150" rx="16" ry="9" fill="#0B0607" fillOpacity="0.28" />

                  {/* Faint soft brows */}
                  <path
                    d="M 140 137 Q 155 131 168 136 M 192 136 Q 205 131 220 137"
                    fill="none"
                    stroke="#1A100F"
                    strokeOpacity="0.45"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />

                  {/* Warm phone-lit cheekbone planes (wide, diffused, zero sticker look) */}
                  <ellipse ref={reflLeftCheekRef} cx="149" cy="174" rx="22" ry="15" fill={`url(#${reflCheekId})`} fillOpacity="0.16" />
                  <ellipse ref={reflRightCheekRef} cx="211" cy="174" rx="22" ry="15" fill={`url(#${reflCheekId})`} fillOpacity="0.16" />

                  {/* Gentle warm phone-light highlight on nose bridge & tip */}
                  <path
                    d="M 180 148 L 179.5 171"
                    fill="none"
                    stroke="#FFE5B2"
                    strokeOpacity="0.16"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <ellipse cx="180" cy="176" rx="5.5" ry="3" fill="#FFE6B6" fillOpacity="0.22" />

                  {/* Soft smiling eyes (dark gentle lash line + warm phone-lit lower lid crinkle) */}
                  <path
                    ref={reflLeftEyeRef}
                    d="M 145 150 Q 156 149.5 166 150.5"
                    fill="none"
                    stroke="#0A0607"
                    strokeOpacity="0.58"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    ref={reflRightEyeRef}
                    d="M 194 150.5 Q 204 149.5 215 150"
                    fill="none"
                    stroke="#0A0607"
                    strokeOpacity="0.58"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    ref={reflLeftLidRef}
                    d="M 147 152.5 Q 156 154 164 152.5"
                    fill="none"
                    stroke="#FFE7BA"
                    strokeOpacity="0.12"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <path
                    ref={reflRightLidRef}
                    d="M 196 152.5 Q 204 154 213 152.5"
                    fill="none"
                    stroke="#FFE7BA"
                    strokeOpacity="0.12"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />

                  {/* Subtle warm chin highlight */}
                  <path
                    d="M 148 210 C 160 225, 171 229, 180 229 C 189 229, 200 225, 212 210"
                    fill="none"
                    stroke="#FFE3AA"
                    strokeOpacity="0.24"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  {/* Tender, human smile — widens in exact sync with "widely" */}
                  <path ref={reflSmileTeethRef} d="" fill="#FFF2D8" fillOpacity="0" />
                  <path
                    ref={reflSmileRef}
                    d="M 169 196 Q 180 199 191 196"
                    fill="none"
                    stroke="#FFE6B4"
                    strokeOpacity="0.34"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    ref={reflLowerLipRef}
                    d="M 171 201.5 Q 180 205 189 201.5"
                    fill="none"
                    stroke="#FFE0A6"
                    strokeOpacity="0.16"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    ref={reflLeftFoldRef}
                    d=""
                    fill="none"
                    stroke="#FFE0A6"
                    strokeOpacity="0"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                  <path
                    ref={reflRightFoldRef}
                    d=""
                    fill="none"
                    stroke="#FFE0A6"
                    strokeOpacity="0"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                </g>
              </g>
            </svg>
          </div>

          {/* Soft lower dark-glass scrim so the sentence is always effortlessly legible */}
          <div className="msg-metro-scrim" />
        </div>

        {/* Rounded dark rubber/metal metro window bezel & faint side handrails */}
        <div className="msg-metro-bezel" />
        <div className="msg-metro-pole msg-metro-pole--left" />
        <div className="msg-metro-pole msg-metro-pole--right" />
      </div>

      {/* Sentence with the "widely" Smile Morph */}
      <div ref={sentenceRef} className="msg-metro-copy">
        <p className="sr-only">{beat.text}</p>
        <div className="msg-metro-sentence" aria-hidden="true">
          <span ref={topLineRef} className="msg-metro-top">
            <span className="msg-metro-only-desktop">{textParts.top}</span>
            <span className="msg-metro-only-compact">{textParts.fullBefore}</span>
          </span>

          <div className="msg-metro-row">
            <span ref={leftPartRef} className="msg-metro-side msg-metro-side--left msg-metro-only-desktop">
              {textParts.before}
            </span>

            <div className="msg-smile-wrap">
              <div ref={smileGlowRef} className="msg-smile-glow" />
              {smile ? (
                <svg
                  ref={smileSvgRef}
                  className="msg-smile-svg"
                  viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`}
                  overflow="visible"
                >
                  <defs>
                    <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop ref={gradStop0Ref} offset="0%" stopColor="#F3E6D1" />
                      <stop ref={gradStop1Ref} offset="50%" stopColor="#F3E6D1" />
                      <stop ref={gradStop2Ref} offset="100%" stopColor="#F3E6D1" />
                    </linearGradient>
                    <filter
                      id={gooFilterId}
                      x="-18%"
                      y="-25%"
                      width="136%"
                      height="150%"
                      colorInterpolationFilters="sRGB"
                    >
                      <feGaussianBlur
                        ref={gooBlurRef}
                        in="SourceGraphic"
                        stdDeviation="0"
                        result="blur"
                      />
                      <feColorMatrix
                        ref={gooMatrixRef}
                        in="blur"
                        mode="matrix"
                        values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"
                        result="goo"
                      />
                    </filter>
                  </defs>
                  <path
                    ref={smilePathRef}
                    d={smile.flatPathData}
                    fill={`url(#${gradId})`}
                    fillRule="nonzero"
                  />
                </svg>
              ) : (
                <span className="msg-smile-fallback">{textParts.word}</span>
              )}
            </div>

            <span ref={rightPartRef} className="msg-metro-side msg-metro-side--right">
              {textParts.after}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});

export default Beat6Metro;
