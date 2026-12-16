import { GOLDEN_BROWN as GB, type ResolvedCues } from "./config";

/**
 * DEV TOOLS (only in `npm run dev`, or with ?dev in any build):
 *   ?t=12.5   start the song scene directly at 12.5 s (after the tap to begin)
 *   scrubber  seek / pause / jump to cues, with the current section + quality
 */

export function isDev(): boolean {
  try {
    return import.meta.env.DEV || new URLSearchParams(window.location.search).has(GB.dev.queryFlag);
  } catch {
    return false;
  }
}

/** ?t=… (seconds, clip-relative) when dev tools are on. */
export function devStartTime(): number | null {
  if (!isDev()) return null;
  const v = new URLSearchParams(window.location.search).get("t");
  if (v == null) return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}

export interface DevTools {
  update(t: number, label: string, quality: number): void;
  setCues(c: ResolvedCues): void;
  dispose(): void;
}

export function createDevTools(root: HTMLElement, cues: ResolvedCues, onSeek: (t: number, play: boolean) => void, onPause: (paused: boolean) => void): DevTools {
  const el = document.createElement("div");
  el.className = "gb-dev";
  el.innerHTML = `
    <div class="gb-dev-row"><span class="gb-dev-time">0.000</span><span class="gb-dev-sec"></span><button type="button" data-a="pause">pause</button></div>
    <input class="gb-dev-range" type="range" min="0" step="0.01" />
    <div class="gb-dev-row gb-dev-jumps"></div>`;
  ["pointerdown", "pointermove", "pointerup", "click", "touchstart"].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation()));
  root.appendChild(el);
  const time = el.querySelector(".gb-dev-time") as HTMLSpanElement;
  const sec = el.querySelector(".gb-dev-sec") as HTMLSpanElement;
  const range = el.querySelector(".gb-dev-range") as HTMLInputElement;
  const jumps = el.querySelector(".gb-dev-jumps") as HTMLDivElement;
  const pauseBtn = el.querySelector('[data-a="pause"]') as HTMLButtonElement;
  let scrubbing = false;
  let paused = false;
  let lastSec = "";

  const setCues = (c: ResolvedCues) => {
    range.max = String(c.complete + 1);
    const marks: [string, number][] = [
      ["start", 0],
      ["C1", c.rollEnd],
      ["beats", c.beats[0] ?? c.rollEnd],
      ["L1", c.l1.start],
      ["L2", c.l2.start],
      ["slide", c.mid],
      ["L3", c.l3.start],
      ["L4", c.l4.start],
      ["Act 1 end", c.endStart],
      ["wash", c.act2.matchStart + 0.15],
      ["L5", c.l5.start],
      ["sailing", c.act2.matchEnd],
      ["L6 eyes", c.l6.start],
      ["mast", (c.act2.turnStart + c.act2.turnEnd) / 2],
      ["smile", c.act2.turnEnd],
      ["L7 coast", c.act2.coastStart + 0.75],
      ["hands", c.act2.handsStart],
      ["L8 wind", c.act2.windStart],
      ["hold", c.complete],
    ];
    jumps.replaceChildren(
      ...marks.map(([name, t]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = name;
        b.addEventListener("click", () => onSeek(t, !paused));
        return b;
      }),
    );
  };
  setCues(cues);

  range.addEventListener("input", () => {
    scrubbing = true;
    time.textContent = Number(range.value).toFixed(3);
    onSeek(Number(range.value), false);
  });
  range.addEventListener("change", () => {
    scrubbing = false;
    onSeek(Number(range.value), !paused);
  });
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "play" : "pause";
    onPause(paused);
  });

  return {
    update(t, label, quality) {
      if (scrubbing) return;
      time.textContent = t.toFixed(3);
      range.value = String(t);
      const s = `${label} · q${quality}`;
      if (s !== lastSec) {
        sec.textContent = s;
        lastSec = s;
      }
    },
    setCues,
    dispose() {
      el.remove();
    },
  };
}
