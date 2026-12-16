# PLAYER SHELL — self-review log

Method: Puppeteer (headless Chromium) against the production `dist/` build,
served statically. Screenshots at **390×844** (mobile, 2× DPR, touch) and
**1440×900** (desktop), plus 360×640 and a reduced-motion pass. Every round
captures: home centred on each of the seven records, the locked finale, the
play transition at four moments, and Listen / Feel / Read of a placeholder
song, plus the real-audio Golden Brown Listen. Console + page errors are
collected on every page. Artifacts live in `qa/round1…3/` and `qa/hook-*.png`.

Harness: `scripts/qa.mjs` (layout + interaction matrix),
`scripts/hooktest.mjs` (drives the genuine gift flow to the hook).

---

## Round 1 — findings (all fixed)

1. **Carousel ate rapid arrow presses.** The effect that retargets on an
   external `index` change also fired on the engine's *own* emissions, pulling
   the target back to the current position each half-step. Six fast presses
   advanced ~3 records. → Added `lastEmitted` guard so only external changes
   (dots, return-from-song) retarget. *(functional, both viewports)*
2. **Mobile vinyl clipped at the right edge; neighbours invisible.** Centre
   sleeve was dead-centre, so the 28% peek ran off-screen and the next sleeve
   sat fully outside. → Biased the carousel −0.09·S, tightened pitch to 1.02·S,
   vinyl to 0.94·S at +0.26·S. Record now fits with grooves + rim; neighbours
   read as ~35px rotated, dimmed, solid slivers — matches the reference.
3. **Listen hierarchy inverted for big upcoming lines.** An inactive `l` line
   rendered larger than the active `m` line, breaking "current biggest". →
   Inactive lines now sit at 0.82× their size; active at 1.42×. The active line
   is always the largest and brightest. First line also leads from frame one.
4. **Desktop reflection a touch heavy** under the title. → Alpha 0.20 → 0.15.

Verified working in round 1 already: lock + "save this one for last", wax seal,
palette-only glows (no violet/teal), Feel constellation with brighter lines,
Read gold-word gilding + legible hint, played-dot persistence, `?reset=1`,
rapid-tap → exactly one transition, close-✕ mid-song stops audio and returns
home without marking played, no horizontal/vertical overflow, **zero errors**.

## Round 2 — findings (fixed)

- All round-1 fixes confirmed by probe: lock probe now correct (GB unlocked,
  finale locked, finale unlocks after six), rapid arrows reach the finale on
  both viewports, mobile vinyl + neighbours correct, Listen hierarchy correct.
- **Reduced-motion Feel lingered.** After an instant link the scene still waited
  the full 1.5s pulse and drew expanding rings / travelling sparks (motion a
  reduced user shouldn't get). → Reduced path completes in 0.6s with no rings
  and no travelling sparks; line + glow fade only.
- Screenshot cadence note: 2× captures take ~0.5s each, so the "needle" frame
  lands late in the bridge. The four distinct moments (slide-out, lower-to-deck
  with tonearm + gold sun label, shrink-to-icon, Listen) are all present; this
  is a capture-timing artefact, not a runtime one.

## Round 3 — clean

- Both viewports: every probe green, **zero console/page errors**.
- Reduced-motion: Listen → Feel → Read all reached, no travel, completes home.
- 360×640: Play button bottom 574 < footer top 596 < 640 — nothing clipped.
- Desktop coverflow (five solid sleeves, shelf line, soft reflection), Feel
  constellation, and the slide-out moment reviewed at full size: no drift,
  no clipping, no jank. **Nothing meaningful left to fix.**

## Real-hook integration test (`hooktest.mjs`)

Drove the actual upstream flow — tap-to-begin → wish scenes (skip) → film
countdown → turntable → Golden Brown song shell → message beats → recording
end → final tap. Result:

```
song shell reached: true
PLAYER MOUNTED FROM REAL onComplete HOOK: true
player state: {"title":"Golden Brown","dots":1}
pageerrors: none
```

The player rises out of the message's earned black, Golden Brown centred and
already played, exactly as the standalone shelf. The opening sequence,
countdown, vinyl bridge, Golden Brown scene and message were not modified —
only the sanctioned `onComplete` hook in `wish/master.ts`.

## Interaction matrix (final)

| Check | Mobile | Desktop |
| --- | --- | --- |
| Swipe / drag carousel + inertia | ✓ | ✓ |
| ← → keyboard, round arrows | ✓ | ✓ |
| Tap a side sleeve / dot to centre | ✓ | ✓ |
| Glow crossfades to centred record only | ✓ | ✓ |
| Locked Play → shake, no navigation | ✓ | ✓ |
| Finale unlocks after other six | ✓ | ✓ |
| Play transition (4 moments) + haptic | ✓ | ✓ |
| Listen real-audio sync (Golden Brown) | ✓ | ✓ |
| Listen silent-placeholder clock | ✓ | ✓ |
| Feel drag / tap → complete | ✓ | ✓ |
| Read auto-advance + tap/Space | ✓ | ✓ |
| Skip advances one stage; ✕ stops audio | ✓ | ✓ |
| Played dot fills + pops on return | ✓ | ✓ |
| Rapid Play taps → one transition | ✓ | ✓ |
| `?reset=1` clears progress | ✓ | ✓ |
| Mute mirrors on both top bars | ✓ | ✓ |
| Reduced motion end-to-end | ✓ | — |
| No overflow / clipping | ✓ | ✓ |

## Could not confirm in-browser

- True haptic feedback (`navigator.vibrate`) — headless has no vibrator; the
  calls are guarded and fire on Play / needle-drop / lock-shake / link.
- Audible output — Chromium ran `--mute-audio`; sync was verified against
  `clipPlayer.getAudibleTime()` and the scheduled WebAudio fades, not by ear.
- Sustained 60fps on a physical mid-range phone — verified smooth in headless
  and by construction (one rAF per active surface, DPR capped at 2, transforms
  + opacity only, no per-frame React renders during drag).