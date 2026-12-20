import type { BgmTrack } from '../config/site';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'unavailable';

export interface AudioDeckSnapshot {
  trackIndex: number;
  track: BgmTrack;
  playbackStatus: PlaybackStatus;
  sfxEnabled: boolean;
  statusText: string;
}

/**
 * Persona 3 Reload "Sea of Souls" Acoustic UI Engine (Soft Velvet Tuning)
 * - Interactive particle SFX ONLY fires for direct particle canvas gestures (never interferes with nav/player)
 * - Cleanly separated 3-track BGM controller with visitor-friendly status messages
 */
export class P3RAudioController {
  private ctx: AudioContext | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private sfxEnabled = true;
  private bgmAudio: HTMLAudioElement;
  private tracks: readonly BgmTrack[];
  private currentIdx = 0;
  private playbackStatus: PlaybackStatus = 'idle';
  private playRequestId = 0;
  private onStateChange?: (state: AudioDeckSnapshot) => void;

  constructor(tracks: readonly BgmTrack[], onStateChange?: (state: AudioDeckSnapshot) => void) {
    this.tracks = tracks;
    this.onStateChange = onStateChange;
    this.bgmAudio = new Audio();
    this.bgmAudio.addEventListener('ended', () => {
      if (this.bgmAudio.ended) this.step(1);
    });
    this.bgmAudio.volume = 0.55;
    this.bgmAudio.preload = 'auto';

    this.bgmAudio.addEventListener('waiting', () => {
      if (this.playbackStatus === 'playing' || this.playbackStatus === 'loading') {
        this.playbackStatus = 'loading';
        this.emit('正在加载曲目…');
      }
    });

    this.bgmAudio.addEventListener('playing', () => {
      if (this.bgmAudio.paused) return;
      this.ensureContext(true);
      this.playbackStatus = 'playing';
      const t = this.tracks[this.currentIdx];
      this.emit(`正在播放 · ${t.title}`);
    });

    this.bgmAudio.addEventListener('error', () => {
      if (this.playbackStatus === 'idle' || this.playbackStatus === 'paused') return;
      this.playbackStatus = 'unavailable';
      const t = this.tracks[this.currentIdx];
      this.emit(`「${t.title}」暂不可播放，点击重试`);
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
        lp = lp * 0.86 + white * 0.14;
        data[i] = lp * env * 0.55;
      }
    }

    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  private ensureContext(forMusic = false): AudioContext | null {
    if ((!this.sfxEnabled && !forMusic) || typeof window === 'undefined') return null;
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

  private blocked = false;
  private analyser?: AnalyserNode;

  public step(offset: number) {
    const count = this.tracks.length;
    if (count) void this.selectTrack((this.currentIdx + offset + count) % count);
  }

  public get duration() { return this.bgmAudio.duration; }
  public get elapsed() { return this.bgmAudio.currentTime; }

  // Only route the music through Web Audio once its context is running.
  public sampleLevels(buffer: Uint8Array<ArrayBuffer>) {
    if (!this.analyser && this.ctx?.state === 'running') {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.ctx.createMediaElementSource(this.bgmAudio).connect(this.analyser).connect(this.ctx.destination);
    }
    this.analyser?.getByteFrequencyData(buffer);
  }

  public retryAutoplay() {
    if (this.blocked || this.playbackStatus === 'idle') void this.play();
  }

  public unlock() {
    this.ensureContext(true);
  }

  public isSfxEnabled() {
    return this.sfxEnabled;
  }

  public toggleSfx(): boolean {
    this.sfxEnabled = !this.sfxEnabled;
    if (this.sfxEnabled) {
      this.ensureContext();
    }
    this.emit(this.getCurrentStatusText());
    return this.sfxEnabled;
  }

  /** Soft underwater plunge for dive replay */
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
      { delay: 0.4, f0: 340, f1: 680, pan: 0.32, vol: 0.015 },
      { delay: 0.58, f0: 290, f1: 600, pan: -0.18, vol: 0.014 },
      { delay: 0.78, f0: 390, f1: 740, pan: 0.42, vol: 0.012 },
      { delay: 1.02, f0: 320, f1: 640, pan: -0.1, vol: 0.01 }
    ];
    bubbles.forEach((b) => {
      this.spawnSoftDroplet(ctx, now + b.delay, b.f0, b.f1, 0.085, b.vol, b.pan);
    });
  }

