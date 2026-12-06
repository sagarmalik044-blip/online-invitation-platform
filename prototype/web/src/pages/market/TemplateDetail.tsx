import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { gsap } from 'gsap';
import { useParams } from 'react-router';
import { AVAILABLE, config, contentFor, fill, useLang, type Content } from '../../app/i18n';
import { useTier } from '../../app/useTier';
import { isRevealed, onReveal } from '../../app/boot';
import { useSurface } from '../../theme/useSurface';
import { TLink } from '../../components/TLink';
import { Arrow } from '../../components/Arrow';
import { CssPhone } from '../../sections/StoryBoards';
import type { CardCopy } from '../../components/PhoneScreen';
import { Footer } from '../../sections/Footer';
import { KeepScrolling } from '../../sections/KeepScrolling';
import { ITEMS, LANGS, SECTIONS, bySlug, paletteOf, type Item } from './catalogue';
import { MarketCard, Poster, formatName, itemWords, occasionName } from './MarketCard';
import { useMarketWords, wordsFor, type MarketWords } from './words';

const TP = config.templatesPage;
type StyleKey = keyof MarketWords['catalogue']['styles'];
type SectionKey = keyof MarketWords['catalogue']['sections'];
type Device = 'phone' | 'desktop';

/** The invitation words a design shows for its occasion, in a given language (Home's cards, then the pages' own). */
function cardFor(k: Content, mk: MarketWords, occ: string): CardCopy {
  if (occ === 'wedding') return k.story.card;
  const cap = (k.capCards as unknown as Record<string, CardCopy | undefined>)[occ];
  if (cap) return cap;
  return (mk.catalogue.cards as unknown as Record<string, CardCopy | undefined>)[occ] ?? k.story.card;
}

/**
 * The address of a finished template's live demo (FR-MKT-04: the same renderer guests get): the sample event in the
 * preview's language, colour variation and motion, greeting the typed name; the demo stores nothing.
 */
function demoUrl(demo: NonNullable<Item['demo']>, lang: string, vi: number, name: string, still: boolean): string {
  const p = new URLSearchParams({ preview: '1', demo: '1', lang });
  const v = demo.variations[vi];
  if (v) p.set('v', v);
  if (name) p.set('name', name);
  if (still) p.set('still', '1');
  return `${demo.page}?${p.toString()}`;
}

/** The route element: a new design starts with fresh preview settings. */
export function TemplateDetailRoute() {
  const { slug } = useParams();
  const item = bySlug(slug);
  return item ? <TemplateDetail key={item.slug} item={item} /> : <NotFound />;
}

function NotFound() {
  const { to } = useLang();
  const surface = useSurface('templatesPage');
  const d = useMarketWords().detail;
  return (
    <>
      <section className="td td--missing" data-surface={surface} aria-labelledby="td-title">
        <div className="container">
          <h1 id="td-title" className="td-title t-display">
            {d.notFoundTitle}
          </h1>
          <p className="t-lead">{d.notFoundBody}</p>
          <TLink to={to(config.routes.templates)} className="pill pill-gold pill-lg">
            <span>{d.notFoundBack}</span>
            <Arrow size={15} />
          </TLink>
        </div>
      </section>
      <Footer />
      <KeepScrolling />
    </>
  );
}

/**
 * Template detail (E02; WIREFRAMES §3; FR-MKT-04, 05 and 09, from the build prompt): a live preview with sample data
 * (on a phone, as a guest sees it, or on a desktop page; a finished template with a `demo` shows its real invitation,
 * which the visitor can open and use), a guest's name to try, the preview language, the colour variations, a
 * reduce-motion switch and a PREVIEW watermark; beside it the design's facts, the price line from admin
 * (no number, no reference price without a real one: BR-101), a coupon field and the call to action, which in this
 * prototype only explains that checkout opens in the app; below, what every invitation includes, the design's
 * sections, what one purchase covers (OD-01), questions and more designs for the occasion. Words, colours and names
 * are placeholders until the marketplace is connected.
 */
