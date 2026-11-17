import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { gsap } from 'gsap';
import { config, fill, useLang } from '../app/i18n';
import { TLink } from './TLink';
import { useTier } from '../app/useTier';
import { lockScroll } from '../engine/scroll';
import { backdropCss, getThemeId, setTheme, subscribeTheme, themeIds, themeLabel, themeSwatch, type ThemeId } from '../theme/theme';
import { Arrow } from './Arrow';
import { bandMask, bandOpacity, discMask, edgeTint, featherFor } from '../engine/wipe';

const LINKS: { key: 'home' | 'templates' | 'about'; path: string }[] = [
  { key: 'home', path: config.routes.home },
  { key: 'templates', path: config.routes.templates },
  { key: 'about', path: config.routes.about },
];

/**
 * Full-screen menu (brief Part E): opened by a circular colour wipe that grows from the menu button with a
 * leading ring of light; links rise from masks with a slight tilt and a 50 ms stagger; the secondary column
 * fades in after. Closing runs the same in reverse, faster. Focus is trapped inside, Escape closes and returns
 * focus to the button. Static tier: instant.
 */
export function Menu({ open, onClose, buttonRef }: { open: boolean; onClose: () => void; buttonRef: RefObject<HTMLButtonElement | null> }) {
  const { c, to, bare } = useLang();
  const { tier } = useTier();
  const theme = useSyncExternalStore(subscribeTheme, getThemeId, getThemeId);
  const root = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const prog = useRef({ p: 0, ox: 0, oy: 0 });

  const paint = () => {
    const s = prog.current;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const far = Math.hypot(Math.max(s.ox, W - s.ox), Math.max(s.oy, H - s.oy));
    const feather = featherFor(W, H);
    const e = 1 - Math.pow(1 - Math.min(1, s.p), 1.7);
    const r = e * (far + feather + 30);
    const at = `circle at ${s.ox.toFixed(0)}px ${s.oy.toFixed(0)}px`;
    const m = discMask(at, r, feather);
    bg.current!.style.maskImage = m;
    bg.current!.style.webkitMaskImage = m;
    // the second colour layer: a soft lift of the menu's own colour just inside the edge (no gold ring, QA-33)
    const band = bandMask(at, r, feather);
    ring.current!.style.maskImage = band;
    ring.current!.style.webkitMaskImage = band;
    ring.current!.style.opacity = bandOpacity(s.p).toFixed(3);
  };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    tl.current?.kill();
    const items = el.querySelectorAll('[data-menu-item]');
    const fades = el.querySelectorAll('[data-menu-fade]');
    const s = prog.current;
    if (open) {
      el.hidden = false;
      lockScroll(true);
      bg.current!.style.background = backdropCss('wine');
      ring.current!.style.background = edgeTint('wine');
      const b = buttonRef.current?.getBoundingClientRect();
      s.ox = b ? b.left + b.width / 2 : window.innerWidth - 60;
      s.oy = b ? b.top + b.height / 2 : 40;
      if (tier === 'static') {
        s.p = 1.2;
        paint();
        gsap.set(items, { yPercent: 0, rotate: 0 });
        gsap.set(fades, { opacity: 1, y: 0 });
      } else {
        tl.current = gsap
          .timeline()
          .to(s, { p: 1, duration: 0.85, ease: 'power3.inOut', onUpdate: paint })
          .fromTo(items, { yPercent: 115, rotate: 4 }, { yPercent: 0, rotate: 0, duration: 0.9, ease: 'expo.out', stagger: 0.05 }, 0.32)
          .fromTo(fades, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6, ease: 'expo.out', stagger: 0.05 }, 0.55);
      }
      (el.querySelector('[data-menu-item] a') as HTMLElement | null)?.focus({ preventScroll: true });
    } else if (!el.hidden) {
      const finish = () => {
        el.hidden = true;
        lockScroll(false);
      };
      if (tier === 'static') finish();
      else
        tl.current = gsap
          .timeline({ onComplete: finish })
          .to(fades, { opacity: 0, y: -8, duration: 0.2, ease: 'power1.inOut' }, 0)
          .to(Array.from(items).reverse(), { yPercent: -110, duration: 0.34, ease: 'power3.inOut', stagger: 0.03 }, 0)
          .to(s, { p: 0, duration: 0.55, ease: 'power3.inOut', onUpdate: paint }, 0.12);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tier]);

  // Escape closes; focus stays inside (menu button + overlay)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        buttonRef.current?.focus();
      }
      if (e.key === 'Tab') {
        const scope = [buttonRef.current, ...Array.from(root.current?.querySelectorAll<HTMLElement>('a[href], button') ?? [])].filter(Boolean) as HTMLElement[];
        const i = scope.indexOf(document.activeElement as HTMLElement);
        if (i === -1) return;
        if (e.shiftKey && i === 0) {
          e.preventDefault();
          scope[scope.length - 1]!.focus();
        } else if (!e.shiftKey && i === scope.length - 1) {
          e.preventDefault();
          scope[0]!.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose, buttonRef]);

  return (
    <div ref={root} id="site-menu" className="menu" hidden role="dialog" aria-modal="true" aria-label={c.header.menu} data-surface="wine" data-surface-local="">
      <div ref={bg} className="menu-bg" />
      <div ref={ring} className="menu-ring" />
      <div className="menu-inner">
        <nav aria-label={c.menu.eyebrow} className="menu-nav">
          <p className="t-eyebrow menu-eyebrow" data-menu-fade="">
            {c.menu.eyebrow}
          </p>
          <ul className="menu-links">
            {LINKS.map((l, i) => (
              <li key={l.key} className="mask">
                <span data-menu-item="" className="mask-inner">
                  <TLink to={to(l.path)} className="menu-link" aria-current={bare === l.path ? 'page' : undefined} onClick={onClose}>
                    <span className="idx tabular">{String(i + 1).padStart(2, '0')}</span>
                    <span className="txt">{c.nav[l.key]}</span>
                    <span className="menu-arrow" aria-hidden="true">
                      <Arrow size={28} />
                    </span>
                  </TLink>
                </span>
              </li>
            ))}
          </ul>
        </nav>
        <aside className="menu-side">
          <p className="menu-tagline t-accent" data-menu-fade="">
            {c.menu.tagline}
          </p>
          <div data-menu-fade="">
            <p className="t-eyebrow menu-eyebrow">{c.menu.contactTitle}</p>
            <a className="u-link" href={`mailto:${config.contact.supportEmail}`}>
              {config.contact.supportEmail}
            </a>
            <span className="menu-note">{c.footer.supportNote}</span>
          </div>
          <div data-menu-fade="">
            <p className="t-eyebrow menu-eyebrow">{c.menu.languagesTitle}</p>
            <p className="menu-langs">
              {config.languages.map((l) => (
                <span key={l.code} lang={l.code} className={l.available ? undefined : 'is-off'}>
                  {l.endonym}
                </span>
              ))}
            </p>
          </div>
          {config.features.themeSwitcher && (
            <div data-menu-fade="" role="radiogroup" aria-label={c.menu.themeTitle} className="menu-themes">
              <p className="t-eyebrow menu-eyebrow">{c.menu.themeTitle}</p>
              <div className="theme-row">
                {themeIds.map((id: ThemeId) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={theme === id}
                    className="theme-chip"
                    data-theme-id={id}
                    aria-label={fill(c.a11y.theme, { name: themeLabel(id) })}
                    onClick={() => setTheme(id)}
                  >
                    <span className="theme-dot" aria-hidden="true" style={{ background: themeSwatch(id) }} />
                    {themeLabel(id)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
