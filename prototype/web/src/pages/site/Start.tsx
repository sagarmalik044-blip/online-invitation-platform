import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { config, fill, useLang, type Content } from '../../app/i18n';
import { Arrow } from '../../components/Arrow';
import { ITEMS, bySlug, paletteOf, type Item } from '../market/catalogue';
import { Poster, itemWords, occasionName } from '../market/MarketCard';
import { useMarketWords } from '../market/words';
import { Band, Hero, Page, useBodySurface } from './Shell';
import { useSiteWords } from './words';

type OccKey = keyof Content['templates'];
const S = config.start;

/** The checkout address of a design that can be bought here, with what the visitor chose (null: not buyable yet). */
function checkoutUrl(item: Item, v: { a: string; b: string; date: string; ref: string }): string | null {
  if (!item.demo?.buyUrl) return null;
  const u = new URL(item.demo.buyUrl, window.location.origin);
  if (v.a) u.searchParams.set('a', v.a);
  if (v.b) u.searchParams.set('b', v.b);
  if (v.date) u.searchParams.set('date', v.date);
  if (v.ref) u.searchParams.set('ref', v.ref);
  return `${u.pathname}${u.search}`;
}

/**
 * Start (E05; the route map's few-step purchase funnel, FRONTEND_ARCHITECTURE §2.1 and ADR-018 §5): choose a design,
 * the names and the date, then pay. A link from a promo page or a hook arrives with the design chosen
 * (`?template=`) and the event it came from (`?ref=`, carried to checkout so a purchase can be credited to it; the
 * server applies any guest reward). Paying opens the studio's checkout with the names and date, which fill the
 * invitation; designs without a live studio say that their checkout opens with the marketplace. Nothing is stored here.
 */
