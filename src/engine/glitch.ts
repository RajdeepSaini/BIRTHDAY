import { CONFIG, type FontKey } from "../config";

export const SLICE_COUNT = 6;

/** Minimal structural type for the bits of a GSAP timeline we use. */
interface CallableTimeline {
  call: (callback: () => void, params: undefined, position: number) => unknown;
}

/**
 * DOM glitch: each text "stack" is a base layer plus N slice layers (horizontal
 * strips with their own x-offset) and two RGB-split layers. Frames are painted
 * from GSAP timelines via `scheduleGlitch`. No noise, no static overlays.
 */

export interface Slice {
  top: number; // % of height
  bottom: number; // % of height
  dx: number; // px horizontal shift
}

export interface GlitchFrame {
  t: number; // seconds from the scheduled start
  intensity: number; // 0 = clean (clears the glitch)
  font?: FontKey;
}

/** Random strips that always cover the full height (so there are never blank frames). */
export function randomSlices(intensity: number): Slice[] {
  const n = Math.min(CONFIG.glitch.slices, 3 + Math.round(intensity * 3));
  const cuts = [0, ...Array.from({ length: n - 1 }, () => Math.random() * 100).sort((a, b) => a - b), 100];
  const shift = CONFIG.glitch.shift * intensity;
  return Array.from({ length: n }, (_, i) => ({
    top: cuts[i],
    bottom: cuts[i + 1],
    dx: Math.random() < 0.7 ? (Math.random() * 2 - 1) * shift : 0,
  }));
}

export function paintGlitch(stack: HTMLElement, slices: Slice[], rgb: number) {
  const base = stack.querySelector<HTMLElement>(".gs-base");
  const layers = stack.querySelectorAll<HTMLElement>(".gs-slice");
  const rgbA = stack.querySelector<HTMLElement>(".gs-rgb-a");
  const rgbB = stack.querySelector<HTMLElement>(".gs-rgb-b");
  if (base) base.style.visibility = "hidden";

  layers.forEach((el, i) => {
    const s = slices[i];
    if (!s) {
      el.style.visibility = "hidden";
      return;
    }
    el.style.visibility = "visible";
    el.style.clipPath = `inset(${s.top}% 0 ${100 - s.bottom}% 0)`;
    el.style.transform = `translate3d(${s.dx.toFixed(1)}px,0,0)`;
  });

  if (rgbA) {
    rgbA.style.visibility = rgb > 0.1 ? "visible" : "hidden";
    rgbA.style.transform = `translate3d(${(-rgb).toFixed(1)}px,0,0)`;
  }
  if (rgbB) {
    rgbB.style.visibility = rgb > 0.1 ? "visible" : "hidden";
    rgbB.style.transform = `translate3d(${rgb.toFixed(1)}px,0,0)`;
  }
}

export function clearGlitch(stack: HTMLElement) {
  stack.querySelector<HTMLElement>(".gs-base")!.style.visibility = "visible";
  stack.querySelectorAll<HTMLElement>(".gs-layer").forEach((el) => {
    el.style.visibility = "hidden";
    el.style.transform = "";
    el.style.clipPath = "";
  });
}

/** Schedules glitch frames on a timeline. All stacks get the same frame (in sync). */
export function scheduleGlitch(tl: CallableTimeline, at: number, stacks: HTMLElement[], frames: GlitchFrame[]) {
  frames.forEach((f) => {
    tl.call(
      () => {
        stacks.forEach((stack) => {
          if (f.font) stack.style.fontFamily = CONFIG.fonts[f.font].family;
          if (f.intensity <= 0) {
            clearGlitch(stack);
          } else {
            paintGlitch(stack, randomSlices(f.intensity), f.intensity * CONFIG.glitch.rgbSplit);
          }
        });
      },
      undefined,
      at + f.t,
    );
  });
}
