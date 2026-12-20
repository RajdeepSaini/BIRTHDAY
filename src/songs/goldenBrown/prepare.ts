import { buildC1 } from "./compositions/c1Meadow";
import { buildC2 } from "./compositions/c2CloseFlowers";
import { buildC3 } from "./compositions/c3Stream";
import { buildC4 } from "./compositions/c4LoneTree";
import { buildC5 } from "./compositions/c5Backlit";
import { buildC6 } from "./compositions/c6Lake";
import { preloadMeadowPlates } from "./characters/meadowPlates";
import type { BuildEnv } from "./compositions/common";
import { buildWorld, type WorldInfo } from "./compositions/world";
import { GOLDEN_BROWN as GB } from "./config";
import type { Shot } from "./engine/types";

/**
 * PRE-RENDER. All composition layers are painted once into offscreen
 * canvases. prepareGoldenBrown() is started when the Turntable mounts, and
 * spreads the work over idle slices while the ritual plays, so the song scene
 * opens with no hitch. The result is cached per viewport size.
 */

export interface Built {
  key: string;
  comps: Shot[];
  world: { shot: Shot; info: WorldInfo };
}

let cache: Built | null = null;
let pending: { key: string; promise: Promise<Built> } | null = null;

const keyOf = (w: number, h: number) => `${Math.round(w)}x${Math.round(h)}`;

export function buildEnv(w: number, h: number): BuildEnv {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const low = mem <= 4;
  const dpr = Math.min(window.devicePixelRatio || 1, low ? 1 : GB.quality.layerDprCap);
  return {
    A: Math.max(0.3, w / Math.max(1, h)),
    ppu: Math.max(1, h) * dpr,
    budget: GB.quality.layerPixelBudget * (low ? 0.5 : 1),
    reduced: typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    pal: GB.palette,
  };
}

/** The cached build for a size, if it is ready. */
export function peekBuilt(w: number, h: number): Built | null {
  return cache && cache.key === keyOf(w, h) ? cache : null;
}

/** No meadow canvas remains resident during the sea hold. Dev seeks rebuild it. */
export function releaseGoldenBrown(built: Built): void {
  if (cache === built) cache = null;
  for (const shot of [...built.comps, built.world.shot]) {
    for (const drawable of shot.drawables) {
      if (drawable.kind === "layer") drawable.layer.canvas.width = drawable.layer.canvas.height = 1;
    }
  }
}

const schedule = (fn: () => void) => {
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(fn, { timeout: 120 });
  else window.setTimeout(fn, 16);
};

/** Starts (or joins) a chunked pre-render for this viewport size. */
export function prepareGoldenBrown(w = window.innerWidth, h = window.innerHeight): Promise<Built> {
  const key = keyOf(w, h);
  if (cache && cache.key === key) return Promise.resolve(cache);
  if (pending && pending.key === key) return pending.promise;
  const env = buildEnv(w, h);
  const comps: Shot[] = [];
  let world: Built["world"] | null = null;
  const tasks: (() => void)[] = [
    () => {
      void preloadMeadowPlates();
    },
    () => comps.push(buildC1(env)),
    () => comps.push(buildC2(env)),
    () => comps.push(buildC3(env)),
    () => comps.push(buildC4(env)),
    () => comps.push(buildC5(env)),
    () => comps.push(buildC6(env)),
    () => {
      world = buildWorld(env);
    },
  ];
  const promise = new Promise<Built>((resolve) => {
    let i = 0;
    const step = () => {
      const t0 = performance.now();
      while (i < tasks.length) {
        tasks[i++]();
        if (performance.now() - t0 > 10) break;
      }
      if (i < tasks.length) {
        schedule(step);
        return;
      }
      void preloadMeadowPlates().then(() => {
        const built: Built = { key, comps, world: world as Built["world"] };
        cache = built;
        if (pending && pending.key === key) pending = null;
        resolve(built);
      });
    };
    schedule(step);
  });
  pending = { key, promise };
  return promise;
}
