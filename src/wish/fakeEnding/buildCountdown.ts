import { CONFIG, WISH } from "../../config";
import { el, px, type TL, type WishCtx } from "../context";

export interface CountdownHandle {
  node: HTMLDivElement;
  end: number;
}

/**
 * BEAT 5 — THE COUNTDOWN
 * Authentic black-and-white film-leader countdown matching reference image 2:
 *  - Grey frame with subtle vignette and fine grain
 *  - 35mm black film-strip borders with sprocket holes on left and right
 *  - Crosshairs running through the center
 *  - Double concentric circle around the number
 *  - Large dark numbers in the center counting 3, 2, 1 (each ~0.7s)
 *  - Clockwise sweeping hand with trailing radial shading wipe once per number
 *  - Projector flicker, soft grain, tiny gate jitter
 *  - Soft film tick sound on each number
 * After "1" finishes, cuts hard to a brief black frame and stops.
 */
export function buildCountdown(
  ctx: WishCtx,
  tl: TL,
  at: number,
  container: HTMLElement,
  onCountdownComplete?: (stage: HTMLElement, hook: HTMLElement) => void,
  hookElement?: HTMLElement,
): CountdownHandle {
  const cfg = WISH.fakeEnding.countdown;
  const { W, H } = ctx;

  const node = el("div", "wish-countdown-screen", container);
  node.style.background = cfg.bgColor;
  node.style.visibility = "hidden";
  node.style.opacity = "0";

  // 1. 35mm film borders on left and right with sprocket holes
  const filmLeft = el("div", "wish-film-border wish-film-border-left", node);
  const filmRight = el("div", "wish-film-border wish-film-border-right", node);

  // Calculate sprocket holes based on viewport height
  const holeH = 22;
  const holeGap = 32;
  const numHoles = Math.ceil(H / (holeH + holeGap)) + 2;
  const holesSvg = Array.from({ length: numHoles }, (_, i) => {
    const y = i * (holeH + holeGap) + 12;
    return `<rect x="7" y="${y}" width="24" height="${holeH}" rx="4" ry="4" fill="#585958"/>`;
  }).join("");

  const borderSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="38" height="${H}" viewBox="0 0 38 ${H}" preserveAspectRatio="none">${holesSvg}</svg>`;
  filmLeft.innerHTML = borderSvg;
  filmRight.innerHTML = borderSvg;

  // 2. Central countdown leader canvas/SVG layer
  const leaderSvg = el("div", "wish-countdown-leader", node);
  const cx = W / 2;
  const cy = H / 2;
  const rOuter = Math.min(W * 0.29, H * 0.25, 136);
  const rInner = rOuter - 14;

  // SVG for crosshair, double circle, sweep sector & sweep line
  leaderSvg.innerHTML = `
    <svg class="wish-leader-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <!-- Vignette background shading -->
      <defs>
        <radialGradient id="wish-cd-vignette" cx="50%" cy="50%" r="70%">
          <stop offset="35%" stop-color="#737574" stop-opacity="0"/>
          <stop offset="100%" stop-color="#242424" stop-opacity="0.6"/>
        </radialGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#wish-cd-vignette)"/>

      <!-- Crosshairs extending across frame -->
      <line x1="38" y1="${cy}" x2="${W - 38}" y2="${cy}" stroke="${cfg.crosshairColor}" stroke-width="1.8"/>
      <line x1="38" y1="${cy + 1}" x2="${W - 38}" y2="${cy + 1}" stroke="#8E908F" stroke-width="0.8" opacity="0.6"/>
      <line x1="${cx}" y1="0" x2="${cx}" y2="${H}" stroke="${cfg.crosshairColor}" stroke-width="1.8"/>
      <line x1="${cx + 1}" y1="0" x2="${cx + 1}" y2="${H}" stroke="#8E908F" stroke-width="0.8" opacity="0.6"/>

      <!-- Trailing radial shading wipe behind sweep hand -->
      <path class="wish-cd-wipe" d="" fill="rgba(0, 0, 0, 0.28)"/>

      <!-- Concentric double circle matching reference image -->
      <circle cx="${cx}" cy="${cy}" r="${rOuter}" fill="none" stroke="${cfg.circleColor}" stroke-width="3.2"/>
      <circle cx="${cx}" cy="${cy}" r="${rInner}" fill="none" stroke="${cfg.circleColor}" stroke-width="2.6"/>

      <!-- Rotating sweep hand -->
      <line class="wish-cd-hand" x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - rOuter}" stroke="${cfg.darkColor}" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `;

  // 3. Central countdown number element
  const numEl = el("div", "wish-countdown-num", node);
  numEl.style.fontFamily = CONFIG.fonts.heavy.family;
  numEl.style.color = cfg.darkColor;
  numEl.style.fontSize = px(Math.max(90, Math.min(130, rInner * 1.05)));
  numEl.style.left = px(cx);
  numEl.style.top = px(cy);

  // 4. Vintage projector noise/grain & flicker overlays
  const grainEl = el("div", "wish-cd-grain", node);
  void grainEl;

  // DOM elements for animation
  const wipePath = leaderSvg.querySelector<SVGPathElement>(".wish-cd-wipe")!;
  const handLine = leaderSvg.querySelector<SVGLineElement>(".wish-cd-hand")!;

  const updateSweep = (angleRad: number) => {
    const twoPi = Math.PI * 2;
    const a = Math.max(0.0001, Math.min(angleRad, twoPi - 0.0001));
    const x = cx + rOuter * Math.sin(a);
    const y = cy - rOuter * Math.cos(a);
    handLine.setAttribute("x2", x.toFixed(1));
    handLine.setAttribute("y2", y.toFixed(1));

    const largeArc = a > Math.PI ? 1 : 0;
    const d = `M ${cx} ${cy} L ${cx} ${cy - rOuter} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x.toFixed(1)} ${y.toFixed(1)} Z`;
    wipePath.setAttribute("d", d);
  };

  // Hard cut into countdown
  tl.set(node, { autoAlpha: 1, opacity: 1 }, at);

  let t = at;
  const numDur = cfg.numberDuration;

  // Animate 3, 2, 1
  cfg.numbers.forEach((val) => {
    // Sound tick on each number
    tl.call(() => ctx.bed.countdownTick(val), undefined, t);

    // Update number display
    tl.call(() => {
      numEl.textContent = String(val);
      updateSweep(0.001);
    }, undefined, t);

    // 360° sweeping hand + radial wipe over 0.7s
    const sweepProxy = { rad: 0.001 };
    tl.to(
      sweepProxy,
      {
        rad: Math.PI * 2,
        duration: numDur,
        ease: "none",
        onUpdate: () => updateSweep(sweepProxy.rad),
      },
      t,
    );

    t += numDur;
  });

  // After "1" finishes, cut HARD to black frame
  const blackCutTime = t;
  tl.call(() => {
    node.style.background = "#000000";
    leaderSvg.style.display = "none";
    numEl.style.display = "none";
    filmLeft.style.display = "none";
    filmRight.style.display = "none";
  }, undefined, blackCutTime);

  const finalEndTime = blackCutTime + cfg.finalBlackHold;
  tl.to({}, { duration: 0.01 }, finalEndTime);

  // Hook triggered right at the end of the countdown
  tl.call(() => {
    if (hookElement) {
      hookElement.setAttribute("data-countdown-complete", "true");
    }
    window.dispatchEvent(
      new CustomEvent("fakeEnding:countdownComplete", {
        detail: { stage: ctx.stage, hook: hookElement },
      }),
    );
    onCountdownComplete?.(ctx.stage, hookElement!);
  }, undefined, finalEndTime);

  return { node, end: finalEndTime };
}
