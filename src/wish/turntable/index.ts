/**
 * TURNTABLE SECTION — public surface.
 *
 * Mount entry: `mountTurntable` (called by `finishSequence` right after the
 * existing `onCountdownComplete` hook). The next section plugs in through the
 * `onPlaybackStarted` hook on TurntableMountOptions; nothing beyond the record
 * playing is implemented here.
 */
export { mountTurntable, unmountTurntable } from "./mount";
export type { TurntableHandle, TurntableMountOptions } from "./mount";
export { buildTurntable, buildReducedTurntable } from "./buildTurntable";

/** One timeline builder per beat, exported for clarity / reuse. */
export { buildBlackHold } from "./beats/buildBlackHold";
export { buildCircleToGrooves } from "./beats/buildCircleToGrooves";
export { buildColorReturn } from "./beats/buildColorReturn";
export { buildRecordSettle } from "./beats/buildRecordSettle";
export { buildPlatterSpin } from "./beats/buildPlatterSpin";
export { buildTonearm } from "./beats/buildTonearm";
export { buildNeedleDrop } from "./beats/buildNeedleDrop";
export { buildGrooveTracking } from "./beats/buildGrooveTracking";
