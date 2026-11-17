import { useLocation } from 'react-router';
import en from '../content/en.json';
import hi from '../content/hi.json';
import config from '../config/site.config.json';

export type Content = typeof en;
// compile-time check that Hindi has exactly the English shape
const hiTyped: Content = hi;

const CONTENT: Record<string, Content> = { en, hi: hiTyped };
export const AVAILABLE = config.languages.filter((l) => l.available).map((l) => l.code);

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

export function contentFor(lang: string): Content {
  return CONTENT[lang] ?? en;
}

export function useLang() {
  const { pathname } = useLocation();
  const lang = langFromPath(pathname);
  return { lang, c: CONTENT[lang] ?? en, bare: barePath(pathname), to: (p: string) => localePath(lang, p) };
}

export function fill(s: string, vars: Record<string, string>) {
  return s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
}

export { config };
