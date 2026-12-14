import gsap from "gsap";
import { WISH, type ThemeKey } from "../config";
import { grainDataUri, hexToHsl, hslToHex, livingGradient, textFromBg } from "../engine/color";
import type { AudioBed } from "./audioBed";

export type TL = gsap.core.Timeline;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One full-screen layer: a living background plus a content wrapper. */
export interface Screen {
  el: HTMLDivElement;
  fill: HTMLDivElement;
  inner: HTMLDivElement;
  bg: string; // base colour (used to derive text)
  life: gsap.core.Timeline;
}

/** Everything a scene builder needs. Builders run in order and may share state. */
export interface WishCtx {
  stage: HTMLElement;
  W: number;
  H: number;
  pad: number;
  beat: number;
  bed: AudioBed;
  prev: Screen | null; // the screen currently on top (set by enterScreen)
  z: number;
  startAt: number; // master time at which the scene being built starts (set by the master)
  shared: {
    dockBox?: Box; // free space right of scene 1's docked ghost
    irisAt?: { x: number; y: number }; // where the white reset of scene 6 grows from
    white?: Screen; // scene 6's white screen, reused by scene 7
  };
}

/** The one easing set every scene uses. */
export const E = WISH.ease;

export const px = (n: number) => `${n.toFixed(2)}px`;

/**
 * The next scene-local time that falls on the audio bed's grid.
 * div 1 = on a beat, 2 = on a half-beat (the bed plays both).
 */
export function onGrid(ctx: WishCtx, t: number, div = 1): number {
  const step = ctx.beat / div;
  return Math.ceil((ctx.startAt + t) / step - 1e-4) * step - ctx.startAt;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  parent?: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  parent?.appendChild(node);
  return node;
}

const GRAIN = grainDataUri(WISH.life.grain);

function applyLife(node: HTMLElement, fill: HTMLDivElement, glow: HTMLDivElement, bg: string, drifted: boolean) {
  const L = WISH.life;
  const [bh, bs, bl] = hexToHsl(bg);
  const st = { h: 0, s: 0, l: 0, x: 0, y: 0, a: 0 };
  const paint = () => {
    const base = drifted ? hslToHex(bh + st.h, bs + st.s, bl + st.l) : bg;
    fill.style.background = base;
    glow.style.background = livingGradient(base, { h: st.h * 0.5, s: st.s * 0.5, l: st.l * 0.5 }, { x: st.x, y: st.y, angle: st.a });
    node.style.setProperty("--wish-fg", textFromBg(base, false));
    node.style.setProperty("--wish-fg-em", textFromBg(base, true));
  };
  paint();

  const tl = gsap.timeline({ repeat: -1, yoyo: true });
  if (!drifted) {
    // white stays stable: just keep the derived text colours in sync
    tl.to({}, { duration: L.period, onUpdate: paint });
    return tl;
  }
  tl.to(
    st,
    {
      h: L.hue,
      s: L.sat,
      l: L.light,
      x: L.shift,
      y: -L.shift,
      a: L.angle,
      duration: L.period,
      ease: "sine.inOut",
      onUpdate: paint,
    },
    0,
  );
  // drift the glow layer with transforms only (smooth, cheap)
  tl.to(glow, { xPercent: 4, yPercent: -3, scale: 1.06, duration: L.period * 1.6, ease: "sine.inOut", yoyo: true, repeat: -1 }, 0);
  return tl;
}

/** Creates a hidden screen with a living background. */
export function makeScreen(ctx: WishCtx, theme: ThemeKey): Screen {
  const bg = WISH.themes[theme].bg;
  const node = el("div", "wish-screen", ctx.stage);
  node.style.zIndex = String(++ctx.z);

  const fill = el("div", "wish-fill", node);
  const glow = el("div", "wish-glow", node);
  const grain = el("div", "wish-grain", node);
  grain.style.backgroundImage = GRAIN;
  const inner = el("div", "wish-inner", node);

  const life = applyLife(node, fill, glow, bg, theme !== "white");
  gsap.set(node, { autoAlpha: 0 });
  return { el: node, fill, inner, bg, life };
}
