import { useEffect, useRef, useState } from 'react';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';
import { TLink } from '../components/TLink';
import { Arrow } from '../components/Arrow';
import { PreviewCardBody } from './Featured';
import data from '../data/templates.json';

type TemplateId = keyof ReturnType<typeof useLang>['c']['templates'];

/**
 * Collections (E01; spec homepage row 4): a horizontal row of printed invitation cards (the same card as the featured
 * list's preview) that scrolls natively with momentum and snaps card by card; touch swipes stay native
 * (`data-lenis-prevent-touch`), the arrows step one card, the row is keyboard-scrollable. The cards are the
 * placeholder designs until the marketplace is connected (the note says so); each opens the templates page for its
 * occasion. They rise one after another as the row comes into view.
 */
export function Collections() {
  const { c, to, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const surface = useSurface('collections');
  const [edge, setEdge] = useState({ start: true, end: false });
  const k = c.collections;
  useReveals(root, tier, lang);

  useEffect(() => {
    const t = track.current;
    if (!t) return;
    const upd = () => setEdge({ start: t.scrollLeft < 4, end: t.scrollLeft + t.clientWidth > t.scrollWidth - 4 });
    upd();
    t.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', upd);
    return () => {
      t.removeEventListener('scroll', upd);
      window.removeEventListener('resize', upd);
    };
  }, []);

  const step = (dir: 1 | -1) => {
    const t = track.current;
    if (!t) return;
    const card = t.querySelector<HTMLElement>('.coll-item');
    const gap = parseFloat(getComputedStyle(t.querySelector('.coll-list')!).columnGap) || 0;
    const w = card ? card.getBoundingClientRect().width + gap : t.clientWidth * 0.8;
    t.scrollBy({ left: dir * w, behavior: tier === 'static' ? 'auto' : 'smooth' });
  };

  return (
    <section ref={root} id="collections" className="section coll" data-surface={surface} aria-labelledby="coll-title">
      <div className="container">
        <div className="coll-head">
          <div>
            <p className="t-eyebrow sec-eyebrow" data-rv="fade">
              <span className="sec-rule" aria-hidden="true" />
              {k.eyebrow}
            </p>
            <h2 id="coll-title" className="coll-title t-display" data-rv="fade">
              {k.title}
            </h2>
          </div>
          <div className="coll-side" data-rv="fade">
            <p className="coll-note">{k.note}</p>
            <div className="coll-ctrl">
              <button type="button" className="coll-btn coll-btn--prev" onClick={() => step(-1)} disabled={edge.start} aria-label={k.prev}>
                <Arrow size={20} />
              </button>
              <button type="button" className="coll-btn" onClick={() => step(1)} disabled={edge.end} aria-label={k.next}>
                <Arrow size={20} />
              </button>
            </div>
          </div>
        </div>
      </div>
      <div ref={track} className="coll-track" data-lenis-prevent-touch="" role="region" aria-labelledby="coll-title" tabIndex={0}>
        <ul className="coll-list" data-rv="items">
          {data.featured.map((it) => {
            const name = c.templates[it.id as TemplateId];
            return (
              <li key={it.id} className="coll-item">
                <TLink to={to(config.routes.templates) + `?occasion=${it.id}`} className="coll-card">
                  <span className="coll-art">
                    <PreviewCardBody it={it} />
                  </span>
                  <span className="coll-name">{name.name}</span>
                  <span className="coll-line">{name.line}</span>
                </TLink>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
