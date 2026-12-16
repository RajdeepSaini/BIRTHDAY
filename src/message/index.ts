export { default, default as MessageSequence } from "./MessageSequence";
export { MESSAGE_CONFIG, type DraftSpec, type MessageConfig } from "./config";
export { PathMorph } from "./pathMorph";
export {
  allocateDurations,
  countWords,
  createInitialSchedule,
  getRewindWindow,
  holdFloorFor,
  minDurationFor,
  redistributeFrom,
  resolveBeatIndex,
  resolveLastBeatStart,
  weightFor,
} from "./scheduler";
export { isTapeMuted, setTapeMuted } from "./tapeAudio";
export { messageController } from "../songShell/messageController";
export type {
  BeatConfig,
  BeatFrame,
  BeatHandle,
  BeatId,
  MessageClock,
  MessageDebugApi,
  MessageDebugState,
  MessageSequenceProps,
  ScheduledBeat,
} from "./types";

import { messageController } from "../songShell/messageController";

/** Convenience hook/helper forwarding directly to the shell's `skipBeat()`. */
export function skipBeat(): void {
  messageController.skipBeat();
}
