import { publicMedia } from "../../../utils/publicMedia";
import { glowSprite, rad, rgba } from "../engine/paint";
import { fbm1 } from "../engine/rng";

interface PlateAsset {
  img: HTMLImageElement;
  ready: boolean;
  failed: boolean;
}

const knightAsset: PlateAsset = { img: new Image(), ready: false, failed: false };
const girlAsset: PlateAsset = { img: new Image(), ready: false, failed: false };
let started = false;
let preloadPromise: Promise<void> | null = null;

function loadOne(asset: PlateAsset, url: string): Promise<void> {
  return new Promise((resolve) => {
    if (asset.ready || asset.failed) return resolve();
    asset.img.decoding = "async";
    asset.img.onload = () => {
      asset.ready = true;
      resolve();
    };
    asset.img.onerror = () => {
      asset.failed = true;
      resolve();
    };
    asset.img.src = publicMedia(url);
  });
}

/** Preloads both Act 1 painterly character plates so they render on the first frame. */
export function preloadMeadowPlates(): Promise<void> {
  if (started && preloadPromise) return preloadPromise;
  started = true;
  preloadPromise = Promise.all([
    loadOne(knightAsset, "/img/golden-brown/meadow-knight.webp"),
    loadOne(girlAsset, "/img/golden-brown/meadow-girl.webp"),
  ]).then(() => undefined);
  return preloadPromise;
}

// Kick off immediately in the background when the module is imported.
if (typeof window !== "undefined") {
  void preloadMeadowPlates();
}

export interface KnightPlateOpts {
  x: number;
  y: number;
  height: number;
  t: number;
  wind: number;
  motion: number;
  shade: string;
  rim: string;
}

export interface GirlPlateOpts {
  x: number;
  y: number;
  height: number;
  t: number;
  wind: number;
  motion: number;
  shade: string;
  rim: string;
  halo: number;
}

function drawGroundShadow(
  g: CanvasRenderingContext2D,
  cx: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
) {
  g.save();
  g.translate(cx, y);
  g.scale(1, ry / Math.max(0.001, rx));
  g.fillStyle = rad(g, 0, 0, rx, [
    [0, rgba(color, alpha)],
    [0.55, rgba(color, alpha * 0.48)],
    [1, rgba(color, 0)],
  ]);
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Draws the painted meadow knight matching Act 2's armor, cloak, and plume. Returns false if not loaded yet. */
export function drawKnightPlate(g: CanvasRenderingContext2D, o: KnightPlateOpts): boolean {
  if (!knightAsset.ready || !knightAsset.img.naturalWidth) return false;
  const img = knightAsset.img;
  const aspect = img.naturalWidth / img.naturalHeight;
  const drawH = o.height * 1.04;
  const drawW = drawH * aspect;
  // In meadow-knight.webp, the knight's standing body centerline sits at ~67% X (cloak sweeps left)
  const anchorX = 0.67;
  const breath = 1 + 0.006 * Math.sin((o.t * Math.PI * 2) / 4.8) * o.motion;
  const breeze = (0.008 + 0.009 * o.wind) * fbm1(o.t * 0.55 + 2.1) * o.motion;

  // Ground contact shadow beneath boots and trailing cloak edge
  drawGroundShadow(g, o.x - drawW * 0.08, o.y + 0.006, drawW * 0.44, drawH * 0.045, o.shade, 0.42);
  drawGroundShadow(g, o.x + drawW * 0.02, o.y + 0.005, drawW * 0.22, drawH * 0.032, o.shade, 0.5);

  // Subtle warm sun-rim bounce from the right/horizon
  g.save();
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = 0.16;
  const rimR = drawH * 0.42;
  g.drawImage(glowSprite(o.rim, 128), o.x + drawW * 0.08 - rimR * 0.5, o.y - drawH * 0.58 - rimR * 0.6, rimR, rimR * 1.4);
  g.restore();

  g.save();
  g.translate(o.x, o.y + 0.008);
  g.transform(1, 0, breeze, breath, 0, 0);
  g.drawImage(img, -drawW * anchorX, -drawH, drawW, drawH);
  g.restore();
  return true;
}

/** Draws the painted meadow girl matching Act 2's chestnut hair and crimson gold-trimmed gown. Returns false if not loaded yet. */
export function drawGirlPlate(g: CanvasRenderingContext2D, o: GirlPlateOpts): boolean {
  if (!girlAsset.ready || !girlAsset.img.naturalWidth) return false;
  const img = girlAsset.img;
  const aspect = img.naturalWidth / img.naturalHeight;
  const drawH = o.height * 1.12;
  const drawW = drawH * aspect;
  // In meadow-girl.webp, her standing body centerline sits at ~30% X (hair and skirt trail right)
  const anchorX = 0.30;
  const breath = 1 + 0.007 * Math.sin((o.t * Math.PI * 2) / 4.2 + 0.8) * o.motion;
  const breeze = (0.011 + 0.012 * o.wind) * fbm1(o.t * 0.62 + 7.4) * o.motion;

  // Ground contact shadow beneath her sweeping crimson hem
  drawGroundShadow(g, o.x + drawW * 0.16, o.y + 0.005, drawW * 0.44, drawH * 0.042, o.shade, 0.36);

  // Soft sunlit aura kissing her hair & shoulders (swells cleanly with the scene's halo cue)
  g.save();
  g.globalCompositeOperation = "lighter";
  const hr = drawH * (0.48 + 0.18 * o.halo);
  g.globalAlpha = 0.18 + 0.24 * o.halo;
  g.drawImage(glowSprite(o.rim, 128), o.x - hr * 0.42, o.y - drawH * 0.82 - hr * 0.45, hr * 1.15, hr * 1.05);
  g.restore();

  g.save();
  g.translate(o.x, o.y + 0.006);
  g.transform(1, 0, breeze, breath, 0, 0);
  g.drawImage(img, -drawW * anchorX, -drawH, drawW, drawH);
  g.restore();
  return true;
}

