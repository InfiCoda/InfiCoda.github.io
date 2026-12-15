import type { BgmTrack } from '../config/site';

/**
 * Persona 3 Reload style Web Audio UI SFX synthesizer (zero external files)
 * + 3-track Walkman BGM switcher controller.
 */
export class P3RAudioController {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private bgmAudio: HTMLAudioElement;
  private tracks: readonly BgmTrack[];
  private currentIdx = 0;
  private isPlaying = false;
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

  private ensureContext(): AudioContext | null {
    if (!this.sfxEnabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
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
    this.emit(this.isPlaying ? `NOW PLAYING · ${this.tracks[this.currentIdx].title}` : '点击曲目或播放键试听 · 交互音效就绪', false);
    return this.sfxEnabled;
  }

  /** Melancholic underwater plunge whoosh + sub-drop + crystalline bubble chime */
  public playSplash() {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // 1. Filtered noise water plunge whoosh
    const bufferSize = Math.floor(ctx.sampleRate * 1.1);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      data[i] = last * 2.4;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.4, now);
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.95);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 1.1);

    // 2. Deep submerged resonant sine drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.72);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.16, now + 0.06);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.85);
  }

  /** Crisp Atlus-style glass blade hover blip */
  public playBladeHover() {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.055);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Crystalline water-mirror shatter ripple on click */
  public playShatter(strong = false) {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const freqs = strong ? [587.33, 880, 1318.5] : [659.25, 1046.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.02);
      osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 0.28 + idx * 0.04);

      gain.gain.setValueAtTime(0.001, now + idx * 0.02);
      gain.gain.linearRampToValueAtTime(strong ? 0.055 : 0.04, now + 0.015 + idx * 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32 + idx * 0.05);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.02);
      osc.stop(now + 0.38 + idx * 0.05);
    });
  }

  /** Tactile MP3 walkman click */
  public playTrackSwitch() {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.045);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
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
      this.emit(`待放入本地音频：public${track.src}`, true);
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
