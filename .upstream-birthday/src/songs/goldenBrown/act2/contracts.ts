import type { VoyageFrame } from "../director";

export interface MatchPoints { horizon: number; sunX: number; sunY: number; radius: number }

export interface VoyageSurface {
  resize(w: number, h: number): void;
  render(frame: VoyageFrame, match: MatchPoints, lookX: number, lookY: number, frameMs: number): void;
  tap(x: number, y: number, t: number): void;
  clearTaps(): void;
  dispose(): void;
  readonly quality: number;
}

export type VoyageMount = {
  host: HTMLElement;
  signal: AbortSignal;
  onContextLost: () => void;
};