  /** Soft canvas click / vortex release sound (direct canvas interaction only) */
  public playShatter(strong = false) {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (!strong) {
      this.spawnSoftDroplet(ctx, now, 340, 640, 0.068, 0.022, 0);
      this.spawnVelvetTone(ctx, now + 0.015, 587.33, 0.58, 0.024, 0.65, -0.12, 0.024);
      this.spawnVelvetTone(ctx, now + 0.062, 880.0, 0.72, 0.016, 0.72, 0.14, 0.028);
    } else {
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

  /** Clean, silent track switching (never plays decorative SFX on music UI controls) */
  public async selectTrack(index: number, autoPlay = true) {
    if (index < 0 || index >= this.tracks.length) return;
    const changed = index !== this.currentIdx;
    this.currentIdx = index;
    const track = this.tracks[this.currentIdx];

    if (changed) {
      this.playRequestId += 1;
      this.bgmAudio.pause();
      // Assigning src starts selection without an extra load() and cancellation.
      this.bgmAudio.src = track.src;
    }

    if (autoPlay) {
      await this.play();
    } else {
      this.playbackStatus = 'idle';
      this.emit(`已选「${track.title}」· 点击播放背景音乐`);
    }
  }

  public async togglePlay() {
    if (this.playbackStatus === 'playing' || this.playbackStatus === 'loading') {
      this.pause();
    } else {
      await this.play();
    }
  }

  public async play() {
    const track = this.tracks[this.currentIdx];
    if (!track) return;
    this.blocked = false;
    if (!this.bgmAudio.src || this.bgmAudio.error) this.bgmAudio.src = track.src;
    const reqId = ++this.playRequestId;
    this.playbackStatus = 'loading';
    this.emit(`正在加载 · ${track.title}…`);
    try {
      await this.bgmAudio.play();
      if (reqId !== this.playRequestId) return;
      this.playbackStatus = 'playing';
      this.emit(`正在播放 · ${track.title}`);
    } catch (err) {
      if (reqId !== this.playRequestId) return;
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'AbortError') return;
      if (errName === 'NotAllowedError') {
        this.blocked = true;
        this.playbackStatus = 'paused';
        this.emit(`轻触页面播放 · ${track.title}`);
        return;
      }
      this.playbackStatus = 'unavailable';
      this.emit(`「${track.title}」暂不可播放，点击重试`);
    }
  }

  public pause() {
    this.blocked = false;
    this.playRequestId += 1;
    this.bgmAudio.pause();
    this.playbackStatus = 'paused';
    const track = this.tracks[this.currentIdx];
    this.emit(`已暂停 · ${track.title}`);
  }

  private getCurrentStatusText() {
    const t = this.tracks[this.currentIdx];
    if (this.playbackStatus === 'playing') return `正在播放 · ${t.title}`;
    if (this.playbackStatus === 'loading') return `正在加载 · ${t.title}…`;
    if (this.playbackStatus === 'paused') return `已暂停 · ${t.title}`;
    if (this.playbackStatus === 'unavailable') return `「${t.title}」暂不可播放，点击重试`;
    return `已选「${t.title}」· 点击播放背景音乐`;
  }

  private emit(statusText: string) {
    this.onStateChange?.({
      trackIndex: this.currentIdx,
      track: this.tracks[this.currentIdx],
      playbackStatus: this.playbackStatus,
      sfxEnabled: this.sfxEnabled,
      statusText
    });
  }
}
