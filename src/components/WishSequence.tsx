import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { CONFIG, WISH } from "../config";
import { AudioBed } from "../wish/audioBed";
import type { TL, WishCtx } from "../wish/context";
import { buildWish } from "../wish/master";
import { buildReducedWish } from "../wish/scenes/reduced";
import { unmountTurntable } from "../wish/turntable";
import { unmountGoldenBrown } from "../songs/goldenBrown/scene";

type Phase = "idle" | "playing" | "done";

/**
 * Mounts the Wish sequence over the intro's dark placeholder. It stays hidden
 * and inert until the intro dispatches "intro:complete", then builds the master
 * timeline for the current screen size and plays it. When it finishes (or is
 * skipped to the end) it reveals the teaser hook and dispatches "wish:complete".
 */
export default function WishSequence({ reduced }: { reduced: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const hookRef = useRef<HTMLElement>(null);
  const skipRef = useRef<() => void>(() => {});
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    const hook = hookRef.current;
    if (!root || !stage || !hook) return;

    const bed = new AudioBed();
    let master: TL | null = null;
    let size = { w: 0, h: 0 };
    let state: Phase = "idle";
    let timer = 0;

    // warm the faces so the first measure is correct
    Object.values(CONFIG.fonts).forEach((f) => void document.fonts?.load(`500 40px ${f.family}`));

    const labels = () =>
      Object.entries(master?.labels ?? {})
        .map(([name, time]) => ({ name, time }))
        .sort((a, b) => a.time - b.time);

    const done = () => {
      if (state === "done") return;
      state = "done";
      setPhase("done");
      window.dispatchEvent(new CustomEvent("fakeEnding:complete"));
      window.dispatchEvent(new CustomEvent("wish:complete"));
    };

    const build = (): TL => {
      master?.kill();
      stage.replaceChildren();
      gsap.set(stage, { opacity: 1 });
      size = { w: root.clientWidth, h: root.clientHeight };
      const ctx: WishCtx = {
        stage,
        W: size.w,
        H: size.h,
        pad: Math.min(size.w, size.h) * WISH.type.pad,
        beat: WISH.beat,
        bed,
        prev: null,
        z: 0,
        startAt: 0,
        shared: {},
      };
      master = reduced ? buildReducedWish(ctx, hook, done) : buildWish(ctx, hook, done);
      return master;
    };

    const start = () => {
      if (state !== "idle") return;
      state = "playing";
      setPhase("playing");
      root.style.visibility = "visible";
      bed.start();
      build().play(0);
    };

    /** Jump straight to the teaser hook / countdown complete. */
    const end = () => {
      master?.pause();
      bed.stop(0.4);
      hook.setAttribute("data-countdown-complete", "true");
      gsap.set(hook, { autoAlpha: 1 });
      gsap.to(stage, { opacity: 0, duration: 0.5, ease: WISH.ease.soft, onComplete: done });
    };

    skipRef.current = () => {
      if (state !== "playing" || !master) return;
      bed.cancelFx();
      const now = master.time();
      const next = labels().find((l) => l.time > now + 0.05);
      if (WISH.skip.mode === "end" || !next || next.name === "outro") end();
      else master.seek(next.time, true); // sounds between here and there are not fired
    };

    // Layout is measured per build, so rebuild on a real size change and resume the same scene.
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (state !== "playing" || !master) return;
        const w = root.clientWidth;
        const h = root.clientHeight;
        if (Math.abs(w - size.w) < 2 && Math.abs(h - size.h) < 140) return; // mobile URL bar
        const now = master.time();
        const current = labels()
          .filter((l) => l.time <= now + 0.01)
          .pop();
        build().play(current ? current.name : 0);
      }, 200);
    };

    window.addEventListener("intro:complete", start);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("intro:complete", start);
      window.removeEventListener("resize", onResize);
      window.clearTimeout(timer);
      master?.kill();
      bed.stop(0.1);
      // Stops the turntable overlay's own audio/timeline if this effect is torn down.
      unmountTurntable();
      unmountGoldenBrown();
      stage.replaceChildren();
      root.style.visibility = "";
      skipRef.current = () => {};
    };
  }, [reduced]);

  return (
    <div ref={rootRef} className="wish" aria-hidden={phase === "idle"}>
      {/* ================= POST-COUNTDOWN HOOK =================
          The next section (bringing color back to reveal the playlist scenes)
          plugs in right here once the 3-2-1 film countdown cuts hard to black.
          Listen for window event "fakeEnding:complete" or "fakeEnding:countdownComplete",
          or check the hook attribute data-countdown-complete="true". */}
      <section ref={hookRef} className="teaser-hook" data-teaser-hook data-countdown-hook>
        <span className="hook-caption">next section mounts here</span>
      </section>

      <div ref={stageRef} className="wish-stage" />

      {phase === "playing" && WISH.skip.mode !== "off" && (
        <button type="button" className="wish-skip" onClick={() => skipRef.current()}>
          {WISH.skip.label}
        </button>
      )}
    </div>
  );
}
