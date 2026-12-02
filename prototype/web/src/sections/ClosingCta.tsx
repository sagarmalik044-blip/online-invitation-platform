import { useRef } from 'react';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';
import { TLink } from '../components/TLink';
import { Arrow } from '../components/Arrow';
import { scrollToEl } from '../engine/scroll';

/**
 * Closing call to action (E01; spec homepage row 13, WIREFRAMES §1 "final CTA"): a large line whose letters rise
 * from their line (reference T2), a lead, the primary action (the templates page) and a way back to how it works.
 */
export function ClosingCta() {
  const { c, to, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('closingCta');
  const k = c.closing;
  useReveals(root, tier, lang);

  return (
    <section ref={root} id="start" className="section close" data-surface={surface} aria-labelledby="close-title">
      <div className="container close-in">
        <h2 id="close-title" className="close-title t-display" data-rv="chars">
          {k.title}
        </h2>
        <p className="close-lead t-lead" data-rv="fade">
          {k.lead}
        </p>
        <div className="close-actions" data-rv="fade">
          <TLink to={to(config.routes.templates)} className="pill pill-gold pill-lg">
            <span className="pill-fill" aria-hidden="true" />
            {k.cta}
          </TLink>
          <button
            type="button"
            className="arrow-link"
            onClick={() => {
              const el = document.getElementById('how');
              if (el) scrollToEl(el, 0);
            }}
          >
            <span className="arrow">
              <Arrow />
            </span>
            <span className="label">{k.secondary}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
