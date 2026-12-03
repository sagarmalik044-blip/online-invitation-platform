import en from '../../content/market/en.json';
import hi from '../../content/market/hi.json';
import { useLang } from '../../app/i18n';

/** The words of the templates pages (content/market/*.json), shipped with these pages only. */
export type MarketWords = typeof en;
// compile-time check that Hindi has exactly the English shape
const hiTyped: MarketWords = hi;
const WORDS: Record<string, MarketWords> = { en, hi: hiTyped };

export const wordsFor = (lang: string): MarketWords => WORDS[lang] ?? en;
export const useMarketWords = (): MarketWords => wordsFor(useLang().lang);
