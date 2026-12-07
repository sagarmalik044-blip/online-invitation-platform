import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { gsap } from 'gsap';
import { config, useLang } from '../../app/i18n';
import { useTier } from '../../app/useTier';
import { isRevealed, onReveal } from '../../app/boot';
import { useReveals } from '../../app/reveals';
import { useSurface } from '../../theme/useSurface';
import { TLink } from '../../components/TLink';
import { Arrow } from '../../components/Arrow';
import { Footer } from '../../sections/Footer';
import { KeepScrolling } from '../../sections/KeepScrolling';
import { CssPhone } from '../../sections/StoryBoards';
import { useSiteWords } from './words';

/** Scales the phone (388 x 826 design px) inside `stage` to fit it, as on a template's page (`--k`). */
export function useFitPhone(stage: RefObject<HTMLElement | null>) {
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
  }, [stage]);
}

/**
 * A page top's picture: the invitation on a phone, greeting the sample guest (Home's story words). Decorative (the
 * words beside it carry the meaning); shown beside the title on wide screens only.
 */
export function PhoneArt({ state = 'open' }: { state?: 'open' | 'chat' }) {
  const { c } = useLang();
  const stage = useRef<HTMLDivElement>(null);
  useFitPhone(stage);
  return (
    <div ref={stage} className="sp-phone-stage">
      <div className="td-phone">
        <CssPhone state={state} guest={c.story.guest} card={c.story.card} />
      </div>
    </div>
  );
}

/** A page: its sections, then the shared footer and the keep-scrolling bar to the next page (config `continueChain`). */
export function Page({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Footer />
      <KeepScrolling />
    </>
  );
}

/**
 * The surface of a page's body sections (themes.json `sections.pageBody`), or `pageBodyAlt` when the page's own
 * surface is the same, so the hero and the body never run together.
 */
export function useBodySurface(pageRole: string) {
  const page = useSurface(pageRole);
  const body = useSurface('pageBody');
  const alt = useSurface('pageBodyAlt');
  return page === body ? alt : body;
}

/**
 * The top of a page: eyebrow, the title rising from its line mask, the lead and the page's own controls. On a
 * first visit the rise plays after the opening; a page reached by a page change is already composed under the
 * cover and the opening window is its entrance (B09), as on the templates pages. Static tier: nothing moves.
 */
export function Hero({
  role,
  eyebrow,
  title,
  lead,
  children,
  wide = false,
  art,
}: {
  role: string;
  eyebrow: string;
  title: string;
  lead?: string;
  children?: ReactNode;
  wide?: boolean;
  art?: ReactNode;
}) {
  const { lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface(role);

  useLayoutEffect(() => {
    if (tier === 'static' || isRevealed()) return;
    const el = root.current!;
    const lines = el.querySelectorAll('.sp-title .ln-i');
    const fades = el.querySelectorAll('[data-sp-fade]');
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
    <section ref={root} className={`sp-hero${wide ? ' sp-hero--wide' : ''}`} data-surface={surface} aria-labelledby="sp-title">
      <div className={`container${art ? ' sp-hero-grid' : ''}`}>
        <div className="sp-hero-main">
          <div className="sp-head">
            <p className="t-eyebrow sec-eyebrow" data-sp-fade="">
              <span className="sec-rule" aria-hidden="true" />
              {eyebrow}
            </p>
            <h1 id="sp-title" className="sp-title t-display">
              <span className="mask ln">
                <span className="ln-i">{title}</span>
              </span>
            </h1>
            {lead && (
              <p className="t-lead sp-lead" data-sp-fade="">
                {lead}
              </p>
            )}
          </div>
          {children && <div data-sp-fade="">{children}</div>}
        </div>
        {art && (
          <div className="sp-hero-art" aria-hidden="true" data-sp-fade="">
            {art}
          </div>
        )}
      </div>
    </section>
  );
}

/** A body section of a page with the site's standard reveals; its title is a level-2 heading. */
export function Band({ id, surface, title, eyebrow, children, className = '' }: { id: string; surface: string; title?: string; eyebrow?: string; children: ReactNode; className?: string }) {
  const { lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  useReveals(root, tier, lang);
  return (
    <section ref={root} id={id} className={`section sp-band ${className}`} data-surface={surface} aria-labelledby={title ? `${id}-title` : undefined}>
      <div className="container">
        {(eyebrow || title) && (
          <div className="sp-band-head">
            {eyebrow && (
              <p className="t-eyebrow sec-eyebrow" data-rv="fade">
                <span className="sec-rule" aria-hidden="true" />
                {eyebrow}
              </p>
            )}
            {title && (
              <h2 id={`${id}-title`} className="sp-h2 t-display" data-rv="fade">
                {title}
              </h2>
            )}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

/** The two ways on from a page: start an invitation, or see the templates. */
export function Actions({ start = true }: { start?: boolean }) {
  const { to } = useLang();
  const w = useSiteWords().common;
  return (
    <div className="sp-actions">
      {start && (
        <TLink to={to(config.routes.start)} className="pill pill-gold pill-lg">
          <span>{w.start}</span>
          <Arrow size={15} />
        </TLink>
      )}
      <TLink to={to(config.routes.templates)} className={start ? 'pill pill-ghost pill-lg' : 'pill pill-gold pill-lg'}>
        <span>{w.toTemplates}</span>
        <Arrow size={15} />
      </TLink>
    </div>
  );
}