export function Start() {
  const w = useSiteWords();
  const s = w.start;
  const { c, lang } = useLang();
  const m = useMarketWords();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const ref = (params.get('ref') ?? '').slice(0, 64);
  const pre = bySlug(params.get('template') ?? undefined);
  const body = useBodySurface('startPage');
  // a design chosen by the link: the first step is done
  const [step, setStep] = useState(pre ? 2 : 1);
  const [occ, setOcc] = useState<string>(pre?.occasion ?? params.get('occasion') ?? '');
  const [slug, setSlug] = useState(pre?.slug ?? '');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [date, setDate] = useState('');
  const [bad, setBad] = useState<Record<string, string>>({});
  const head = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  const item = bySlug(slug);
  const twoNames = !!item && S.twoNameOccasions.includes(item.occasion);
  const list = ITEMS.filter((it) => !occ || it.occasion === occ);
  const occasions = (Object.keys(c.templates) as OccKey[]).filter((o) => ITEMS.some((it) => it.occasion === o));

  // the new step's heading takes focus when the step changes (not when the page opens)
  useEffect(() => {
    if (shownStep.current !== step) head.current?.focus();
    shownStep.current = step;
  }, [step]);

  const next = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (step === 1 && !item) errs.design = w.common.choose;
    if (step === 2) {
      if (!a.trim()) errs.a = w.common.required;
      if (twoNames && !b.trim()) errs.b = w.common.required;
    }
    setBad(errs);
    if (Object.keys(errs).length) {
      const first = document.querySelector<HTMLElement>(errs.design ? 'input[name="sp-design"]' : errs.a ? '#sp-a' : '#sp-b');
      first?.focus();
      return;
    }
    setStep((x) => Math.min(3, x + 1));
  };
  const dateText = date ? new Date(`${date}T00:00:00`).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const pay = item ? checkoutUrl(item, { a: a.trim(), b: b.trim(), date, ref }) : null;

  return (
    <Page>
      <Hero role="startPage" eyebrow={s.eyebrow} title={s.title} lead={s.lead} />
      <Band id="begin" surface={body}>
        <ol className="sp-stepper" data-rv="fade">
          {s.steps.map((t, i) => (
            <li key={t} aria-current={step === i + 1 ? 'step' : undefined} className={step > i + 1 ? 'is-done' : undefined}>
              <span className="sp-stepper-n" aria-hidden="true">
                {i + 1}
              </span>
              {t}
            </li>
          ))}
        </ol>
        <form className="sp-form sp-start" noValidate onSubmit={next}>
          <p className="sp-muted">{fill(s.stepOf, { n: String(step), total: String(s.steps.length) })}</p>
          <h2 ref={head} tabIndex={-1} className="sp-h3 sp-step-head">
            {s.steps[step - 1]}
          </h2>

          {step === 1 && (
            <>
              <fieldset className="sp-set">
                <legend className="cz-label">{s.occasion}</legend>
                <div className="caps-occ-row">
                  {['', ...occasions].map((o) => (
                    <label key={o || 'all'} className="caps-occ-opt">
                      <input type="radio" name="sp-occasion" value={o} checked={occ === o} onChange={() => setOcc(o)} />
                      <span>{o ? c.templates[o as OccKey].name : s.all}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="sp-set" aria-describedby={bad.design ? 'sp-design-err' : 'sp-design-hint'}>
                <legend className="cz-label">{s.design}</legend>
                <p id="sp-design-hint" className="sp-muted">
                  {s.chooseHint}
                </p>
                <ul className="sp-pick-grid">
                  {list.map((it) => (
                    <li key={it.slug}>
                      <label className="sp-pick">
                        <input
                          type="radio"
                          name="sp-design"
                          value={it.slug}
                          checked={slug === it.slug}
                          onChange={() => {
                            setSlug(it.slug);
                            setBad({});
                          }}
                        />
                        <span className="mk-art" aria-hidden="true">
                          {it.demo ? (
                            <img className="mk-cover" src={it.demo.cover} alt="" loading="lazy" decoding="async" />
                          ) : (
                            <Poster item={it} palette={paletteOf(it)} name={itemWords(m, it).name} invite={c.featured.cardInvite} />
                          )}
                        </span>
                        <span className="sp-pick-name">{itemWords(m, it).name}</span>
                        <span className="sp-pick-meta">
                          {occasionName(c, it.occasion)}
                          {it.demo && <b className="mk-live">{m.market.live}</b>}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                {bad.design && (
                  <p id="sp-design-err" className="sp-err">
                    {bad.design}
                  </p>
                )}
              </fieldset>
            </>
          )}

          {step === 2 && (
            <>
              <div className={`sp-field${bad.a ? ' is-bad' : ''}`}>
                <label className="sp-field-l">
                  <span className="cz-label">{s.nameA}</span>
                  <input id="sp-a" className="cz-input" type="text" maxLength={40} autoComplete="off" value={a} onChange={(e) => setA(e.target.value)} aria-invalid={bad.a ? true : undefined} aria-describedby={bad.a ? 'sp-a-err' : undefined} aria-required="true" />
                </label>
                {bad.a && (
                  <p id="sp-a-err" className="sp-err">
                    {bad.a}
                  </p>
                )}
              </div>
              <div className={`sp-field${bad.b ? ' is-bad' : ''}`}>
                <label className="sp-field-l">
                  <span className="cz-label">{s.nameB}</span>
                  <input id="sp-b" className="cz-input" type="text" maxLength={40} autoComplete="off" value={b} onChange={(e) => setB(e.target.value)} aria-invalid={bad.b ? true : undefined} aria-describedby={bad.b ? 'sp-b-err' : undefined} aria-required={twoNames || undefined} />
                </label>
                {bad.b && (
                  <p id="sp-b-err" className="sp-err">
                    {bad.b}
                  </p>
                )}
              </div>
              <div className="sp-field">
                <label className="sp-field-l">
                  <span className="cz-label">{s.date}</span>
                  <input id="sp-date" className="cz-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-describedby="sp-prefill" />
                </label>
                <p id="sp-prefill" className="sp-muted">
                  {s.prefillNote}
                </p>
              </div>
            </>
          )}

          {step === 3 && item && (
            <div className="sp-summary">
              <dl className="sp-dl">
                <div>
                  <dt>{s.design}</dt>
                  <dd>
                    {itemWords(m, item).name} · {occasionName(c, item.occasion)}
                  </dd>
                </div>
                <div>
                  <dt>{s.names}</dt>
                  <dd>{[a.trim(), b.trim()].filter(Boolean).join(' & ')}</dd>
                </div>
                {dateText && (
                  <div>
                    <dt>{s.dateLabel}</dt>
                    <dd>{dateText}</dd>
                  </div>
                )}
                <div>
                  <dt>{s.covers}</dt>
                  <dd>{s.coversValue}</dd>
                </div>
                <div>
                  <dt>{s.colPrice}</dt>
                  <dd>{s.priceValue}</dd>
                </div>
              </dl>
              {ref && <p className="sp-muted sp-from">{s.fromInvite}</p>}
              {!pay && <p className="sp-note">{s.notLive}</p>}
            </div>
          )}

          <div className="sp-start-nav">
            {step > 1 && (
              <button type="button" className="pill pill-ghost pill-lg" onClick={() => setStep((x) => x - 1)}>
                <span className="arrow" style={{ transform: 'scaleX(-1)' }}>
                  <Arrow size={15} />
                </span>
                <span>{s.back}</span>
              </button>
            )}
            {step < 3 && (
              <button type="submit" className="pill pill-gold pill-lg">
                <span>{s.next}</span>
                <Arrow size={15} />
              </button>
            )}
            {step === 3 && pay && (
              <a className="pill pill-gold pill-lg sp-pay" href={pay}>
                <span>{s.pay}</span>
                <Arrow size={15} />
              </a>
            )}
            {step === 3 && !pay && (
              <button
                type="button"
                className="pill pill-gold pill-lg"
                onClick={() => {
                  setSlug('');
                  setOcc('');
                  setStep(1);
                }}
              >
                <span>{s.seeLive}</span>
                <Arrow size={15} />
              </button>
            )}
          </div>
        </form>
      </Band>
    </Page>
  );
}
