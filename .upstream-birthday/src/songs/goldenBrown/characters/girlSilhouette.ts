/**
 * ============================================================================
 *  THE GIRL — swap this file to make her look like her.
 *
 *  `d` is ONE SVG path (any editor: Figma/Illustrator/Inkscape → copy the
 *  path's "d" attribute). Seen from behind and slightly from the side, sitting
 *  in the grass with knees up, looking into the distance.
 *
 *  Keep the same viewBox (or update `viewBox`) and move the anchors to match:
 *   - anchor:   the point that sits on the ground (bottom centre)
 *   - neck:     pivot for the head turn; everything above `neck.y` is "head"
 *   - head:     centre of the head (halo and sun are aligned to it)
 *   - hairRoots: where the loose, wind-blown strands start (back of hair)
 *   - hem:      where the dress flutters (bottom edge)
 *   - profile:  optional small path (nose/chin) revealed as she turns her head
 *               toward the knight (to her left). Use "" to disable.
 * ============================================================================
 */
export const GIRL_SILHOUETTE = {
  viewBox: { w: 100, h: 120 },
  d:
    "M 10 118 C 12 111, 18 106, 25 103 C 23 97, 22 90, 23 83 C 21 80, 20 76, 22 73 " +
    "C 21 68, 22 62, 24 57 C 25 50, 27 44, 30 39 C 31 35, 33 32, 35 30 C 33 20, 38 10, 47 10 " +
    "C 56 10, 60 17, 59 25 C 59 29, 58 32, 57 34 C 61 36, 65 38, 68 41 C 72 44, 73 49, 73 54 " +
    "C 76 55, 80 57, 81 62 C 82 67, 79 71, 75 73 C 77 83, 80 95, 83 104 C 87 108, 91 112, 93 118 Z",
  anchor: { x: 52, y: 118 },
  neck: { x: 54, y: 34 },
  head: { x: 47, y: 21 },
  hairRoots: [
    { x: 36, y: 22 },
    { x: 33, y: 31 },
    { x: 30, y: 41 },
    { x: 27, y: 52 },
    { x: 24, y: 63 },
    { x: 22, y: 74 },
    { x: 23, y: 84 },
  ],
  hem: { x0: 84, x1: 94, y: 116 },
  profile: "M 36 19 C 33 20, 32 22, 33.5 23.5 C 32.5 25, 33 26.5, 34.5 27 C 34 28.5, 35 30, 36.5 30 Z",
};

export type GirlSilhouette = typeof GIRL_SILHOUETTE;
