import type { BgmTrack } from '../config/site';
import { P3RAudioController } from './p3r-audio';

export function setupDeck(tracks: readonly BgmTrack[]) {
  const deck = document.getElementById('audio-deck')!;
  const panel = document.getElementById('deck-panel')!;
  const orb = document.getElementById('deck-play-btn')!;
  const status = document.getElementById('deck-status')!;
  const number = document.getElementById('deck-index')!;
  const time = document.getElementById('deck-time')!;
  const progress = document.getElementById('deck-progress')!;
  const bars = deck.querySelectorAll('i');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bins = new Uint8Array(128);
  const bands = [1, 2, 4, 9, 18];
  let hideTimer = 0;
  let tick = 0;

  function updateMeter() {
    const seconds = Math.floor(audio.elapsed);
    const label = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
    if (time.textContent !== label) time.textContent = label;
    if (!panel.hidden) {
      const fraction = audio.duration > 0 ? Math.min(1, audio.elapsed / audio.duration) : 0;
      progress.style.transform = 'scaleX(' + fraction + ')';
    }
    if (!reduced.matches && panel.hidden && !document.hidden) {
      audio.sampleLevels(bins);
      bars.forEach((bar, i) => {
        bar.style.transform = 'scaleY(' + (0.24 + bins[bands[i]] / 330) + ')';
      });
    }
  }

  const audio = new P3RAudioController(tracks, state => {
    const playing = state.playbackStatus === 'playing';
    const active = playing || state.playbackStatus === 'loading';
    deck.dataset.state = state.playbackStatus;
    orb.setAttribute('aria-label', (active ? '暂停' : '播放') + ' · ' + state.track.title);
    if (status.textContent !== state.statusText) status.textContent = state.statusText;
    number.textContent = state.track.index;
    clearInterval(tick);
    updateMeter();
    if (playing) tick = window.setInterval(updateMeter, 100);
  });

  function open() {
    clearTimeout(hideTimer);
    panel.hidden = false;
    updateMeter();
    orb.setAttribute('aria-expanded', 'true');
  }
  function close() {
    clearTimeout(hideTimer);
    panel.hidden = true;
    orb.setAttribute('aria-expanded', 'false');
  }
  deck.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') open(); });
  deck.addEventListener('pointerleave', e => {
    if (e.pointerType === 'mouse') hideTimer = window.setTimeout(() => {
      if (!deck.querySelector(':focus-visible')) close();
    }, 300);
  });
  deck.addEventListener('focusin', open);
  deck.addEventListener('focusout', e => {
    if (!deck.contains(e.relatedTarget as Node | null)) close();
  });
  document.addEventListener('pointerdown', e => {
    if (!deck.contains(e.target as Node)) close();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) {
      if (deck.contains(document.activeElement)) orb.focus({ preventScroll: true });
      close();
    }
  });

  // A touch opens the deck first, so browsing the controls never pauses the track.
  let openingTap = false;
  orb.addEventListener('pointerdown', e => { openingTap = e.pointerType !== 'mouse' && panel.hidden; });
  orb.addEventListener('click', e => {
    open();
    if (openingTap && e.detail) audio.retryAutoplay();
    else void audio.togglePlay();
    openingTap = false;
  });
  document.getElementById('deck-prev')!.addEventListener('click', () => audio.step(-1));
  document.getElementById('deck-next')!.addEventListener('click', () => audio.step(1));

  function unlock(e: Event) {
    audio.unlock();
    if (!deck.contains(e.target as Node)) audio.retryAutoplay();
  }
  window.addEventListener('click', unlock, { capture: true });
  window.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') unlock(e);
  });
  // Never hold up a user gesture or a returning visit. A first visit may
  // briefly wait for the worker so the initial stream doubles as the cache fill.
  const worker = navigator.serviceWorker;
  if (!worker || worker.controller || !import.meta.env.PROD) {
    void audio.play();
  } else {
    const start = () => {
      if (deck.dataset.state === 'idle') void audio.play();
    };
    const fallback = window.setTimeout(start, 500);
    worker.addEventListener('controllerchange', () => {
      clearTimeout(fallback);
      if (deck.dataset.state === 'idle') start();
      else worker.controller?.postMessage('prepare-after-start');
    }, { once: true });
  }
  return audio;
}
