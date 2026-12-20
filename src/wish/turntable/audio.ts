import { WISH } from "../../config";
import { clipPlayer, type ClipPlayer } from "../../audio/clipPlayer";
import { sfx } from "../../audio/sfx";

type TurntableAudioCfg = typeof WISH.turntable.audio;

/** Warn at most once per clip URL, even if the section is rebuilt. */
const warned = new Set<string>();
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface Hum {
  gain: GainNode;
  oscillators: OscillatorNode[];
  filter: BiquadFilterNode;
}

interface Crackle {
  bed: AudioBufferSourceNode;
  gain: GainNode;
  highpass: BiquadFilterNode;
  lowpass: BiquadFilterNode;
  oscTimer: number;
}

/**
 * The turntable's own WebAudio: soft motor hum, a needle thump, looping vinyl
 * crackle + quiet noise bursts, and the shared clipPlayer for the first clip.
 *
 * Everything is built lazily on the already-unlocked context (`sfx.graph`), and
 * every gain is scheduled with AudioParam ramps. If the clip file is missing we
 * log one clear warning and leave the crackle/hum running so the visuals never
 * stall. This class never fetches the placeholder itself; the clipPlayer does.
 */
export class TurntableAudio {
  private readonly cfg: TurntableAudioCfg;
  private readonly player: ClipPlayer = clipPlayer;

  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  private hum: Hum | null = null;
  private crackle: Crackle | null = null;

  private thumped = false;
  private crackleStarted = false;
  private clipCue = false;
  private disposed = false;

  constructor(cfg: TurntableAudioCfg) {
    this.cfg = cfg;
  }

  /** Warm the clip decode during the countdown/black hold so it can start on the drop. */
  prepare(): void {
    if (this.disposed) return;
    if (!this.ensureGraph()) return;
    void this.player.preload(this.cfg.clip.src);
  }

  /**
   * Soft motor hum fading in as the platter spins up. Call with fadeMs = 0 for
   * the reduced-motion "already playing" state.
   */
  startMotor(fadeMs: number = this.cfg.motor.fadeInMs): void {
    if (this.disposed || this.hum) return;
    if (!this.ensureGraph()) return;
    const ctx = this.ctx!;
    const out = this.out!;
    const m = this.cfg.motor;
    const t = ctx.currentTime;
    const fadeSec = Math.max(0, fadeMs) / 1000;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.00001, t);
    if (fadeSec > 0) {
      gain.gain.linearRampToValueAtTime(m.gain, t + fadeSec);
    } else {
      gain.gain.setValueAtTime(m.gain, t);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = m.lowpassHz;
    filter.Q.value = 0.6;
    filter.connect(gain);
    gain.connect(out);

    const oscillators: OscillatorNode[] = [];
    m.partials.forEach((partial) => {
      const osc = ctx.createOscillator();
      osc.type = partial.type;
      osc.frequency.value = partial.hz;
      const g = ctx.createGain();
      g.gain.value = partial.gain;
      osc.connect(g);
      g.connect(filter);
      osc.start(t);
      oscillators.push(osc);
    });

    this.hum = { gain, oscillators, filter };
  }

  /** Soft low thump with a tiny dust tick as the stylus touches the groove. */
  needleThump(): void {
    if (this.disposed || this.thumped) return;
    if (!this.ensureGraph()) return;
    this.thumped = true;
    const ctx = this.ctx!;
    const out = this.out!;
    const n = this.cfg.needle;
    const t = ctx.currentTime;
    const dur = n.thumpDurationMs / 1000;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(n.thumpHzStart, t);
    osc.frequency.exponentialRampToValueAtTime(n.thumpHzEnd, t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.00001, t);
    gain.gain.exponentialRampToValueAtTime(n.thumpGain, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.00001, t + dur);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.04);

