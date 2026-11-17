/**
 * Theme store: one source of truth (src/config/themes.json) for CSS variables and 3D uniforms.
 * `?theme=maison|emerald|ruby` picks a theme; the choice is remembered for the session (try/catch,
 * storage may be blocked). Surfaces (dark, light, wine) become `--dark-bg`, `--light-fg` and so on;
 * the active surface is mapped to `--bg`, `--fg`... by `html[data-surface]` in index.css.
 */
import data from '../config/themes.json';

export type ThemeId = keyof typeof data.themes;
export type Theme = (typeof data.themes)['maison'];
export type SurfaceId = 'dark' | 'light' | 'wine';
export type Surface = Theme['surfaces']['dark'];
export type WorldId = keyof Theme['worlds'];
export type World = Theme['worlds']['name'];

const KEY = 'ih.theme';
const ids = data.order as ThemeId[];
const listeners = new Set<() => void>();
let current: ThemeId = data.default as ThemeId;

function readInitial(): ThemeId {
  try {
    const q = new URLSearchParams(window.location.search).get('theme');
    if (q && (ids as string[]).includes(q)) return q as ThemeId;
  } catch {
    /* ignore */
  }
  try {
    const s = sessionStorage.getItem(KEY);
    if (s && (ids as string[]).includes(s)) return s as ThemeId;
  } catch {
    /* storage blocked */
  }
  return data.default as ThemeId;
}

function apply(id: ThemeId) {
  const t = data.themes[id];
  const st = document.documentElement.style;
  for (const [sid, s] of Object.entries(t.surfaces)) {
    for (const [k, v] of Object.entries(s)) st.setProperty(`--${sid}-${kebab(k)}`, v);
  }
  for (const [k, v] of Object.entries(t.brand)) st.setProperty(`--brand-${kebab(k)}`, v);
  // the messenger screen inside the story phone (shared by every theme)
  for (const [k, v] of Object.entries(data.phone)) st.setProperty(`--phone-${kebab(k)}`, v);
  document.documentElement.dataset.theme = id;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', t.surfaces.dark.bg);
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

export function initTheme(): ThemeId {
  current = readInitial();
  try {
    sessionStorage.setItem(KEY, current);
  } catch {
    /* ignore */
  }
  apply(current);
  return current;
}

export function setTheme(id: ThemeId) {
  if (id === current || !(ids as string[]).includes(id)) return;
  current = id;
  try {
    sessionStorage.setItem(KEY, id);
  } catch {
    /* ignore */
  }
  apply(id);
  listeners.forEach((l) => l());
}

/** a small swatch of a theme (menu "Look" chips) */
export function themeSwatch(id: ThemeId): string {
  const t = data.themes[id];
  return `conic-gradient(from 210deg, ${t.surfaces.dark.bg} 0 30%, ${t.brand.wine} 0 62%, ${t.brand.gold} 0 100%)`;
}

export const getThemeId = () => current;
export const getTheme = (): Theme => data.themes[current];
export const themeIds = ids;
export const themeLabel = (id: ThemeId) => data.themes[id].label;

export function subscribeTheme(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** CSS background of a surface or a world, for the DOM backdrop (2d tier, sections). */
export function backdropCss(key: string): string {
  const t = getTheme();
  if (key.startsWith('w:')) {
    const w = t.worlds[key.slice(2) as WorldId] ?? t.worlds.name;
    return `radial-gradient(78% 72% at 50% 46%, ${w.center} 0%, ${mix(w.center, w.edge, 0.55)} 46%, ${w.edge} 100%)`;
  }
  const s = t.surfaces[key as SurfaceId] ?? t.surfaces.dark;
  // run 3 (QA-29): the light chapters stay clean ivory to their edges (a khaki mix made them read beige)
  if (key === 'light') return `radial-gradient(120% 80% at 50% 0%, ${s.raised} 0%, ${s.bg} 60%, ${mix(s.bg, s.line, 0.5)} 100%)`;
  return `radial-gradient(110% 70% at 50% 0%, ${s.raised} 0%, ${s.bg} 60%, ${mix(s.bg, '#000000', 0.35)} 100%)`;
}

/** Surface the text should use over a backdrop key. */
export function surfaceOf(key: string): SurfaceId {
  if (key.startsWith('w:')) {
    const w = getTheme().worlds[key.slice(2) as WorldId];
    return (w?.surface as SurfaceId) ?? 'dark';
  }
  return (key as SurfaceId) || 'dark';
}

/** the messenger palette of the story phone (themes.json "phone") */
export const phonePalette = data.phone;

/** Linear mix of two #rrggbb colours (sRGB space; used for gradient midpoints only). */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p: number, s: number) => (p >> s) & 255;
  const m = (s: number) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return `#${((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1)}`;
}
