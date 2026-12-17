import { SITE_CONFIG } from '../config/site';
import { P3RAudioController, type PlaybackStatus } from './p3r-audio';
import { initThemeController, type ThemeMode } from './theme';

interface Particle {
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  phase: number;
  energy: number;
  vGrad: number;
  isShard: boolean;
  isLimeDot: boolean;
  isAmbient?: boolean;
  springMul: number;
  condenseAt: number;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  swayAmp: number;
  phase: number;
  alpha: number;
}

interface PlungeBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  decay: number;
  phase: number;
  isMist: boolean;
}

interface WaterRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  speed: number;
  alpha: number;
  wobbleFreq: number;
  wobbleAmp: number;
  phase: number;
  isPrimary: boolean;
}

interface PlungeRay {
  x: number;
  w: number;
  slant: number;
  alpha: number;
  phase: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  speed: number;
  strength: number;
  alpha: number;
}

const NIGHT_PALETTE = {
  topColor: [242, 250, 255] as const,
  midColor: [28, 214, 255] as const,
  botColor: [14, 114, 255] as const,
  hotColor: [155, 246, 255] as const,
  cadenceColor: [232, 255, 20] as const,
  bubbleStroke: '139, 243, 255',
  bubbleGlint: '245, 250, 255',
  rippleOuter: '24, 216, 255',
  rippleCore: '175, 246, 255',
  accentRing: '232, 255, 20',
  rayTop: '145, 244, 255',
  rayMid: '0, 108, 255',
  washTop: '215, 248, 255',
  washMid: '24, 216, 255',
  waterLine: '245, 250, 255',
  halo: '24, 216, 255',
  cadenceHalo: '232, 255, 20'
};

const DAY_PALETTE = {
  topColor: [7, 25, 54] as const,
  midColor: [0, 71, 224] as const,
  botColor: [0, 128, 245] as const,
  hotColor: [0, 168, 255] as const,
  cadenceColor: [0, 148, 198] as const,
  bubbleStroke: '0, 102, 224',
  bubbleGlint: '255, 255, 255',
  rippleOuter: '0, 102, 224',
  rippleCore: '0, 71, 224',
  accentRing: '0, 164, 216',
  rayTop: '255, 255, 255',
  rayMid: '10, 132, 255',
  washTop: '255, 255, 255',
  washMid: '110, 196, 255',
  waterLine: '0, 82, 255',
  halo: '0, 122, 255',
  cadenceHalo: '0, 168, 216'
};

const PHYSICS = {
  repelRadius: 132,
  repelForce: 7.2,
  vortexRadius: 248,
  vortexSpin: 0.46,
  spring: 0.068,
  damping: 0.84
};

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function easeOutQuart(t: number) {
  const u = 1 - clamp01(t);
  return 1 - u * u * u * u;
}
function easeInOutSine(t: number) {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
}

function detectLowPowerDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const cores = navigator.hardwareConcurrency ?? 8;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8;
  return cores <= 4 || mem <= 4;
}

function getTagLabel(isActive: boolean, status: PlaybackStatus): string {
  if (!isActive) return '切换';
  if (status === 'playing') return '播放中';
  if (status === 'loading') return '加载中';
  if (status === 'unavailable') return '暂不可播';
  if (status === 'paused') return '已暂停';
  return '当前';
}

