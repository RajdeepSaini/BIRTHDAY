# Golden Brown

The Turntable starts the whole recording at the needle drop. Both acts follow
that same audible clock. There is no audio restart, volume ramp, or white fade
at the end of either act.

## Acts

- **Act 1** is the original Canvas 2D meadow sequence, with its original cues,
  camera, palette, and opening bloom. It plays rows 1-4 of `lyrics.txt`. Its
  last pull-back holds into the instrumental pickup.
- **Act 2** uses rows 5-8. The sea lines up with the last meadow horizon and
  sun; light and horizontal ripples turn the plain into water. A procedural
  sailing ship emerges, then a 180-degree camera move uses the actual mast as
  a foreground wipe. The camera pulls back to the coastline, the couple join
  hands, and the wind and light swell into the final shot.
- `mountGoldenBrown({ host, onActComplete })` calls `onActComplete(1)` at the
  end of row 4 and `onActComplete(2)` at the end of row 8, once per mount for
  boundaries reached in playback. The window event is
  `goldenBrown:actComplete` with `{ act, root }`. The second act holds its
  framing while waves, fabric, birds, petals, and light carry on, including
  after the recording ends. A future act can take over via the hook; a new act
  has not been built. The standalone preview also calls the legacy
  `onSceneComplete` and dispatches `goldenBrown:complete` at the final hold.

### Files and settings

| File | Purpose |
| --- | --- |
| `clip.ts` | Recording URL, trim, needle-drop fade-in, and playback level. The supplied 206.76-second file plays to its natural end. |
| `config.ts` | Clip-relative cue data, original palette, and `act2` camera, lighting, wind, boat, effect, and performance settings. |
| `director.ts` | Pure, allocation-free time-to-framing functions. Resize, look-around input, and adaptive quality are separate from the scripted cues. |
| `timeline.ts`, `lyrics.ts` | The shared paused GSAP clock and the original staggered stack type. Verse-two safe areas are set in `act2.text`. |
| `prepare.ts`, `act2/idle.ts` | Idle-sliced Canvas painting and WebGL preparation. The meadow textures are released once the match is finished and rebuilt if you seek back. |
| `act2/boat.ts`, `act2/ocean.ts` | Lofted hull, wood and cloth shaders, matching CPU/GPU wave equations, cloud/haze layers, wake and glitter path. |
| `act2/plates.ts`, `act2/atmosphere.ts` | Artist plates in the 3D scene, fine fabric deformation, seeded birds and petals, and pooled tap spray and sparks. |
| `act2/match.ts`, `act2/stills.ts` | Horizon reveal, reduced-motion stills and no-WebGL fallback. |

`characters/girlSilhouette.ts` is still the place to swap the **Act 1**
silhouette. Paste one vector path in the given viewBox, then move its base,
neck, head, hair roots, and hem anchors to match. The knight's original paths
are in `characters/knight.ts`. The Act 2 character plates are different assets.

## Lyrics and timing

Put the words in `lyrics.txt`, one lyric per row. Row `k` is `LINE_k`, including
double-digit rows. Vite imports the file as raw text. An empty file or the
paste marker triggers one warning and numbered placeholders. Don't put text
in `config.ts`: `lyrics` contains only the cue ID, start, end, and optionally
`words`, `phrases`, and `emphasis`. Rows without a cue are still selectable in
the tapper. Only rows 1-8 have staged visuals right now.

All times are seconds since `clip.startSec`. `phrases` lists later entrances,
not offsets. For example, row 6's first entry is where the second phrase
starts, after the comma; the orbit arrives at `LINE_6.end` exactly. Without
individual word marks, words are spread within their phrase. Row 7's split
cues the reach. `act2.leadInBeats` supplies small light pulses at the end of
the verse without changing the Act 1 intro cues.

| Cue | Estimated start | Estimated split | Estimated end |
| --- | ---: | ---: | ---: |
| LINE_5 | 39.80 | | 43.32 |
| LINE_6 | 43.86 | 45.38 | 46.95 |
| LINE_7 | 47.72 | 49.48 | 51.03 |
| LINE_8 | 51.51 | | 54.77 |

