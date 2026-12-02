import { useMemo, useRef, useState } from 'react';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';

/**
 * FAQ (E01; spec homepage rows 11 to 13, WIREFRAMES §1): an accordion of the content's questions. Each question is a
 * button (aria-expanded, aria-controls) inside a heading; its answer opens by growing its row (no height measuring)
 * and is hidden from assistive technology while closed. FAQPage structured data is built from the same words
 * (config `home.faq.jsonLd`). Reveals: the standard ones.
 */
export function Faq() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('faq');
  const [open, setOpen] = useState<number | null>(null);
  const k = c.faq;
  useReveals(root, tier, lang);
  const ld = useMemo(
    () =>
      JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        inLanguage: lang,
        mainEntity: k.items.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a } })),
      }).replace(/</g, '\\u003c'),
    [k, lang],
  );

  return (
    <section ref={root} id="faq" className="section faq" data-surface={surface} aria-labelledby="faq-title">
      <div className="container faq-grid">
        <div className="faq-head">
          <p className="t-eyebrow sec-eyebrow" data-rv="fade">
            <span className="sec-rule" aria-hidden="true" />
            {k.eyebrow}
          </p>
          <h2 id="faq-title" className="faq-title t-display" data-rv="fade">
            {k.title}
          </h2>
        </div>
        <ul className="faq-list" data-rv="items">
          {k.items.map((it, i) => {
            const on = open === i;
            return (
              <li key={i} className={`faq-item${on ? ' is-open' : ''}`}>
                <h3 className="faq-q">
                  <button type="button" id={`faq-q-${i}`} aria-expanded={on} aria-controls={`faq-a-${i}`} onClick={() => setOpen(on ? null : i)}>
                    <span className="faq-qt">{it.q}</span>
                    <span className="faq-ico" aria-hidden="true">
                      <i />
                      <i />
                    </span>
                  </button>
                </h3>
                <div id={`faq-a-${i}`} className="faq-a" role="region" aria-labelledby={`faq-q-${i}`}>
                  <div className="faq-ai">
                    <p>{it.a}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      {config.home.faq.jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />}
    </section>
  );
}
