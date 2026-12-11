// Procedural Web Audio API sound design for Morello House — Chocolate & Kirsch

class SoundDesignEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private listeners = new Set<(muted: boolean) => void>();

  constructor() {
    const unlock = () => {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.ctx && this.ctx.state === 'running') {
        this.unlocked = true;
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('wheel', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  public subscribe(fn: (muted: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.ensureContext();
    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.025);
    }
    if (!this.muted) {
      this.playToggle(true);
    }
    this.listeners.forEach((fn) => fn(this.muted));
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.muted) {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.72;
      master.connect(ctx.destination);

      // Shared 2-second white noise buffer for organic foley synthesis
      const length = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.ctx = ctx;
      this.masterGain = master;
      this.noiseBuffer = buf;
      if (ctx.state === 'running') {
        this.unlocked = true;
      }
      return ctx;
    } catch {
      return null;
    }
  }

  private canPlay(): boolean {
    if (this.muted) return false;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
      return this.unlocked;
    }
    this.unlocked = true;
    return true;
  }

  private scheduleNoiseBurst(opts: {
    delay?: number;
    duration: number;
    freq: number;
    q?: number;
    filterType?: BiquadFilterType;
    peakGain: number;
    attack?: number;
    freqEnd?: number;
  }): void {
    const ctx = this.ctx!;
    const master = this.masterGain!;
    const now = ctx.currentTime + (opts.delay || 0);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer!;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq, now);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.freqEnd),
        now + opts.duration
      );
    }
    filter.Q.setValueAtTime(opts.q ?? 2.2, now);

    const gain = ctx.createGain();
    const atk = opts.attack ?? 0.004;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(opts.peakGain, now + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);

    const offset = Math.random() * 0.8;
    src.start(now, offset, opts.duration + 0.05);
  }

  private scheduleTone(opts: {
    delay?: number;
    duration: number;
    freq: number;
    freqEnd?: number;
    type?: OscillatorType;
    peakGain: number;
    attack?: number;
  }): void {
    const ctx = this.ctx!;
    const master = this.masterGain!;
    const now = ctx.currentTime + (opts.delay || 0);

    const osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, now);
    if (opts.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, opts.freqEnd), now + opts.duration);
    }

    const gain = ctx.createGain();
    const atk = opts.attack ?? 0.008;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(opts.peakGain, now + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    osc.connect(gain);
    gain.connect(master);

    osc.start(now);
    osc.stop(now + opts.duration + 0.04);
  }

  /** Section 1 intro: crisp chocolate shell opening */
  public playShellOpen(): void {
    if (!this.canPlay()) return;
    // Dry tempered snap + hollow cocoa resonance
    this.scheduleNoiseBurst({
      duration: 0.045,
      freq: 2450,
      freqEnd: 1100,
      q: 1.8,
      peakGain: 0.14,
      attack: 0.002,
    });
    this.scheduleTone({
      duration: 0.11,
      freq: 310,
      freqEnd: 140,
      type: 'triangle',
      peakGain: 0.09,
      attack: 0.003,
    });
    this.scheduleNoiseBurst({
      delay: 0.06,
      duration: 0.28,
      freq: 620,
      freqEnd: 340,
      q: 1.4,
      peakGain: 0.05,
      attack: 0.04,
    });
  }

  /** Section 2: glossy dark kirsch syrup & morello cherries pouring in */
  public playKirschPour(): void {
    if (!this.canPlay()) return;
    // Velvet syrup stream swell
    this.scheduleNoiseBurst({
      delay: 0.04,
      duration: 1.35,
      freq: 480,
      freqEnd: 820,
      q: 1.9,
      filterType: 'bandpass',
      peakGain: 0.08,
      attack: 0.22,
    });
    // Subtle glossy cherry plops / liquid droplets
    const drops = [0.18, 0.39, 0.62, 0.86, 1.12];
    drops.forEach((d, idx) => {
      const base = 360 + idx * 55 + Math.random() * 40;
      this.scheduleTone({
        delay: d,
        duration: 0.09,
        freq: base * 0.72,
        freqEnd: base * 1.42,
        type: 'sine',
        peakGain: 0.055,
        attack: 0.012,
      });
    });
  }

  /** Section 3: delicate dark-chocolate curls raining down */
  public playCurlsRain(): void {
    if (!this.canPlay()) return;
    const count = 11;
    for (let i = 0; i < count; i++) {
      const delay = i * 0.065 + Math.random() * 0.03;
      this.scheduleNoiseBurst({
        delay,
        duration: 0.022 + Math.random() * 0.014,
        freq: 3000 + Math.random() * 2400,
        q: 3.2,
        filterType: 'highpass',
        peakGain: 0.042 + Math.random() * 0.024,
        attack: 0.002,
      });
    }
  }

  /** Section 3 -> 4: dark velvet atmosphere glide */
  public playDarkDrop(): void {
    if (!this.canPlay()) return;
    this.scheduleTone({
      duration: 0.58,
      freq: 118,
      freqEnd: 62,
      type: 'sine',
      peakGain: 0.11,
      attack: 0.09,
    });
    this.scheduleNoiseBurst({
      duration: 0.48,
      freq: 340,
      freqEnd: 180,
      q: 0.9,
      filterType: 'lowpass',
      peakGain: 0.05,
      attack: 0.08,
    });
  }

  /** Section 4: chocolate lid drops and seals the shell */
  public playLidSeal(): void {
    if (!this.canPlay()) return;
    // Soft hollow thud + crisp rim contact
    this.scheduleTone({
      duration: 0.14,
      freq: 195,
      freqEnd: 88,
      type: 'triangle',
      peakGain: 0.14,
      attack: 0.004,
    });
    this.scheduleNoiseBurst({
      duration: 0.035,
      freq: 1900,
      freqEnd: 950,
      q: 2.0,
      peakGain: 0.1,
      attack: 0.002,
    });
  }

  /** Section 5: slate plate rises and bar settles onto stone */
  public playSlateLand(): void {
    if (!this.canPlay()) return;
    // Subtle mineral stone slide + muted slate tap
    this.scheduleNoiseBurst({
      duration: 0.45,
      freq: 520,
      freqEnd: 290,
      q: 1.5,
      peakGain: 0.045,
      attack: 0.12,
    });
    this.scheduleTone({
      delay: 0.34,
      duration: 0.12,
      freq: 210,
      freqEnd: 115,
      type: 'sine',
      peakGain: 0.11,
      attack: 0.004,
    });
    this.scheduleNoiseBurst({
      delay: 0.34,
      duration: 0.04,
      freq: 1400,
      q: 2.4,
      peakGain: 0.07,
      attack: 0.002,
    });
  }

  /** Section 5 climax: crisp milk-chocolate bar snapping in two + crumbs */
  public playBarCrack(): void {
    if (!this.canPlay()) return;
    // Primary sharp chocolate snap
    this.scheduleNoiseBurst({
      duration: 0.038,
      freq: 2900,
      freqEnd: 1200,
      q: 1.4,
      peakGain: 0.22,
      attack: 0.001,
    });
    // Secondary wood-crisp body
    this.scheduleTone({
      duration: 0.095,
      freq: 360,
      freqEnd: 110,
      type: 'triangle',
      peakGain: 0.16,
      attack: 0.002,
    });
    // Scattered crumbs landing on the dark slate plate
    for (let i = 0; i < 6; i++) {
      this.scheduleNoiseBurst({
        delay: 0.065 + i * 0.038 + Math.random() * 0.02,
        duration: 0.018,
        freq: 3400 + Math.random() * 2200,
        q: 3.4,
        filterType: 'highpass',
        peakGain: 0.045 * (1 - i * 0.11),
        attack: 0.001,
      });
    }
  }

  /** Reverse transition brush */
  public playStepReverse(): void {
    if (!this.canPlay()) return;
    this.scheduleNoiseBurst({
      duration: 0.32,
      freq: 260,
      freqEnd: 540,
      q: 1.1,
      filterType: 'bandpass',
      peakGain: 0.045,
      attack: 0.09,
    });
  }

  /** Crisp subtle UI tap (tabs, variants, stepper, chevron) */
  public playUiTap(): void {
    if (!this.canPlay()) return;
    this.scheduleTone({
      duration: 0.04,
      freq: 520,
      freqEnd: 340,
      type: 'sine',
      peakGain: 0.045,
      attack: 0.002,
    });
  }

  /** Tactile toggle switch click */
  public playToggle(on: boolean): void {
    if (!this.canPlay()) return;
    this.scheduleTone({
      duration: 0.065,
      freq: on ? 440 : 560,
      freqEnd: on ? 660 : 390,
      type: 'sine',
      peakGain: 0.055,
      attack: 0.004,
    });
  }

  /** Soft paper-slide swoosh for opening/closing modal & bag drawer */
  public playDrawer(open: boolean): void {
    if (!this.canPlay()) return;
    this.scheduleNoiseBurst({
      duration: 0.18,
      freq: open ? 460 : 720,
      freqEnd: open ? 860 : 380,
      q: 1.2,
      filterType: 'bandpass',
      peakGain: 0.04,
      attack: 0.03,
    });
  }

  /** Warm harmonic chime when adding to bag */
  public playAddToBag(): void {
    if (!this.canPlay()) return;
    this.scheduleTone({
      duration: 0.24,
      freq: 587.33, // D5
      type: 'sine',
      peakGain: 0.075,
      attack: 0.008,
    });
    this.scheduleTone({
      delay: 0.085,
      duration: 0.34,
      freq: 880, // A5
      type: 'sine',
      peakGain: 0.07,
      attack: 0.008,
    });
  }

  /** Warm artisan triad when placing an order */
  public playOrderConfirm(): void {
    if (!this.canPlay()) return;
    const notes = [587.33, 739.99, 880, 1174.66]; // D5, F#5, A5, D6
    notes.forEach((freq, i) => {
      this.scheduleTone({
        delay: i * 0.075,
        duration: 0.42,
        freq,
        type: 'sine',
        peakGain: 0.065,
        attack: 0.01,
      });
    });
  }
}

export const soundEngine = new SoundDesignEngine();
