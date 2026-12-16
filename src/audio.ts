// Every sound is synthesized on the fly, so there are no audio files to ship.

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
  delay?: number;
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  constructor(public muted = false) {}

  /** Browsers only allow audio after a user gesture, so call this from one. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(this.ctx.destination);

      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  launch(): void {
    this.tone(392, 0.12, { type: 'triangle', gain: 0.12 });
    this.tone(587.33, 0.2, { type: 'triangle', gain: 0.12, delay: 0.09 });
  }

  shift(dir: number): void {
    this.tone(dir > 0 ? 330 : 247, 0.06, { type: 'triangle', gain: 0.07 });
  }

  collect(combo: number): void {
    // each link in the chain climbs a whole step
    const f = 523.25 * Math.pow(2, (Math.min(combo, 8) - 1) / 6);
    this.tone(f, 0.12, { gain: 0.16 });
    this.tone(f * 1.5, 0.16, { gain: 0.08, delay: 0.05 });
  }

  nearMiss(): void {
    this.tone(1100, 0.09, { type: 'triangle', gain: 0.06, slideTo: 1700 });
  }

  flareWarning(): void {
    for (const delay of [0, 0.3, 0.6, 0.9]) {
      this.tone(98, 0.2, { type: 'sawtooth', gain: 0.05, delay });
    }
  }

  flareBurn(): void {
    this.hiss(1.1, 0.22, 1200);
    this.tone(80, 1, { gain: 0.25, slideTo: 38 });
  }

  crumble(): void {
    this.hiss(0.18, 0.08, 2800);
  }

  death(): void {
    this.hiss(0.7, 0.3, 900);
    this.tone(220, 0.8, { type: 'sawtooth', gain: 0.1, slideTo: 32 });
  }

  private tone(freq: number, duration: number, opts: ToneOpts = {}): void {
    const { ctx, out } = this;
    if (!ctx || !out || this.muted) return;

    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + duration);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(opts.gain ?? 0.15, t0 + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(env).connect(out);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  private hiss(duration: number, gain: number, cutoff: number): void {
    const { ctx, out, noise } = this;
    if (!ctx || !out || !noise || this.muted) return;

    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t0);
    filter.frequency.exponentialRampToValueAtTime(80, t0 + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter).connect(env).connect(out);
    src.start(t0);
    src.stop(t0 + duration + 0.05);
  }
}
