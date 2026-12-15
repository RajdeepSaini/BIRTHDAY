# Audio

`golden-brown.mp3` is the clip the Turntable starts on the needle drop and the
Golden Brown scene follows as its master clock.

Clip settings (src, trim start/end, fades, volume) live in ONE place:
`src/songs/goldenBrown/clip.ts` — shared by the Turntable and the song scene.

If the file is missing the site still runs: one clear console message, the
vinyl crackle keeps playing, and the visuals run on an internal clock.
