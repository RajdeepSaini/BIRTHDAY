import { CONFIG, type SoundName } from "../config";

/**
 * WebAudio sound effects. Everything is synthesised by default. To swap in real
 * files, set a URL in CONFIG.sound.files and the sample is used instead.
 * Nothing is created until `unlock()` runs from a user tap.
 */
class SFX {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private buffers = new Map<SoundName, AudioBuffer>();
  private hum: { osc: OscillatorNode; saw: OscillatorNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
  private humSample: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private lastTick = 0;

  /** Read-only access to the unlocked audio graph, for the Wish audio bed. */
  get graph(): { ctx: AudioContext; out: GainNode } | null {
    return this.ctx && this.out ? { ctx: this.ctx, out: this.out } : null;
  }

  unlock() {
    if (!CONFIG.sound.enabled) return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.out = this.ctx.createGain();
      this.out.gain.value = CONFIG.sound.volume;
      this.out.connect(this.ctx.destination);
      this.noiseBuf = this.makeNoise();
      void this.preload();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private makeNoise(): AudioBuffer {
    const c = this.ctx!;
    const buf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private async preload() {
    const entries = Object.entries(CONFIG.sound.files) as [SoundName, string][];
    for (const [name, url] of entries) {
      if (!url || !this.ctx) continue;
      try {
        const res = await fetch(url);
        this.buffers.set(name, await this.ctx.decodeAudioData(await res.arrayBuffer()));
      } catch {
        console.warn(`[sfx] could not load ${url}; using the synth fallback`);
      }
    }
  }

  private playFile(name: SoundName, volume = 1): boolean {
    const buf = this.buffers.get(name);
    if (!buf || !this.ctx || !this.out) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.out);
    src.start();
    return true;
  }

  private tone(type: OscillatorType, at: number, dur: number, f0: number, f1: number, peak: number) {
    const c = this.ctx;
    if (!c || !this.out) return;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.out);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private noise(at: number, dur: number, type: BiquadFilterType, f0: number, peak: number, f1?: number) {
    const c = this.ctx;
    if (!c || !this.out || !this.noiseBuf) return;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(f0, at);
    if (f1) filter.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter).connect(g).connect(this.out);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.05);
  }

  /** Soft thud on each bounce. `strength` is 0–1 (impact speed). */
  thud(strength = 0.6) {
    if (this.playFile("thud", 0.35 + 0.65 * strength)) return;
    const t = this.ctx?.currentTime ?? 0;
    this.tone("sine", t, 0.32, 95 + 40 * strength, 42, 0.5 * strength + 0.12);
    this.noise(t, 0.05, "lowpass", 500, 0.1 * strength);
  }

  /** The pop when the ball detonates. */
  pop() {
    if (this.playFile("pop")) return;
    const t = this.ctx?.currentTime ?? 0;
    this.tone("sine", t, 0.25, 520, 70, 0.8);
    this.noise(t, 0.06, "highpass", 1800, 0.28);
  }

  /** One sharp glitch hit at the handoff. Nothing else plays at that moment. */
  glitch() {
    if (this.playFile("glitch")) return;
    const t = this.ctx?.currentTime ?? 0;
    this.tone("square", t, 0.11, 1500, 260, 0.12);
    this.noise(t, 0.13, "bandpass", 2600, 0.3, 900);
  }

  /** Light airy whoosh when the confetti fires. */
  confettiWhoosh() {
    if (this.playFile("confetti", 0.8)) return;
    const t = this.ctx?.currentTime ?? 0;
    this.noise(t, 0.8, "bandpass", 500, 0.07, 2600);
  }

  /** Warm, shimmering bell/celesta Major-9 chord for the HAPPY BIRTHDAY bloom. */
  birthdayChord() {
    if (!this.ctx || !this.out) return;
    const t = this.ctx.currentTime;
    // Soft sparkling arpeggio across Fmaj9 (F4, C5, E5, G5, A5) with gentle harmonic shimmer
    const notes = [349.23, 523.25, 659.25, 783.99, 880.0];
    notes.forEach((hz, i) => {
      const start = t + i * 0.045;
      this.tone("sine", start, 1.45 - i * 0.08, hz, hz * 1.002, 0.052 - i * 0.005);
      this.tone("triangle", start, 0.75, hz * 2, hz * 2, 0.014);
    });
  }

  /** Tiny tick for stray confetti. Throttled. */
  tick() {
    if (!this.ctx) return;
    const now = performance.now();
    if (now - this.lastTick < 60) return;
    this.lastTick = now;
    this.tone("sine", this.ctx.currentTime, 0.05, 2600, 2000, 0.03);
  }

  /** Rising hum during the swells. Call humLevel() with 0–1 as it builds. */
  humStart() {
    this.humStop(0.05);
    if (!this.ctx || !this.out) return;
    const c = this.ctx;
    const t = c.currentTime;

    if (this.buffers.has("hum")) {
      const src = c.createBufferSource();
      src.buffer = this.buffers.get("hum")!;
      src.loop = true;
      const gain = c.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(this.out);
      src.start(t);
      this.humSample = { src, gain };
      return;
    }

    const osc = c.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 55;
    const saw = c.createOscillator();
    saw.type = "sawtooth";
    saw.frequency.value = 55.6;
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 160;
    filter.Q.value = 4;
    const gain = c.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    saw.connect(filter);
    filter.connect(gain).connect(this.out);
    osc.start(t);
    saw.start(t);
    this.hum = { osc, saw, filter, gain };
  }

  humLevel(v: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.humSample) this.humSample.gain.gain.setTargetAtTime(v * 0.6, t, 0.08);
    if (this.hum) {
      this.hum.gain.gain.setTargetAtTime(v * 0.085, t, 0.08);
      this.hum.osc.frequency.setTargetAtTime(55 + 45 * v, t, 0.1);
      this.hum.saw.frequency.setTargetAtTime(55.6 + 45 * v, t, 0.1);
      this.hum.filter.frequency.setTargetAtTime(160 + 700 * v, t, 0.1);
    }
  }

  humStop(fade = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.hum) {
      const h = this.hum;
      this.hum = null;
      h.gain.gain.setTargetAtTime(0, t, fade / 3);
      h.osc.stop(t + fade + 0.2);
      h.saw.stop(t + fade + 0.2);
    }
    if (this.humSample) {
      const h = this.humSample;
      this.humSample = null;
      h.gain.gain.setTargetAtTime(0, t, fade / 3);
      h.src.stop(t + fade + 0.2);
    }
  }
}

export const sfx = new SFX();
