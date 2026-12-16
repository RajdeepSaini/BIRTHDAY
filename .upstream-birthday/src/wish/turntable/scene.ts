import type { TurntableConfig, TurntableElements, TurntableGeometry } from "./types";
import { publicMedia } from "../../utils/publicMedia";

const missingLabelWarnings = new Set<string>();

const XML: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};
const esc = (value: string) => value.replace(/[&<>"']/g, (ch) => XML[ch]);
const point = (radius: number, deg: number, cx = 0, cy = 0) => ({
  x: cx + radius * Math.cos((deg * Math.PI) / 180),
  y: cy + radius * Math.sin((deg * Math.PI) / 180),
});
const n = (value: number) => value.toFixed(2);

function sheenStyle(cfg: TurntableConfig, geo: TurntableGeometry): string {
  const sh = cfg.sheen;
  const vb = cfg.geometry.viewBox;
  const sizePct = ((geo.R * 2) / vb) * 100;
  const left = (geo.center.x / vb) * 100;
  const top = (geo.center.y / vb) * 100;
  const stops = sh.stops.map(([deg, color]) => `${color} ${deg}deg`).join(", ");
  const bg = `conic-gradient(from ${sh.angleDeg}deg at 50% 50%, ${stops})`;
  // "closest-side" makes 100% equal the record radius (not the box diagonal),
  // so maskInnerPct/maskOuterPct are true fractions of the vinyl radius.
  const mask =
    `radial-gradient(circle closest-side at 50% 50%, transparent 0 ${sh.maskInnerPct}%, ` +
    `#000 ${sh.maskInnerPct + 2}%, #000 ${sh.maskOuterPct}%, transparent 100%)`;
  return (
    `left:${left}%;top:${top}%;width:${sizePct}%;height:${sizePct}%;` +
    `background:${bg};-webkit-mask-image:${mask};mask-image:${mask};`
  );
}

function baseSvg(cfg: TurntableConfig, geo: TurntableGeometry): string {
  const P = cfg.palette;
  const g = cfg.geometry;
  const vb = g.viewBox;
  const cx = geo.center.x;
  const cy = geo.center.y;
  const R = geo.R;
  const { pivot } = geo;
  const { labelRadius, spindleRadius } = geo;

  // ------------------------------------------------------------- grooves
  const grooves = geo.grooveRadii
    .map(
      (radius, i) =>
        `<circle class="tt-groove" data-tt="groove" cx="${cx}" cy="${cy}" r="${n(radius)}" ` +
        `fill="none" stroke="${P.groove}" stroke-width="${n(geo.grooveStrokes[i])}" opacity="0"/>`,
    )
    .join("");

  // ---------------------------------------------------------------- label
  const pinkArcR = labelRadius - 17;
  const arcA = point(pinkArcR, 50);
  const arcB = point(pinkArcR, 130);
  const pinkArc =
    `M ${n(arcA.x)} ${n(arcA.y)} A ${n(pinkArcR)} ${n(pinkArcR)} 0 0 1 ${n(arcB.x)} ${n(arcB.y)}`;
  const goldRing = g.labelGoldRingRadius;
  const label =
    `<g data-tt="label" class="tt-label" transform="translate(${cx} ${cy})" opacity="0">` +
    `<circle r="${labelRadius}" fill="url(#tt-label-grad)"/>` +
    `<circle r="${labelRadius}" fill="none" stroke="${P.labelInk}" stroke-opacity="0.45" stroke-width="1.2"/>` +
    `<circle r="${labelRadius - 7.5}" fill="none" stroke="${P.labelPink}" stroke-opacity="0.5" stroke-width="1.1"/>` +
    `<path d="${pinkArc}" fill="none" stroke="${P.labelPink}" stroke-width="8" stroke-linecap="round" opacity="0.92"/>` +
    `<circle r="${goldRing}" fill="none" stroke="${P.labelGold}" stroke-width="1.7"/>` +
    `<circle cx="0" cy="-80" r="4" fill="${P.labelPink}"/>` +
    `<text x="0" y="-44" text-anchor="middle" class="tt-label-title" font-size="22" letter-spacing="2.4" fill="${P.labelInk}">${esc(cfg.label.title)}</text>` +
    `<text x="0" y="-27" text-anchor="middle" class="tt-label-side" font-size="10.5" letter-spacing="1.9" fill="${P.labelInk}" opacity="0.8">${esc(cfg.label.side)}</text>` +
    `<text x="0" y="56" text-anchor="middle" class="tt-label-footer" font-size="23" font-style="italic" fill="${P.labelPink}">${esc(cfg.label.footer)}</text>` +
    `<g data-tt="cover" visibility="hidden" clip-path="url(#tt-label-circle)">` +
    `<image x="${-labelRadius}" y="${-labelRadius}" width="${labelRadius * 2}" height="${labelRadius * 2}" preserveAspectRatio="xMidYMid slice"/>` +
    `<circle r="${labelRadius}" fill="url(#tt-label-gloss)"/>` +
    `<circle r="${labelRadius}" fill="url(#tt-label-edge)"/>` +
    `<circle r="${spindleRadius + 2}" fill="${P.vinylInner}"/>` +
    `</g>` +
    `</g>`;

  // ------------------------------------------------------- plinth + controls
  const ctl = g.controls;
  const speedLeft = ctl.speedX - ctl.speedSlotW / 2;
  const speedTop = ctl.speedY - ctl.speedSlotH / 2;
  const toggleX = speedLeft + ctl.speedSlotH / 2;
  const toggleR = ctl.speedSlotH / 2 - 6;
  const speedMarkY = speedTop + ctl.speedSlotH + 34;
  const speedMarkLeft = ctl.speedX - ctl.speedSlotW * 0.26;
  const speedMarkRight = ctl.speedX + ctl.speedSlotW * 0.26;

  const tickMarkup = Array.from({ length: Math.max(2, ctl.powerTicks) }, (_, i) => {
    const a = -135 + (270 * i) / (Math.max(2, ctl.powerTicks) - 1);
    const len = i % 5 === 0 ? 13 : 9;
    const p1 = point(ctl.powerRadius + 5, a, ctl.powerX, ctl.powerY);
    const p2 = point(ctl.powerRadius + 5 + len, a, ctl.powerX, ctl.powerY);
    return `<line x1="${n(p1.x)}" y1="${n(p1.y)}" x2="${n(p2.x)}" y2="${n(p2.y)}" stroke="${P.cream}" stroke-width="1.5" stroke-linecap="round" opacity="${i % 5 === 0 ? 0.55 : 0.28}"/>`;
  }).join("");
  const indicatorA = -52;
  const indicatorStart = point(ctl.powerRadius * 0.22, indicatorA, ctl.powerX, ctl.powerY);
  const indicatorEnd = point(ctl.powerRadius - 11, indicatorA, ctl.powerX, ctl.powerY);
  const indicatorDot = point(ctl.powerRadius * 0.16, indicatorA, ctl.powerX, ctl.powerY);

  const controls =
    `<g data-tt="controls" class="tt-controls" opacity="0">` +
    // speed switch (decorative, it only ever shows the 33 side engaged)
    `<rect x="${n(speedLeft)}" y="${n(speedTop)}" width="${n(ctl.speedSlotW)}" height="${n(ctl.speedSlotH)}" rx="${ctl.speedSlotH / 2}" fill="${P.controlBody}" stroke="${P.controlRim}" stroke-width="1.2"/>` +
    `<circle cx="${n(toggleX)}" cy="${ctl.speedY}" r="${n(toggleR)}" fill="${P.cream}" opacity="0.92"/>` +
    `<circle cx="${n(toggleX)}" cy="${ctl.speedY}" r="${n(toggleR * 0.38)}" fill="${P.wine}"/>` +
    `<text x="${n(speedMarkLeft)}" y="${n(speedMarkY)}" text-anchor="middle" class="tt-control-mark" font-size="15" fill="${P.cream}" opacity="0.55">33</text>` +
    `<text x="${n(speedMarkRight)}" y="${n(speedMarkY)}" text-anchor="middle" class="tt-control-mark" font-size="15" fill="${P.cream}" opacity="0.32">45</text>` +
    // power knob
    `<circle cx="${ctl.powerX}" cy="${ctl.powerY}" r="${ctl.powerRadius}" fill="${P.controlBody}" stroke="${P.controlRim}" stroke-width="1.3"/>` +
    `<circle cx="${ctl.powerX}" cy="${ctl.powerY}" r="${ctl.powerRadius - 9}" fill="${P.knob}" stroke="${P.plinthBevel}" stroke-width="1.2"/>` +
    tickMarkup +
    `<line x1="${n(indicatorStart.x)}" y1="${n(indicatorStart.y)}" x2="${n(indicatorEnd.x)}" y2="${n(indicatorEnd.y)}" stroke="${P.indicator}" stroke-width="3" stroke-linecap="round" opacity="0.88"/>` +
    `<circle cx="${n(indicatorDot.x)}" cy="${n(indicatorDot.y)}" r="3.2" fill="${P.gold}"/>` +
    `</g>`;

  const plinth =
    // layered, soft contact shadow (no large SVG filter, so the assembly stays light)
    `<rect x="14" y="38" width="972" height="972" rx="76" fill="${P.plinthShadow}" opacity="0.14"/>` +
    `<rect x="8" y="24" width="984" height="984" rx="74" fill="${P.plinthShadow}" opacity="0.2"/>` +
    `<rect x="4" y="12" width="992" height="992" rx="73" fill="${P.plinthShadow}" opacity="0.26"/>` +
    `<rect x="0" y="0" width="1000" height="1000" rx="72" fill="url(#tt-plinth-grad)" stroke="url(#tt-plinth-rim)" stroke-width="3"/>` +
    `<rect x="11" y="11" width="978" height="978" rx="63" fill="none" stroke="${P.plinthBevel}" stroke-width="1.5"/>` +
    // subtle edge highlights: light along the top-left shoulder, shade bottom-right
    `<path d="M 2 116 A 70 70 0 0 1 72 2 L 930 2" fill="none" stroke="${P.plinthRimLight}" stroke-width="1.8" stroke-linecap="round" opacity="0.68"/>` +
    `<path d="M 998 884 A 70 70 0 0 1 928 998 L 108 998" fill="none" stroke="${P.plinthRimDark}" stroke-width="2.2" stroke-linecap="round" opacity="0.6"/>` +
    `<path d="M 0 190 L 0 116" fill="none" stroke="${P.plinthRimLight}" stroke-width="1.6" stroke-linecap="round" opacity="0.35"/>` +
    // platter well shadow, then controls
    `<circle cx="${cx}" cy="${cy + 5}" r="${g.platterRadius + 30}" fill="url(#tt-contact-grad)"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${g.platterRadius + 11}" fill="none" stroke="rgba(0,0,0,0.42)" stroke-width="3"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${g.platterRadius + 8}" fill="none" stroke="${P.plinthBevel}" stroke-width="1.2"/>` +
    controls;

  // ------------------------------------------------------------- platter
  const strobes = Array.from({ length: Math.max(0, g.strobe.count) }, (_, i) => {
    const p = point(g.strobe.radius, (360 * i) / Math.max(1, g.strobe.count), cx, cy);
    return `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${g.strobe.dotRadius}" fill="${P.cream}"/>`;
  }).join("");

  const platterArt =
    `<g data-tt="platterArt" class="tt-platter-art" opacity="0">` +
    `<circle cx="${cx}" cy="${cy}" r="${g.platterRadius}" fill="url(#tt-platter-grad)"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${g.platterRadius - 1.2}" fill="none" stroke="${P.platterRim}" stroke-width="${g.platterRimWidth}"/>` +
    `<circle data-tt="contactShadow" cx="${cx}" cy="${cy}" r="${R + 24}" fill="url(#tt-contact-grad)" opacity="${cfg.beats.settle.shadowFrom}"/>` +
    `<g class="tt-strobes" opacity="${g.strobe.opacity}">${strobes}</g>` +
    `<circle cx="${cx}" cy="${cy}" r="${g.platterRadius}" fill="none" stroke="${P.platterRimDark}" stroke-width="1.2" opacity="0.75"/>` +
    `</g>`;

  // -------------------------------------------------------------- record
  const record =
    `<g data-tt="recordMotion" class="tt-record-motion">` +
    // THE CIRCLE SURVIVES: the countdown's double ring, white on black.
    `<g data-tt="cast" class="tt-cast" style="visibility:hidden;opacity:0">` +
    `<circle data-tt="castOuter" cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${P.pureWhite}" stroke-width="${n(geo.castStrokeOuter)}"/>` +
    `<circle data-tt="castInner" cx="${cx}" cy="${cy}" r="${n(geo.innerCastRadius)}" fill="none" stroke="${P.pureWhite}" stroke-width="${n(geo.castStrokeInner)}" opacity="0.92"/>` +
    `</g>` +
    `<circle data-tt="discBody" cx="${cx}" cy="${cy}" r="${R}" fill="url(#tt-vinyl-grad)" opacity="0"/>` +
    grooves +
    label +
    `</g>`;

  const spindle =
    `<g data-tt="spindle" class="tt-spindle" opacity="0">` +
    `<circle cx="${cx}" cy="${cy}" r="${spindleRadius + 4}" fill="rgba(0,0,0,0.55)"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${spindleRadius}" fill="url(#tt-spindle-grad)" stroke="${P.plinthRimLight}" stroke-opacity="0.32" stroke-width="1.3"/>` +
    `<circle cx="${cx - 4}" cy="${cy - 4}" r="${n(spindleRadius * 0.3)}" fill="${P.cream}" opacity="0.5"/>` +
    `</g>`;

  void pivot;

  return (
    `<svg class="tt-svg tt-svg-base" data-tt="baseSvg" viewBox="0 0 ${vb} ${vb}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">` +
    `<defs>` +
    `<linearGradient id="tt-plinth-grad" x1="0" y1="0" x2="0.82" y2="1">` +
    `<stop offset="0" stop-color="${P.plinthTop}"/><stop offset="0.48" stop-color="${P.plinthMid}"/><stop offset="1" stop-color="${P.plinthBase}"/>` +
    `</linearGradient>` +
    `<linearGradient id="tt-plinth-rim" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${P.plinthRimLight}"/><stop offset="0.36" stop-color="${P.plinthBevel}"/><stop offset="1" stop-color="${P.plinthRimDark}"/>` +
    `</linearGradient>` +
    `<radialGradient id="tt-platter-grad" cx="42%" cy="36%" r="72%">` +
    `<stop offset="0" stop-color="${P.platterInner}"/><stop offset="0.6" stop-color="${P.platterMid}"/><stop offset="1" stop-color="${P.platterEdge}"/>` +
    `</radialGradient>` +
    `<radialGradient id="tt-vinyl-grad" cx="40%" cy="35%" r="76%">` +
    `<stop offset="0" stop-color="${P.vinylInner}"/><stop offset="0.56" stop-color="${P.vinylMid}"/><stop offset="1" stop-color="${P.vinylEdge}"/>` +
    `</radialGradient>` +
    `<radialGradient id="tt-label-grad" cx="38%" cy="32%" r="82%">` +
    `<stop offset="0" stop-color="${P.labelCream}"/><stop offset="0.68" stop-color="${P.labelCream}"/><stop offset="1" stop-color="${P.labelCreamDark}"/>` +
    `</radialGradient>` +
    `<clipPath id="tt-label-circle"><circle r="${labelRadius}"/></clipPath>` +
    `<linearGradient id="tt-label-gloss" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${P.cream}" stop-opacity="0.27"/><stop offset="0.56" stop-color="${P.cream}" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<radialGradient id="tt-label-edge"><stop offset="0.76" stop-color="${P.labelInk}" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="${P.labelInk}" stop-opacity="0.35"/></radialGradient>` +
    `<radialGradient id="tt-contact-grad" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="${P.contactShadow}" stop-opacity="0.58"/><stop offset="0.72" stop-color="${P.contactShadow}" stop-opacity="0.34"/><stop offset="1" stop-color="${P.contactShadow}" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<radialGradient id="tt-spindle-grad" cx="35%" cy="30%" r="80%">` +
    `<stop offset="0" stop-color="${P.metalLight}"/><stop offset="0.55" stop-color="${P.metalMid}"/><stop offset="1" stop-color="${P.metalDark}"/>` +
    `</radialGradient>` +
    `</defs>` +
    `<g data-tt="plinth" class="tt-plinth" opacity="0">${plinth}</g>` +
    `<g data-tt="rotor" class="tt-rotor">${platterArt}${record}</g>` +
    spindle +
    `</svg>`
  );
}

function armSvg(cfg: TurntableConfig, geo: TurntableGeometry): string {
  const P = cfg.palette;
  const vb = cfg.geometry.viewBox;
  const p = geo.pivot;
  const a = cfg.beats.arm;
  const restAngle = geo.restAngleDeg;
  const post = cfg.geometry.restPostDistance;
  const L = cfg.geometry.armLength; // pivot → needle tip
  const shellStart = L - 50; // where the cartridge shell begins
  const d = L - 234; // the headshell artwork was drawn for a 234-unit arm
  const local = `translate(${p.x} ${p.y}) rotate(${restAngle})`;

  // The moving arm, drawn along local +x from the pivot. The needle tip is at
  // x = armLength, which is exactly the point the geometry calculations use.
  const armArt =
    `<rect x="-42" y="-4.5" width="52" height="9" rx="4.5" fill="url(#tt-metal-tube)"/>` +
    `<rect x="-80" y="-19" width="42" height="38" rx="11" fill="url(#tt-weight-grad)" stroke="${P.metalDark}" stroke-width="1"/>` +
    `<line x1="-70" y1="-19" x2="-70" y2="19" stroke="${P.metalDark}" stroke-width="1.4" opacity="0.5"/>` +
    `<line x1="-61" y1="-19" x2="-61" y2="19" stroke="${P.metalDark}" stroke-width="1.4" opacity="0.35"/>` +
    `<rect x="8" y="-4" width="${n(shellStart - 12)}" height="8" rx="4" fill="url(#tt-metal-tube)"/>` +
    `<rect x="14" y="-2.4" width="${n(shellStart - 20)}" height="2" rx="1" fill="${P.cream}" opacity="0.32"/>` +
    `<rect x="${n(shellStart - 10)}" y="-8" width="16" height="16" rx="4" fill="${P.metalDark}"/>` +
    `<path d="M ${n(190 + d)} -15 L ${n(212 + d)} -12.5 Q ${n(224 + d)} -8 ${n(224 + d)} 0 Q ${n(224 + d)} 8 ${n(212 + d)} 12.5 L ${n(190 + d)} 15 Q ${n(184 + d)} 15 ${n(184 + d)} 7 L ${n(184 + d)} -7 Q ${n(184 + d)} -15 ${n(190 + d)} -15 Z" fill="url(#tt-shell-grad)" stroke="rgba(243,230,209,0.22)" stroke-width="1.2"/>` +
    `<rect x="${n(195 + d)}" y="-6" width="19" height="12" rx="2.5" fill="${P.labelCream}" opacity="0.14"/>` +
    `<circle cx="${n(194 + d)}" cy="-9.5" r="1.6" fill="${P.cream}" opacity="0.5"/>` +
    `<circle cx="${n(215 + d)}" cy="6" r="1.6" fill="${P.cream}" opacity="0.5"/>` +
    `<path d="M ${n(201 + d)} -16 L ${n(214 + d)} -21" fill="none" stroke="${P.metalLight}" stroke-width="3.2" stroke-linecap="round" opacity="0.9"/>` +
    `<line x1="${n(L - 9.5)}" y1="0" x2="${n(L - 1)}" y2="0" stroke="${P.gold}" stroke-width="2.1" stroke-linecap="round"/>` +
    `<circle cx="${n(L)}" cy="0" r="1.5" fill="${P.gold}"/>`;

  const shadow =
    `<rect x="-82" y="-20" width="44" height="40" rx="11"/>` +
    `<rect x="-42" y="-5" width="${n(L - 8)}" height="10" rx="5"/>` +
    `<path d="M ${n(186 + d)} -19 L ${n(222 + d)} -15 Q ${n(238 + d)} -9 ${n(238 + d)} 0 Q ${n(238 + d)} 9 ${n(222 + d)} 15 L ${n(186 + d)} 19 Z"/>`;

  return (
    `<svg class="tt-svg tt-svg-top" data-tt="topSvg" viewBox="0 0 ${vb} ${vb}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">` +
    `<defs>` +
    `<linearGradient id="tt-metal-tube" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="${P.metalLight}"/><stop offset="0.5" stop-color="${P.metalMid}"/><stop offset="1" stop-color="${P.metalDark}"/>` +
    `</linearGradient>` +
    `<linearGradient id="tt-weight-grad" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="${P.metalMid}"/><stop offset="0.55" stop-color="${P.metalDark}"/><stop offset="1" stop-color="${P.shellDark}"/>` +
    `</linearGradient>` +
    `<linearGradient id="tt-shell-grad" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${P.shellLight}"/><stop offset="1" stop-color="${P.shellDark}"/>` +
    `</linearGradient>` +
    `<radialGradient id="tt-pivot-grad" cx="38%" cy="32%" r="78%">` +
    `<stop offset="0" stop-color="${P.shellLight}"/><stop offset="0.55" stop-color="${P.wine}"/><stop offset="1" stop-color="${P.shellDark}"/>` +
    `</radialGradient>` +
    `<radialGradient id="tt-pivot-cap" cx="38%" cy="32%" r="78%">` +
    `<stop offset="0" stop-color="${P.metalLight}"/><stop offset="0.58" stop-color="${P.metalMid}"/><stop offset="1" stop-color="${P.metalDark}"/>` +
    `</radialGradient>` +
    `<filter id="tt-arm-blur" x="-45%" y="-70%" width="190%" height="240%"><feGaussianBlur stdDeviation="5"/></filter>` +
    `</defs>` +
    `<g data-tt="armAll" class="tt-arm-all" opacity="0">` +
    // shadow of the arm on the deck — offset, soft, and slightly larger while lifted
    `<g transform="translate(10 14)">` +
    `<g data-tt="armShadowWrap" opacity="${a.shadowRest}">` +
    `<g data-tt="armShadowSwing">` +
    `<g transform="${local}" filter="url(#tt-arm-blur)" fill="${P.armShadow}">${shadow}</g>` +
    `</g>` +
    `</g>` +
    `</g>` +
    // pivot base + arm rest post (fixed)
    `<g>` +
    `<circle cx="${p.x}" cy="${p.y}" r="${cfg.geometry.pivotRadius}" fill="url(#tt-pivot-grad)" stroke="${P.plinthRimLight}" stroke-opacity="0.35" stroke-width="2"/>` +
    `<circle cx="${p.x}" cy="${p.y}" r="${cfg.geometry.pivotRadius - 9}" fill="none" stroke="${P.plinthBevel}" stroke-width="1.6"/>` +
    [0, 120, 240]
      .map((deg) => {
        const q = point(cfg.geometry.pivotRadius - 18, deg, p.x, p.y);
        return `<circle cx="${n(q.x)}" cy="${n(q.y)}" r="1.9" fill="${P.cream}" opacity="0.38"/>`;
      })
      .join("") +
    `<g transform="${local}">` +
    `<rect x="${post - 11}" y="-23" width="22" height="46" rx="9" fill="${P.controlBody}" stroke="${P.controlRim}" stroke-width="1.2"/>` +
    `<rect x="${post - 4}" y="-15" width="8" height="30" rx="4" fill="${P.metalMid}" opacity="0.65"/>` +
    `</g>` +
    `</g>` +
    // moving arm (lift scales around the pivot, swing rotates around the pivot)
    `<g data-tt="armLift">` +
    `<g data-tt="armSwing">` +
    `<g transform="${local}">${armArt}</g>` +
    `</g>` +
    `</g>` +
    // pivot cap sits above the arm root
    `<g>` +
    `<circle cx="${p.x}" cy="${p.y}" r="20" fill="url(#tt-pivot-cap)" stroke="${P.plinthRimLight}" stroke-opacity="0.38" stroke-width="1.4"/>` +
    `<circle cx="${p.x}" cy="${p.y}" r="5" fill="${P.gold}"/>` +
    `</g>` +
    `</g>` +
    `</svg>`
  );
}

/** The full overlay content for one mounted turntable. */
export function renderTurntableScene(cfg: TurntableConfig, geo: TurntableGeometry): string {
  const P = cfg.palette;
  const warm =
    `<div class="tt-warm" data-tt="warm" style="opacity:0;background:${`radial-gradient(130% 95% at 50% 46%, ${P.backdropCore} 0%, ${P.backdropMid} 40%, ${P.backdropEdge} 100%)`};"></div>`;
  const unit =
    `<div class="tt-unit" data-tt="unit" style="width:${geo.U}px;height:${geo.U}px">` +
    baseSvg(cfg, geo) +
    `<div class="tt-sheen" data-tt="sheen" style="${sheenStyle(cfg, geo)}"></div>` +
    armSvg(cfg, geo) +
    `</div>`;
  return warm + unit;
}

export function loadTurntableCover(root: HTMLElement, src: string): void {
  const group = root.querySelector('[data-tt="cover"]');
  const image = group?.querySelector("image");
  if (!src || !group || !image) return;
  image.addEventListener("load", () => group.removeAttribute("visibility"), { once: true });
  image.addEventListener("error", () => {
    if (missingLabelWarnings.has(src)) return;
    missingLabelWarnings.add(src);
    console.warn(`[turntable] Cover art unavailable at ${src}; using the illustrated label.`);
  }, { once: true });
  image.setAttribute("href", publicMedia(src));
}

/** Resolve the data-tt nodes created by renderTurntableScene(). */
export function queryTurntableElements(root: HTMLDivElement): TurntableElements {
  const must = <T extends Element>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`[turntable] Missing scene element: ${selector}`);
    return found;
  };
  return {
    root,
    unit: must<HTMLDivElement>('[data-tt="unit"]'),
    warm: must<HTMLDivElement>('[data-tt="warm"]'),
    sheen: must<HTMLDivElement>('[data-tt="sheen"]'),
    baseSvg: must<SVGSVGElement>('[data-tt="baseSvg"]'),
    topSvg: must<SVGSVGElement>('[data-tt="topSvg"]'),
    cast: must<SVGGElement>('[data-tt="cast"]'),
    castOuter: must<SVGCircleElement>('[data-tt="castOuter"]'),
    castInner: must<SVGCircleElement>('[data-tt="castInner"]'),
    discBody: must<SVGCircleElement>('[data-tt="discBody"]'),
    grooveEls: Array.from(root.querySelectorAll<SVGCircleElement>('[data-tt="groove"]')),
    rotor: must<SVGGElement>('[data-tt="rotor"]'),
    platterArt: must<SVGGElement>('[data-tt="platterArt"]'),
    contactShadow: must<SVGCircleElement>('[data-tt="contactShadow"]'),
    recordMotion: must<SVGGElement>('[data-tt="recordMotion"]'),
    plinth: must<SVGGElement>('[data-tt="plinth"]'),
    controls: must<SVGGElement>('[data-tt="controls"]'),
    label: must<SVGGElement>('[data-tt="label"]'),
    spindle: must<SVGGElement>('[data-tt="spindle"]'),
    armAll: must<SVGGElement>('[data-tt="armAll"]'),
    armShadowWrap: must<SVGGElement>('[data-tt="armShadowWrap"]'),
    armShadowSwing: must<SVGGElement>('[data-tt="armShadowSwing"]'),
    armLift: must<SVGGElement>('[data-tt="armLift"]'),
    armSwing: must<SVGGElement>('[data-tt="armSwing"]'),
  };
}
