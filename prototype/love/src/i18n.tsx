/* OD-10 / OD-10a — the prototype's languages and dictionaries (R-1: languages are data,
   added or removed in `content/languages.json` without touching a component).

   English is the source dictionary: `src/content/site.json`. Every other launch language is
   its own file `src/content/<code>.json` with the same shape (the typed LOADERS below are the
   compile-time check that each translation has exactly the English shape) and is loaded as a
   separate chunk when it is chosen, so the first-load JavaScript carries English only.
   Structure/geometry/art/price/rating numbers are single-source in site.json: `withSharedData`
   copies them over every loaded translation so a change there reaches all seven at once. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import en from './content/site.json';
import langConfig from './content/languages.json';

export type Content = typeof en;
export type LangCode = 'en' | 'hi' | 'mr' | 'gu' | 'bn' | 'ta' | 'te';
export type Language = { code: LangCode; endonym: string; locale: string; script: string; review: string };

export const LANGUAGES = langConfig.languages as Language[];
export const STORAGE_KEY = 'ih.lang';

const LOADERS: Partial<Record<LangCode, () => Promise<{ default: Content }>>> = {
  hi: () => import('./content/hi.json'),
  mr: () => import('./content/mr.json'),
  gu: () => import('./content/gu.json'),
  bn: () => import('./content/bn.json'),
  ta: () => import('./content/ta.json'),
  te: () => import('./content/te.json'),
};

const DICTS: Partial<Record<LangCode, Content>> = { en };
const pending: Partial<Record<LangCode, Promise<Content>>> = {};

/** Structural values stay single-source in the English dictionary (site.json). */
function withSharedData(d: Content): Content {
  d.hero.stickers = en.hero.stickers;
  d.hero.stickersMobile = en.hero.stickersMobile;
  d.templates.cards.forEach((card, i) => {
    const base = en.templates.cards[i];
    if (base) {
      card.id = base.id;
      card.art = base.art;
    }
  });
  d.plans.cards.forEach((card, i) => {
    const base = en.plans.cards[i];
    if (base) card.id = base.id;
  });
  d.plans.price = en.plans.price;
  d.plans.currencySymbol = en.plans.currencySymbol;
  d.sampleReviews.ratingValue = en.sampleReviews.ratingValue;
  d.sampleReviews.ratingStars = en.sampleReviews.ratingStars;
  d.sampleReviews.items.forEach((item, i) => {
    const base = en.sampleReviews.items[i];
    if (base) item.stars = base.stars;
  });
  d.nav.forEach((item, i) => {
    const base = en.nav[i];
    if (base) item.href = base.href;
  });
  d.footer.columns.forEach((col, i) => {
    const base = en.footer.columns[i];
    col.links.forEach((link, j) => {
      const href = base?.links[j]?.[1];
      if (href) link[1] = href;
    });
  });
  return d;
}

export function storedLang(): LangCode {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && LANGUAGES.some((l) => l.code === saved)) return saved as LangCode;
  } catch {
    /* storage blocked: English */
  }
  return 'en';
}

export function loadLang(code: LangCode): Promise<Content> {
  const ready = DICTS[code];
  if (ready) return Promise.resolve(ready);
  const load = LOADERS[code];
  if (!load) return Promise.reject(new Error(`no dictionary for ${code}`));
  pending[code] ??= load().then(
    (m) => {
      const dict = withSharedData(m.default as Content);
      DICTS[code] = dict;
      delete pending[code];
      return dict;
    },
    (err) => {
      delete pending[code];
      throw err;
    },
  );
  return pending[code]!;
}

/** Warm a language chunk on hover/focus of its option (the click then switches at once). */
export function preloadLang(code: LangCode): void {
  if (DICTS[code] || !LOADERS[code]) return;
  void loadLang(code).catch(() => {});
}

/** Resolves the remembered language before the first render (no flash of English on reload). */
export async function bootLang(): Promise<LangCode> {
  const code = storedLang();
  document.documentElement.lang = code;
  if (code === 'en') return 'en';
  try {
    await loadLang(code);
    return code;
  } catch {
    document.documentElement.lang = 'en';
    return 'en';
  }
}

type LangContextValue = {
  lang: LangCode;
  c: Content;
  setLang: (code: LangCode) => Promise<void>;
};

const LangContext = createContext<LangContextValue>({ lang: 'en', c: en as Content, setLang: async () => {} });

export function useLang(): LangContextValue {
  return useContext(LangContext);
}

export function LangProvider({ initial, children }: { initial: LangCode; children: ReactNode }) {
  const [lang, setLangState] = useState<LangCode>(initial);
  const [c, setC] = useState<Content>(() => DICTS[initial] ?? (en as Content));

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = c.brand.metaTitle;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', c.brand.metaDescription);
  }, [lang, c]);

  const setLang = useCallback(
    async (code: LangCode) => {
      if (code === lang) return;
      try {
        const dict = await loadLang(code);
        setLangState(code);
        setC(dict);
        try {
          window.localStorage.setItem(STORAGE_KEY, code);
        } catch {
          /* storage blocked: the switch still works for this visit */
        }
      } catch {
        /* chunk failed to load: stay on the current language */
      }
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, c, setLang }), [lang, c, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}
