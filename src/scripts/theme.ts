export type ThemeMode = 'day' | 'night';
export type ThemeSource = 'auto' | 'manual';

export interface ThemeState {
  mode: ThemeMode;
  source: ThemeSource;
}

const STORAGE_KEY = 'coda-theme';

/** Common daytime window: 06:00 - 17:59 -> day; 18:00 - 05:59 -> night */
export function getTimeBasedTheme(date = new Date()): ThemeMode {
  const hour = date.getHours();
  return hour >= 6 && hour < 18 ? 'day' : 'night';
}

export function readStoredOverride(): ThemeMode | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === 'day' || val === 'night' ? val : null;
  } catch {
    return null;
  }
}

export function getResolvedThemeState(): ThemeState {
  const override = readStoredOverride();
  if (override) return { mode: override, source: 'manual' };
  return { mode: getTimeBasedTheme(), source: 'auto' };
}

function applyThemeToDocument(state: ThemeState) {
  const root = document.documentElement;
  root.dataset.theme = state.mode;
  root.dataset.themeSource = state.source;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', state.mode === 'day' ? 'light' : 'dark');
  }
}

function syncToggleButtons(state: ThemeState) {
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]');
  buttons.forEach((btn) => {
    const mainEl = btn.querySelector<HTMLElement>('[data-theme-main]');
    const subEl = btn.querySelector<HTMLElement>('[data-theme-sub]');
    const sunIcon = btn.querySelector<SVGElement>('[data-icon-sun]');
    const moonIcon = btn.querySelector<SVGElement>('[data-icon-moon]');

    const isDay = state.mode === 'day';
    const nextLabel = isDay ? '切换到黑夜模式' : '切换到白天模式';
    btn.setAttribute('aria-label', `${isDay ? '当前为白天模式' : '当前为黑夜模式'}，点击${nextLabel}`);
    btn.title = state.source === 'auto' ? '当前按系统时间自动切换（06:00 昼 / 18:00 夜），点击可手动切换' : '当前为手动模式，再次切回当前时段即恢复自动';

    if (mainEl) mainEl.textContent = isDay ? '白天 · DAY' : '黑夜 · NIGHT';
    if (subEl) subEl.textContent = state.source === 'auto' ? '自动时段 · 点击切换' : '手动锁定 · 点击切换';
    if (sunIcon) sunIcon.style.display = isDay ? 'block' : 'none';
    if (moonIcon) moonIcon.style.display = isDay ? 'none' : 'block';
  });
}

export function initThemeController(onChange?: (state: ThemeState) => void) {
  let state = getResolvedThemeState();
  applyThemeToDocument(state);
  syncToggleButtons(state);

  const notify = () => {
    applyThemeToDocument(state);
    syncToggleButtons(state);
    onChange?.(state);
  };

  // Bind all theme toggle buttons on the page
  document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]').forEach((btn) => {
    if (btn.dataset.themeBound === 'true') return;
    btn.dataset.themeBound = 'true';
    btn.addEventListener('click', () => {
      const target: ThemeMode = state.mode === 'day' ? 'night' : 'day';
      const natural = getTimeBasedTheme();
      try {
        // Per Modern Web Guidance: if target matches current natural time-of-day, clear override to resume auto
        if (target === natural) {
          localStorage.removeItem(STORAGE_KEY);
          state = { mode: natural, source: 'auto' };
        } else {
          localStorage.setItem(STORAGE_KEY, target);
          state = { mode: target, source: 'manual' };
        }
      } catch {
        state = { mode: target, source: target === natural ? 'auto' : 'manual' };
      }
      notify();
    });
  });

  // Sync across tabs
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return;
    state = getResolvedThemeState();
    notify();
  });

  // Auto-switch across 06:00 / 18:00 boundary when in auto mode
  window.setInterval(() => {
    if (state.source !== 'auto') return;
    const natural = getTimeBasedTheme();
    if (natural !== state.mode) {
      state = { mode: natural, source: 'auto' };
      notify();
    }
  }, 60_000);

  return {
    getState: () => state
  };
}
