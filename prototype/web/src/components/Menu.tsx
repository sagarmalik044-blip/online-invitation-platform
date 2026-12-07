import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { gsap } from 'gsap';
import { config, fill, useLang } from '../app/i18n';
import { TLink } from './TLink';
import { useTier } from '../app/useTier';
import { lockScroll } from '../engine/scroll';
import { getThemeId, setTheme, subscribeTheme, themeIds, themeLabel, themeSwatch, type ThemeId } from '../theme/theme';
import { useSurface } from '../theme/useSurface';
import { Arrow } from './Arrow';
import { Monogram } from './Logo';
import { cubicBezier } from '../engine/ease';
import type { RouteKey } from '../app/routes';

/** card rise and drop, matched to the measured reference (config `motion.menu`) */
const MM = config.motion.menu;
const riseEase = cubicBezier(MM.rise.ease);
const dropEase = cubicBezier(MM.drop.ease);
/** on phones the reference covers the page with its own colour instead of dimming it (config `menuCards.narrowMaxPx`) */
const NARROW = `(max-width: ${config.menuCards.narrowMaxPx}px)`;
/** set on the html element while the menu covers the page (phones), so the header takes the menu's surface */
export const MENU_COVER_ATTR = 'data-menu-cover';

/**
 * A closed menu stays in the layout but is invisible and inert (visibility, not display): its cards keep the place
 * the close left them, as on the reference, and it is neither focusable nor exposed to assistive technology.
 */
const setShown = (el: HTMLElement, shown: boolean) => {
  el.classList.toggle('is-closed', !shown);
  el.inert = !shown;
};
const isShown = (el: HTMLElement) => !el.classList.contains('is-closed');

const LINKS: { key: 'home' | 'templates' | 'about'; path: string }[] = [
  { key: 'home', path: config.routes.home },
  { key: 'templates', path: config.routes.templates },
  { key: 'about', path: config.routes.about },
];
/** the smaller second list of pages under the main links (config `menuMore`) */
const MORE = (config.menuMore as RouteKey[]).filter((k) => k in config.routes);

/**
 * The menu as stacked cards over the page (owner decision L-35, reference B08): under the header at the right, a
 * card of the pages, a card with the tagline, contact, languages and the look, and a call-to-action card; the page
 * stays visible behind a light wash. The cards rise 122 px with a tilt, 67 ms apart, and drop back the last one
 * first; a click on the page around them closes the menu. Card colours follow the theme (`sections.menuCard`,
 * `sections.menuCardDark`); sizes come from config `menuCards`. Focus moves into the menu and stays inside, Escape
 * closes and returns focus to the button. Static tier: instant.
 */