Verse-two defaults were estimated locally from vocal timing and low-frequency
waveform transients in the supplied MP3. They have not been tapped by ear. The
wording comes only from `lyrics.txt`, not the timing analysis.

## Tap verse two

1. Run `npm run dev` and open `/#tapper`. In **BEATS**, choose **verse two**
   to cue the pickup. **Space** or the big pad records each bar's lead-in.
   This pass doesn't overwrite the **intro** beat pass. Slowing to 0.5x or
   0.75x doesn't change the exported times.
2. In **LYRICS**, select **cue verse two** or choose a row. Play with **K**.
   **Space** marks the start; with **words on**, it marks each word as well.
   Press **P** (or **phrase split**) at the second phrase of rows 6 and 7.
   Press **E** to mark the end, especially row 6's smile arrival and row 8's
   hold. The next start can infer a previous end if both rows were tapped.
3. **Z** undoes the last edit in that pass; arrow keys seek two seconds.
   **Copy JSON** gives `{ leadInBeats, act2: { leadInBeats }, lyrics }`. Replace
   only those three values in `config.ts`; keep the other `act2` settings.
   Untouched, previously configured cues are included. New rows are included
   once they have a start. JSON never includes the lyric text.

## Vinyl label and other art

Replace `public/img/golden-brown-label.jpg` or set `WISH.turntable.label.image`
in `src/config.ts` to another public asset. A square image works best; the
center is clipped to a circle, dressed with a subtle paper gloss and spindle
hole, and rotated with the record. The supplied single cover was already in
the repository and has been moved into `public/img/`. If the file fails to
load, the original generated label shows and there is one warning per URL.

The ship and ocean use no imported model. `public/img/golden-brown/` contains
original generated/gouache-style character plates with keyed alpha, plus
landscape and portrait stills rendered from the staged 3D shots. There are no
third-party model credits. Keep the alpha channel when replacing a character
plate. The `act2.staging` anchors, plate crop pivots, and local cloth/eye masks
in `act2/plates.ts` may need adjusting if the character framing changes.

## Dev and verification

- `?t=39.8`, `?t=45.38`, `?t=49.48`, and `?t=54.77` open the standalone
  scene in dev after the start gesture. In a production build use `?dev&t=...`.
  The cue buttons and live scrubber preserve the play/pause state. Scrub back
  into Act 1 to check the match. `?skip=3,7` still hides Act 1 drawables.
- Reduced-motion mode uses responsive rendered stills and
  short crossfades rather than a 3D camera, orbit, wave, or particle animation.
  WebGL failure uses the same stills. Normal motion supports drag/tilt, except
  during the scripted mast arc, and taps release spray and golden sparks.
- Three.js is exactly `0.170.0` (October 2024). A dynamic import delays the
  renderer and texture preparation until Act 1 is underway. Dev fetches the
  renderer on demand; the single-file plugin inlines its bytes in production,
  so there is no separate Three.js network chunk. WebGL DPR is capped at 1.5,
  and the governor lowers mesh density, render scale, and particle/bird counts
  when frame times trend above budget. Wave meshes, shaders, and effects pools
  are reused. Mobile performance should still be checked on the target phone.
- `npx tsc --noEmit` checks both acts. `npm run build` outputs one entry file
  (`dist/index.html`, about 1.07 MB raw, 320 kB gzip) with inline JS/CSS. Like the
  original build, the public media files travel alongside it, not inside it.

## Deliberate simplifications

- This is a sum-of-waves ocean, not a fluid simulation. Foam, bow spray, and
  the wake are shader masks and stylized particles, not physical collisions.
- Portrait softness is a reduced-detail and haze pass, not a full depth-of-
  field render. The coastline is an atmospheric silhouette layer; the bloom,
  streak, and rays are light effects rather than physical light transport.
- The characters are illustrated billboards, not rigged bodies. The two
  painted grips meet via a localized reach/reveal; there is no independent
  finger animation. Hair, cape, dress, and plume move by selectively deforming
  the plates. The local smile halo and light wrap favor composition over a
  fully physical lens. The ship still uses the shared directional key.
- The meadow-to-sea match is a horizon-aligned screen-space refraction and
  reveal, not a 3D morph of Act 1 terrain. Reduced motion preserves the shots
  with crossfades, not the camera moves or tap animation.