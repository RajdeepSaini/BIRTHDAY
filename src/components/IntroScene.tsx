import { useEffect, useRef } from "react";
import { CONFIG } from "../config";
import { createStore } from "../engine/store";
import { Stage } from "../engine/stage";
import { Confetti } from "../engine/confetti";
import { buildIntro } from "../timeline/intro";
import type { IntroCtx, IntroRefs } from "../timeline/context";
import { GlitchStack } from "./GlitchStack";

const WORDS = CONFIG.copy.headline.split(" ");
const GHOST_ROWS = 16;
const RING_CFG = CONFIG.birthdayRings;
const CX = 500;
const CY = 500;

/** Closed SVG circle path starting at top (12 o'clock), going clockwise. */
function circlePathD(r: number, cx = CX, cy = CY): string {
  return `M ${cx} ${cy - r} a ${r},${r} 0 1,1 0,${r * 2} a ${r},${r} 0 1,1 0,${-r * 2}`;
}

/** Upper semi-circular arc path for centered small-caps eyebrow inside the eye. */
function topArcPathD(r: number, cx = CX, cy = CY): string {
  return `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
}

interface Props {
  started: boolean;
  reduced: boolean;
}

/**
 * The full-screen intro. Layers (back to front):
 *   scene hook (dark placeholder) → stage canvas (ball + liquid)
 *   → ghost headline → concentric birthday rings → main headline (+ redaction bars) → confetti canvas
 */
export default function IntroScene({ started, reduced }: Props) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLCanvasElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    const stageCanvas = stageRef.current;
    const confettiCanvas = confettiRef.current;
    if (!started || !scene || !stageCanvas || !confettiCanvas) return;

    const syncRingScale = () => {
      const w = scene.clientWidth || window.innerWidth;
      const h = scene.clientHeight || window.innerHeight;
      const ringBox = Math.ceil(Math.hypot(w, h) * 1.08);
      const eyePx = Math.round(ringBox * ((RING_CFG.eyeRadius * 2) / 1000));
      scene.style.setProperty("--rings-size", `${ringBox}px`);
      scene.style.setProperty("--rings-eye", `${eyePx}px`);
    };
    syncRingScale();

    const refs: IntroRefs = {
      scene,
      ghost: scene.querySelector<HTMLElement>("[data-ghost]")!,
      ghostStack: scene.querySelector<HTMLElement>("[data-ghost-stack]")!,
      main: scene.querySelector<HTMLElement>("[data-main]")!,
      wordStacks: Array.from(scene.querySelectorAll<HTMLElement>("[data-word-stack]")),
      bars: Array.from(scene.querySelectorAll<HTMLElement>("[data-bar]")),
      ringsWrap: scene.querySelector<HTMLElement>("[data-rings-wrap]")!,
      rings: Array.from(scene.querySelectorAll<HTMLElement>("[data-ring]")),
      seal: scene.querySelector<HTMLElement>("[data-seal]"),
    };

    const store = createStore(scene.clientWidth, scene.clientHeight);
    const stage = new Stage(stageCanvas, store);
    const confetti = new Confetti(confettiCanvas);
    stage.play();

    const ctx: IntroCtx = { refs, store, stage, confetti, reduced };

    let alive = true;
    let timeline: ReturnType<typeof buildIntro> | null = null;
    // Wait for the faces to be ready so the text never swaps late.
    document.fonts.ready.then(() => {
      if (alive) timeline = buildIntro(ctx);
    });

    const onResize = () => {
      syncRingScale();
      stage.resize();
      confetti.resize();
    };
    window.addEventListener("resize", onResize);

    return () => {
      alive = false;
      timeline?.kill();
      stage.stop();
      confetti.stop();
      window.removeEventListener("resize", onResize);
    };
  }, [started, reduced]);

  const eyeR = RING_CFG.eyeRadius;
  const starY = CY + eyeR * 0.66;

  return (
    <div ref={sceneRef} className="scene" aria-label="Birthday intro">
      {/* Dark placeholder. Once the liquid drains, this is what shows. */}
      <div className="scene-hook" data-scene-hook>
        <span className="hook-caption">next scene mounts here</span>
      </div>

      <canvas ref={stageRef} className="layer stage-canvas" aria-hidden="true" />

      <div className="ghost" data-ghost aria-hidden="true">
        <GlitchStack className="gs-fill" fontFamily={CONFIG.fonts.heavy.family} data-ghost-stack="">
          <div className="ghost-rows">
            {Array.from({ length: GHOST_ROWS }, (_, i) => (
              <span key={i} className="ghost-row">
                {CONFIG.copy.headline}
              </span>
            ))}
          </div>
        </GlitchStack>
      </div>

      <div className="bd-rings-wrap" data-rings-wrap aria-hidden="true">
        <svg className="bd-rings-svg" viewBox="0 0 1000 1000">
          <defs>
            <radialGradient id="bd-eye-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#4A1020" stopOpacity="0.62" />
              <stop offset="72%" stopColor="#6E1C30" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#A8344F" stopOpacity="0" />
            </radialGradient>
            <path id="bd-eye-arc" d={topArcPathD(eyeR * 0.78)} />
            {RING_CFG.rings.map((ring, idx) => (
              <path key={idx} id={`bd-ring-path-${idx}`} d={circlePathD(ring.r)} />
            ))}
          </defs>

          {/* Warm center vignette disc & gold seal framing HAPPY BIRTHDAY */}
          <g className="bd-seal" data-seal>
            <circle cx={CX} cy={CY} r={eyeR * 1.12} fill="url(#bd-eye-glow)" />
            <circle cx={CX} cy={CY} r={eyeR} fill="none" stroke={CONFIG.colors.cream} strokeOpacity="0.4" strokeWidth="1.1" />
            <circle cx={CX} cy={CY} r={eyeR - 6} fill="none" stroke={CONFIG.colors.gold} strokeOpacity="0.88" strokeWidth="1.5" />
            <circle cx={CX} cy={CY} r={eyeR - 12} fill="none" stroke={CONFIG.colors.cream} strokeOpacity="0.16" strokeWidth="0.7" />
            <text
              fill={CONFIG.colors.gold}
              fillOpacity="0.92"
              fontFamily={CONFIG.fonts.mono.family}
              fontSize="8.5"
              letterSpacing="2.8"
            >
              <textPath href="#bd-eye-arc" startOffset="50%" textAnchor="middle">
                {`• ${RING_CFG.eyebrow} •`}
              </textPath>
            </text>
            {/* 4-point star emblem under HAPPY BIRTHDAY inside the inner seal */}
            <path
              d={`M ${CX} ${starY - 8} Q ${CX} ${starY} ${CX + 8} ${starY} Q ${CX} ${starY} ${CX} ${starY + 8} Q ${CX} ${starY} ${CX - 8} ${starY} Q ${CX} ${starY} ${CX} ${starY - 8} Z`}
              fill={CONFIG.colors.gold}
              fillOpacity="0.92"
            />
          </g>

          {/* Subtle orbital hairline rules between rings */}
          <g className="bd-ring" data-ring data-spin="28">
            <circle cx={CX} cy={CY} r={171} fill="none" stroke={CONFIG.colors.gold} strokeOpacity="0.32" strokeWidth="0.9" strokeDasharray="2 7" />
            <circle cx={CX} cy={CY} r={326} fill="none" stroke={CONFIG.colors.cream} strokeOpacity="0.14" strokeWidth="0.8" />
          </g>

          {/* Concentric rotating typography rings */}
          {RING_CFG.rings.map((ring, idx) => {
            const circ = Math.round(2 * Math.PI * ring.r * 0.992);
            const repeated = ring.phrase.repeat(ring.repeats);
            return (
              <g key={idx} className="bd-ring" data-ring data-spin={String(ring.spinDeg)}>
                <text
                  fill={ring.color}
                  fillOpacity={ring.opacity}
                  fontFamily={CONFIG.fonts[ring.font].family}
                  fontSize={ring.fontSize}
                  fontStyle={ring.italic ? "italic" : "normal"}
                  letterSpacing={ring.tracking}
                  dominantBaseline="central"
                >
                  <textPath
                    href={`#bd-ring-path-${idx}`}
                    textLength={circ}
                    lengthAdjust="spacing"
                  >
                    {repeated}
                  </textPath>
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <h2 className="main" data-main>
        {WORDS.map((word) => (
          <span key={word} className="word">
            <GlitchStack data-word-stack="">{word}</GlitchStack>
            <span className="bar" data-bar aria-hidden="true" />
          </span>
        ))}
        <span className="sr-only">{CONFIG.copy.headline}</span>
      </h2>

      <canvas ref={confettiRef} className="layer confetti-canvas" aria-hidden="true" />
    </div>
  );
}
