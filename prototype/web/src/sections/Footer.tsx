import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { config, useLang } from '../app/i18n';
import { scrollToTop } from '../engine/scroll';
import { useTier } from '../app/useTier';
import { Monogram, Wordmark } from '../components/Logo';
import { useSurface } from '../theme/useSurface';
import { endAnimations } from '../app/pageLeave';
import { TLink } from '../components/TLink';

type LegalId = keyof ReturnType<typeof useLang>['c']['footer']['legal'];
type SocialId = keyof ReturnType<typeof useLang>['c']['footer']['social'];
type RouteId = keyof typeof config.routes;

/**
 * Footer on deep wine: the closing line rises from line masks; support, legal, company (WIREFRAMES §1: about, partners
 * login, cookie preferences) and social links from config, shown as placeholders until admin sets their addresses.
 */
export function Footer() {
  const { c, to, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('footer');

  useLayoutEffect(() => {
    if (tier === 'static' || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.from(root.current!.querySelectorAll('.ft-big .ln-i'), {
        // 112 % of the line's height, in whole pixels: text never sits between device pixels, even while it waits
        // below its mask (A05; 112 % of an 87 px line put it at 97.44 px)
        y: (_i: number, el: HTMLElement) => Math.round(el.offsetHeight * 1.12),
        rotate: 3,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.08,
        scrollTrigger: { trigger: root.current, start: 'top 72%', once: true },
      });
      gsap.from(root.current!.querySelectorAll('[data-ft-fade]'), {
        opacity: 0,
        y: 16,
        duration: 0.9,
        ease: 'expo.out',
        stagger: 0.06,
        scrollTrigger: { trigger: root.current, start: 'top 60%', once: true },
      });
    }, root);
    return () => endAnimations(ctx);
  }, [tier, lang]);

  if (!config.features.footer) return null;
  const linkOrPlaceholder = (label: string, url: string) =>
    url ? (
      <a className="u-link" href={url} rel="noopener">
        {label}
      </a>
    ) : (
      <span className="ph">
        {label} <small>({c.footer.placeholderLink})</small>
      </span>
    );
  return (
    <footer ref={root} className="site-footer section" data-surface={surface}>
      <div className="container">
        <p className="ft-big t-display">
          <span className="mask ln">
            <span className="ln-i">{c.footer.bigA}</span>
          </span>{' '}
          {/* keeps the two lines apart as words in the text (find in page, copy); takes no room between blocks */}
          <span className="mask ln">
            <span className="ln-i">
              <span className="t-accent">{c.footer.bigAccent}</span> {c.footer.bigB}
            </span>
          </span>
        </p>
        <div className="ft-cols">
          <div data-ft-fade="">
            <h3>{c.footer.supportTitle}</h3>
            <ul>
              <li>
                <a className="u-link" href={`mailto:${config.contact.supportEmail}`}>
                  {config.contact.supportEmail}
                </a>
              </li>
              <li className="ft-note">{c.footer.supportNote}</li>
            </ul>
          </div>
          <div data-ft-fade="">
            <h3>{c.footer.legalTitle}</h3>
            <ul>
              {config.legal.map((l) => (
                <li key={l.id}>{linkOrPlaceholder(c.footer.legal[l.id as LegalId], l.url)}</li>
              ))}
            </ul>
          </div>
          <div data-ft-fade="">
            <h3>{c.footer.companyTitle}</h3>
            <ul>
              {config.company.map((l) => {
                // a page's own name unless the footer words give this link one (config `_company_note`)
                const label = (c.footer.company as Partial<Record<string, string>>)[l.id] ?? (l.route ? c.nav[l.route as RouteId] : l.id);
                return (
                  <li key={l.id}>
                    {l.route ? (
                      <TLink className="u-link" to={to(config.routes[l.route as RouteId])}>
                        {label}
                      </TLink>
                    ) : (
                      linkOrPlaceholder(label, l.url)
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          <div data-ft-fade="">
            <h3>{c.footer.socialTitle}</h3>
            <ul>
              {config.social.map((s) => (
                <li key={s.id}>{linkOrPlaceholder(c.footer.social[s.id as SocialId], s.url)}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="ft-bottom" data-ft-fade="">
          <span className="ft-lockup" aria-hidden="true">
            <Monogram size={26} />
            <Wordmark a={c.brand.wordA} b={c.brand.wordB} />
          </span>
          <span>{c.footer.copyright}</span>
          <button type="button" className="ft-top u-link" onClick={() => scrollToTop(false)}>
            {c.footer.backTop} ↑
          </button>
        </div>
      </div>
    </footer>
  );
}