export function Menu({ open, onClose, buttonRef }: { open: boolean; onClose: () => void; buttonRef: RefObject<HTMLButtonElement | null> }) {
  const { c, to, bare } = useLang();
  const { tier } = useTier();
  const theme = useSyncExternalStore(subscribeTheme, getThemeId, getThemeId);
  // a look's name in the page's language (content `menu.looks`; the audit's A2-20: English names on the Hindi site)
  const lookName = (id: ThemeId) => (c.menu.looks as Record<string, string | undefined>)[id] ?? themeLabel(id);
  // the light cards and the call-to-action card take the menu's pair (themes.json `sections`, L-34a, L-35)
  const cardSurface = useSurface('menuCard');
  const ctaSurface = useSurface('menuCardDark');
  // the wash's colour on phones, where it covers the page
  const washSurface = useSurface('menu');
  const root = useRef<HTMLDivElement>(null);
  const wash = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    tl.current?.kill();
    const cards = el.querySelectorAll('[data-menu-item]');
    const w = wash.current;
    // phones: the wash is the menu's own colour and covers the page; elsewhere a light black dim (reference B08, M5)
    const narrow = window.matchMedia(NARROW).matches;
    const R = MM.rise;
    const travel = narrow ? R.narrowTravelPx : R.travelPx;
    if (open) {
      setShown(el, true);
      lockScroll(true);
      if (w) w.classList.toggle('is-cover', narrow);
      document.documentElement.toggleAttribute(MENU_COVER_ATTR, narrow);
      const washTo = narrow ? MM.wash.narrowOpacity : MM.wash.opacity;
      if (tier === 'static') {
        gsap.set(cards, { y: 0, rotate: 0, opacity: 1 });
        gsap.set(w, { opacity: washTo });
      } else {
        tl.current = gsap
          .timeline()
          .fromTo(w, { opacity: 0 }, { opacity: washTo, duration: MM.wash.duration, ease: 'none' }, 0)
          .fromTo(cards, { y: travel, rotate: R.rotateDeg, opacity: 0 }, { y: 0, rotate: 0, opacity: 1, duration: R.duration, ease: riseEase, stagger: narrow ? R.narrowStagger : R.stagger }, MM.openAt);
      }
      (el.querySelector('[data-menu-item] a') as HTMLElement | null)?.focus({ preventScroll: true });
    } else if (isShown(el)) {
      const finish = () => {
        setShown(el, false);
        lockScroll(false);
        document.documentElement.removeAttribute(MENU_COVER_ATTR);
      };
      if (tier === 'static') finish();
      else {
        const D = MM.drop;
        tl.current = gsap
          .timeline({ onComplete: finish })
          // the cards drop back with the tilt and fade, the last one first; then the wash leaves (reference B08 close)
          .to(Array.from(cards).reverse(), { y: travel, rotate: R.rotateDeg, opacity: 0, duration: D.duration, ease: dropEase, stagger: D.stagger }, D.delay)
          .to(w, { opacity: 0, duration: MM.wash.duration, ease: 'none' }, MM.wash.closeDelay);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tier]);

  // Escape closes; focus stays inside (menu button + cards)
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
    <div ref={root} id="site-menu" className="menu is-closed" inert role="dialog" aria-modal="true" aria-label={c.header.menu}>
      {/* the page dims a little behind the cards; a click on it closes the menu and focus goes back to the button
          (keyboard: Escape or the button) */}
      <div
        ref={wash}
        className="menu-wash"
        aria-hidden="true"
        data-surface={washSurface}
        data-surface-local=""
        onClick={() => {
          onClose();
          buttonRef.current?.focus({ preventScroll: true });
        }}
      />
      <div className="menu-cards" data-lenis-prevent="">
        <nav className="menu-card menu-card--nav" data-menu-item="" data-surface={cardSurface} data-surface-local="" aria-label={c.menu.eyebrow}>
          <ul className="menu-links">
            {LINKS.map((l) => (
              <li key={l.key}>
                <TLink to={to(l.path)} className="menu-link" aria-current={bare === l.path ? 'page' : undefined} onClick={onClose}>
                  <span className="txt">{c.nav[l.key]}</span>
                  <span className="menu-mark" aria-hidden="true" />
                </TLink>
              </li>
            ))}
          </ul>
          {MORE.length > 0 && (
            <ul className="menu-more">
              {MORE.map((k) => (
                <li key={k}>
                  <TLink to={to(config.routes[k])} className="menu-more-link" aria-current={bare === config.routes[k] ? 'page' : undefined} onClick={onClose}>
                    {c.nav[k]}
                  </TLink>
                </li>
              ))}
            </ul>
          )}
        </nav>
        <div className="menu-card menu-card--info" data-menu-item="" data-surface={cardSurface} data-surface-local="">
          <p className="menu-tagline t-accent">{c.menu.tagline}</p>
          <div className="menu-meta">
            <p className="t-eyebrow menu-eyebrow">{c.menu.contactTitle}</p>
            <a className="u-link" href={`mailto:${config.contact.supportEmail}`}>
              {config.contact.supportEmail}
            </a>
            <span className="menu-note">{c.footer.supportNote}</span>
          </div>
          <div className="menu-meta">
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
            <div role="radiogroup" aria-label={c.menu.themeTitle} className="menu-meta menu-themes">
              <p className="t-eyebrow menu-eyebrow">
                {c.menu.themeTitle} <span className="menu-theme-name">{lookName(theme)}</span>
              </p>
              <div className="theme-row">
                {themeIds.map((id: ThemeId) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={theme === id}
                    className="theme-chip"
                    data-theme-id={id}
                    title={lookName(id)}
                    aria-label={fill(c.a11y.theme, { name: lookName(id) })}
                    onClick={() => setTheme(id)}
                  >
                    <span className="theme-dot" aria-hidden="true" style={{ background: themeSwatch(id) }} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <TLink to={to(config.routes.templates)} className="menu-card menu-card--cta" data-menu-item="" data-surface={ctaSurface} data-surface-local="" onClick={onClose}>
          <span className="menu-cta-mark" aria-hidden="true">
            <Monogram size={22} />
          </span>
          <span className="menu-cta-label">{c.header.cta}</span>
          <span className="menu-cta-arrow" aria-hidden="true">
            <Arrow size={16} />
          </span>
        </TLink>
      </div>
    </div>
  );
}
