import { useRef, type CSSProperties } from 'react';
import { gsap } from 'gsap';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';
import { useStageLost } from '../app/stageStatus';

const GF = config.home.gifts;
const BLOOM = config.pageBlooms.find((b) => b.at.startsWith('#gifts'));

/**
 * Gifts and blessings (E01; spec homepage row 9, WIREFRAMES §1 item 9): a sample blessing wall and the shagun card,
 * with the documented promise (OD-04: shagun goes from the guest's own UPI app to the hosts' UPI ID; the platform
 * holds no gift money and takes no fee on gifts). When the wall comes into view its cards float in from around it
 * and gather into place, once (gather, never scatter: L-31), while a soft golden light blooms behind them: a shader
 * in the shared canvas on the 3D tiers (config `pageBlooms`), a CSS glow on 2d (and while the 3D context is lost);
 * static: everything in place.
 */
export function Gifts() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const lost = useStageLost();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('gifts');
  const k = c.gifts;
  const cssGlow = !tier.startsWith('3d') || lost || !BLOOM?.enabled;
  useReveals(root, tier, lang, (el) => {
    const wall = el.querySelector<HTMLElement>('.gf-wall');
    if (!wall) return;
    const cards = Array.from(wall.querySelectorAll<HTMLElement>('.gf-card'));
    const wr = wall.getBoundingClientRect();
    const cx = wr.left + wr.width / 2;
    const cy = wr.top + wr.height / 2;
    const tl = gsap.timeline({ scrollTrigger: { trigger: wall, start: GF.start, once: true } });
    cards.forEach((card, i) => {
      const r = card.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx;
      const dy = r.top + r.height / 2 - cy;
      const len = Math.hypot(dx, dy) || 1;
      tl.from(
        card,
        { x: (dx / len) * GF.floatPx, y: (dy / len) * GF.floatPx + GF.riseY, rotate: (i % 2 ? 1 : -1) * GF.floatRotate, opacity: 0, duration: GF.duration, ease: 'expo.out' },
        i * GF.stagger,
      );
    });
    const glow = el.querySelector('.gf-glow');
    if (glow) tl.from(glow, { opacity: 0, scale: 0.8, duration: GF.duration * 1.4, ease: 'expo.out' }, 0);
  });

  return (
    <section ref={root} id="gifts" className="section gf" data-surface={surface} aria-labelledby="gf-title">
      <div className="container gf-grid">
        <div className="gf-copy">
          <p className="t-eyebrow sec-eyebrow" data-rv="fade">
            <span className="sec-rule" aria-hidden="true" />
            {k.eyebrow}
          </p>
          <h2 id="gf-title" className="gf-title t-display" data-rv="fade">
            {k.title}
          </h2>
          <p className="gf-lead t-lead" data-rv="fade">
            {k.lead}
          </p>
        </div>
        <div className="gf-stage">
          {cssGlow && <span className="gf-glow" aria-hidden="true" />}
          <ul className="gf-wall" aria-label={k.wall}>
            {k.wishes.map((w, i) => (
              <li key={i} className="gf-card" style={{ '--r': `${GF.tilts[i % GF.tilts.length]}deg` } as CSSProperties}>
                <figure>
                  <blockquote>
                    <p>{w.t}</p>
                  </blockquote>
                  <figcaption>{w.by}</figcaption>
                </figure>
              </li>
            ))}
            <li className="gf-card gf-card--shagun" style={{ '--r': '0deg' } as CSSProperties}>
              <span className="gf-sh-ico" aria-hidden="true">
                <svg viewBox="0 0 32 32" width="30" height="30">
                  <rect x="5" y="12" width="22" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
                  <path d="M4 12h24M16 12v15M16 12c-3-5-9-5-8-1s8 1 8 1c0 0 7 3 8-1s-5-4-8 1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="gf-sh-t">{k.shagun}</span>
              <span className="gf-sh-by">{k.shagunBy}</span>
              <span className="gf-sh-n">{k.shagunNote}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
