import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useLocation, useNavigate } from 'react-router';
import { config, contentFor, fill, useLang, type Content } from '../../app/i18n';
import { useTier } from '../../app/useTier';
import { isRevealed, onReveal } from '../../app/boot';
import { useSurface } from '../../theme/useSurface';
import { lockScroll, ScrollTrigger } from '../../engine/scroll';
import { Footer } from '../../sections/Footer';
import { KeepScrolling } from '../../sections/KeepScrolling';
import { FORMATS, ITEMS, LANGS, LISTS, STYLES, filterMatch, parseQuery, queryString, searchMatch, tokens, type Item, type ListKey, type Query } from './catalogue';
import { MarketCard, formatName, itemWords, occasionName } from './MarketCard';
import { useMarketWords, wordsFor, type MarketWords } from './words';

const TP = config.templatesPage;
type StyleKey = keyof MarketWords['catalogue']['styles'];
const styleName = (m: MarketWords, s: string) => m.catalogue.styles[s as StyleKey] ?? s;
const langName = (code: string) => LANGS.find((l) => l.code === code)?.name ?? code;

/** The words a design is found by, in the page's language and in English (FR-MKT-02). */
function wordsOf(c: Content, m: MarketWords, en: Content, men: MarketWords, it: Item): string[] {
  const w = itemWords(m, it);
  const we = itemWords(men, it);
  return [
    w.name,
    w.line,
    we.name,
    occasionName(c, it.occasion),
    occasionName(en, it.occasion),
    styleName(m, it.style),
    styleName(men, it.style),
    ...it.formats.map((f) => formatName(m, f)),
    ...it.languages.map(langName),
  ].flatMap(tokens);
}

