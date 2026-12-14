/**
 * Analytic bounce simulation. Each flight is a parabola under gravity; each
 * landing keeps `restitution` of the speed. Squash/stretch is derived from
 * impact speed and current velocity, so the motion is physical, not keyframed.
 */

export interface Segment {
  t0: number;
  t1: number;
  h0: number; // starting height above the floor
  v0: number; // upward speed at t0
}

export interface Contact {
  t: number;
  strength: number; // 0–1, impact speed relative to the drop
}

export interface BounceSim {
  segments: Segment[];
  contacts: Contact[];
  duration: number;
  g: number;
  vMax: number;
  hDrop: number;
}

export function simulateBounce(hDrop: number, g: number, restitution: number, minBounce: number): BounceSim {
  const segments: Segment[] = [];
  const contacts: Contact[] = [];
  const vMax = Math.sqrt(2 * g * hDrop);
  let t = 0;
  let h0 = hDrop;
  let v0 = 0;

  for (let i = 0; i < 40; i++) {
    const impact = Math.sqrt(v0 * v0 + 2 * g * h0); // downward speed at landing
    const dur = (v0 + impact) / g;
    segments.push({ t0: t, t1: t + dur, h0, v0 });
    t += dur;
    contacts.push({ t, strength: Math.min(1, impact / vMax) });

    const next = restitution * impact;
    if ((next * next) / (2 * g) < minBounce) break; // peak too small: it rests
    h0 = 0;
    v0 = next;
  }

  return { segments, contacts, duration: t, g, vMax, hDrop };
}

export interface Pose {
  h: number; // height above the floor
  sx: number;
  sy: number;
  shadow: number;
  shadowW: number;
}

export function samplePose(sim: BounceSim, t: number, squash: number): Pose {
  const { segments, contacts, g, vMax, hDrop } = sim;
  let h = 0;
  let speed = 0;

  if (t < sim.duration) {
    let seg = segments[0];
    for (const s of segments) if (t >= s.t0) seg = s;
    const tau = t - seg.t0;
    h = Math.max(0, seg.h0 + seg.v0 * tau - 0.5 * g * tau * tau);
    speed = Math.min(1, Math.abs(seg.v0 - g * tau) / vMax);
  }

  // Stretch while moving fast (falling and rising), round at the apex.
  let sy = 1 + 0.16 * speed;
  let sx = 1 - 0.08 * speed;

  // Squash on the most recent landing, then a damped wobble back out.
  let last: Contact | undefined;
  for (const c of contacts) if (c.t <= t) last = c;
  if (last) {
    const dt = t - last.t;
    if (dt < 0.35) {
      const f = squash * last.strength * Math.exp(-dt * 14) * Math.cos(dt * 22);
      sy *= 1 - f;
      sx *= 1 + 0.7 * f;
    }
  }

  const hn = hDrop > 0 ? Math.min(1, h / hDrop) : 0;
  return {
    h,
    sx,
    sy,
    shadow: Math.max(0, 1 - hn * 1.5),
    shadowW: 1 - 0.5 * hn,
  };
}
