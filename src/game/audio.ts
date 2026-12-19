type NoiseOpts = {
  dur: number;
  gain: number;
  type?: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
  delay?: number;
};

type ToneOpts = {
  type?: OscillatorType;
  from: number;
  to: number;
  dur: number;
  gain: number;
  delay?: number;
};

/** Calm background music: slow pad chords and a sparse bell melody, generated live. */
const MUSIC_CHORD_SEC = 8;
/** Four chords, each four notes, in Hz. A gentle C major loop. */
const MUSIC_CHORDS: number[][] = [
  [130.81, 196.0, 246.94, 329.63],
  [110.0, 164.81, 220.0, 261.63],
  [87.31, 174.61, 220.0, 261.63],
  [98.0, 196.0, 246.94, 293.66],
];
/** Bell notes for each chord, played one after another with long gaps. */
const MUSIC_MELODY: number[][] = [
  [659.25, 783.99, 987.77, 783.99],
  [880.0, 659.25, 783.99, 659.25],
  [698.46, 880.0, 1046.5, 880.0],
  [783.99, 987.77, 1174.66, 987.77],
];

/** Tiny procedural sound engine. No audio files needed. */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicNextAt = 0;
  enabled = true;
  musicEnabled = true;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? 0.6 : 0, this.ctx.currentTime, 0.02);
    }
    this.syncMusic();
  }

  setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    this.syncMusic();
  }

  /** Call from a user gesture. Safe to call many times. */
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const Ctor: typeof AudioContext | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.6;
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 1.2);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = 0;
        this.musicBus.connect(this.master);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      this.syncMusic();
    } catch {
      /* audio is optional */
    }
  }

  /** Starts or stops the music loop to match the sound and music switches. */
  private syncMusic() {
    const on = this.enabled && this.musicEnabled;
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(on ? 0.5 : 0, now, on ? 0.6 : 0.25);
    if (on && this.musicTimer === null) {
      this.musicNextAt = now + 0.15;
      this.musicTimer = window.setInterval(() => this.scheduleMusic(), 250);
      this.scheduleMusic();
    } else if (!on && this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  /** Queues the next chord and bell notes a little ahead of time so the loop never gaps. */
  private scheduleMusic() {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    if (this.musicNextAt < now - 0.5) this.musicNextAt = now + 0.05;
    while (this.musicNextAt < now + 0.6) {
      const chord = MUSIC_CHORDS[this.musicStep % MUSIC_CHORDS.length];
      const melody = MUSIC_MELODY[this.musicStep % MUSIC_MELODY.length];
      const t0 = this.musicNextAt;
      // Soft pad: two slightly detuned sine waves per note, slow fade in and out.
      chord.forEach((freq, i) => {
        for (const detune of [-4, 4]) {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;
          osc.detune.value = detune;
          const gain = ctx.createGain();
          const peak = 0.075 / (1 + i * 0.25);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(peak, t0 + 2.4);
          gain.gain.setValueAtTime(peak, t0 + MUSIC_CHORD_SEC - 2.6);
          gain.gain.linearRampToValueAtTime(0.0001, t0 + MUSIC_CHORD_SEC + 0.3);
          osc.connect(gain).connect(bus);
          osc.start(t0);
          osc.stop(t0 + MUSIC_CHORD_SEC + 0.4);
        }
      });
      // Sparse bell notes on top, one every two seconds.
      melody.forEach((freq, i) => {
        const t = t0 + i * 2;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
        osc.connect(gain).connect(bus);
        osc.start(t);
        osc.stop(t + 2.7);
      });
      this.musicNextAt += MUSIC_CHORD_SEC;
      this.musicStep += 1;
    }
  }

  private ready(): boolean {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuffer) return false;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return true;
  }

  private noise(o: NoiseOpts) {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type ?? 'lowpass';
    filter.frequency.setValueAtTime(o.freq, t0);
    if (o.freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t0 + o.dur);
    filter.Q.value = o.q ?? 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(filter).connect(gain).connect(this.master!);
    src.start(t0, Math.random() * 0.8);
    src.stop(t0 + o.dur + 0.03);
  }

  private tone(o: ToneOpts) {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(20, o.from), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(gain).connect(this.master!);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.03);
  }

  ui() {
    this.tone({ type: 'triangle', from: 620, to: 880, dur: 0.06, gain: 0.07 });
  }

  tool() {
    this.tone({ type: 'triangle', from: 440, to: 660, dur: 0.05, gain: 0.055 });
  }

  pop() {
    this.tone({ type: 'sine', from: 520, to: 190, dur: 0.11, gain: 0.22 });
    this.noise({ dur: 0.06, gain: 0.08, type: 'bandpass', freq: 1400, q: 1.4 });
  }

  poof() {
    this.noise({ dur: 0.16, gain: 0.16, type: 'bandpass', freq: 650, freqEnd: 260, q: 0.8 });
  }

  revolver() {
    this.noise({ dur: 0.24, gain: 0.7, freq: 2400, freqEnd: 420 });
    this.noise({ dur: 0.035, gain: 0.35, type: 'highpass', freq: 2800 });
    this.tone({ type: 'sine', from: 165, to: 46, dur: 0.2, gain: 0.55 });
  }

  smg() {
    this.noise({ dur: 0.075, gain: 0.36, type: 'bandpass', freq: 1900, freqEnd: 750, q: 0.7 });
    this.noise({ dur: 0.02, gain: 0.18, type: 'highpass', freq: 3200 });
    this.tone({ type: 'triangle', from: 230, to: 75, dur: 0.06, gain: 0.24 });
  }

  shotgun() {
    this.noise({ dur: 0.42, gain: 0.95, freq: 1900, freqEnd: 160 });
    this.noise({ dur: 0.05, gain: 0.45, type: 'highpass', freq: 2400 });
    this.tone({ type: 'sine', from: 105, to: 30, dur: 0.34, gain: 0.75 });
  }

  sniper() {
    this.noise({ dur: 0.5, gain: 0.85, freq: 3400, freqEnd: 240 });
    this.noise({ dur: 0.045, gain: 0.5, type: 'highpass', freq: 3600 });
    this.tone({ type: 'sawtooth', from: 125, to: 30, dur: 0.38, gain: 0.42 });
    this.tone({ type: 'sine', from: 80, to: 26, dur: 0.45, gain: 0.65 });
  }

  minigun() {
    this.noise({ dur: 0.05, gain: 0.34, type: 'bandpass', freq: 2500, freqEnd: 900, q: 0.6 });
    this.noise({ dur: 0.016, gain: 0.16, type: 'highpass', freq: 3600 });
    this.tone({ type: 'square', from: 260, to: 95, dur: 0.045, gain: 0.16 });
  }

  /** Short rifle shot for the special forces squad. */
  rifle() {
    this.noise({ dur: 0.06, gain: 0.22, type: 'bandpass', freq: 2300, freqEnd: 900, q: 0.7 });
    this.noise({ dur: 0.016, gain: 0.1, type: 'highpass', freq: 3400 });
    this.tone({ type: 'triangle', from: 245, to: 80, dur: 0.05, gain: 0.16 });
  }

  /** Two-tone Bay 07 raid alarm. */
  raidAlarm() {
    for (let i = 0; i < 3; i++) {
      this.tone({ type: 'sawtooth', from: 620, to: 610, dur: 0.26, gain: 0.11, delay: 0.05 + i * 0.62 });
      this.tone({ type: 'square', from: 465, to: 455, dur: 0.26, gain: 0.07, delay: 0.36 + i * 0.62 });
    }
  }

  rocketLaunch() {
    this.noise({ dur: 0.5, gain: 0.55, type: 'bandpass', freq: 420, freqEnd: 1900, q: 0.7 });
    this.tone({ type: 'sawtooth', from: 180, to: 70, dur: 0.34, gain: 0.22 });
    this.noise({ dur: 0.08, gain: 0.35, type: 'highpass', freq: 2400 });
  }

  railCharge(level: number) {
    this.tone({ type: 'sine', from: 280 + level * 520, to: 420 + level * 760, dur: 0.09, gain: 0.04 + level * 0.04 });
  }

  railgunFire() {
    this.noise({ dur: 0.6, gain: 0.8, type: 'highpass', freq: 4200, freqEnd: 280 });
    this.noise({ dur: 0.5, gain: 0.65, freq: 1600, freqEnd: 90 });
    this.tone({ type: 'sawtooth', from: 1150, to: 62, dur: 0.42, gain: 0.34 });
    this.tone({ type: 'sine', from: 74, to: 26, dur: 0.62, gain: 0.72 });
    this.tone({ type: 'triangle', from: 2400, to: 620, dur: 0.22, gain: 0.1, delay: 0.015 });
  }

  tesla() {
    this.noise({ dur: 0.14, gain: 0.34, type: 'highpass', freq: 3000, freqEnd: 5200 });
    this.noise({ dur: 0.09, gain: 0.24, type: 'bandpass', freq: 1600, freqEnd: 3200, q: 2.2 });
    this.tone({ type: 'square', from: 1450 + Math.random() * 500, to: 280, dur: 0.1, gain: 0.09 });
    this.tone({ type: 'sawtooth', from: 620, to: 140, dur: 0.13, gain: 0.08, delay: 0.02 });
  }

  plasma() {
    this.tone({ type: 'sawtooth', from: 1400, to: 240, dur: 0.13, gain: 0.16 });
    this.tone({ type: 'sine', from: 720, to: 180, dur: 0.16, gain: 0.14, delay: 0.01 });
    this.noise({ dur: 0.09, gain: 0.16, type: 'bandpass', freq: 1900, freqEnd: 600, q: 1.5 });
  }

  launcher() {
    this.tone({ type: 'sine', from: 190, to: 60, dur: 0.16, gain: 0.5 });
    this.noise({ dur: 0.1, gain: 0.3, freq: 780, freqEnd: 200 });
    this.tone({ type: 'triangle', from: 420, to: 140, dur: 0.08, gain: 0.12 });
  }

  saw() {
    this.tone({ type: 'sawtooth', from: 320, to: 240, dur: 0.26, gain: 0.14 });
    this.noise({ dur: 0.24, gain: 0.22, type: 'bandpass', freq: 1300, freqEnd: 700, q: 2.6 });
  }

  ripper() {
    this.tone({ type: 'sawtooth', from: 150 + Math.random() * 40, to: 190, dur: 0.1, gain: 0.14 });
    this.noise({ dur: 0.1, gain: 0.16, type: 'bandpass', freq: 900 + Math.random() * 300, q: 3 });
  }

  sonic() {
    this.tone({ type: 'sine', from: 420, to: 70, dur: 0.34, gain: 0.42 });
    this.tone({ type: 'triangle', from: 880, to: 180, dur: 0.22, gain: 0.14 });
    this.noise({ dur: 0.26, gain: 0.24, type: 'lowpass', freq: 1600, freqEnd: 180 });
  }

  acid() {
    this.noise({ dur: 0.13, gain: 0.12, type: 'bandpass', freq: 520 + Math.random() * 200, freqEnd: 900, q: 1.1 });
    this.tone({ type: 'sine', from: 260 + Math.random() * 60, to: 180, dur: 0.08, gain: 0.04 });
  }

  cryoBurst() {
    this.noise({ dur: 0.42, gain: 0.34, type: 'highpass', freq: 2400, freqEnd: 5200 });
    this.tone({ type: 'sine', from: 1300, to: 2600, dur: 0.3, gain: 0.1 });
    this.tone({ type: 'triangle', from: 520, to: 160, dur: 0.24, gain: 0.16, delay: 0.02 });
  }

  headPop() {
    this.noise({ dur: 0.16, gain: 0.5, freq: 900, freqEnd: 170 });
    this.tone({ type: 'sine', from: 210, to: 48, dur: 0.14, gain: 0.5 });
    this.noise({ dur: 0.12, gain: 0.2, type: 'bandpass', freq: 1500, freqEnd: 600, q: 1.2, delay: 0.03 });
  }

  explosion() {
    this.noise({ dur: 1.1, gain: 1.0, freq: 1200, freqEnd: 55 });
    this.noise({ dur: 0.32, gain: 0.55, type: 'lowpass', freq: 3600, freqEnd: 300, delay: 0.01 });
    this.tone({ type: 'sine', from: 86, to: 22, dur: 0.85, gain: 0.9 });
    this.tone({ type: 'triangle', from: 180, to: 38, dur: 0.22, gain: 0.35 });
  }

  impactFlesh() {
    this.noise({ dur: 0.085, gain: 0.32, freq: 520, freqEnd: 160 });
    this.tone({ type: 'sine', from: 135, to: 55, dur: 0.07, gain: 0.28 });
  }

  impactMetal() {
    this.noise({ dur: 0.04, gain: 0.13, type: 'highpass', freq: 2800 });
    this.tone({ type: 'square', from: 1100, to: 380, dur: 0.055, gain: 0.07 });
  }

  impactWood() {
    this.noise({ dur: 0.06, gain: 0.26, type: 'bandpass', freq: 680, q: 1.6 });
    this.tone({ type: 'triangle', from: 200, to: 85, dur: 0.06, gain: 0.2 });
  }

  glass() {
    this.noise({ dur: 0.3, gain: 0.32, type: 'highpass', freq: 3600 });
    for (let i = 0; i < 5; i++) {
      this.tone({
        type: 'triangle',
        from: 2200 + Math.random() * 3600,
        to: 1400 + Math.random() * 1800,
        dur: 0.1 + Math.random() * 0.12,
        gain: 0.07,
        delay: i * 0.028,
      });
    }
  }

  whoosh() {
    this.noise({ dur: 0.17, gain: 0.24, type: 'bandpass', freq: 480, freqEnd: 1900, q: 1.1 });
  }

  hammer() {
    this.tone({ type: 'sine', from: 120, to: 36, dur: 0.24, gain: 0.75 });
    this.noise({ dur: 0.14, gain: 0.55, freq: 760, freqEnd: 120 });
  }

  punch() {
    this.noise({ dur: 0.09, gain: 0.5, freq: 1050, freqEnd: 170 });
    this.noise({ dur: 0.03, gain: 0.22, type: 'bandpass', freq: 1900, q: 1.2 });
    this.tone({ type: 'sine', from: 175, to: 52, dur: 0.12, gain: 0.6 });
  }

  freeze(strong = false) {
    this.noise({ dur: strong ? 0.24 : 0.13, gain: strong ? 0.14 : 0.06, type: 'highpass', freq: 2600, freqEnd: 4800 });
    if (strong) this.tone({ type: 'sine', from: 1500, to: 2100, dur: 0.15, gain: 0.035 });
  }

  flame() {
    this.noise({ dur: 0.14, gain: 0.11, type: 'bandpass', freq: 720 + Math.random() * 280, q: 0.5 });
  }

  heal() {
    this.tone({ type: 'sine', from: 540, to: 760, dur: 0.16, gain: 0.065 });
    this.tone({ type: 'sine', from: 680, to: 980, dur: 0.18, gain: 0.045, delay: 0.06 });
  }

  grenadeDrop() {
    this.tone({ type: 'triangle', from: 900, to: 500, dur: 0.05, gain: 0.1 });
  }

  clusterLaunch() {
    this.noise({ dur: 0.32, gain: 0.6, type: 'bandpass', freq: 230, freqEnd: 560, q: 0.9 });
    this.tone({ type: 'sine', from: 155, to: 50, dur: 0.22, gain: 0.55 });
    this.tone({ type: 'triangle', from: 540, to: 170, dur: 0.12, gain: 0.12, delay: 0.02 });
  }

  clusterPop() {
    this.tone({ type: 'square', from: 780, to: 250, dur: 0.07, gain: 0.12 });
    this.noise({ dur: 0.17, gain: 0.3, type: 'highpass', freq: 1700, freqEnd: 560 });
  }

  bounce() {
    this.tone({ type: 'triangle', from: 340, to: 190, dur: 0.055, gain: 0.1 });
  }

  mineDrop() {
    this.tone({ type: 'triangle', from: 280, to: 170, dur: 0.09, gain: 0.16 });
    this.noise({ dur: 0.05, gain: 0.1, type: 'bandpass', freq: 1200, q: 1.4 });
  }

  mineArm() {
    this.tone({ type: 'sine', from: 760, to: 980, dur: 0.07, gain: 0.08 });
    this.tone({ type: 'sine', from: 980, to: 1320, dur: 0.09, gain: 0.08, delay: 0.08 });
  }

  mineBeep() {
    this.tone({ type: 'square', from: 1520, to: 1400, dur: 0.04, gain: 0.028 });
  }

  cloneRay() {
    this.noise({ dur: 0.18, gain: 0.12, type: 'bandpass', freq: 760, freqEnd: 2300, q: 1.5 });
    this.tone({ type: 'triangle', from: 380, to: 870, dur: 0.16, gain: 0.12 });
    this.tone({ type: 'sine', from: 620, to: 1320, dur: 0.18, gain: 0.08, delay: 0.05 });
    this.tone({ type: 'sine', from: 920, to: 1480, dur: 0.12, gain: 0.06, delay: 0.14 });
  }

  orbitalCall() {
    this.tone({ type: 'sawtooth', from: 900, to: 260, dur: 0.42, gain: 0.14 });
    this.tone({ type: 'sine', from: 1480, to: 1180, dur: 0.12, gain: 0.09 });
    this.tone({ type: 'sine', from: 1480, to: 1180, dur: 0.12, gain: 0.09, delay: 0.24 });
    this.tone({ type: 'sine', from: 1640, to: 1280, dur: 0.12, gain: 0.1, delay: 0.48 });
    this.noise({ dur: 0.85, gain: 0.26, type: 'bandpass', freq: 260, freqEnd: 2600, q: 1.1, delay: 0.1 });
  }

  orbitalHit() {
    this.noise({ dur: 1.5, gain: 0.95, freq: 1500, freqEnd: 42 });
    this.tone({ type: 'sine', from: 72, to: 17, dur: 1.25, gain: 1.0 });
    this.tone({ type: 'sawtooth', from: 135, to: 28, dur: 0.5, gain: 0.4 });
    this.noise({ dur: 0.4, gain: 0.5, type: 'highpass', freq: 3200, freqEnd: 600 });
  }

  trialWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone({ type: 'triangle', from: n, to: n, dur: 0.18, gain: 0.1, delay: i * 0.11 });
      this.tone({ type: 'sine', from: n * 2, to: n * 2, dur: 0.16, gain: 0.04, delay: i * 0.11 });
    });
  }

  lockdownFail() {
    const notes = [392, 329.63, 261.63, 196];
    notes.forEach((n, i) => {
      this.tone({ type: 'sawtooth', from: n, to: n * 0.98, dur: 0.22, gain: 0.09, delay: i * 0.14 });
    });
  }

  /** Cartoon gibberish voice. `pitch` sets the base frequency, `syllables` the length. */
  voice(pitch: number, syllables: number) {
    const n = Math.max(2, Math.min(7, syllables));
    for (let i = 0; i < n; i++) {
      const base = pitch * (0.92 + Math.random() * 0.22) * (1 + (i % 2) * 0.06);
      this.tone({
        type: 'triangle',
        from: base,
        to: base * (0.78 + Math.random() * 0.3),
        dur: 0.065,
        gain: 0.05,
        delay: i * 0.082,
      });
    }
  }
}
