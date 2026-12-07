import en from '../../content/site/en.json';
import hi from '../../content/site/hi.json';
import { useLang } from '../../app/i18n';

/** The words of the site's further pages (content/site/*.json), shipped with these pages only. */
export type SiteWords = typeof en;
// compile-time check that Hindi has exactly the English shape
const hiTyped: SiteWords = hi;
const WORDS: Record<string, SiteWords> = { en, hi: hiTyped };

export const useSiteWords = (): SiteWords => WORDS[useLang().lang] ?? en;
