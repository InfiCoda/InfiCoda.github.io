import type { BgmTrack } from '../config/site';

/**
 * Persona 3 Reload "Sea of Souls" Acoustic UI Engine (Soft Velvet Tuning)
 * - Warm 1.45s low-passed underwater hall reverb + gentle compressor
 * - Rounded 20ms+ attacks, low-register velvet glass tones, whisper-soft bubbles
 * - 3-track Walkman BGM controller (supports .mp3 / .m4a / .ogg / .flac in public/audio/)
 */
export class P3RAudioController {
  private ctx: AudioContext | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private sfxEnabled = true;
  private bgmAudio: HTMLAudioElement;
  private tracks: readonly BgmTrack[];
  private currentIdx = 0;
  private isPlaying = false;
  private lastHoverAt = 0;
  private onStateChange?: (state: {
    track: BgmTrack;
    isPlaying: boolean;
    sfxEnabled: boolean;
    statusText: string;
    isWarn: boolean;
  }) => void;

  constructor(
    tracks: readonly BgmTrack[],
    onStateChange?: (state: {
      track: BgmTrack;
      isPlaying: boolean;
      sfxEnabled: boolean;
      statusText: string;
      isWarn: boolean;
    }) => void
  ) {
    this.tracks = tracks;
    this.onStateChange = onStateChange;
    this.bgmAudio = new Audio();
    this.bgmAudio.loop = true;
    this.bgmAudio.volume = 0.55;
    this.bgmAudio.preload = 'none';

    if (this.tracks.length > 0) {
      this.bgmAudio.src = this.tracks[0].src;
    }

    this.bgmAudio.addEventListener('error', () => {
      if (!this.isPlaying) return;
      this.isPlaying = false;
      const t = this.tracks[this.currentIdx];
      this.emit(`待放入音频：public${t.src}`, true);
    });

    this.bgmAudio.addEventListener('playing', () => {
      const t = this.tracks[this.currentIdx];
      this.emit(`NOW PLAYING · ${t.title}`, false);
    });
  }

