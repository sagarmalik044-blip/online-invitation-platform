import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { config, useLang } from '../app/i18n';
import { scrollToTop } from '../engine/scroll';
import { useTier } from '../app/useTier';
import { Monogram, Wordmark } from '../components/Logo';
import { useSurface } from '../theme/useSurface';
import { endAnimations } from '../app/pageLeave';

type LegalId = keyof ReturnType<typeof useLang>['c']['footer']['legal'];
type SocialId = keyof ReturnType<typeof useLang>['c']['footer']['social'];

/** Footer on deep wine: the closing line rises from line masks; support, legal and social placeholders from config. */
export function Footer() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('footer');

  useLayoutEffect(() => {
    if (tier === 'static' || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.from(root.current!.querySelectorAll('.ft-big .ln-i'), {
        yPercent: 112,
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
          </span>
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
