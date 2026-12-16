import type { SongModule } from "../contract";
import goldenBrown from "./goldenBrown";
import iReallyLikeYou from "./iReallyLikeYou";
import meBecauseOfYou from "./meBecauseOfYou";
import love from "./love";
import rewriteTheStars from "./rewriteTheStars";
import hometownSmile from "./hometownSmile";
import dieWithASmile from "./dieWithASmile";

/**
 * THE REGISTRY — the one config file. Fixed shelf order, seven records.
 * Adding a real song = one module file + one import + one slot here.
 */
export const SONGS: readonly SongModule[] = [
  goldenBrown,
  iReallyLikeYou,
  meBecauseOfYou,
  love,
  rewriteTheStars,
  hometownSmile,
  dieWithASmile,
];

export const songById = (id: string): SongModule | undefined =>
  SONGS.find((s) => s.meta.id === id);

export const songIndex = (id: string): number =>
  SONGS.findIndex((s) => s.meta.id === id);