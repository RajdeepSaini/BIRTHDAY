import { parse as parseFont, type Font } from "opentype.js";
import cormorant500Url from "./fonts/cormorant-garamond-500.woff?inline";
import frauncesSoft800Url from "./fonts/fraunces-soft-800.woff?inline";
import { MESSAGE_CONFIG } from "./config";
import { dataUrlToArrayBuffer } from "./pathMorph";
import { buildRewindMorph, type RewindMorphAsset } from "./rewindMorph";
import { buildSmileMorph, type SmileMorphAsset } from "./smileMorph";

/**
 * Local, zero-network font parsing and one-time morph pre-computation.
 *
 * Both `.woff` binaries are inlined by Vite straight from `src/message/fonts/`,
 * decoded synchronously into ArrayBuffers, and parsed with `opentype.js`.
 * All morph point arrays are built once and cached for the lifetime of the page
 * — never inside a frame callback.
 */

export interface PrecomputedMorphAssets {
  smileFont: Font;
  serifFont: Font;
  smile: SmileMorphAsset;
  rewindDesktop: RewindMorphAsset;
  rewindMobile: RewindMorphAsset;
}

let cached: PrecomputedMorphAssets | null = null;
let loadError: Error | null = null;

export function getMorphAssets(): PrecomputedMorphAssets | null {
  if (cached) return cached;
  if (loadError) return null;
  try {
    const smileFont = parseFont(dataUrlToArrayBuffer(frauncesSoft800Url));
    const serifFont = parseFont(dataUrlToArrayBuffer(cormorant500Url));
    const beat5Text = MESSAGE_CONFIG.beats[4].text;

    const smile = buildSmileMorph(smileFont, MESSAGE_CONFIG.beat6.morphWord);
    const rewindDesktop = buildRewindMorph(serifFont, beat5Text, "desktop");
    const rewindMobile = buildRewindMorph(serifFont, beat5Text, "mobile");

    cached = { smileFont, serifFont, smile, rewindDesktop, rewindMobile };
    return cached;
  } catch (err) {
    loadError = err instanceof Error ? err : new Error(String(err));
    console.error("[message] Failed to pre-compute local font morph assets:", loadError);
    return null;
  }
}

export function getMorphStats() {
  const a = cached;
  return {
    smilePoints: a?.smile.totalPoints ?? 0,
    smileContours: a?.smile.contourCount ?? 0,
    rewindDesktopPoints: a?.rewindDesktop.totalPoints ?? 0,
    rewindMobilePoints: a?.rewindMobile.totalPoints ?? 0,
  };
}
