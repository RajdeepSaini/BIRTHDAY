import type { QualityLevel } from "./types";

/**
 * ADAPTIVE QUALITY. Measures frame time; if the average drops below the
 * target fps it steps down (fewer particles/blades/flowers, then secondary
 * effects off and a lower render scale). It never steps back up mid-scene, so
 * it cannot oscillate.
 */
export const LEVELS: readonly QualityLevel[] = [
  { level: 0, particles: 1, grass: 1, flowers: 1, secondary: true, renderScale: 1 },
  { level: 1, particles: 0.6, grass: 0.7, flowers: 0.75, secondary: true, renderScale: 0.85 },
  { level: 2, particles: 0.35, grass: 0.45, flowers: 0.5, secondary: false, renderScale: 0.7 },
];

export class QualityGovernor {
  level = 0;
  private sum = 0;
  private frames = 0;
  private warm = 0;
  private lastChange = 0;
  private readonly sampleFrames: number;
  private readonly limitMs: number;

  constructor(lowFps: number, sampleFrames: number, startLevel = 0) {
    this.limitMs = 1000 / lowFps;
    this.sampleFrames = sampleFrames;
    this.level = startLevel;
  }

  get current(): QualityLevel {
    return LEVELS[this.level];
  }

  /** Feed one frame's duration (ms). Returns true when the level changed. */
  sample(dtMs: number, nowMs: number): boolean {
    if (dtMs > 250) return false; // tab switch / hitch, not a trend
    if (this.warm < 40) {
      this.warm++;
      return false;
    }
    this.sum += dtMs;
    this.frames++;
    if (this.frames < this.sampleFrames) return false;
    const avg = this.sum / this.frames;
    this.sum = 0;
    this.frames = 0;
    if (avg > this.limitMs && this.level < LEVELS.length - 1 && nowMs - this.lastChange > 1800) {
      this.level++;
      this.lastChange = nowMs;
      this.warm = 20;
      return true;
    }
    return false;
  }
}
