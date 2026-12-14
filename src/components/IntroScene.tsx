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

interface Props {
  started: boolean;
  reduced: boolean;
}

/**
 * The full-screen intro. Layers (back to front):
 *   scene hook (dark placeholder) → stage canvas (ball + liquid)
 *   → ghost headline → main headline (+ redaction bars) → confetti canvas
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

    const refs: IntroRefs = {
      scene,
      ghost: scene.querySelector<HTMLElement>("[data-ghost]")!,
      ghostStack: scene.querySelector<HTMLElement>("[data-ghost-stack]")!,
      main: scene.querySelector<HTMLElement>("[data-main]")!,
      wordStacks: Array.from(scene.querySelectorAll<HTMLElement>("[data-word-stack]")),
      bars: Array.from(scene.querySelectorAll<HTMLElement>("[data-bar]")),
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
