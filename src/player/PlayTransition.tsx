import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import type { SongModule } from "./contract";
import { WISH } from "../config";
import { sfx } from "../audio/sfx";
import { computeGeometry } from "../wish/turntable/geometry";
import {
  loadTurntableCover,
  queryTurntableElements,
  renderTurntableScene,
} from "../wish/turntable/scene";
import type { TurntableConfig } from "../wish/turntable/types";

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full = clean.length === 3
    ? clean.split("").map((ch) => ch + ch).join("")
    : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const c = (x: number, y: number) =>
    Math.max(0, Math.min(255, Math.round(x + (y - x) * t)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(ar, br)}${c(ag, bg)}${c(ab, bb)}`;
}

function tintTurntableConfig(base: TurntableConfig, palette: SongModule["meta"]["palette"]): TurntableConfig {
  const { bg, glow, accent } = palette;
  return {
    ...base,
    palette: {
      ...base.palette,
      backdropCore: mixHex(bg, glow, 0.36),
      backdropMid: mixHex("#080607", bg, 0.72),
      backdropEdge: "#060405",
      plinthTop: mixHex(bg, glow, 0.34),
      plinthMid: mixHex(bg, glow, 0.16),
      plinthBase: mixHex("#080607", bg, 0.8),
      plinthBevel: `${accent}24`,
      plinthRimLight: `${accent}52`,
      platterInner: mixHex(bg, glow, 0.18),
      platterMid: mixHex("#080607", bg, 0.5),
      platterRim: `${accent}36`,
      labelInk: mixHex("#0a0607", bg, 0.65),
      labelPink: glow,
      labelPinkSoft: mixHex(glow, accent, 0.45),
      labelGold: accent,
      shellLight: mixHex(bg, glow, 0.45),
      shellDark: mixHex("#0a0708", bg, 0.75),
      controlBody: mixHex("#070506", bg, 0.55),
      controlRim: `${accent}3a`,
      indicator: accent,
      knob: mixHex("#0b0708", glow, 0.22),
    },
  } as unknown as TurntableConfig;
}

interface Props {
  song: SongModule;
  reduced: boolean;
  /** Fires at the needle drop — the shell starts the clip here. */
  onNeedleDrop: () => void;
  onDone: () => void;
}

/**
 * PLAY TRANSITION — reuses the real top-down turntable SVG deck from
 * `src/wish/turntable/`, placing the selected song's cover art on the spinning
 * vinyl label, dropping the record onto the platter, spinning up under the
 * fixed conic sheen, swinging the tonearm onto the outer groove, and firing
 * `onNeedleDrop` right as the needle lands.
 */
export function PlayTransition({ song, reduced, onNeedleDrop, onDone }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef({ onNeedleDrop, onDone });
  cbRef.current = { onNeedleDrop, onDone };

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const cfg = tintTurntableConfig(WISH.turntable, song.meta.palette);
    const W = Math.max(1, window.innerWidth);
    const H = Math.max(1, window.innerHeight);
    const geo = computeGeometry(cfg, W, H);
    root.innerHTML = renderTurntableScene(cfg, geo);
    loadTurntableCover(root, song.meta.sleeveArt);

    const els = queryTurntableElements(root);
    const { bg, glow } = song.meta.palette;
    els.warm.style.background =
      `radial-gradient(115% 88% at 50% 46%, ${glow}66 0%, ${bg} 48%, #070506 100%)`;

    const center = `${geo.center.x} ${geo.center.y}`;
    const pivot = `${geo.pivot.x} ${geo.pivot.y}`;
    const settle = cfg.beats.settle;
    const arm = cfg.beats.arm;

    const drop = () => {
      try { sfx.thud(0.5); } catch { /* locked */ }
      if (navigator.vibrate) navigator.vibrate(14);
      cbRef.current.onNeedleDrop();
    };

    // Show the full assembled deck (grooves, label, controls, tonearm, sheen)
    gsap.set(els.cast, { autoAlpha: 0 });
    gsap.set(
      [els.discBody, els.platterArt, els.label, els.spindle, els.controls, els.armAll],
      { opacity: 1 },
    );
    els.grooveEls.forEach((ring, i) => {
      gsap.set(ring, {
        attr: { r: geo.grooveRadii[i] ?? geo.R },
        opacity: geo.grooveOpacities[i] ?? 0,
      });
    });
    gsap.set(els.sheen, { opacity: cfg.sheen.opacity });
    gsap.set(els.plinth, { opacity: 1, scale: 1, svgOrigin: center });
    gsap.set(els.rotor, { rotation: 0, svgOrigin: center });
    gsap.set(els.armLift, { scale: 1, svgOrigin: pivot });
    gsap.set([els.armSwing, els.armShadowSwing], { rotation: 0, svgOrigin: pivot });
    gsap.set(els.armShadowWrap, { opacity: arm.shadowRest });

    let spin: gsap.core.Tween | null = null;
    const tl = gsap.timeline({ onComplete: () => cbRef.current.onDone() });

    if (reduced) {
      gsap.set(els.warm, { opacity: 1 });
      gsap.set(els.recordMotion, { scale: 1, y: 0, svgOrigin: center });
      gsap.set(els.contactShadow, { opacity: settle.shadowTo, scale: 1, svgOrigin: center });
      gsap.set([els.armSwing, els.armShadowSwing], { rotation: geo.playRotationDeg, svgOrigin: pivot });
      tl.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.18 })
        .call(drop)
        .to({}, { duration: 0.25 })
        .to(root, { opacity: 0, duration: 0.22 });
      return () => { tl.kill(); root.replaceChildren(); };
    }

    gsap.set(root, { opacity: 0 });
    gsap.set(els.warm, { opacity: 0 });
    gsap.set(els.recordMotion, { scale: 1.055, y: -14, svgOrigin: center });
    gsap.set(els.contactShadow, { opacity: settle.shadowFrom, scale: 1.04, svgOrigin: center });

    // 1 · Reveal the real turntable deck & song palette backdrop
    tl.to(root, { opacity: 1, duration: 0.28, ease: "power2.out" }, 0);
    tl.to(els.warm, { opacity: 1, duration: 0.5, ease: "power2.out" }, 0);

    // 2 · Record settles onto the platter
    tl.to(els.recordMotion, { scale: 1, y: 0, duration: 0.45, ease: "power3.out" }, 0.18);
    tl.to(els.contactShadow, { opacity: settle.shadowTo, scale: 1, duration: 0.45, ease: "power3.out" }, 0.18);

    // 3 · Platter spins up smoothly beneath the fixed conic sheen
    tl.to(els.rotor, { rotation: 210, duration: 1.15, ease: "power2.in" }, 0.45);
    tl.call(() => {
      spin = gsap.to(els.rotor, {
        rotation: "+=360",
        duration: cfg.beats.spin.periodSec,
        ease: "none",
        repeat: -1,
      });
    }, undefined, 1.6);

    // 4 · Tonearm lifts, swings across onto the outer groove, hovers, and drops
    tl.to(els.armLift, { scale: arm.liftScale, duration: 0.18, ease: "power2.out" }, 0.62);
    tl.to(els.armShadowWrap, { opacity: arm.shadowLift, duration: 0.18, ease: "power2.out" }, 0.62);
    tl.to(
      [els.armSwing, els.armShadowSwing],
      { rotation: geo.playRotationDeg, duration: 0.58, ease: "power2.inOut" },
      0.74,
    );
    tl.to(els.armLift, { scale: 1, duration: 0.16, ease: "power2.in" }, 1.38);
    tl.to(els.armShadowWrap, { opacity: arm.shadowRest, duration: 0.16, ease: "power2.in" }, 1.38);

    // 5 · Needle drop (thump + clip starts) + micro-pulse
    tl.call(drop, undefined, 1.54);
    tl.to(els.plinth, { y: 2.5, duration: 0.06, ease: "power2.out" }, 1.54);
    tl.to(els.plinth, { y: 0, duration: 0.18, ease: "power3.out" }, 1.6);

    // 6 · Spin briefly with needle down, then push smoothly into the song edit
    tl.to(els.unit, { scale: 1.06, duration: 0.42, ease: "power2.in" }, 2.12);
    tl.to(root, { opacity: 0, duration: 0.36, ease: "power2.in" }, 2.18);

    return () => {
      tl.kill();
      spin?.kill();
      root.replaceChildren();
    };
  }, [reduced, song.meta.id, song.meta.sleeveArt, song.meta.palette]);

  return (
    <div
      className="play-transition wish-turntable"
      ref={rootRef}
      style={{ zIndex: 30, background: song.meta.palette.bg }}
      aria-hidden="true"
    />
  );
}
