import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { useLocation } from 'react-router';
import { fill, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { TLink } from '../components/TLink';
import { Arrow } from '../components/Arrow';
import { Footer } from '../sections/Footer';
import { KeepScrolling } from '../sections/KeepScrolling';
import { isRevealed, onReveal } from '../app/boot';
import { MotifSvg } from '../art/Motifs';
import { useSurface } from '../theme/useSurface';

/** Placeholder page (built in a later run) that carries the shared header, transitions, surfaces and footer. */
export function Stub({ page }: { page: 'templates' | 'about' }) {
  const { c, to, lang } = useLang();
  const { search } = useLocation();
  const { tier } = useTier();
  const s = c.stub[page];
  const root = useRef<HTMLElement>(null);
  const surface = useSurface(page === 'templates' ? 'templatesPage' : 'aboutPage');
  const occ = new URLSearchParams(search).get('occasion');
  const occName = occ && occ in c.templates ? c.templates[occ as keyof typeof c.templates].name : '';

  useLayoutEffect(() => {
    // reached by a page change: the page is already composed under the cover and the opening hole is the
    // entrance, as on the reference (B09); the rise below plays on a first visit, after the opening
    if (tier === 'static' || isRevealed()) return;
    const el = root.current!;
    const lines = el.querySelectorAll('.ln-i');
    const fades = el.querySelectorAll('[data-stub-fade]');
    gsap.set(lines, { yPercent: 112, rotate: 4 });
    gsap.set(fades, { opacity: 0, y: 16 });
    const un = onReveal(() => {
      gsap
        .timeline({ delay: 0.55 })
        .to(lines, { yPercent: 0, rotate: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08 })
        .to(fades, { opacity: 1, y: 0, duration: 0.85, ease: 'expo.out', stagger: 0.07 }, 0.3);
    });
    return () => {
      un();
      gsap.killTweensOf([lines, fades]);
      gsap.set([lines, fades], { clearProps: 'transform,opacity,visibility' });
    };
  }, [tier, page, lang]);

  return (
    <>
      <section ref={root} className="stub" data-surface={surface} aria-labelledby="stub-title">
        <div className="container stub-grid">
          <div>
            <p className="t-eyebrow sec-eyebrow" data-stub-fade="">
              <span className="sec-rule" aria-hidden="true" />
              {s.eyebrow}
            </p>
            <h1 id="stub-title" className="t-display">
              <span className="mask ln">
                <span className="ln-i">{s.title}</span>
              </span>
            </h1>
            {occName && s.occasion && (
              <p className="stub-occ" data-stub-fade="">
                {fill(s.occasion, { name: occName })}
              </p>
            )}
            <p className="t-lead" data-stub-fade="">
              {s.body}
            </p>
            <div className="stub-back" data-stub-fade="">
              <TLink to={to('/')} className="arrow-link">
                <span className="arrow" style={{ transform: 'scaleX(-1)' }}>
                  <Arrow />
                </span>
                <span className="label">{c.stub.back}</span>
              </TLink>
            </div>
          </div>
          <div className="stub-art" aria-hidden="true" data-stub-fade="">
            <span className="stub-card">
              <MotifSvg motif={page === 'templates' ? 'gift' : 'rings'} size={190} />
            </span>
          </div>
        </div>
      </section>
      <Footer />
      <KeepScrolling />
    </>
  );
}
