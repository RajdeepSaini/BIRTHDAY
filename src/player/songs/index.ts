import type { SongModule } from "../contract";
import goldenBrown from "./goldenBrown";
import iReallyLikeYou from "./iReallyLikeYou";
import meBecauseOfYou from "./meBecauseOfYou";
import love from "./love";
import rewriteTheStars from "./rewriteTheStars";
import meGustasTu from "./meGustasTu";

/**
 * THE REGISTRY — the one config file. Fixed shelf order, six records.
 * Adding a real song = one module file + one import + one slot here.
 */
export const SONGS: readonly SongModule[] = [
  goldenBrown,
  iReallyLikeYou,
  meBecauseOfYou,
  love,
  rewriteTheStars,
  meGustasTu,
];

export const songById = (id: string): SongModule | undefined =>
  SONGS.find((s) => s.meta.id === id);

export const songIndex = (id: string): number =>
  SONGS.findIndex((s) => s.meta.id === id);