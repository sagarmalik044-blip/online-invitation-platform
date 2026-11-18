import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { TLink } from '../components/TLink';
import { Arrow } from '../components/Arrow';
import { useSurface } from '../theme/useSurface';
import { endAnimations } from '../app/pageLeave';

/**
 * Intro on pearl ivory: the statement lights up word by word as you scroll (scrubbed, reversible); the eyebrow
 * and link rise in. The pearl colour arrives as a cursor-origin wipe while the journey's card contracts
 * (data-wipe-lead), so the card lands on pearl. Static tier: fully visible.
 */
export function Intro() {
  const { c, to, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('intro');
  const words = c.intro.statement.split(' ');

  useLayoutEffect(() => {
    if (tier === 'static') return;
    const ctx = gsap.context(() => {
      const ws = root.current!.querySelectorAll('.w');
      gsap.fromTo(
        ws,
        { opacity: 0.12, y: 6 },
        {
          opacity: 1,
          y: 0,
          ease: 'none',
          stagger: 0.12,
          scrollTrigger: { trigger: root.current!.querySelector('.intro-statement'), start: 'top 82%', end: 'bottom 46%', scrub: 0.7 },
        },
      );
      gsap.from(root.current!.querySelectorAll('[data-intro-fade]'), {
        opacity: 0,
        y: 22,
        duration: 0.95,
        ease: 'expo.out',
        stagger: 0.08,
        scrollTrigger: { trigger: root.current, start: 'top 72%', once: true },
      });
    }, root);
    return () => endAnimations(ctx);
  }, [tier, lang]);

  if (!config.features.introSection) return null;
  return (
    <section ref={root} id="approach" className="section intro" data-surface={surface} data-wipe-lead="1" aria-labelledby="intro-eyebrow">
      <div className="container">
        <p id="intro-eyebrow" className="t-eyebrow sec-eyebrow" data-intro-fade="">
          <span className="sec-rule" aria-hidden="true" />
          {c.intro.eyebrow}
        </p>
        <p className="intro-statement">
          {words.map((w, i) => (
            <span key={i} className="w">
              {w}
              {i < words.length - 1 ? ' ' : ''}
            </span>
          ))}
        </p>
        <TLink to={to(config.routes.about)} className="arrow-link" data-intro-fade="">
          <span className="arrow">
            <Arrow />
          </span>
          <span className="label">{c.intro.link}</span>
        </TLink>
      </div>
    </section>
  );
}