/** The filter groups, used in the side column and in the phone's sheet (`idp` keeps their ids apart). */
function Filters({ idp, query, set }: { idp: string; query: Query; set: (q: Partial<Query>) => void }) {
  const { c } = useLang();
  const m = useMarketWords();
  const k = m.market;
  const occasions = Object.keys(c.templates);
  const groups: { key: ListKey; title: string; options: { v: string; label: string; lang?: string }[] }[] = [
    { key: 'occasion', title: k.occasion, options: occasions.map((o) => ({ v: o, label: occasionName(c, o) })) },
    { key: 'language', title: k.language, options: LANGS.map((l) => ({ v: l.code, label: l.name, lang: l.code })) },
    { key: 'style', title: k.style, options: STYLES.map((s) => ({ v: s, label: styleName(m, s) })) },
    { key: 'format', title: k.format, options: FORMATS.map((f) => ({ v: f, label: formatName(m, f) })) },
  ];
  const toggle = (key: ListKey, v: string) => {
    const cur = query[key];
    set({ [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] } as Partial<Query>);
  };
  return (
    <div className="mk-filters">
      {groups.map((g) => (
        <fieldset key={g.key} className="mk-group">
          <legend className="mk-legend">{g.title}</legend>
          <div className="mk-opts">
            {g.options.map((o) => (
              <label key={o.v} className="caps-occ-opt mk-opt">
                <input id={`${idp}-${g.key}-${o.v}`} type="checkbox" checked={query[g.key].includes(o.v)} onChange={() => toggle(g.key, o.v)} />
                <span lang={o.lang}>{o.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {/* prices come from admin (R-1); the range filter waits for them (WIREFRAMES §2, FR-MKT-03) */}
      <fieldset className="mk-group" disabled aria-describedby={`${idp}-price-note`}>
        <legend className="mk-legend">{k.priceGroup}</legend>
        <p id={`${idp}-price-note`} className="mk-hint">
          {k.priceNote}
        </p>
      </fieldset>
    </div>
  );
}

/**
 * Templates marketplace (E02; WIREFRAMES §2; FR-MKT-01 to 03 and 06, all from the build prompt): a search that
 * forgives a typo, filters by occasion, language, style and format (combinable, kept in the address so a filtered
 * list can be shared; the price range waits for prices from admin), chips for every active filter, an order
 * (the catalogue's own or by name; never a popularity order without real data), the designs as printed cards, more
 * on demand, and an empty state that offers occasions. On phones the filters open in a sheet. The designs are
 * placeholders until the marketplace is connected; the page says so.
 */
export function Templates() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const location = useLocation();
  const navigate = useNavigate();
  const root = useRef<HTMLElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const surface = useSurface('templatesPage');
  const m = useMarketWords();
  const k = m.market;
  // the filters live here and are written to the address at once; the address is read back when it changes from
  // outside (back and forward, a shared link). Reading them only from the address lagged a render behind a click,
  // so a ticked box unticked for a frame (found by the page check, 2026-12-03)
  const [query, setQ] = useState(() => parseQuery(location.search));
  useEffect(() => setQ(parseQuery(location.search)), [location.search]);
  const [text, setText] = useState(query.q);
  const [count, setCount] = useState(TP.pageSize);
  const [sheetOpen, setSheetOpen] = useState(false);

  const setQuery = (next: Partial<Query>) => {
    const q = { ...query, ...next };
    setQ(q);
    navigate({ pathname: location.pathname, search: queryString(q) }, { replace: true });
  };

  // the search box follows the address (chips, clear all) and writes to it a moment after typing stops
  useEffect(() => setText(query.q), [query.q]);
  useEffect(() => {
    if (text === query.q) return;
    const id = window.setTimeout(() => setQuery({ q: text }), 250);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  useEffect(() => setCount(TP.pageSize), [location.search]);

  const en = contentFor('en');
  const men = wordsFor('en');
  const words = useMemo(() => new Map(ITEMS.map((it) => [it.slug, wordsOf(c, m, en, men, it)])), [c, m, en, men]);
  const results = useMemo(() => {
    const r = ITEMS.filter((it) => filterMatch(it, query) && searchMatch(words.get(it.slug) ?? [], query.q, TP.searchTypos));
    if (query.sort === 'name') return [...r].sort((a, b) => itemWords(m, a).name.localeCompare(itemWords(m, b).name, lang));
    return r;
  }, [query, words, m, lang]);
  const visible = results.slice(0, count);

  const chips: { key: ListKey | 'q'; v: string; label: string }[] = [
    ...(query.q ? [{ key: 'q' as const, v: query.q, label: `“${query.q}”` }] : []),
    ...LISTS.flatMap((key) =>
      query[key].map((v) => ({
        key,
        v,
        label: key === 'occasion' ? occasionName(c, v) : key === 'language' ? langName(v) : key === 'style' ? styleName(m, v) : formatName(m, v),
      })),
    ),
  ];
  const activeCount = chips.length;
  const clearAll = () => setQuery({ q: '', occasion: [], language: [], style: [], format: [] });
  const removeChip = (ch: (typeof chips)[number]) =>
    ch.key === 'q' ? setQuery({ q: '' }) : setQuery({ [ch.key]: query[ch.key].filter((x) => x !== ch.v) } as Partial<Query>);

  // first visit: the title and the words rise after the opening; a page reached by a page change is shown composed
  useLayoutEffect(() => {
    if (tier === 'static' || isRevealed()) return;
    const el = root.current!;
    const lines = el.querySelectorAll('.mk-head .ln-i');
    const fades = el.querySelectorAll('[data-mk-fade]');
    gsap.set(lines, { yPercent: 112, rotate: 4 });
    gsap.set(fades, { opacity: 0, y: 16 });
    const un = onReveal(() => {
      gsap
        .timeline({ delay: 0.55 })
        .to(lines, { yPercent: 0, rotate: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08 })
        .to(fades, { opacity: 1, y: 0, duration: 0.85, ease: 'expo.out', stagger: 0.07 }, 0.3);
    });
    return () => {
      un();
      gsap.killTweensOf([lines, fades]);
      gsap.set([lines, fades], { clearProps: 'transform,opacity,visibility' });
    };
  }, [tier, lang]);

  // cards that come into the list rise one after another (on the first visit after the opening); the rest stay put
  useLayoutEffect(() => {
    const ul = grid.current;
    if (!ul) return;
    const cards = Array.from(ul.querySelectorAll<HTMLElement>('[data-slug]'));
    const prev = seen.current;
    seen.current = new Set(cards.map((e) => e.dataset.slug ?? ''));
    if (prev) requestAnimationFrame(() => ScrollTrigger.refresh());
    if (tier === 'static') return;
    const fresh = prev ? cards.filter((e) => !prev.has(e.dataset.slug ?? '')) : isRevealed() ? [] : cards;
    if (!fresh.length) return;
    const from = { opacity: 0, y: 28 };
    const to = { opacity: 1, y: 0, duration: 0.7, ease: 'expo.out', stagger: 0.045, clearProps: 'opacity,transform' };
    let un = () => {};
    if (prev) gsap.fromTo(fresh, from, to);
    else {
      gsap.set(fresh, from);
      un = onReveal(() => gsap.to(fresh, { ...to, delay: 0.75 }));
    }
    return () => {
      un();
      gsap.killTweensOf(fresh);
      gsap.set(fresh, { clearProps: 'opacity,transform' });
    };
  }, [results, count, tier]);

  // more designs load on their own when the button comes near the screen (it stays for keyboard and static use)
  useEffect(() => {
    const b = moreBtn.current;
    if (!b || tier === 'static') return;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) setCount((n) => n + TP.pageSize);
    }, { rootMargin: '0px 0px 240px 0px' });
    io.observe(b);
    return () => io.disconnect();
  }, [tier, results.length, count]);

  // the phone's filter sheet: a modal dialog (focus kept inside, Escape closes); the page does not scroll under it
  const openSheet = () => {
    const d = sheet.current;
    if (!d || d.open) return;
    d.showModal();
    setSheetOpen(true);
    lockScroll(true);
  };
  const closeSheet = () => sheet.current?.close();
  useEffect(() => () => {
    if (sheet.current?.open) lockScroll(false);
  }, []);

  const resultsText = results.length === 1 ? k.resultsOne : fill(k.results, { n: String(results.length) });

  return (
    <>
      <section ref={root} className="mk" data-surface={surface} aria-labelledby="mk-title">
        <div className="container">
          <header className="mk-head">
            <p className="t-eyebrow sec-eyebrow" data-mk-fade="">
              <span className="sec-rule" aria-hidden="true" />
              {k.eyebrow}
            </p>
            <h1 id="mk-title" className="t-display">
              <span className="mask ln">
                <span className="ln-i">{k.title}</span>
              </span>
            </h1>
            <p className="t-lead" data-mk-fade="">
              {k.lead}
            </p>
            <p className="mk-note" data-mk-fade="">
              {k.note}
            </p>
          </header>

          <div className="mk-bar" data-mk-fade="">
            <label className="mk-search">
              <span className="mk-label">{k.searchLabel}</span>
              <input className="cz-input" type="search" value={text} placeholder={k.searchPlaceholder} autoComplete="off" spellCheck={false} onChange={(e) => setText(e.target.value)} />
            </label>
            <button type="button" className="pill pill-ghost mk-filter-btn" aria-haspopup="dialog" aria-expanded={sheetOpen} onClick={openSheet}>
              <span>{activeCount ? fill(k.filtersCount, { n: String(activeCount) }) : k.filters}</span>
            </button>
            <label className="mk-sort">
              <span className="mk-label">{k.sortLabel}</span>
              <select value={query.sort} onChange={(e) => setQuery({ sort: e.target.value })}>
                {TP.sort.map((s) => (
                  <option key={s} value={s}>
                    {k.sort[s as keyof typeof k.sort] ?? s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {chips.length > 0 && (
            <ul className="mk-chips">
              {chips.map((ch) => (
                <li key={`${ch.key}-${ch.v}`}>
                  <button type="button" className="mk-chip" onClick={() => removeChip(ch)} aria-label={fill(k.removeChip, { name: ch.label })}>
                    <span lang={ch.key === 'language' ? ch.v : undefined}>{ch.label}</span>
                    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="mk-clear" onClick={clearAll}>
                  {k.clearAll}
                </button>
              </li>
            </ul>
          )}

          <div className="mk-body">
            <aside className="mk-aside" aria-label={k.filters} data-lenis-prevent="">
              <Filters idp="mk-side" query={query} set={setQuery} />
            </aside>
            <div className="mk-results">
              <p className="mk-count" aria-live="polite" aria-atomic="true">
                {resultsText}
              </p>
              {results.length > 0 ? (
                <ul ref={grid} className="mk-grid">
                  {visible.map((it) => (
                    <li key={it.slug} data-slug={it.slug}>
                      <MarketCard item={it} />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mk-empty">
                  <h2 className="mk-empty-t">{k.emptyTitle}</h2>
                  <p>{k.emptyBody}</p>
                  <button type="button" className="pill pill-ghost" onClick={clearAll}>
                    <span>{k.clearAll}</span>
                  </button>
                  <p className="mk-label">{k.emptySuggest}</p>
                  <ul className="mk-opts">
                    {Object.keys(c.templates).map((o) => (
                      <li key={o}>
                        <button type="button" className="mk-chip mk-chip--plain" onClick={() => setQuery({ q: '', occasion: [o], language: [], style: [], format: [] })}>
                          {occasionName(c, o)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {results.length > count && (
                <button ref={moreBtn} type="button" className="pill pill-ghost mk-more" onClick={() => setCount((n) => n + TP.pageSize)}>
                  <span>{k.loadMore}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <dialog
          ref={sheet}
          className="mk-sheet"
          aria-label={k.filters}
          onClose={() => {
            setSheetOpen(false);
            lockScroll(false);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSheet();
          }}
        >
          <div className="mk-sheet-in" data-lenis-prevent="">
            <div className="mk-sheet-head">
              <h2 className="mk-sheet-t">{k.filters}</h2>
              <button type="button" className="mk-chip mk-chip--plain" onClick={closeSheet}>
                {k.filtersClose}
              </button>
            </div>
            <Filters idp="mk-sheet" query={query} set={setQuery} />
            <div className="mk-sheet-foot">
              <button type="button" className="mk-clear" onClick={clearAll}>
                {k.clearAll}
              </button>
              <button type="button" className="pill pill-gold" onClick={closeSheet}>
                <span>{fill(k.showResults, { n: String(results.length) })}</span>
              </button>
            </div>
          </div>
        </dialog>
      </section>
      <Footer />
      <KeepScrolling />
    </>
  );
}
