import type { BgmTrack } from '../config/site';

/**
 * Persona 3 Reload "Sea of Souls" Acoustic UI Engine
 * - Built-in algorithmic stereo underwater convolution reverb + soft master compressor
 * - Physically inspired water droplets, wet glass-harmonic chimes, and stereo rising bubbles
 * - 3-track Walkman BGM controller (supports .mp3 / .m4a / .ogg / .flac dropped into public/audio/)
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
      this.emit(`待放入无加密音频：public${t.src}`, true);
    });

    this.bgmAudio.addEventListener('playing', () => {
      const t = this.tracks[this.currentIdx];
      this.emit(`NOW PLAYING · ${t.title}`, false);
    });
  }

  /** Synthesizes a smooth, subdued underwater hall Impulse Response (no external files) */
  private createUnderwaterReverb(ctx: AudioContext): ConvolverNode {
    const duration = 1.25;
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft pre-delay + smooth exponential decay
        const env = i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : Math.pow(1 - t, 3.1);
        const white = Math.random() * 2 - 1;
        // Heavy low-pass damping for a dark, submerged glass space
        lp = lp * 0.78 + white * 0.22;
        data[i] = lp * env * 0.65;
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
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;
      compressor.connect(ctx.destination);

      const dry = ctx.createGain();
      dry.gain.value = 0.85;
      dry.connect(compressor);

      const reverb = this.createUnderwaterReverb(ctx);
      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.value = 2600;

      const wet = ctx.createGain();
      wet.gain.value = 0.42;
      reverb.connect(wetFilter).connect(wet).connect(compressor);

      this.ctx = ctx;
      this.dryGain = dry;
      this.wetGain = reverb as unknown as GainNode;
      // Connect a clean wet send gain into convolver
      const wetSend = ctx.createGain();
      wetSend.gain.value = 1.0;
      wetSend.connect(reverb);
      this.wetGain = wetSend;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private route(node: AudioNode, wetAmount = 0.35, pan = 0) {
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

  /** Soft crystalline glass partial (pure fundamental + whisper inharmonic glass overtone) */
  private spawnGlassTone(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    duration: number,
    peakGain: number,
    wetAmount = 0.48,
    pan = 0
  ) {
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const og = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    // Classic wine-glass / wet crystal overtone ratio (~2.756x fundamental, very subtle)
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.756, startTime);
    og.gain.setValueAtTime(peakGain * 0.14, startTime);
    og.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.35);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(4800, freq * 3.5), startTime);
    lp.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 1.4), startTime + duration);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peakGain, startTime + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(g);
    overtone.connect(og).connect(lp);
    g.connect(lp);
    this.route(lp, wetAmount, pan);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + duration + 0.04);
    overtone.stop(startTime + duration * 0.4 + 0.04);
  }

  /** Physically modeled rising water droplet ("plip") */
  private spawnWaterDroplet(
    ctx: AudioContext,
    startTime: number,
    startFreq: number,
    endFreq: number,
    dur: number,
    peakGain: number,
    pan = 0
  ) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + dur);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peakGain, startTime + dur * 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(g);
    this.route(g, 0.52, pan);

    osc.start(startTime);
    osc.stop(startTime + dur + 0.03);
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
        : 'P3R 水晶交互音效就绪 · 曲目放入 public/audio/ 即播',
      false
    );
    return this.sfxEnabled;
  }

  /** 1. Makoto Underwater Plunge — Deep submerged whoosh + stereo rising bubble cluster */
  public playSplash() {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Warm, deep brown-filtered underwater surge (no harsh white hiss)
    const length = Math.floor(ctx.sampleRate * 1.45);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.035 * (Math.random() * 2 - 1)) / 1.035;
      data[i] = last * 3.8;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.8, now);
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.exponentialRampToValueAtTime(170, now + 1.25);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

    noise.connect(filter).connect(g);
    this.route(g, 0.55, 0);
    noise.start(now);
    noise.stop(now + 1.45);

    // Subtle deep-water pressure bloom
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, now);
    sub.frequency.exponentialRampToValueAtTime(44, now + 0.85);
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.14, now + 0.08);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);
    sub.connect(sg);
    this.route(sg, 0.25, 0);
    sub.start(now);
    sub.stop(now + 0.95);

    // 6 delicate stereo underwater bubbles rising after the plunge
    const bubbles = [
      { delay: 0.18, f0: 310, f1: 720, pan: -0.45, vol: 0.035 },
      { delay: 0.29, f0: 420, f1: 960, pan: 0.35, vol: 0.03 },
      { delay: 0.42, f0: 360, f1: 820, pan: -0.2, vol: 0.028 },
      { delay: 0.56, f0: 510, f1: 1120, pan: 0.5, vol: 0.024 },
      { delay: 0.72, f0: 390, f1: 860, pan: -0.3, vol: 0.02 },
      { delay: 0.92, f0: 580, f1: 1240, pan: 0.15, vol: 0.018 }
    ];
    bubbles.forEach((b) => {
      this.spawnWaterDroplet(ctx, now + b.delay, b.f0, b.f1, 0.068, b.vol, b.pan);
    });
  }

  /** 2. P3R Slanted Blade Hover — Ultra-clean wet crystal cursor tick (debounced, never harsh) */
  public playBladeHover() {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastHoverAt < 55) return;
    this.lastHoverAt = nowMs;

    const now = ctx.currentTime;
    // Soft high-precision droplet-on-glass tick (D6 subtle shimmer)
    this.spawnWaterDroplet(ctx, now, 980, 1480, 0.032, 0.032, -0.15);
    this.spawnGlassTone(ctx, now, 1174.66, 0.13, 0.026, 0.38, -0.15);
  }

  /** 3. P3R Canvas Click / Vortex Release — Aqua droplet + Velvet-style glass maj9 chime */
  public playShatter(strong = false) {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (!strong) {
      // Single click: gentle water droplet plip + serene 2-note wet glass fifth (F#5 + C#6)
      this.spawnWaterDroplet(ctx, now, 430, 880, 0.052, 0.042, 0);
      this.spawnGlassTone(ctx, now + 0.012, 739.99, 0.42, 0.046, 0.55, -0.12);
      this.spawnGlassTone(ctx, now + 0.048, 1108.73, 0.52, 0.032, 0.62, 0.16);
    } else {
      // Vortex release: luminous staggered Dmaj9 crystal cascade (D5 -> F#5 -> A5 -> E6)
      this.spawnWaterDroplet(ctx, now, 320, 780, 0.07, 0.048, 0);
      const chord = [
        { f: 587.33, t: 0.0, g: 0.045, p: -0.35 },
        { f: 739.99, t: 0.038, g: 0.042, p: -0.12 },
        { f: 880.0, t: 0.078, g: 0.038, p: 0.15 },
        { f: 1318.51, t: 0.12, g: 0.03, p: 0.38 }
      ];
      chord.forEach((n) => {
        this.spawnGlassTone(ctx, now + n.t, n.f, 0.72, n.g, 0.68, n.p);
      });
    }
  }

  /** 4. P3R Menu Confirm / Track Switch — Crisp aqua-glass rising fifth */
  public playTrackSwitch() {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    this.spawnGlassTone(ctx, now, 659.25, 0.19, 0.042, 0.42, -0.1);
    this.spawnGlassTone(ctx, now + 0.038, 987.77, 0.34, 0.038, 0.52, 0.14);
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
      this.emit(`待放入无加密音频：public${track.src}`, true);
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
