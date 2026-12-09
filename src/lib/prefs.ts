/** Tuỳ chọn hiển thị, lưu riêng trên từng máy */
export type FontScale = 'normal' | 'large' | 'xlarge';
export type Theme = 'auto' | 'light' | 'dark';
export type ViewMode = 'grid' | 'list';
export type SortMode = 'name' | 'best' | 'price-asc' | 'price-desc' | 'newest';

export interface Prefs {
  fontScale: FontScale;
  theme: Theme;
  view: ViewMode;
  sort: SortMode;
  /** Tiếng bíp khi quét mã vạch */
  sound: boolean;
}

const KEY = 'nss-prefs';
const DEFAULT: Prefs = { fontScale: 'normal', theme: 'auto', view: 'grid', sort: 'name', sound: true };

export function loadPrefs(): Prefs {
  try {
    return { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    return DEFAULT;
  }
}

export function savePrefs(p: Prefs) {
  localStorage.setItem(KEY, JSON.stringify(p));
  applyPrefs(p);
}

export function applyPrefs(p: Prefs) {
  const el = document.documentElement;
  el.dataset.fs = p.fontScale;
  el.dataset.theme = p.theme;
  const dark = p.theme === 'dark' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#14532d' : '#16a34a');
}