    // A brush of dust under the needle (very quiet, high-passed noise).
    const noise = this.makeNoiseBuffer(ctx, 0.5);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = n.tickHighpassHz;
    const ng = ctx.createGain();
    const tickDur = n.tickDurationMs / 1000;
    ng.gain.setValueAtTime(0.00001, t);
    ng.gain.exponentialRampToValueAtTime(n.tickGain, t + 0.003);
    ng.gain.exponentialRampToValueAtTime(0.00001, t + tickDur);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(out);
    src.start(t, 0.05, tickDur + 0.02);
  }

  /**
   * Start the quiet looping vinyl crackle. The bed is an AudioBuffer loop with
   * sparse, decaying noise bursts; a timer sprinkles tiny extra bursts on top so
   * the surface never sounds periodic.
   */
  startCrackle(fadeMs: number = this.cfg.crackle.bedFadeInMs): void {
    if (this.disposed || this.crackleStarted) return;
    if (!this.ensureGraph()) return;
    this.crackleStarted = true;

    const ctx = this.ctx!;
    const out = this.out!;
    const c = this.cfg.crackle;
    const t = ctx.currentTime;

    const bed = ctx.createBufferSource();
    bed.buffer = this.makeCrackleBed(ctx);
    bed.loop = true;

    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = c.highpassHz;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = c.lowpassHz;
    const gain = ctx.createGain();
    const fadeSec = Math.max(0, fadeMs) / 1000;
    gain.gain.setValueAtTime(0.00001, t);
    if (fadeSec > 0) {
      gain.gain.linearRampToValueAtTime(c.bedGain, t + fadeSec);
    } else {
      gain.gain.setValueAtTime(c.bedGain, t);
    }

    bed.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(out);
    bed.start(t);

    const oscTimer = window.setInterval(() => this.burst(), Math.max(60, c.burstIntervalMs));
    this.crackle = { bed, gain, highpass, lowpass, oscTimer };
  }

  /**
   * Cue the first clip through the shared clipPlayer. If the file is missing we
   * print one clear warning and leave the crackle/hum running. Never throws.
   */
  startClip(): void {
    if (this.disposed || this.clipCue) return;
    if (!this.ensureGraph()) return;
    this.clipCue = true;

    const clip = this.cfg.clip;
    const destination = this.out ?? undefined;
    const warn = () => {
      if (this.disposed || warned.has(clip.src)) return;
      warned.add(clip.src);
      console.warn(
        `[turntable] Could not load the audio clip "${clip.src}" (add it under public${clip.src}). ` +
          "Continuing with vinyl crackle only — the turntable visuals keep running.",
      );
    };

    void this.player
      .play({
        src: clip.src,
        startSec: clip.startSec,
        endSec: clip.endSec,
        fadeInMs: clip.fadeInMs,
        fadeOutMs: clip.fadeOutMs,
        volume: clip.volume,
        destination,
      })
      .then((started) => {
        if (!started) warn();
      })
      .catch(warn);
  }

  /** Reduced-motion path: everything is already playing. */
  startAllImmediate(): void {
    this.startMotor(0);
    this.startCrackle(0);
    this.startClip();
  }

  /** Stop the clip and all turntable sound (or fade them out cleanly over `fadeMs`). */
  dispose(fadeMs = 0): void {
    if (this.disposed) return;
    this.disposed = true;

    const fadeSec = Math.max(0, fadeMs) / 1000;
    const rampSec = fadeSec > 0 ? fadeSec : 0.08;
    const cleanupMs = Math.max(200, Math.round(rampSec * 1000) + 160);

    if (fadeMs > 0) this.player.fadeOut(fadeMs);
    else this.player.stop();

    const ctx = this.ctx;
    const now = ctx?.currentTime ?? 0;

    if (this.crackle) {
      window.clearInterval(this.crackle.oscTimer);
      const { bed, gain, highpass, lowpass, oscTimer } = this.crackle;
      this.crackle = null;
      void oscTimer;
      if (gain) {
        try {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(Math.max(0.00001, gain.gain.value), now);
          gain.gain.linearRampToValueAtTime(0.00001, now + rampSec);
        } catch {
          /* ignore */
        }
      }
      try {
        bed.stop(now + rampSec + 0.04);
      } catch {
        /* ignore */
      }
      window.setTimeout(() => {
        try {
          bed.disconnect();
          highpass.disconnect();
          lowpass.disconnect();
        } catch {
          /* ignore */
        }
      }, cleanupMs);
    }

    if (this.hum) {
      const { gain, oscillators, filter } = this.hum;
      this.hum = null;
      if (gain) {
        try {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(Math.max(0.00001, gain.gain.value), now);
          gain.gain.linearRampToValueAtTime(0.00001, now + rampSec);
        } catch {
          /* ignore */
        }
      }
      oscillators.forEach((osc) => {
        try {
          osc.stop(now + rampSec + 0.06);
        } catch {
          /* ignore */
        }
      });
      window.setTimeout(() => {
        try {
          oscillators.forEach((osc) => osc.disconnect());
          filter.disconnect();
        } catch {
          /* ignore */
        }
      }, cleanupMs);
    }

    const oldOut = this.out;
    this.out = null;
    this.ctx = null;
    if (oldOut) {
      window.setTimeout(() => {
        try {
          oldOut.disconnect();
        } catch {
          /* ignore */
        }
      }, cleanupMs + 40);
    }
  }

  // ------------------------------------------------------------------ internals

  private ensureGraph(): boolean {
    if (this.disposed) return false;
    if (this.ctx && this.out) return true;
    const g = sfx.graph;
    if (!g) return false;
    this.ctx = g.ctx;
    const out = g.ctx.createGain();
    out.gain.value = this.cfg.busGain;
    out.connect(g.out);
    this.out = out;
    return true;
  }

  private makeNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** A quiet loop of hiss + sparse, decaying crackles — one playable buffer. */
  private makeCrackleBed(ctx: AudioContext): AudioBuffer {
    const c = this.cfg.crackle;
    const sr = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sr * c.bedDurationSec));
    const buffer = ctx.createBuffer(1, length, sr);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * c.hiss;
    }

    const pops = Math.max(0, Math.round(c.bedDurationSec * c.popsPerSecond));
    for (let k = 0; k < pops; k += 1) {
      const at = Math.floor(Math.random() * Math.max(1, length - 1));
      const polarity = Math.random() < 0.5 ? -1 : 1;
      const amp = polarity * (0.18 + 0.82 * Math.pow(Math.random(), 2.2));
      const decay = Math.max(3, Math.floor(sr * (0.0006 + Math.random() * 0.0022)));
      const span = Math.min(length - at, decay * 4);
      for (let j = 0; j < span; j += 1) {
        const env = Math.exp(-j / (decay * 0.55));
        data[at + j] += amp * env * (0.35 + Math.random() * 0.65);
      }
    }
    return buffer;
  }

  private burst(): void {
    if (!this.ctx || !this.out || !this.crackle || this.disposed) return;
    const c = this.cfg.crackle;
    if (Math.random() > clamp(c.burstChance, 0, 1)) return;

    const ctx = this.ctx;
    const t = ctx.currentTime + Math.random() * 0.035;
    const dur = (c.burstDurationMs / 1000) * (0.55 + Math.random() * 0.9);
    const src = ctx.createBufferSource();
    if (!this.noise || this.noise.sampleRate !== ctx.sampleRate) this.noise = this.makeNoiseBuffer(ctx, 1);
    src.buffer = this.noise;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = c.burstHighpassHz;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = c.burstLowpassHz;

    const gain = ctx.createGain();
    const amp = Math.max(0.0001, c.burstGain * (0.25 + Math.random() * 0.75));
    gain.gain.setValueAtTime(0.00001, t);
    gain.gain.exponentialRampToValueAtTime(amp, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.00001, t + dur);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(this.out);
    src.start(t, Math.random() * Math.max(0.05, (src.buffer.duration ?? 1) - dur - 0.02), dur + 0.02);
  }
}
