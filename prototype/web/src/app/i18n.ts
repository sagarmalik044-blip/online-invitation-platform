import { useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import en from '../content/en.json';
import config from '../config/site.config.json';

export type Content = typeof en;

/**
 * The default language's words come with the first load; every other language is its own chunk, fetched when a
 * page in it is opened (main.tsx waits for it before the first render; a page change waits for it under its cover,
 * RouteTransition; a link warms it on hover or focus, TLink). This keeps the homepage's first-load JavaScript inside
 * its budget as languages are added (FRONTEND_ARCHITECTURE §8, 2026-12-06). The loader's type is also the
 * compile-time check that each language has exactly the English shape.
 */
const LOADERS: Record<string, () => Promise<{ default: Content }>> = {
  hi: () => import('../content/hi.json'),
};
const CONTENT: Record<string, Content> = { [config.defaultLanguage]: en };
const pending: Record<string, Promise<void>> = {};
let version = 0;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
const getVersion = () => version;

export const AVAILABLE = config.languages.filter((l) => l.available).map((l) => l.code);

/** Fetches a language's words if they are not here yet (null: already here, or no such language). */
export function loadLang(lang: string): Promise<void> | null {
  if (CONTENT[lang] || !LOADERS[lang]) return null;
  return (pending[lang] ??= LOADERS[lang]().then((m) => {
    CONTENT[lang] = m.default;
    version++;
    subs.forEach((f) => f());
  }));
}

export function langFromPath(pathname: string): string {
  const seg = pathname.split('/')[1] ?? '';
  return AVAILABLE.includes(seg) && seg !== config.defaultLanguage ? seg : config.defaultLanguage;
}

/** path without the locale prefix, always starting with '/' */
export function barePath(pathname: string): string {
  const lang = langFromPath(pathname);
  if (lang === config.defaultLanguage) return pathname || '/';
  const rest = pathname.slice(lang.length + 1);
  return rest === '' ? '/' : rest;
}

export function localePath(lang: string, path: string): string {
  if (lang === config.defaultLanguage) return path;
  return `/${lang}${path === '/' ? '' : path}`;
}

/** A language's words; the default language's until that language has arrived (then `useLang` re-renders). */
export function contentFor(lang: string): Content {
  return CONTENT[lang] ?? en;
}

export function useLang() {
  const { pathname } = useLocation();
  // re-render when a language's words arrive
  useSyncExternalStore(subscribe, getVersion, getVersion);
  const lang = langFromPath(pathname);
  if (!CONTENT[lang]) void loadLang(lang);
  return { lang, c: CONTENT[lang] ?? en, bare: barePath(pathname), to: (p: string) => localePath(lang, p) };
}

export function fill(s: string, vars: Record<string, string>) {
  return s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
}

export { config };
