/**
 * PLAYER CONFIG — everything tunable about the record shelf lives here.
 * Song order is fixed by src/player/songs/index.ts (the registry).
 */
export const PLAYER = {
  /** localStorage key for the played-set. ?reset=1 clears it. */
  storageKey: "birthday.player.played.v3",
  /** localStorage key for the mute preference (shared with the whole site). */
  muteKey: "birthday.player.muted.v1",

  /** "Hear the whole playlist on Spotify" — swap in the real playlist URL. */
  spotifyUrl: "https://open.spotify.com/playlist/3dvmGPOmuGJcGFKj4DGvfB?si=1633e427d0774c64",

  /** No record starts pre-played; dots fill only after a song is played. */
  seedPlayed: [] as string[],
  /** The finale stays sealed until every other record is played. */
  finaleId: "die-with-a-smile",

  /** Soft colour wipe between Listen → Feel → Read. */
  wipeMs: 500,
  /** Sleeve-out / needle-drop bridge after pressing Play. */
  transitionMs: 2400,

  /** Read stage: auto-advance hold = readHoldBase + readHoldPerWord × words. */
  readHoldBase: 0.9,
  readHoldPerWord: 0.3,

  /** Film grain over everything (reuses engine/color.grainDataUri). */
  grainOpacity: 0.055,
} as const;

/** ?reset=1 clears progress once, then removes itself from the URL. */
export function applyResetParam(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (url.searchParams.get("reset") !== "1") return;
  try {
    window.localStorage.removeItem(PLAYER.storageKey);
  } catch {
    /* private mode — progress just won't persist */
  }
  url.searchParams.delete("reset");
  window.history.replaceState(null, "", url.toString());
}