  /** Warm, hushed 1.45s underwater hall impulse response */
  private createUnderwaterReverb(ctx: AudioContext): ConvolverNode {
    const duration = 1.45;
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const preDelay = ctx.sampleRate * 0.018;
        const env = i < preDelay ? i / preDelay : Math.pow(1 - t, 3.3);
        const white = Math.random() * 2 - 1;
        // Very warm dark damping
        lp = lp * 0.86 + white * 0.14;
        data[i] = lp * env * 0.55;
      }
    }

    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  private ensureContext(): AudioContext | null {
    if (!this.sfxEnabled || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 24;
      compressor.ratio.value = 3.5;
      compressor.attack.value = 0.012;
      compressor.release.value = 0.18;
      compressor.connect(ctx.destination);

      const dry = ctx.createGain();
      dry.gain.value = 0.72;
      dry.connect(compressor);

      const reverb = this.createUnderwaterReverb(ctx);
      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.value = 1650;

      const wetOut = ctx.createGain();
      wetOut.gain.value = 0.48;
      reverb.connect(wetFilter).connect(wetOut).connect(compressor);

      const wetSend = ctx.createGain();
      wetSend.gain.value = 1.0;
      wetSend.connect(reverb);

      this.ctx = ctx;
      this.dryGain = dry;
      this.wetGain = wetSend;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private route(node: AudioNode, wetAmount = 0.45, pan = 0) {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    let src: AudioNode = node;
    if (typeof this.ctx.createStereoPanner === 'function' && pan !== 0) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(panner);
      src = panner;
    }
    src.connect(this.dryGain);
    if (wetAmount > 0) {
      const send = this.ctx.createGain();
      send.gain.value = wetAmount;
      src.connect(send).connect(this.wetGain);
    }
  }

  /** Velvet underwater glass tone — slow rounded attack, warm octave shimmer, zero harsh click */
  private spawnVelvetTone(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    duration: number,
    peakGain: number,
    wetAmount = 0.58,
    pan = 0,
    attack = 0.022
  ) {
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const hg = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    // Whisper-soft octave partial instead of metallic overtone for gentle warmth
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, startTime);
    hg.gain.setValueAtTime(0.0001, startTime);
    hg.gain.linearRampToValueAtTime(peakGain * 0.12, startTime + attack * 1.2);
    hg.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.45);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(1950, freq * 2.4), startTime);
    lp.frequency.exponentialRampToValueAtTime(Math.max(650, freq * 1.15), startTime + duration);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(g).connect(lp);
    harmonic.connect(hg).connect(lp);
    this.route(lp, wetAmount, pan);

    osc.start(startTime);
    harmonic.start(startTime);
    osc.stop(startTime + duration + 0.05);
    harmonic.stop(startTime + duration * 0.5 + 0.05);
  }

  /** Soft muffled underwater bubble droplet */
  private spawnSoftDroplet(
    ctx: AudioContext,
    startTime: number,
    startFreq: number,
    endFreq: number,
    dur: number,
    peakGain: number,
    pan = 0
  ) {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + dur);

    lp.type = 'lowpass';
    lp.frequency.value = 1400;

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peakGain, startTime + dur * 0.34);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(lp).connect(g);
    this.route(g, 0.62, pan);

    osc.start(startTime);
    osc.stop(startTime + dur + 0.04);
  }

  public unlock() {
    this.ensureContext();
  }

  public isSfxEnabled() {
    return this.sfxEnabled;
  }

  public toggleSfx(): boolean {
    this.sfxEnabled = !this.sfxEnabled;
    if (this.sfxEnabled) {
      this.ensureContext();
      this.playTrackSwitch();
    }
    this.emit(
      this.isPlaying
        ? `NOW PLAYING · ${this.tracks[this.currentIdx].title}`
        : '轻柔水下交互音效已就绪 · 音频放入 public/audio/ 即播',
      false
    );
    return this.sfxEnabled;
  }

  /** 1. Soft Makoto Underwater Plunge — Warm deep current + 5 hushed stereo bubbles */
  public playSplash() {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const length = Math.floor(ctx.sampleRate * 1.65);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.024 * (Math.random() * 2 - 1)) / 1.024;
      data[i] = last * 3.6;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.1, now);
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(130, now + 1.45);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.26);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);

    noise.connect(filter).connect(g);
    this.route(g, 0.62, 0);
    noise.start(now);
    noise.stop(now + 1.65);

    // Gentle deep-water swell
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 1.05);
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.085, now + 0.16);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    sub.connect(sg);
    this.route(sg, 0.3, 0);
    sub.start(now);
    sub.stop(now + 1.2);

    const bubbles = [
      { delay: 0.24, f0: 260, f1: 540, pan: -0.4, vol: 0.017 },
      { delay: 0.40, f0: 340, f1: 680, pan: 0.32, vol: 0.015 },
      { delay: 0.58, f0: 290, f1: 600, pan: -0.18, vol: 0.014 },
      { delay: 0.78, f0: 390, f1: 740, pan: 0.42, vol: 0.012 },
      { delay: 1.02, f0: 320, f1: 640, pan: -0.1, vol: 0.01 }
    ];
    bubbles.forEach((b) => {
      this.spawnSoftDroplet(ctx, now + b.delay, b.f0, b.f1, 0.085, b.vol, b.pan);
    });
  }

  /** 2. Whisper-soft Blade Hover — Barely-there water breath (75ms debounce) */
  public playBladeHover() {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastHoverAt < 75) return;
    this.lastHoverAt = nowMs;

    const now = ctx.currentTime;
    this.spawnSoftDroplet(ctx, now, 680, 960, 0.042, 0.015, -0.12);
    this.spawnVelvetTone(ctx, now, 880, 0.22, 0.013, 0.5, -0.12, 0.016);
  }

  /** 3. Soft Canvas Click / Vortex Release — Gentle water drop + warm hushed glass fifth */
  public playShatter(strong = false) {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (!strong) {
      // Single click: soft muted water droplet + warm D5 -> A5 velvet glass echo
      this.spawnSoftDroplet(ctx, now, 340, 640, 0.068, 0.022, 0);
      this.spawnVelvetTone(ctx, now + 0.015, 587.33, 0.58, 0.024, 0.65, -0.12, 0.024);
      this.spawnVelvetTone(ctx, now + 0.062, 880.0, 0.72, 0.016, 0.72, 0.14, 0.028);
    } else {
      // Vortex release: dreamy hushed Dmaj9 bloom drifting underwater
      this.spawnSoftDroplet(ctx, now, 280, 590, 0.085, 0.024, 0);
      const chord = [
        { f: 293.66, t: 0.0, g: 0.024, p: -0.32 },
        { f: 440.0, t: 0.055, g: 0.022, p: -0.1 },
        { f: 659.25, t: 0.115, g: 0.018, p: 0.14 },
        { f: 739.99, t: 0.175, g: 0.015, p: 0.34 }
      ];
      chord.forEach((n) => {
        this.spawnVelvetTone(ctx, now + n.t, n.f, 1.05, n.g, 0.78, n.p, 0.036);
      });
    }
  }

  /** 4. Hushed Track Switch / Confirm */
  public playTrackSwitch() {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    this.spawnVelvetTone(ctx, now, 523.25, 0.28, 0.022, 0.52, -0.08, 0.02);
    this.spawnVelvetTone(ctx, now + 0.05, 783.99, 0.46, 0.018, 0.62, 0.1, 0.024);
  }

  public async selectTrack(index: number, autoPlay = true) {
    if (index < 0 || index >= this.tracks.length) return;
    this.ensureContext();
    this.playTrackSwitch();

    const changed = index !== this.currentIdx;
    this.currentIdx = index;
    const track = this.tracks[this.currentIdx];

    if (changed || this.bgmAudio.src.indexOf(track.src) === -1) {
      this.bgmAudio.src = track.src;
    }

    if (autoPlay) {
      await this.play();
    } else {
      this.emit(`READY · ${track.title}`, false);
    }
  }

  public async togglePlay() {
    this.ensureContext();
    if (this.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  public async play() {
    const track = this.tracks[this.currentIdx];
    if (!track) return;
    this.isPlaying = true;
    this.emit(`LOADING · ${track.title}`, false);
    try {
      await this.bgmAudio.play();
    } catch {
      this.isPlaying = false;
      this.emit(`待放入音频：public${track.src}`, true);
    }
  }

  public pause() {
    this.bgmAudio.pause();
    this.isPlaying = false;
    const track = this.tracks[this.currentIdx];
    this.emit(`PAUSED · ${track.title}`, false);
  }

  private emit(statusText: string, isWarn: boolean) {
    this.onStateChange?.({
      track: this.tracks[this.currentIdx],
      isPlaying: this.isPlaying,
      sfxEnabled: this.sfxEnabled,
      statusText,
      isWarn
    });
  }
}
