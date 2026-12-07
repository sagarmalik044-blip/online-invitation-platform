import { useMemo, useState } from 'react';
import { config, useLang } from '../../app/i18n';
import { useSurface } from '../../theme/useSurface';
import { Actions, Band, Hero, Page, PhoneArt, useBodySurface } from './Shell';
import { useSiteWords } from './words';

const num = (i: number) => String(i + 1).padStart(2, '0');

/**
 * About ("Our approach", E03; WIREFRAMES §1 footer: about): what the product does for each guest, the principles it
 * holds to and what it never does. Every line restates a decided rule (L-24 to L-31, the gift rules, R-1); no
 * numbers, ratings or quotes.
 */
export function About() {
  const w = useSiteWords().about;
  const body = useBodySurface('aboutPage');
  const page = useSurface('aboutPage');
  return (
    <Page>
      <Hero role="aboutPage" eyebrow={w.eyebrow} title={w.title} lead={w.lead} art={<PhoneArt />}>
        <Actions />
      </Hero>
      <Band id="principles" surface={body} title={w.principlesTitle}>
        <ol className="sp-cards" data-rv="items">
          {w.principles.map((p, i) => (
            <li key={i} className="sp-card">
              <span className="sp-num" aria-hidden="true">
                {num(i)}
              </span>
              <h3>{p.t}</h3>
              <p>{p.d}</p>
            </li>
          ))}
        </ol>
      </Band>
      <Band id="never" surface={page} title={w.neverTitle} className="sp-band--tight">
        <ul className="sp-never" data-rv="items">
          {w.never.map((n, i) => (
            <li key={i}>
              <span className="sp-x" aria-hidden="true" />
              {n}
            </li>
          ))}
        </ul>
      </Band>
    </Page>
  );
}

/** How it works (E03): the six steps from a template to every guest's phone, as the product does them. */
export function HowItWorksPage() {
  const w = useSiteWords().how;
  const body = useBodySurface('howPage');
  return (
    <Page>
      <Hero role="howPage" eyebrow={w.eyebrow} title={w.title} lead={w.lead} art={<PhoneArt state="chat" />} />
      <Band id="steps" surface={body}>
        <ol className="sp-steps" data-rv="items">
          {w.steps.map((s, i) => (
            <li key={i} className="sp-step">
              <span className="sp-step-n" aria-hidden="true">
                {num(i)}
              </span>
              <div>
                <h2 className="sp-step-t">{s.t}</h2>
                <p>{s.d}</p>
              </div>
            </li>
          ))}
        </ol>
        <div data-rv="fade">
          <Actions />
        </div>
      </Band>
    </Page>
  );
}

/**
 * Pricing (E06): what a purchase covers and what is always included. Every amount comes from admin (R-1) and none
 * exists yet, so the price column says so instead of showing a number (no invented or reference prices, BR-101).
 * On narrow screens the table's rows stack, each cell with its column's name.
 */
export function Pricing() {
  const w = useSiteWords().pricing;
  const body = useBodySurface('pricingPage');
  const page = useSurface('pricingPage');
  return (
    <Page>
      <Hero role="pricingPage" eyebrow={w.eyebrow} title={w.title} lead={w.lead} />
      <Band id="plans" surface={body}>
        <div className="sp-table-wrap" data-rv="fade">
          <table className="sp-table">
            <caption className="sr-only">{w.eyebrow}</caption>
            <thead>
              <tr>
                <th scope="col">{w.colItem}</th>
                <th scope="col">{w.colCovers}</th>
                <th scope="col">{w.colPrice}</th>
              </tr>
            </thead>
            <tbody>
              {w.rows.map((r, i) => (
                <tr key={i}>
                  <th scope="row" data-label={w.colItem}>
                    {r.item}
                  </th>
                  <td data-label={w.colCovers}>{r.covers}</td>
                  <td data-label={w.colPrice} className="sp-price">
                    {w.priceValue}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="sp-two">
          <div data-rv="fade">
            <h2 className="sp-h3">{w.freeTitle}</h2>
            <ul className="sp-ticks">
              {w.free.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
          <div data-rv="fade">
            <h2 className="sp-h3">{w.notesTitle}</h2>
            <ul className="sp-notes">
              {w.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        </div>
      </Band>
      <Band id="pricing-next" surface={page} className="sp-band--tight">
        <div data-rv="fade">
          <Actions />
        </div>
      </Band>
    </Page>
  );
}

/**
 * FAQ (E06): the questions in groups, each an accordion as on Home (a button in a heading, aria-expanded and
 * aria-controls; the answer grows its row and is hidden from assistive technology while closed). FAQPage structured
 * data is built from the same words when config `home.faq.jsonLd` is on.
 */
export function FaqPage() {
  const w = useSiteWords().faq;
  const { lang } = useLang();
  const body = useBodySurface('faqPage');
  const [open, setOpen] = useState<string | null>(null);
  const ld = useMemo(
    () =>
      JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        inLanguage: lang,
        mainEntity: w.groups.flatMap((g) => g.items.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a } }))),
      }).replace(/</g, '\\u003c'),
    [w, lang],
  );
  return (
    <Page>
      <Hero role="faqPage" eyebrow={w.eyebrow} title={w.title} />
      <Band id="questions" surface={body}>
        <div className="sp-faq">
          {w.groups.map((g, gi) => (
            <div key={gi} className="sp-faq-group" data-rv="fade">
              <h2 className="sp-h3">{g.t}</h2>
              <ul className="faq-list">
                {g.items.map((it, i) => {
                  const k = `${gi}-${i}`;
                  const on = open === k;
                  return (
                    <li key={k} className={`faq-item${on ? ' is-open' : ''}`}>
                      <h3 className="faq-q">
                        <button type="button" id={`sp-q-${k}`} aria-expanded={on} aria-controls={`sp-a-${k}`} onClick={() => setOpen(on ? null : k)}>
                          <span className="faq-qt">{it.q}</span>
                          <span className="faq-ico" aria-hidden="true">
                            <i />
                            <i />
                          </span>
                        </button>
                      </h3>
                      <div id={`sp-a-${k}`} className="faq-a" role="region" aria-labelledby={`sp-q-${k}`}>
                        <div className="faq-ai">
                          <p>{it.a}</p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <div data-rv="fade">
          <Actions />
        </div>
      </Band>
      {config.home.faq.jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />}
    </Page>
  );
}
