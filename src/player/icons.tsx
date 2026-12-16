/** Small inline icons — ink strokes, gold fills, no icon library. */

export function SpeakerIcon({ muted, size = 20 }: { muted: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 9.5v5h3.2L12 18.6V5.4L7.2 9.5H4z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {muted ? (
        <path d="M15.5 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      ) : (
        <>
          <path d="M15.5 9.2a4 4 0 010 5.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M18 6.8a7.4 7.4 0 010 10.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function CloseIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.5 5.5l13 13m0-13l-13 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function ChevronIcon({ dir, size = 18 }: { dir: "left" | "right"; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={dir === "left" ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M9 5.5l7 6.5-7 6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Tiny record: black disc, gold label. Used in the Play pill and Listen bar. */
export function VinylIcon({ size = 18, spinning = false }: { size?: number; spinning?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={spinning ? "vinyl-icon is-spinning" : "vinyl-icon"}
    >
      <circle cx="12" cy="12" r="10.4" fill="#141215" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.7" />
      <circle cx="12" cy="12" r="4.4" fill="#E8B866" />
      <circle cx="12" cy="12" r="1.15" fill="#141215" />
      <path d="M12 8.4v-1m2.5 2.1l.8-.8" stroke="#141215" strokeWidth="0.8" strokeLinecap="round" />
    </svg>
  );
}

export function HeartIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 20.4C7.2 16.9 3.4 13.6 3.4 9.7c0-2.7 2.1-4.9 4.8-4.9 1.5 0 2.9.7 3.8 1.9a4.74 4.74 0 013.8-1.9c2.7 0 4.8 2.2 4.8 4.9 0 3.9-3.8 7.2-8.6 10.7z"
        fill="#FF5C7A"
      />
    </svg>
  );
}

/** Scalloped wax seal with a keyhole — the finale's lock. */
export function WaxSealIcon({ size = 34 }: { size?: number }) {
  const scallops = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return <circle key={i} cx={17 + Math.cos(a) * 12.4} cy={17 + Math.sin(a) * 12.4} r="4.4" fill="#5A1B2A" />;
  });
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
      {scallops}
      <circle cx="17" cy="17" r="13" fill="#6E2133" />
      <circle cx="17" cy="17" r="13" fill="none" stroke="#FF5C7A" strokeOpacity="0.45" strokeWidth="0.8" />
      <circle cx="17" cy="17" r="9.6" fill="none" stroke="#3D1220" strokeWidth="1" />
      <circle cx="17" cy="14.6" r="2.6" fill="#2E0D18" />
      <path d="M15.9 16.4l-1.2 5.4h4.6l-1.2-5.4z" fill="#2E0D18" />
    </svg>
  );
}

/** The little sun on the gold centre label. */
export function LabelSun({ size = 26, color = "#2A1E0C" }: { size?: number; color?: string }) {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const r1 = 7.2, r2 = i % 2 === 0 ? 11.6 : 9.8;
    return (
      <line
        key={i}
        x1={14 + Math.cos(a) * r1}
        y1={14 + Math.sin(a) * r1}
        x2={14 + Math.cos(a) * r2}
        y2={14 + Math.sin(a) * r2}
        stroke={color}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    );
  });
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="5.4" fill="none" stroke={color} strokeWidth="1.4" />
      <circle cx="14" cy="14" r="1.5" fill={color} />
      {rays}
    </svg>
  );
}