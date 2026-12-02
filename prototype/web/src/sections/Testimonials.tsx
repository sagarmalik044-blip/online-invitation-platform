import { useRef } from 'react';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';
import data from '../data/testimonials.json';

type Item = { quote: string; name: string; occasion?: string; consentRef: string };

/**
 * Words from families (E01; spec homepage row 11, WIREFRAMES §1 item 11, FR-EXP-04): only real ones, each with its
 * recorded consent, from src/data/testimonials.json. While there are none, a clearly marked placeholder slot
 * (MASTER_PROMPT E01) says so; config `home.testimonials.placeholder: false` hides the section instead.
 */
export function Testimonials() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('testimonials');
  const k = c.testimonials;
  const items = (data.items as Item[]).filter((it) => it.consentRef);
  useReveals(root, tier, lang);
  if (!items.length && !config.home.testimonials.placeholder) return null;

  return (
    <section ref={root} id="families" className="section tm" data-surface={surface} aria-labelledby="tm-title">
      <div className="container">
        <p className="t-eyebrow sec-eyebrow" data-rv="fade">
          <span className="sec-rule" aria-hidden="true" />
          {k.eyebrow}
        </p>
        <h2 id="tm-title" className="tm-title t-display" data-rv="fade">
          {k.title}
        </h2>
        {items.length ? (
          <ul className="tm-list" data-rv="items">
            {items.map((it) => (
              <li key={it.consentRef} className="tm-item">
                <figure>
                  <blockquote>
                    <p>{it.quote}</p>
                  </blockquote>
                  <figcaption>
                    {it.name}
                    {it.occasion ? <span>{it.occasion}</span> : null}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        ) : (
          <p className="tm-slot" data-rv="fade">
            {k.placeholder}
          </p>
        )}
      </div>
    </section>
  );
}
