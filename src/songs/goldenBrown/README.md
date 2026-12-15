# Golden Brown — the song scene

The signature piece. It mounts on the Turntable's `onPlaybackStarted` hook (the
needle drop) and ends by blooming to white and calling **`onSceneComplete`**,
where the title card / message screen will plug in (not built).

```
src/songs/goldenBrown/
  clip.ts            shared clip settings (Turntable + scene use the same object)
  config.ts          ALL timings, lyrics, cues, palette, sizes, quality
  scene.ts           mount, audio-clock loop, overlays, onSceneComplete hook
  director.ts        pure time → shot/camera function (cuts, slide, pull-back)
  timeline.ts        the paused GSAP master timeline (shared easing set)
  lyrics.ts          lyrics through the site's stack typography engine
  prepare.ts         chunked pre-render of every layer (runs during the ritual)
  interaction.ts     drag / tilt look-around, tap bursts
  devtools.ts        ?t= jump + scrubber
  engine/            layers+parallax, paint (pre-render), grass, flora,
                     particles, lighting, quality, rng/noise
  compositions/      c1Meadow … c6Lake, world (knight + girl), common
  characters/        girlSilhouette.ts (swap me), girl.ts, knight.ts
  tapper/            the #tapper dev route
```

## 1. Your clip

The file lives at `public/audio/golden-brown.mp3` (the recording you shared is
already there). To use a different file or trim, edit **`clip.ts`**:

| key         | meaning |
|-------------|---------|
| `src`       | URL of the file (public/ path) |
| `startSec`  | trim start inside the file — **every scene time is relative to this** |
| `endSec`    | safety end (the scene fades out at LINE_4.end on its own) |
| `fadeInMs`  | fade-in at the needle drop |
| `fadeOutMs` | fade-out at LINE_4.end — also the length of the white bloom |

If the file is missing the site does not crash: one clear console message, the
visuals run on an internal clock, and the vinyl crackle keeps playing.

## 2. The tapper (exact sync)

Open the site with **`#tapper`** (e.g. `http://localhost:5173/#tapper`). It is
not linked anywhere.

* **BEATS** — play, then press **Space** (or the big TAP pad) on every lead-in
  beat: the extra beat before each group of three. **Z** undoes. Use 0.5x/0.75x.
* **LYRICS** — press **Space** at the start of each line (turn **words on** to
  also tap every word). **E** marks a line's end (otherwise it ends just before
  the next line starts). **Z** undoes.
* Keys: **K** play/pause, **←/→** seek 2 s. Works with mouse and touch.
* **Copy JSON** gives `{ "leadInBeats": [...], "lyrics": [...] }` in exactly the
  shape of `config.ts` — paste the two values over the ones there.

The shipped defaults were estimated from your recording (bar ≈ 2.085 s from
0.65 s; vocals ≈ 21.0 s; lines ≈ 21.0 / 24.75 / 28.5 / 32.6 s). They are close
but not tapped.

## 3. What to edit in `config.ts`

* `lyrics` — four lines. **Replace `"LINE ONE"` … `"LINE FOUR"` with your text**
  (`[PASTE LINE HERE]`). Optional `words: [...]` per-word times and
  `emphasis: { Word: { font: "heavy" } }` for larger words.
* `leadInBeats` — one time per bar; the landscape changes on each one.
* `earlyMs` (40) — beat-based changes fire this much early (audio latency).
* `cues` — `null` means "derived from the lyric times":
  `whiteFadeStart/Duration`, `rollDownStart/Duration`, `firstSwitchAfter`,
  `bloomMs` (180) / `bloomPeak`, `holdPushIn` (3 %), `knightStart` (= LINE_2),
  `knightMidRatio` (0.5 — where the slide starts), `slideDuration`,
  `pullbackStart/End`, `honeyStart/Duration`, `headTurnStart/Duration`,
  `endBloom`.
* `text` — each scene's `lyricSafeRect` (fractions of the screen), ink mode and
  the sky tone the ink is derived from; `lineText` maps lines to scenes.
* `palette` — the world's colours (tied to the site palette).
* `world` — knight↔girl distance, character sizes, every camera framing.
* `interaction`, `particles`, `quality`, `seeds`.

## 4. Swap the girl's silhouette

Edit **`characters/girlSilhouette.ts`**. Draw her in any vector tool (seen from
behind, slightly from the side, sitting), make it **one path**, and paste its
`d` attribute. Keep the `viewBox` (or update it) and move the anchors:
`anchor` (bottom centre on the ground), `neck` (head-turn pivot; everything above
`neck.y` turns), `head` (halo + sun align to it), `hairRoots` (loose strands),
`hem` (dress flutter), `profile` (small nose/chin shape revealed as she turns
toward the knight; `""` to disable). The knight's paths are in `characters/knight.ts`.

## 5. Dev tools

In `npm run dev` (or any build with `?dev`):

* `?t=12.5` — after the tap to begin, opens the song scene directly at 12.5 s.
* a scrubber: seek, pause, jump to C1 / beats / L1 / L2 / slide / L3 / L4 / end,
  with the current section and quality level.
* `?skip=3,7` — hides drawables by index (debugging a composition).

## 6. How it works

* **Sync.** Every frame: `t = clipPlayer.getAudibleTime() − startSec` (output-latency
  compensated) → `master.time(t)` on a paused GSAP timeline → `direct(t)` picks
  the shot and camera → render. No free-running timers; everything is a function
  of `t`, so scrubbing is exact. Missing audio → internal fallback clock.
* **Rendering.** Canvas 2D (no PixiJS needed). Each composition is 5–7 depth
  layers painted once into offscreen canvases (pre-rendered in idle slices while
  the Turntable ritual plays). Per frame layers are only translated/scaled for
  parallax; live elements (grass, flowers, particles, light, characters) are
  drawn on top. No per-frame filters: bloom/haze are pre-rendered gradients with
  additive blending. DPR capped at 2 (layers at 1.5); a governor drops particles,
  blades, flowers, then secondary effects and render scale below ~45 fps.
  Seeded RNG everywhere.
* **Reduced motion.** Static compositions with soft crossfades, no roll/slide/
  pull-back moves (crossfades instead), no look-around, far fewer particles.

## 7. What was simplified

* **Depth of field** is faked: the close-up flowers in C2 are pre-softened
  sprites (stacked translucent copies) and the meadow behind is rendered at low
  resolution — there is no real blur.
* **Lens flare / god rays** are additive sprites (ghost discs, a rotating ray
  wedge texture), not a light simulation.
* **The girl** is a single swappable path; her life comes from breathing scale,
  a few procedural hair wisps, a hem flutter and a rotated head region with a
  small profile shape. It is not a rigged character, so the head turn is subtle.
* **The knight's** cape and plume are procedural ribbons; armour detail is
  silhouette + rim + a few specular strokes.
* **Water** (stream, lake) is a pre-painted reflection with moving glints and
  streaks; there is no ripple distortion.
* **Willow strands** are dashed curves (leaf-like), not individual leaves.
* **The golden-brown grade** is two DOM overlays (multiply honey + screen glow)
  over the canvas rather than a per-pixel colour grade.
* **The final wide shot keeps the knight on the left**: he looks right toward
  her and the camera slides right to reach her, so the knight stays on the left
  for continuity (the brief mentioned "right edge").
* Lyrics were left as placeholders — paste your four lines into `config.ts`.
