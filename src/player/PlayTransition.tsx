import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import type { SongModule } from "./contract";
import { Sleeve } from "./Sleeve";
import { Vinyl } from "./Vinyl";
import { sfx } from "../audio/sfx";

interface Props {
  song: SongModule;
  reduced: boolean;
  /** Fires at the needle drop — the shell starts the clip here. */
  onNeedleDrop: () => void;
  onDone: () => void;
}

/**
 * PLAY TRANSITION — a short, simplified echo of the site's vinyl bridge:
 * the record slides out of its sleeve, the sleeve drops away, the record
 * lowers onto a ghost platter, the tonearm swings over, the needle drops
 * (thud + haptic + the clip starts), the disc spins up and shrinks into the
 * little now-playing record on the Listen screen.
 */
export function PlayTransition({ song, reduced, onNeedleDrop, onDone }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sleeveRef = useRef<HTMLDivElement>(null);
  const vinylRef = useRef<HTMLDivElement>(null);
  const platterRef = useRef<HTMLDivElement>(null);
  const armRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef({ onNeedleDrop, onDone });
  cbRef.current = { onNeedleDrop, onDone };

  useLayoutEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    const sleeve = sleeveRef.current;
    const vinyl = vinylRef.current;
    const platter = platterRef.current;
    const arm = armRef.current;
    if (!root || !stage || !sleeve || !vinyl || !platter || !arm) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const mobile = w < 760;
    const S0 = mobile ? Math.min(w * 0.78, h * 0.42) : Math.min(h * 0.5, w * 0.31);
    const final = Math.min(w, h) * (mobile ? 0.72 : 0.58);
    const scaleUp = final / (S0 * 0.96);
    const disc = vinyl.querySelector<HTMLElement>(".vinyl-disc");
    const rect = stage.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const ctx = gsap.context(() => {
      gsap.set(vinyl, { x: S0 * 0.3 });
      gsap.set(arm, { rotation: -36, transformOrigin: "78% 16%" });
      gsap.set(platter, { autoAlpha: 0, scale: 0.9 });

      const drop = () => {
        try { sfx.thud(0.5); } catch { /* locked */ }
        if (navigator.vibrate) navigator.vibrate(14);
        cbRef.current.onNeedleDrop();
      };

      if (reduced) {
        gsap.timeline({ onComplete: () => cbRef.current.onDone() })
          .to(root, { autoAlpha: 1, duration: 0.15 })
          .call(drop)
          .to({}, { duration: 0.3 })
          .to(root, { autoAlpha: 0, duration: 0.2 });
        return;
      }

      const tl = gsap.timeline({ onComplete: () => cbRef.current.onDone() });
      // 1 · the record slides out of the sleeve
      tl.to(vinyl, { x: S0 * 0.82, duration: 0.5, ease: "power2.inOut" }, 0);
      tl.to(sleeve, { x: -S0 * 0.05, duration: 0.5, ease: "power2.inOut" }, 0);
      // 2 · the sleeve drops away; the record lowers to the deck, centred
      tl.to(sleeve, { y: S0 * 0.55, autoAlpha: 0, duration: 0.5, ease: "power2.in" }, 0.5);
      tl.to(vinyl, { x: 0, y: h * 0.02, scale: scaleUp, duration: 0.6, ease: "power3.inOut" }, 0.5);
      tl.to(stage, { rotationX: 14, duration: 0.6, ease: "power2.inOut" }, 0.5);
      tl.to(platter, { autoAlpha: 1, scale: 1, duration: 0.45, ease: "power2.out" }, 0.75);
      // 3 · the tonearm swings over and the needle drops
      tl.to(arm, { autoAlpha: 1, duration: 0.2 }, 0.95);
      tl.to(arm, { rotation: 0, duration: 0.45, ease: "power2.inOut" }, 1.0);
      tl.call(drop, undefined, 1.45);
      // 4 · spin-up, then the record becomes the now-playing icon
      if (disc) tl.to(disc, { rotation: 320, duration: 0.9, ease: "power1.in" }, 1.45);
      tl.to(arm, { autoAlpha: 0, duration: 0.2 }, 2.05);
      tl.to(platter, { autoAlpha: 0, duration: 0.25 }, 2.05);
      tl.to(stage, { rotationX: 0, duration: 0.25 }, 2.05);
      tl.to(vinyl, {
        x: w - 30 - cx,
        y: h - 26 - cy,
        scale: 22 / (S0 * 0.96),
        autoAlpha: 0,
        duration: 0.35,
        ease: "power2.in",
      }, 2.05);
    }, root);

    return () => ctx.revert();
  }, [reduced, song.meta.id]);

  const glow = song.meta.palette.glow;
  return (
    <div className="play-transition" ref={rootRef} aria-hidden="true">
      <div
        className="trans-glow"
        style={{ background: `radial-gradient(60% 48% at 50% 46%, ${glow}88 0%, ${glow}30 42%, transparent 74%)` }}
      />
      <div className="trans-persp">
        <div className="trans-stage" ref={stageRef}>
          <div className="trans-platter" ref={platterRef} />
          <div className="trans-vinyl" ref={vinylRef}>
            <Vinyl sunSize={30} />
          </div>
          <div className="trans-sleeve" ref={sleeveRef}>
            <Sleeve song={song} locked={false} />
          </div>
          <div className="trans-arm" ref={armRef}>
            <svg viewBox="0 0 100 100" fill="none">
              <circle cx="78" cy="16" r="7" fill="#2A2118" stroke="#E8B866" strokeOpacity="0.5" strokeWidth="1.2" />
              <circle cx="78" cy="16" r="2.4" fill="#E8B866" />
              <path d="M78 16 L64 52 L58 66" stroke="#C9B694" strokeWidth="2.4" strokeLinecap="round" />
              <rect x="54.4" y="63" width="7.5" height="12" rx="2" transform="rotate(24 58 66)" fill="#3A2C1C" stroke="#E8B866" strokeOpacity="0.4" strokeWidth="0.8" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}