function initP3RHud() {
  const dateEl = document.getElementById('hud-date');
  const dayEl = document.getElementById('hud-day');
  const phaseEl = document.getElementById('hud-moon-phase');
  const nextEl = document.getElementById('hud-moon-next');
  const svg = document.getElementById('hud-moon-svg');
  if (!dateEl || !dayEl || !phaseEl || !nextEl || !svg) return;

  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  dateEl.textContent = `${mm}/${dd}`;
  dayEl.textContent = days[now.getDay()];

  const synodic = 29.53058867;
  const refNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
  const elapsedDays = (now.getTime() - refNewMoon) / 86400000;
  const cyclePos = ((elapsedDays % synodic) + synodic) % synodic;
  const phase = cyclePos / synodic;

  let phaseName = '蛾眉月';
  if (phase < 0.03 || phase >= 0.97) phaseName = '新月';
  else if (phase < 0.22) phaseName = '蛾眉月';
  else if (phase < 0.28) phaseName = '上弦月';
  else if (phase < 0.47) phaseName = '盈凸月';
  else if (phase < 0.53) phaseName = '满月';
  else if (phase < 0.72) phaseName = '亏凸月';
  else if (phase < 0.78) phaseName = '下弦月';
  else phaseName = '残月';

  const daysToFull =
    phase <= 0.5 ? Math.round((0.5 - phase) * synodic) : Math.round((1.5 - phase) * synodic);

  phaseEl.textContent = phaseName;
  nextEl.textContent = daysToFull === 0 ? '满月之夜 · FULL' : `距满月 ${daysToFull} 天`;

  const r = 10;
  const cx = 14;
  const cy = 14;
  const k = Math.cos(phase * Math.PI * 2);
  const rx = Math.abs(k) * r;
  const waxing = phase < 0.5;
  let litPath = '';
  if (phase >= 0.47 && phase <= 0.53) {
    litPath = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#E8FF14" />`;
  } else if (phase >= 0.03 && phase < 0.97) {
    const sweepOuter = waxing ? 1 : 0;
    const sweepInner = waxing ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;
    litPath = `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweepOuter} ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweepInner} ${cx} ${cy - r} Z" fill="#E8FF14" />`;
  }
  svg.innerHTML = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#040B1A" stroke="rgba(232,255,20,0.45)" stroke-width="1" />
    ${litPath}
  `;
}

export function bootP3RExperience() {
  initP3RHud();

  let currentTheme: ThemeMode = document.documentElement.dataset.theme === 'day' ? 'day' : 'night';
  const lowPower = detectLowPowerDevice();

  const canvas = document.getElementById('coda-canvas') as HTMLCanvasElement | null;
  const stage = canvas?.parentElement as HTMLElement | null;
  const motionBtn = document.getElementById('motion-btn');
  const replayBtn = document.getElementById('replay-btn');
  const skipDiveBtn = document.getElementById('skip-dive-btn');
  const sfxBtn = document.getElementById('sfx-btn');
  const discoverCue = document.getElementById('particle-discover-cue');
  const deckEl = document.getElementById('audio-deck');
  const playBtn = document.getElementById('deck-play-btn');
  const statusEl = document.getElementById('deck-status');
  const trackBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-track-index]'));

  // Setup cleanly separated BGM controller & canvas-only SFX
  const audio = new P3RAudioController(SITE_CONFIG.bgmTracks, (state) => {
    if (deckEl) {
      deckEl.classList.toggle('is-playing', state.playbackStatus === 'playing');
      deckEl.dataset.state = state.playbackStatus;
    }
    if (playBtn) {
      if (state.playbackStatus === 'playing') playBtn.textContent = '暂停音乐';
      else if (state.playbackStatus === 'loading') playBtn.textContent = '加载中…';
      else playBtn.textContent = '播放音乐';
    }
    if (statusEl) {
      statusEl.textContent = state.statusText;
    }
    // Fix: sync BOTH aria-current AND .track-tag text across ALL tracks
    trackBtns.forEach((btn) => {
      const idx = Number(btn.dataset.trackIndex);
      const isCurrent = idx === state.trackIndex;
      btn.setAttribute('aria-current', isCurrent ? 'true' : 'false');
      const tag = btn.querySelector<HTMLElement>('[data-track-tag]');
      if (tag) {
        tag.textContent = getTagLabel(isCurrent, state.playbackStatus);
      }
    });
  });

  // Unlock AudioContext cleanly on first user interaction
  const unlockOnce = () => {
    audio.unlock();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  sfxBtn?.addEventListener('click', () => {
    const enabled = audio.toggleSfx();
    sfxBtn.textContent = enabled ? '粒子音效：开' : '粒子音效：关';
    sfxBtn.setAttribute('aria-pressed', String(enabled));
    sfxBtn.classList.toggle('is-active', enabled);
  });

  playBtn?.addEventListener('click', () => {
    audio.togglePlay();
  });

  trackBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.trackIndex ?? 0);
      audio.selectTrack(idx, true);
    });
  });

  // Scroll reveal observer
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reveals = document.querySelectorAll('.reveal');
  if (prefersReduced || !('IntersectionObserver' in window)) {
    reveals.forEach((el) => el.classList.add('is-visible'));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    reveals.forEach((el) => io.observe(el));
  }

  let renderOnce: (() => void) | null = null;
  initThemeController((themeState) => {
    currentTheme = themeState.mode;
    renderOnce?.();
  });

  if (!canvas || !stage) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2);
  let particles: Particle[] = [];
  let bubbles: Bubble[] = [];
  let plungeBubbles: PlungeBubble[] = [];
  let waterRipples: WaterRipple[] = [];
  let plungeRays: PlungeRay[] = [];
  let shockwaves: Shockwave[] = [];
  let rafId: number | null = null;
  let isPaused = prefersReduced;
  let isOffscreen = false;
  let hasInteractedCanvas = false;
  let time = 0;

  const dive = {
    active: false,
    elapsed: 99,
    rippleStage: 0,
    uiRevealed: true
  };

  const pointer = {
    x: -9999,
    y: -9999,
    vx: 0,
    vy: 0,
    active: false,
    down: false,
    downAt: 0,
    vortexActive: false,
    vortexRadiusVisual: 0
  };

  function getPalette() {
    return currentTheme === 'day' ? DAY_PALETTE : NIGHT_PALETTE;
  }

  function initBubbles() {
    const maxCount = lowPower ? 18 : 38;
    const count = Math.min(maxCount, Math.max(12, Math.floor(width / 32)));
    bubbles = [];
    for (let i = 0; i < count; i++) {
      bubbles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.6 + Math.random() * 4.8,
        vy: 0.24 + Math.random() * 0.52,
        swayAmp: 0.25 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.08 + Math.random() * 0.16
      });
    }
  }

  function spawnWaterRipple(cx: number, cy: number, isPrimary = false) {
    waterRipples.push({
      x: cx,
      y: cy,
      r: 12,
      maxR: Math.max(width, height) * 0.72,
      speed: isPrimary ? 4.2 : 3.4,
      alpha: isPrimary ? 0.72 : 0.48,
      wobbleFreq: 5 + Math.floor(Math.random() * 3),
      wobbleAmp: isPrimary ? 6.0 : 4.2,
      phase: Math.random() * Math.PI * 2,
      isPrimary
    });
  }

  function finishDiveImmediately() {
    dive.active = false;
    dive.elapsed = 99;
    dive.uiRevealed = true;
    plungeBubbles = [];
    waterRipples = [];
    plungeRays = [];
    stage!.classList.add('is-dive-skipped');
    stage!.classList.remove('is-diving');
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x = p.ox;
      p.y = p.oy;
      p.vx = 0;
      p.vy = 0;
      p.energy = 0;
    }
    renderFrame();
  }

  function startSlowDive(withSound = false) {
    if (prefersReduced) {
      finishDiveImmediately();
      return;
    }

    if (withSound) audio.playSplash();

    stage!.classList.remove('is-dive-skipped');
    stage!.classList.add('is-diving');
    void stage!.offsetWidth;

    dive.active = true;
    dive.elapsed = 0;
    dive.rippleStage = 0;
    dive.uiRevealed = false;
    plungeBubbles = [];
    waterRipples = [];
    plungeRays = [];
    shockwaves = [];

    const rayCount = lowPower ? 4 : 6;
    for (let i = 0; i < rayCount; i++) {
      plungeRays.push({
        x: width * (0.12 + (i / Math.max(1, rayCount - 1)) * 0.76) + (Math.random() - 0.5) * 45,
        w: 38 + Math.random() * 80,
        slant: -0.24 - Math.random() * 0.18,
        alpha: 0.055 + Math.random() * 0.09,
        phase: Math.random() * Math.PI * 2
      });
    }

    const burstMax = lowPower ? 85 : 170;
    const burstCount = Math.min(burstMax, Math.max(55, Math.floor(width / 7.5)));
    const focusX = width * 0.5;
    for (let i = 0; i < burstCount; i++) {
      const spread = (Math.random() - 0.5) * width * 0.92;
      const nearCenter = Math.abs(spread) < width * 0.26;
      plungeBubbles.push({
        x: focusX + spread,
        y: height * (0.35 + Math.random() * 0.8),
        vx: (Math.random() - 0.5) * (nearCenter ? 3.8 : 1.8),
        vy: -(4.4 + Math.random() * (nearCenter ? 9.0 : 5.4)),
        r: nearCenter ? 1.6 + Math.random() * 6.0 : 1.1 + Math.random() * 3.6,
        life: 1,
        decay: 0.0044 + Math.random() * 0.0058,
        phase: Math.random() * Math.PI * 2,
        isMist: Math.random() < 0.36
      });
    }
  }

  function sampleWordParticles(triggerDive = true, withSound = false) {
    const rect = stage!.getBoundingClientRect();
    width = Math.max(320, Math.floor(rect.width));
    height = Math.max(420, Math.floor(rect.height));
    const isNarrow = width < 640;
    dpr = Math.min(window.devicePixelRatio || 1, lowPower || isNarrow ? 1.5 : 2);

    canvas!.width = Math.floor(width * dpr);
    canvas!.height = Math.floor(height * dpr);
    canvas!.style.width = `${width}px`;
    canvas!.style.height = `${height}px`;
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

    initBubbles();

    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const octx = off.getContext('2d');
    if (!octx) return;

    const word = SITE_CONFIG.particleWord;
    const centerX = width * 0.5;
    const centerY = width > 820 ? height * 0.42 : height * 0.24;
    const fontSize = Math.min(width * 0.21, height * 0.33, 240);

    octx.clearRect(0, 0, width, height);
    octx.font = `700 italic ${fontSize}px "Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif`;
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';

    const metrics = octx.measureText(word);
    const wordW = metrics.width;
    const dotOffset = SITE_CONFIG.showLimeCadenceDot ? fontSize * 0.15 : 0;
    const wordX = centerX - dotOffset * 0.42;

    octx.fillStyle = '#FFFFFF';
    octx.fillText(word, wordX, centerY);

    if (SITE_CONFIG.showLimeCadenceDot) {
      const dotR = Math.max(7, fontSize * 0.072);
      const dotX = wordX + wordW * 0.5 + dotR * 2.15;
      const dotY = centerY + fontSize * 0.22;
      octx.fillStyle = '#00FF00';
      octx.save();
      octx.translate(dotX, dotY);
      octx.rotate(Math.PI / 4);
      octx.fillRect(-dotR * 0.85, -dotR * 0.85, dotR * 1.7, dotR * 1.7);
      octx.restore();
    }

    const img = octx.getImageData(0, 0, width, height).data;
    // Adaptive spacing for smooth 60fps on low-end & mobile devices
    const baseGap = width < 520 ? 3.8 : width < 960 ? 4.3 : 4.8;
    const gap = lowPower ? baseGap * 1.25 : baseGap;
    const nextParticles: Particle[] = [];
    const topY = centerY - fontSize * 0.45;
    const spanY = fontSize * 0.9;

    for (let y = 0; y < height; y += gap) {
      const yi = Math.floor(y);
      for (let x = 0; x < width; x += gap) {
        const xi = Math.floor(x);
        const idx = (yi * width + xi) * 4;
        const alpha = img[idx + 3];
        if (alpha > 120) {
          const isLimeDot = img[idx] < 50 && img[idx + 1] > 200;
          const ox = x + (Math.random() - 0.5) * 1.4;
          const oy = y + (Math.random() - 0.5) * 1.4;
          const vGrad = Math.max(0, Math.min(1, (oy - topY) / spanY));
          const isShard = isLimeDot ? Math.random() < 0.65 : Math.random() < 0.24;

          let sx = ox;
          let sy = oy;
          let svx = 0;
          let svy = 0;
          if (triggerDive && !prefersReduced) {
            const angle = Math.random() * Math.PI * 2;
            const dist = 90 + Math.random() * Math.max(width, height) * 0.42;
            sx = ox + Math.cos(angle) * dist;
            sy = oy + Math.sin(angle) * dist * 0.72 - 80;
            svx = (Math.random() - 0.5) * 1.2;
            svy = 1.8 + Math.random() * 3.0;
          }

          nextParticles.push({
            x: sx,
            y: sy,
            ox,
            oy,
            vx: svx,
            vy: svy,
            size: isLimeDot
              ? 1.7 + Math.random() * 0.85
              : isShard
                ? 2.0 + Math.random() * 1.5
                : 1.15 + Math.random() * 0.9,
            angle: Math.random() * Math.PI,
            spin: (Math.random() - 0.5) * 0.06,
            phase: Math.random() * Math.PI * 2,
            energy: triggerDive && !prefersReduced ? 0.35 : 0,
            vGrad,
            isShard,
            isLimeDot,
            springMul: 0.76 + Math.random() * 0.38,
            condenseAt: triggerDive && !prefersReduced ? 1.72 + Math.random() * 0.75 : 0
          });
        }
      }
    }

    const dustMax = lowPower ? 24 : 52;
    const dustCount = Math.min(dustMax, Math.floor(width / 22));
    for (let i = 0; i < dustCount; i++) {
      const dx = Math.random() * width;
      const dy = Math.random() * height;
      nextParticles.push({
        x: dx,
        y: dy,
        ox: dx,
        oy: dy,
        vx: 0,
        vy: 0,
        size: 0.95 + Math.random() * 1.15,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.025,
        phase: Math.random() * Math.PI * 2,
        energy: 0,
        vGrad: Math.random(),
        isShard: Math.random() < 0.45,
        isAmbient: true,
        isLimeDot: Math.random() < 0.08,
        springMul: 0.22,
        condenseAt: 0
      });
    }

    particles = nextParticles;
    if (triggerDive) startSlowDive(withSound);
  }

  function triggerShockwave(x: number, y: number, strength = 13.0) {
    shockwaves.push({
      x,
      y,
      r: 4,
      maxR: Math.max(width, height) * 0.65,
      speed: 15.0,
      strength,
      alpha: 0.8
    });
  }

  function stepPhysics() {
    const now = performance.now();

    if (dive.active) {
      dive.elapsed += 0.016;
      const cx = width * 0.5;
      const cy = width > 820 ? height * 0.42 : height * 0.24;

      if (dive.rippleStage === 0 && dive.elapsed >= 0.92) {
        dive.rippleStage = 1;
        spawnWaterRipple(cx, cy, true);
      } else if (dive.rippleStage === 1 && dive.elapsed >= 1.32) {
        dive.rippleStage = 2;
        spawnWaterRipple(cx - 22, cy + 10, false);
      } else if (dive.rippleStage === 2 && dive.elapsed >= 1.72) {
        dive.rippleStage = 3;
        spawnWaterRipple(cx + 18, cy - 8, false);
      }

      if (!dive.uiRevealed && dive.elapsed >= 2.75) {
        dive.uiRevealed = true;
        stage!.classList.remove('is-diving');
      }

      if (dive.elapsed >= 4.4 && plungeBubbles.length === 0 && waterRipples.length === 0) {
        dive.active = false;
      }
    }

    for (let i = plungeBubbles.length - 1; i >= 0; i--) {
      const pb = plungeBubbles[i];
      pb.vx *= 0.945;
      pb.vy = lerp(pb.vy, -0.55, 0.036);
      pb.x += pb.vx + Math.sin(time * 2.0 + pb.phase) * 0.6;
      pb.y += pb.vy;
      pb.life -= pb.decay;
      if (pb.life <= 0 || pb.y < -28) plungeBubbles.splice(i, 1);
    }

    for (let i = waterRipples.length - 1; i >= 0; i--) {
      const wr = waterRipples[i];
      wr.r += wr.speed;
      wr.speed *= 0.992;
      wr.alpha *= 0.982;
      if (wr.r > wr.maxR || wr.alpha < 0.012) waterRipples.splice(i, 1);
    }

    if (pointer.down && !pointer.vortexActive && now - pointer.downAt > 180) {
      pointer.vortexActive = true;
    }

    pointer.vx *= 0.82;
    pointer.vy *= 0.82;
    pointer.vortexRadiusVisual = lerp(
      pointer.vortexRadiusVisual,
      pointer.vortexActive ? 42 : 0,
      pointer.vortexActive ? 0.14 : 0.18
    );

    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      b.y -= b.vy;
      b.x += Math.sin(time * 1.0 + b.phase) * b.swayAmp;
      if (pointer.active) {
        const dx = b.x - pointer.x;
        const dy = b.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 95 * 95 && d2 > 4) {
          const d = Math.sqrt(d2);
          b.x += (dx / d) * 1.6;
          b.y += (dy / d) * 1.6;
        }
      }
      if (b.y < -14) {
        b.y = height + 14;
        b.x = Math.random() * width;
      }
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.r += sw.speed;
      sw.alpha *= 0.942;
      if (sw.r > sw.maxR || sw.alpha < 0.015) shockwaves.splice(i, 1);
    }

    const speedMag = Math.min(Math.hypot(pointer.vx, pointer.vy), 38);
    const dynamicRepelR = PHYSICS.repelRadius + speedMag * 1.5;
    const tDive = dive.elapsed;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const breathAmp = p.isAmbient ? 8.0 : 0.58;
      const targetX = p.ox + Math.cos(time * 0.95 + p.phase) * breathAmp;
      const targetY = p.oy + Math.sin(time * 0.78 + p.phase * 1.3) * breathAmp;

      if (dive.active && !p.isAmbient && tDive < p.condenseAt) {
        p.vx *= 0.96;
        p.vy = lerp(p.vy, 0.24, 0.03);
        for (let rIdx = 0; rIdx < waterRipples.length; rIdx++) {
          const wr = waterRipples[rIdx];
          const dx = p.x - wr.x;
          const dy = p.y - wr.y;
          const dist = Math.hypot(dx, dy);
          const band = Math.abs(dist - wr.r);
          if (band < 40 && dist > 1) {
            const wt = (1 - band / 40) * wr.alpha;
            p.vx += (dx / dist) * 0.5 * wt;
            p.vy += (dy / dist) * 0.5 * wt;
            p.energy = Math.min(0.85, p.energy + wt * 0.25);
          }
        }
        p.x += p.vx + Math.sin(time * 1.4 + p.phase) * 0.38;
        p.y += p.vy;
        if (p.isShard) p.angle += p.spin * 1.2;
        p.energy *= 0.97;
        continue;
      }

      let springScale = 1.0;
      let dampVal = PHYSICS.damping;
      if (dive.active && !p.isAmbient && tDive < 3.6) {
        const sinceCondense = clamp01((tDive - p.condenseAt) / 1.15);
        springScale = lerp(0.18, 0.88, easeInOutSine(sinceCondense));
        dampVal = lerp(0.89, PHYSICS.damping, sinceCondense);
      }

      const sp = PHYSICS.spring * p.springMul * springScale;
      p.vx += (targetX - p.x) * sp;
      p.vy += (targetY - p.y) * sp;

      if (pointer.active && (!dive.active || tDive > 2.2)) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const distSq = dx * dx + dy * dy;

        if (pointer.vortexActive) {
          const vr = PHYSICS.vortexRadius;
          if (distSq < vr * vr && distSq > 4) {
            const dist = Math.sqrt(distSq);
            const t = 1 - dist / vr;
            const nx = dx / dist;
            const ny = dy / dist;
            const orbitGap = dist - 30;
            p.vx += -nx * orbitGap * 0.03 * t + -ny * PHYSICS.vortexSpin * (1.2 + t * 2.8);
            p.vy += -ny * orbitGap * 0.03 * t + nx * PHYSICS.vortexSpin * (1.2 + t * 2.8);
            p.energy = Math.min(1, p.energy + t * 0.16);
          }
        } else if (distSq < dynamicRepelR * dynamicRepelR && distSq > 0.5) {
          const dist = Math.sqrt(distSq);
          const falloff = 1 - dist / dynamicRepelR;
          const curve = falloff * falloff;
          const nx = dx / dist;
          const ny = dy / dist;
          p.vx += nx * curve * PHYSICS.repelForce + pointer.vx * curve * 0.18;
          p.vy += ny * curve * PHYSICS.repelForce + pointer.vy * curve * 0.18;
          p.energy = Math.min(1, p.energy + curve * 0.45);
        }
      }

      for (let s = 0; s < shockwaves.length; s++) {
        const sw = shockwaves[s];
        const dx = p.x - sw.x;
        const dy = p.y - sw.y;
        const dist = Math.hypot(dx, dy);
        const band = Math.abs(dist - sw.r);
        if (band < 32 && dist > 1) {
          const waveT = (1 - band / 32) * sw.alpha;
          p.vx += (dx / dist) * sw.strength * waveT;
          p.vy += (dy / dist) * sw.strength * waveT;
          p.energy = Math.min(1, p.energy + waveT * 0.9);
        }
      }

      p.vx *= dampVal;
      p.vy *= dampVal;
      p.x += p.vx;
      p.y += p.vy;

      const vel = Math.hypot(p.vx, p.vy);
      if (p.isShard) p.angle += p.spin * (1 + vel * 0.55);
      if (vel > 1.2) p.energy = Math.min(1, p.energy + vel * 0.02);
      p.energy *= 0.945;
    }
  }

  function renderDiveCinematics() {
    const pal = getPalette();
    const t = dive.elapsed;

    if (dive.active && t < 4.2) {
      const rayIn = clamp01((t - 0.25) / 0.95);
      const rayOut = t > 2.6 ? Math.max(0.28, 1 - (t - 2.6) / 1.6) : 1;
      const rayAlpha = rayIn * rayOut;
      ctx!.save();
      for (let i = 0; i < plungeRays.length; i++) {
        const ray = plungeRays[i];
        const sway = Math.sin(time * 0.75 + ray.phase) * 24;
        const xTop = ray.x + sway;
        const xBot = xTop + height * ray.slant;
        const grad = ctx!.createLinearGradient(xTop, 0, xBot, height);
        grad.addColorStop(0, `rgba(${pal.rayTop}, ${(ray.alpha * rayAlpha * 1.45).toFixed(3)})`);
        grad.addColorStop(0.48, `rgba(${pal.rayMid}, ${(ray.alpha * rayAlpha).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx!.fillStyle = grad;
        ctx!.beginPath();
        ctx!.moveTo(xTop - ray.w * 0.5, 0);
        ctx!.lineTo(xTop + ray.w * 0.5, 0);
        ctx!.lineTo(xBot + ray.w * 1.3, height);
        ctx!.lineTo(xBot - ray.w * 1.3, height);
        ctx!.closePath();
        ctx!.fill();
      }
      ctx!.restore();
    }

    if (dive.active && t < 1.12) {
      const p = easeOutQuart(t / 1.05);
      const lineY = lerp(height * 0.98, -100, p);
      const fade = 1 - easeInOutSine(t / 1.12);

      const topWash = ctx!.createLinearGradient(0, Math.max(0, lineY - 240), 0, Math.max(4, lineY + 64));
      topWash.addColorStop(0, `rgba(${pal.washTop}, ${(fade * 0.58).toFixed(3)})`);
      topWash.addColorStop(0.55, `rgba(${pal.washMid}, ${(fade * 0.36).toFixed(3)})`);
      topWash.addColorStop(1, 'rgba(0, 82, 255, 0)');
      ctx!.fillStyle = topWash;
      ctx!.fillRect(0, 0, width, Math.max(0, lineY + 64));

      ctx!.save();
      ctx!.beginPath();
      for (let x = 0; x <= width; x += 24) {
        const wave = Math.sin(x * 0.011 + t * 9) * 11 + Math.cos(x * 0.023 - t * 6) * 5;
        const slantY = (x / width - 0.5) * -42;
        const y = lineY + wave + slantY;
        if (x === 0) ctx!.moveTo(x, y);
        else ctx!.lineTo(x, y);
      }
      ctx!.strokeStyle = `rgba(${pal.waterLine}, ${(fade * 0.88).toFixed(3)})`;
      ctx!.lineWidth = 2.6;
      ctx!.stroke();

      ctx!.strokeStyle = `rgba(${pal.rippleOuter}, ${(fade * 0.45).toFixed(3)})`;
      ctx!.lineWidth = 8;
      ctx!.stroke();
      ctx!.restore();
    }

    if (dive.active && t >= 0.85 && t < 3.1) {
      const shimmerEnv = Math.sin(clamp01((t - 0.85) / 2.25) * Math.PI);
      ctx!.save();
      for (let k = 0; k < 4; k++) {
        const yBase = height * (0.26 + k * 0.16) + Math.sin(t * 2.1 + k * 1.7) * 16;
        ctx!.beginPath();
        for (let x = 0; x <= width; x += 30) {
          const wy = yBase + Math.sin(x * 0.012 + t * 3.4 + k) * 8;
          if (x === 0) ctx!.moveTo(x, wy);
          else ctx!.lineTo(x, wy);
        }
        ctx!.strokeStyle = `rgba(${pal.bubbleStroke}, ${(shimmerEnv * 0.12).toFixed(3)})`;
        ctx!.lineWidth = 1.6;
        ctx!.stroke();
      }
      ctx!.restore();
    }

    for (let i = 0; i < waterRipples.length; i++) {
      const wr = waterRipples[i];
      ctx!.save();
      ctx!.beginPath();
      const steps = 64;
      for (let s = 0; s <= steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const wobble = Math.sin(a * wr.wobbleFreq + time * 2.2 + wr.phase) * wr.wobbleAmp;
        const rr = wr.r + wobble;
        const rx = wr.x + Math.cos(a) * rr * 1.18;
        const ry = wr.y + Math.sin(a) * rr * 0.84;
        if (s === 0) ctx!.moveTo(rx, ry);
        else ctx!.lineTo(rx, ry);
      }
      ctx!.closePath();
      ctx!.strokeStyle = `rgba(${pal.rippleOuter}, ${(wr.alpha * 0.24).toFixed(3)})`;
      ctx!.lineWidth = 8;
      ctx!.stroke();

      ctx!.strokeStyle = `rgba(${pal.rippleCore}, ${(wr.alpha * 0.72).toFixed(3)})`;
      ctx!.lineWidth = 1.5;
      ctx!.stroke();

      if (wr.isPrimary && wr.alpha > 0.28) {
        ctx!.beginPath();
        ctx!.ellipse(wr.x, wr.y, wr.r * 0.86, wr.r * 0.62, 0, 0, Math.PI * 2);
        ctx!.strokeStyle = `rgba(${pal.accentRing}, ${((wr.alpha - 0.28) * 0.55).toFixed(3)})`;
        ctx!.lineWidth = 1;
        ctx!.stroke();
      }
      ctx!.restore();
    }

    for (let i = 0; i < plungeBubbles.length; i++) {
      const pb = plungeBubbles[i];
      const a = Math.max(0, pb.life);
      if (pb.isMist) {
        ctx!.fillStyle = `rgba(${pal.bubbleStroke}, ${(a * 0.3).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.arc(pb.x, pb.y, pb.r * 0.65, 0, Math.PI * 2);
        ctx!.fill();
      } else {
        ctx!.strokeStyle = `rgba(${pal.bubbleStroke}, ${(a * 0.56).toFixed(3)})`;
        ctx!.lineWidth = 1.05;
        ctx!.beginPath();
        ctx!.arc(pb.x, pb.y, pb.r, 0, Math.PI * 2);
        ctx!.stroke();

        ctx!.fillStyle = `rgba(${pal.bubbleGlint}, ${(a * 0.78).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.arc(pb.x - pb.r * 0.32, pb.y - pb.r * 0.32, Math.max(0.6, pb.r * 0.24), 0, Math.PI * 2);
        ctx!.fill();
      }
    }
  }

  function renderFrame() {
    const pal = getPalette();
    ctx!.clearRect(0, 0, width, height);

    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      ctx!.beginPath();
      ctx!.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx!.strokeStyle = `rgba(${pal.bubbleStroke}, ${b.alpha.toFixed(3)})`;
      ctx!.lineWidth = 0.9;
      ctx!.stroke();
      ctx!.fillStyle = `rgba(${pal.bubbleGlint}, ${(b.alpha * 1.35).toFixed(3)})`;
      ctx!.beginPath();
      ctx!.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, Math.max(0.5, b.r * 0.22), 0, Math.PI * 2);
      ctx!.fill();
    }

    renderDiveCinematics();

    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      ctx!.save();
      ctx!.beginPath();
      ctx!.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx!.strokeStyle = `rgba(${pal.rippleOuter}, ${(sw.alpha * 0.65).toFixed(3)})`;
      ctx!.lineWidth = 1.5;
      ctx!.stroke();

      if (sw.alpha > 0.3) {
        ctx!.beginPath();
        ctx!.arc(sw.x, sw.y, Math.max(2, sw.r * 0.72), 0, Math.PI * 2);
        ctx!.strokeStyle = `rgba(${pal.accentRing}, ${((sw.alpha - 0.3) * 0.8).toFixed(3)})`;
        ctx!.lineWidth = 1.1;
        ctx!.stroke();
      }
      ctx!.restore();
    }

    if (pointer.vortexRadiusVisual > 1.5) {
      const r = pointer.vortexRadiusVisual;
      const a = Math.min(0.85, (r / 42) * 0.85);
      ctx!.save();
      ctx!.translate(pointer.x, pointer.y);
      ctx!.rotate(time * 0.9);
      ctx!.strokeStyle = `rgba(${pal.rippleOuter}, ${a.toFixed(3)})`;
      ctx!.lineWidth = 1.3;
      ctx!.beginPath();
      ctx!.moveTo(0, -r);
      ctx!.lineTo(r, 0);
      ctx!.lineTo(0, r);
      ctx!.lineTo(-r, 0);
      ctx!.closePath();
      ctx!.stroke();

      ctx!.strokeStyle = `rgba(${pal.accentRing}, ${(a * 0.8).toFixed(3)})`;
      ctx!.beginPath();
      ctx!.moveTo(-r - 9, 0);
      ctx!.lineTo(r + 9, 0);
      ctx!.moveTo(0, -r - 9);
      ctx!.lineTo(0, r + 9);
      ctx!.stroke();
      ctx!.restore();
    }

    const tDive = dive.elapsed;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const e = p.energy;

      let revealMul = 1;
      if (dive.active && !p.isAmbient) {
        const mistBase = clamp01((tDive - 0.75) / 1.1) * 0.22;
        const crystalIn = clamp01((tDive - p.condenseAt) / 0.85);
        revealMul = Math.min(1, mistBase + easeInOutSine(crystalIn) * 0.88);
      }
      if (revealMul < 0.02) continue;

      let r: number;
      let g: number;
      let b: number;
      let alpha: number;
      if (p.isLimeDot) {
        r = Math.round(lerp(pal.cadenceColor[0], 255, e * 0.35));
        g = Math.round(lerp(pal.cadenceColor[1], 255, e * 0.35));
        b = Math.round(lerp(pal.cadenceColor[2], 240, e * 0.35));
        alpha = (p.isAmbient ? 0.35 + e * 0.5 : 0.95) * revealMul;
      } else {
        let br: number;
        let bg: number;
        let bb: number;
        if (p.vGrad < 0.52) {
          const t = p.vGrad / 0.52;
          br = lerp(pal.topColor[0], pal.midColor[0], t);
          bg = lerp(pal.topColor[1], pal.midColor[1], t);
          bb = lerp(pal.topColor[2], pal.midColor[2], t);
        } else {
          const t = (p.vGrad - 0.52) / 0.48;
          br = lerp(pal.midColor[0], pal.botColor[0], t);
          bg = lerp(pal.midColor[1], pal.botColor[1], t);
          bb = lerp(pal.midColor[2], pal.botColor[2], t);
        }
        r = Math.round(lerp(br, pal.hotColor[0], e * 0.85));
        g = Math.round(lerp(bg, pal.hotColor[1], e * 0.85));
        b = Math.round(lerp(bb, pal.hotColor[2], e * 0.85));
        alpha = (p.isAmbient ? 0.22 + e * 0.55 : 0.88 + e * 0.12) * revealMul;
      }

      if (e > 0.36 && !p.isAmbient) {
        const haloColor = p.isLimeDot ? pal.cadenceHalo : pal.halo;
        ctx!.fillStyle = `rgba(${haloColor}, ${((e - 0.36) * 0.24 * revealMul).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.size * 2.8, 0, Math.PI * 2);
        ctx!.fill();
      }

      ctx!.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;

      if (p.isShard) {
        const s = p.size + e * 0.95;
        const c = Math.cos(p.angle);
        const sn = Math.sin(p.angle);
        const lx = c * s * 1.45;
        const ly = sn * s * 1.45;
        const sx = -sn * s * 0.62;
        const sy = c * s * 0.62;
        ctx!.beginPath();
        ctx!.moveTo(p.x + lx, p.y + ly);
        ctx!.lineTo(p.x + sx, p.y + sy);
        ctx!.lineTo(p.x - lx, p.y - ly);
        ctx!.lineTo(p.x - sx, p.y - sy);
        ctx!.closePath();
        ctx!.fill();
      } else {
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.size + e * 0.45, 0, Math.PI * 2);
        ctx!.fill();
      }
    }
  }

  renderOnce = renderFrame;

  function shouldRunLoop() {
    return !isPaused && !isOffscreen && !document.hidden;
  }

  function startLoopIfNeeded() {
    if (shouldRunLoop() && !rafId) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function loop() {
    if (!shouldRunLoop()) {
      rafId = null;
      return;
    }
    time += 0.016;
    stepPhysics();
    renderFrame();
    rafId = requestAnimationFrame(loop);
  }

  function updateMotionButton() {
    if (motionBtn) {
      motionBtn.textContent = isPaused ? '恢复动效' : '暂停动效';
    }
  }

  function markCanvasInteracted() {
    if (hasInteractedCanvas) return;
    hasInteractedCanvas = true;
    discoverCue?.classList.add('is-settled');
  }

  function getLocalPos(e: PointerEvent) {
    const rect = canvas!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointermove', (e) => {
    const pos = getLocalPos(e);
    if (pointer.active) {
      pointer.vx = pos.x - pointer.x;
      pointer.vy = pos.y - pointer.y;
    }
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.active = true;
    markCanvasInteracted();
  });

  canvas.addEventListener('pointerdown', (e) => {
    const pos = getLocalPos(e);
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.active = true;
    pointer.down = true;
    pointer.downAt = performance.now();
    pointer.vortexActive = false;
    markCanvasInteracted();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  });

  function releasePointer(e: PointerEvent) {
    if (!pointer.down) return;
    const heldMs = performance.now() - pointer.downAt;
    const wasVortex = pointer.vortexActive;
    pointer.down = false;
    pointer.vortexActive = false;

    if (!isPaused) {
      if (wasVortex) {
        triggerShockwave(pointer.x, pointer.y, 16.0);
        audio.playShatter(true);
      } else if (heldMs <= 220) {
        triggerShockwave(pointer.x, pointer.y, 12.5);
        audio.playShatter(false);
      }
    }
    if (e.pointerType === 'touch') pointer.active = false;
  }

  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('pointerleave', () => {
    if (!pointer.down) pointer.active = false;
  });

  // Skip dive button & Escape key
  skipDiveBtn?.addEventListener('click', () => {
    finishDiveImmediately();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dive.active) {
      finishDiveImmediately();
    }
  });

  motionBtn?.addEventListener('click', () => {
    isPaused = !isPaused;
    updateMotionButton();
    if (!isPaused) startLoopIfNeeded();
    else stopLoop();
  });

  replayBtn?.addEventListener('click', () => {
    audio.unlock();
    sampleWordParticles(true, true);
    if (isPaused) {
      isPaused = false;
      updateMotionButton();
    }
    startLoopIfNeeded();
  });

  // Pause rendering when tab hidden or hero off-screen to protect battery & low-end devices
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else startLoopIfNeeded();
  });

  if ('IntersectionObserver' in window) {
    const heroIo = new IntersectionObserver(
      (entries) => {
        isOffscreen = !entries[0]?.isIntersecting;
        if (isOffscreen) stopLoop();
        else startLoopIfNeeded();
      },
      { threshold: 0.02 }
    );
    heroIo.observe(stage);
  }

  updateMotionButton();

  let resizeTimer: number | null = null;
  const ro = new ResizeObserver(() => {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      sampleWordParticles(false, false);
      renderFrame();
    }, 120);
  });
  ro.observe(stage);

  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    sampleWordParticles(!prefersReduced, false);
    renderFrame();
    startLoopIfNeeded();
  });
}
