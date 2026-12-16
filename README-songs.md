# SONG MODULES — the player-shell contract

The player shell (`src/player/`) is the record shelf that appears after the
Golden Brown message finishes. It is hooked into the site at exactly one
place: `mountSongShell({ onComplete })` in `src/wish/master.ts`. Nothing in
the opening sequence, countdown, vinyl bridge, Golden Brown scene or message
sequence was changed except that hook (plus a `?player=1` dev route in
`App.tsx` and local `@fontsource` fonts in `main.tsx`).

A song is **data + one imperative scene**. The shell owns the chrome —
shelf, play transition, top bar, stage wipes, persistence, mute, grain.
A module owns its words, its colours and its Feel scene.

---

## Adding a real song (one file + one line)

1. Create `src/player/songs/mySong.ts` exporting a `SongModule` (below).
2. Register it in `src/player/songs/index.ts` (the one config file — the
   array order is the fixed shelf order).
3. Drop the audio in `public/audio/` and the sleeve art in `public/sleeves/`.

That's it. The shelf, the lock logic, the dots, the stages, the wipes and
the persistence all pick it up from the registry.

## The interface (`src/player/contract.ts`)

```ts
interface SongModule {
  meta: {
    id: string;            // stable kebab-case id; used by localStorage
    title: string;
    artist: string;
    teaser: string;        // one italic-serif line under the artist
    palette: {
      bg: string;          // page background for this record's world
      glow: string;        // the ONLY colour ambient glows are drawn from
      accent: string;      // small highlights (gilded words, star lines)
    };
    sleeveArt: string;     // public URL; flat colour + inset border + title
                           // is the automatic fallback if it fails to load
    clip: {
      src: string;         // "" = silent placeholder (the clock still runs)
      start: number;       // seconds inside the source file
      end: number;         // the shell fades the audio out here (~0.9 s)
    };
  };
  lyrics: { t: number; text: string; size?: "s" | "m" | "l" }[];
  feel: { mount(container, ctx): { unmount(): void } };
  read: { beats: { text: string; hold?: number; scene?: string }[] };
}
```

### `lyrics`
`t` is **seconds within the clip** (0 = `clip.start`), not the file. Lines
render left-aligned and stacked; the current line is biggest and brightest,
neighbours stay readable (≥ 42% opacity). `size` picks the typographic
weight: `s` quiet, `m` default, `l` the big line.

### `feel.mount(container, ctx)`
An imperative scene, mounted into an empty, positioned, full-screen div.
Return `{ unmount() }`. The context:

```ts
ctx = {
  audioClock(): number,   // seconds since Feel mounted, on the AudioContext
                          // clock (performance.now only if audio is absent)
  palette,                // the module's own palette — glow ONLY from here
  complete(),             // call exactly once when the scene is finished
  skip(),                 // optional alias: advance immediately
  reducedMotion: boolean, // honour it: crossfades, no travel
}
```

**Rules the shell relies on:**
- All timing is read from `ctx.audioClock()`. No `setTimeout`/`setInterval`
  milestones, no `Date.now()`. (One `requestAnimationFrame` for drawing is
  the norm — see `src/player/feel/constellation.ts`.)
- `unmount()` must remove **every** listener, canvas, rAF, timeline and audio
  node. The shell may unmount at any moment (close ✕, skip, wipe) and no
  state may leak into the next song.
- Never touch `clipPlayer`, `localStorage`, or the DOM outside `container`.
- Sound, if any, goes through the shared `sfx` graph so the one mute switch
  covers it.

The placeholder Feel shipped with all seven records is the constellation
(`createConstellationFeel`): drag between the two lights, or just tap —
either joins them and calls `complete()`.

### `read.beats`
The message, in Instrument Serif italic on near-black. Wrap a word in
`*asterisks*` to gild it. Beats auto-advance after `hold` seconds, default
`0.9 + 0.3 × wordCount`; tap / Space / Enter advances sooner. `scene` is
reserved for a future per-beat visual and ignored today.

## What the shell guarantees

- **Stages run in order** Listen → Feel → Read with a ~500 ms wipe in the
  song's own colour. `skip` advances exactly one stage; ✕ returns home and
  stops all audio; after Read the song is marked played and its groove dot
  fills with a pop.
- **Listen** plays `clip.start → clip.end` through the shared `ClipPlayer`
  (real scheduled fades on the WebAudio graph) and syncs lyrics to
  `getAudibleTime()`. A missing/failed file falls back to the AudioContext
  clock so the flow never stalls.
- **The finale** (`PLAYER.finaleId`, Die With a Smile) stays wax-sealed until
  the other six are played. Progress persists in `localStorage`
  (`PLAYER.storageKey`); Golden Brown starts played; `?reset=1` clears it.
- **Mute** is one switch over the whole site's master gain, persisted, and
  mirrored on both top bars.
- **Reduced motion** collapses the play transition and wipes to fades and
  stills the spins, drift and grain.

## Dev routes

| URL | What it opens |
| --- | --- |
| `?player=1` | the shelf directly (no intro) |
| `?player=1&song=l-o-v-e` | straight into that song's Listen stage |
| `?reset=1` | clears played-progress (combine with either) |

The existing `#tapper`, `?debug=1&t=…` and `?t=…` routes are untouched.

## Files

```
src/player/
  contract.ts          ← the interface (this doc, in code)
  config.ts            ← PLAYER config: Spotify URL, keys, timings, finale
  songs/index.ts       ← THE REGISTRY (fixed order, seven records)
  songs/*.ts           ← one module per record
  feel/constellation.ts← shared placeholder Feel factory
  PlayerRoot.tsx       ← view machine, played-set, curtain, grain
  Home.tsx             ← the shelf (coverflow / snap carousel, one engine)
  PlayTransition.tsx   ← sleeve-out → needle-drop bridge
  SongScreen.tsx       ← stages, wipes, top bar, skip, close
  stages/Listen.tsx    ← kinetic lyrics on the clip clock
  stages/Read.tsx      ← self-paced message beats
  audio.ts             ← shared mute + audioNow() clock
  mount.tsx            ← imperative mount called by wish/master.ts
  player.css           ← all player styles (tokens at the top)
```