function TemplateDetail({ item }: { item: Item }) {
  const { c, to, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const surface = useSurface('templatesPage');
  const m = useMarketWords();
  const d = m.detail;
  const w = itemWords(m, item);
  const previewLangs = item.languages.filter((l) => AVAILABLE.includes(l));
  const [device, setDevice] = useState<Device>((TP.devices[0] as Device) ?? 'phone');
  const [plang, setPlang] = useState(previewLangs.includes(lang) ? lang : (previewLangs[0] ?? 'en'));
  const [guest, setGuest] = useState('');
  const [vi, setVi] = useState(0);
  const [still, setStill] = useState(() => tier === 'static' || window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [asked, setAsked] = useState(false);
  const pk = contentFor(plang);
  const card = cardFor(pk, wordsFor(plang), item.occasion);
  const guestName = guest.trim() || pk.story.guest;
  const pal = paletteOf(item, vi);
  const occ = occasionName(c, item.occasion);
  const similar = ITEMS.filter((it) => it.occasion === item.occasion && it.slug !== item.slug).slice(0, TP.similar);
  // a finished template shows its real invitation; the typed name reaches it after a pause in typing, so the demo is
  // not reloaded at every letter
  const demo = item.demo;
  const [demoName, setDemoName] = useState('');
  useEffect(() => {
    if (!demo) return;
    const t = window.setTimeout(() => setDemoName(guest.trim()), 700);
    return () => window.clearTimeout(t);
  }, [demo, guest]);
  const demoSrc = demo ? demoUrl(demo, plang, vi, demoName, still) : '';
  const demoTitle = fill(d.demoTitle, { name: w.name });
  // the preview's invitation takes the variation's colours (the phone's template reads the brand tokens)
  const tplVars = {
    '--brand-pearl': pal[0],
    '--brand-ink': pal[2],
    '--brand-wine': pal[2],
    '--brand-gold': pal[1],
    '--brand-gold-deep': pal[1],
    '--brand-gold-ink': `color-mix(in srgb, ${pal[1]} 55%, ${pal[2]})`,
  } as CSSProperties;

  // the phone (388 x 826 design px) is scaled to fit its stage
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) el.style.setProperty('--k', Math.min((r.width * 0.9) / 388, (r.height * 0.9) / 826).toFixed(4));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [device]);

  // first visit: the title and the words rise after the opening; a page reached by a page change is shown composed
  useLayoutEffect(() => {
    if (tier === 'static' || isRevealed()) return;
    const el = root.current!;
    const lines = el.querySelectorAll('.td-title .ln-i');
    const fades = el.querySelectorAll('[data-td-fade]');
    gsap.set(lines, { yPercent: 112, rotate: 4 });
    gsap.set(fades, { opacity: 0, y: 16 });
    const un = onReveal(() => {
      gsap
        .timeline({ delay: 0.55 })
        .to(lines, { yPercent: 0, rotate: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08 })
        .to(fades, { opacity: 1, y: 0, duration: 0.85, ease: 'expo.out', stagger: 0.06 }, 0.3);
    });
    return () => {
      un();
      gsap.killTweensOf([lines, fades]);
      gsap.set([lines, fades], { clearProps: 'transform,opacity,visibility' });
    };
  }, [tier, lang]);

  return (
    <>
      <section ref={root} className="td" data-surface={surface} aria-labelledby="td-title">
        <div className="container">
          <nav className="td-crumbs" aria-label={d.crumbs} data-td-fade="">
            <TLink to={to(config.routes.templates)} className="arrow-link">
              <span className="arrow" style={{ transform: 'scaleX(-1)' }}>
                <Arrow />
              </span>
              <span className="label">{d.back}</span>
            </TLink>
            <span aria-hidden="true">/</span>
            <TLink to={`${to(config.routes.templates)}?occasion=${item.occasion}`} className="td-crumb">
              {occ}
            </TLink>
          </nav>

          <div className="td-grid">
            <div className="td-preview" data-td-fade="">
              <h2 className="sr-only">{d.previewTitle}</h2>
              <div className="td-tools">
                <fieldset className="td-set">
                  <legend className="mk-label">{d.device}</legend>
                  <div className="mk-opts">
                    {(TP.devices as Device[]).map((v) => (
                      <label key={v} className="caps-occ-opt">
                        <input type="radio" name="td-device" value={v} checked={device === v} onChange={() => setDevice(v)} />
                        <span>{d.devices[v]}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                {previewLangs.length > 1 && (
                  <fieldset className="td-set">
                    <legend className="mk-label">{d.previewLanguage}</legend>
                    <div className="mk-opts">
                      {previewLangs.map((l) => (
                        <label key={l} className="caps-occ-opt">
                          <input type="radio" name="td-lang" value={l} checked={plang === l} onChange={() => setPlang(l)} />
                          <span lang={l}>{LANGS.find((x) => x.code === l)?.name ?? l}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <label className="td-still">
                  <input type="checkbox" checked={still} onChange={(e) => setStill(e.target.checked)} />
                  <span>{d.reduceMotion}</span>
                </label>
              </div>

              {/* the drawn preview is decorative (the facts beside it carry the meaning); a live demo is a page to use */}
              <div
                ref={stage}
                className={`td-stage td-stage--${device}${still ? ' td-is-still' : ''}${demo ? ' td-stage--demo' : ''}`}
                aria-hidden={demo ? undefined : 'true'}
                lang={plang}
                style={tplVars}
              >
                {demo ? (
                  device === 'phone' ? (
                    <div className="td-phone">
                      {/* the same phone frame as the drawn previews */}
                      <div className="sb-phone">
                        <iframe className="td-demo" src={demoSrc} title={demoTitle} />
                      </div>
                    </div>
                  ) : (
                    <div className="td-browser td-browser--demo">
                      <div className="td-bar" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <span className="td-url">{pk.story.chat.linkHost}</span>
                      </div>
                      <iframe className="td-demo" src={demoSrc} title={demoTitle} />
                    </div>
                  )
                ) : device === 'phone' ? (
                  <div className="td-phone">
                    <CssPhone state="open" guest={guestName} card={card} />
                  </div>
                ) : (
                  <div className="td-browser">
                    <div className="td-bar">
                      <i />
                      <i />
                      <i />
                      <span className="td-url">{pk.story.chat.linkHost}</span>
                    </div>
                    <div className="td-page">
                      <p className="td-greet">{fill(card.greeting, { name: guestName })}</p>
                      <p className="td-pline">{card.line}</p>
                      <span className="td-art">
                        <Poster item={item} palette={pal} name={`${card.nameA} ${card.amp} ${card.nameB}`} invite={pk.featured.cardInvite} big />
                      </span>
                      <p className="td-when">
                        {card.date} · {card.time}
                      </p>
                      <p className="td-venue">{card.venue}</p>
                    </div>
                  </div>
                )}
                <span className="td-mark" aria-hidden="true">
                  {d.watermark}
                </span>
              </div>
              {demo && (
                <p className="mk-hint td-demo-note">
                  {d.demoHint}{' '}
                  <a href={demoSrc} target="_blank" rel="noopener">
                    {d.demoOpen}
                  </a>
                </p>
              )}

              <div className="td-try">
                <label className="td-field">
                  <span className="mk-label">{d.guestLabel}</span>
                  <input className="cz-input" type="text" maxLength={40} autoComplete="off" value={guest} placeholder={pk.story.guest} onChange={(e) => setGuest(e.target.value)} aria-describedby="td-guest-hint" />
                </label>
                <p id="td-guest-hint" className="mk-hint">
                  {d.guestHint}
                </p>
                <fieldset className="cz-swatches td-vars">
                  <legend className="mk-label">{d.variations}</legend>
                  <div className="cz-sw-row">
                    {item.variations.map((v, i) => (
                      <label key={i} className="cz-sw" style={{ '--sw-bg': v[0], '--sw-foil': v[1] } as CSSProperties}>
                        <input type="radio" name="td-variation" value={i} checked={vi === i} onChange={() => setVi(i)} />
                        <span className="cz-sw-dot" aria-hidden="true" />
                        <span className="sr-only">{fill(d.variation, { n: String(i + 1) })}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            </div>

            <aside className="td-info" aria-label={w.name}>
              <p className="t-eyebrow sec-eyebrow" data-td-fade="">
                <span className="sec-rule" aria-hidden="true" />
                {occ}
              </p>
              <h1 id="td-title" className="td-title t-display">
                <span className="mask ln">
                  <span className="ln-i">{w.name}</span>
                </span>
              </h1>
              <p className="t-lead td-line" data-td-fade="">
                {w.line}
              </p>
              <dl className="td-meta" data-td-fade="">
                <div>
                  <dt>{d.occasion}</dt>
                  <dd>{occ}</dd>
                </div>
                <div>
                  <dt>{d.languages}</dt>
                  <dd>
                    {item.languages.map((l, i) => (
                      <span key={l}>
                        {i > 0 && ', '}
                        <span lang={l}>{LANGS.find((x) => x.code === l)?.name ?? l}</span>
                      </span>
                    ))}
                  </dd>
                </div>
                <div>
                  <dt>{d.format}</dt>
                  <dd>{item.formats.map((f) => formatName(m, f)).join(' · ')}</dd>
                </div>
                <div>
                  <dt>{d.style}</dt>
                  <dd>{m.catalogue.styles[item.style as StyleKey] ?? item.style}</dd>
                </div>
              </dl>
              <div className="td-price" data-td-fade="">
                <span className="mk-label">{d.priceLabel}</span>
                <span className="td-price-v">{c.featured.priceNote}</span>
                <p className="mk-hint">{d.priceNote}</p>
              </div>
              <div className="td-coupon" data-td-fade="">
                <label className="td-field">
                  <span className="mk-label">{d.coupon}</span>
                  <span className="td-coupon-row">
                    <input className="cz-input" type="text" disabled aria-describedby="td-coupon-note" />
                    <button type="button" className="pill pill-ghost" disabled>
                      <span>{d.couponApply}</span>
                    </button>
                  </span>
                </label>
                <p id="td-coupon-note" className="mk-hint">
                  {d.couponNote}
                </p>
              </div>
              <div className="td-cta" data-td-fade="">
                {/* a finished template is bought for real in the prototype's flow (UJ-01); a placeholder only explains */}
                {demo ? (
                  <a className="pill pill-gold pill-lg" href={demo.buyUrl} aria-describedby="td-cta-note">
                    <span>{d.buy}</span>
                    <Arrow size={15} />
                  </a>
                ) : (
                  <button type="button" className="pill pill-gold pill-lg" onClick={() => setAsked(true)} aria-describedby="td-cta-note">
                    <span>{d.buy}</span>
                    <Arrow size={15} />
                  </button>
                )}
                <p id="td-cta-note" className="mk-hint" aria-live="polite">
                  {demo ? d.buyLive : asked ? d.buyNote : ''}
                </p>
                <p className="mk-hint">
                  {d.refund} {d.refundNote}
                </p>
              </div>
            </aside>
          </div>

          <div className="td-more">
            <section className="td-block" aria-labelledby="td-inc">
              <h2 id="td-inc" className="td-h2">
                {d.includedTitle}
              </h2>
              <ul className="td-list">
                {d.included.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </section>
            <section className="td-block" aria-labelledby="td-sec">
              <h2 id="td-sec" className="td-h2">
                {d.sectionsTitle}
              </h2>
              <ol className="td-secs">
                {SECTIONS.map((s) => (
                  <li key={s}>{m.catalogue.sections[s as SectionKey] ?? s}</li>
                ))}
              </ol>
              <h2 className="td-h2 td-h2--gap">{d.licenceTitle}</h2>
              <p className="td-p">{d.licence}</p>
            </section>
            <section className="td-block td-block--wide" aria-labelledby="td-faq">
              <h2 id="td-faq" className="td-h2">
                {d.faqTitle}
              </h2>
              {d.faq.map((f, i) => (
                <details key={i} className="td-q">
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </section>
          </div>

          {similar.length > 0 && (
            <section className="td-similar" aria-labelledby="td-sim">
              <h2 id="td-sim" className="td-h2">
                {fill(d.similarTitle, { occasion: occ })}
              </h2>
              <ul className="mk-grid">
                {similar.map((it) => (
                  <li key={it.slug} data-slug={it.slug}>
                    <MarketCard item={it} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </section>
      <Footer />
      <KeepScrolling />
    </>
  );
}
