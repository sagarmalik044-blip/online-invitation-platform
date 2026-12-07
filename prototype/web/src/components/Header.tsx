import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { gsap } from 'gsap';
import { config, useLang } from '../app/i18n';
import { TLink } from './TLink';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useTier } from '../app/useTier';
import { addTick } from '../engine/ticker';
import { scrollState } from '../engine/scroll';
import { journey } from '../engine/journey';
import { opening } from '../app/opening';
import { onReveal } from '../app/boot';
import { motion, setMotionPaused, subscribeMotion } from '../engine/motion';
import { Monogram, Wordmark } from './Logo';
import { MENU_COVER_ATTR, Menu } from './Menu';
import { headWipe } from './Backdrop';
import { RollText, setFillOrigin, useMagnetic } from './Micro';
import { Arrow } from './Arrow';
import { applyVars, getThemeId, heroPairVars, surfaceFor } from '../theme/theme';

/**
 * Header: the lockup on the left; pause-motion, language, call to action and menu on the right.
 * It stays in place while scrolling, as on the reference (B10; config `features.headerTuck` makes it tuck away on
 * the way down and return on the way up), adapts to the surface beneath it, and enters after the opening with the
 * reference's interface timing (rise 48 px, expo-out, 0.1 s offsets). While the menu's cards are open the page stays
 * visible, so the header keeps the page's surface (on phones the menu covers the page in its own colour, and the
 * header takes that surface); its other controls stay in view but inert (L-35).
 */
export function Header() {
  const { c, to } = useLang();
  const { tier } = useTier();
  const [open, setOpen] = useState(false);
  const paused = useSyncExternalStore(subscribeMotion, () => motion.paused, () => motion.paused);
  const header = useRef<HTMLElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const cta = useMagnetic<HTMLAnchorElement>(0.3);
  const menuMag = useMagnetic<HTMLButtonElement>(0.3);
  const openRef = useRef(open);
  openRef.current = open;

  // entrance after the opening
  useEffect(() => {
    const el = header.current!;
    const items = el.querySelectorAll('[data-hd-in]');
    if (tier === 'static') return;
    gsap.set(items, { y: 48, opacity: 0 });
    const un = onReveal(() => {
      gsap.to(items, { y: 0, opacity: 1, duration: 0.8, ease: 'expo.out', stagger: 0.1, delay: 0.05, clearProps: 'transform,opacity' });
    });
    return () => {
      un();
      gsap.killTweensOf(items);
      gsap.set(items, { clearProps: 'transform,opacity' });
    };
  }, [tier]);

  // tuck away on the way down, return on the way up; surface follows what is under the header
  useEffect(() => {
    const el = header.current!;
    let hidden = false;
    let lastSurface = '';
    let lastPair = '';
    let pairSet: string[] = [];
    let acc = 0;
    let lastY = scrollState.y;
    // the header's items (the logo and each control), with their centres on screen; during a section's colour wipe
    // each one takes the new colours when the disc reaches it (QA-35)
    const items = Array.from(el.querySelectorAll<HTMLElement>('.hd-logo, .hd-right > *'));
    const centres = items.map(() => ({ x: 0, y: 0 }));
    const itemSurf = items.map(() => '');
    const measureItems = () =>
      items.forEach((it, k) => {
        const r = it.getBoundingClientRect();
        centres[k] = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
    measureItems();
    const ro = new ResizeObserver(measureItems);
    items.forEach((it) => ro.observe(it));
    window.addEventListener('resize', measureItems);
    const un = addTick(() => {
      const y = scrollState.y;
      const dy = y - lastY;
      lastY = y;
      if (config.features.headerTuck && tier !== 'static') {
        acc = Math.sign(dy) === Math.sign(acc) ? acc + dy : dy;
        const focusInside = el.contains(document.activeElement);
        let h = hidden;
        if (y < 120 || openRef.current || focusInside) h = false;
        else if (acc > 40) h = true;
        else if (acc < -24) h = false;
        if (h !== hidden) {
          hidden = h;
          el.classList.toggle('is-tucked', h);
        }
      }
      const overJourney = journey.mounted && opening.phase === 'done' && journey.offsetY > -journey.vh + 72 && journey.coverage > 0;
      // what actually lies under the header: during a section wipe the backdrop reports the colour covering the
      // header strip (it changes when the wipe's disc reaches the header, not at the wipe's halfway point, QA-35)
      const ds = document.documentElement.dataset;
      // the menu's cards leave the page in view, so the header keeps the page's surface while it is open; on phones
      // the menu covers the page with its own colour, and the header then takes that surface (L-35)
      const covered = document.documentElement.hasAttribute(MENU_COVER_ATTR);
      const s = covered ? surfaceFor('menu') : overJourney ? journey.surface : (ds.headSurface ?? ds.surface ?? 'dark');
      if (s !== lastSurface) {
        el.dataset.surface = s;
        lastSurface = s;
      }
      // during a section's wipe each item follows the colour under its own centre; otherwise the items inherit the
      // header's surface (and over the journey its world's pair, which an item's own surface would override)
      const perItem = headWipe.on && !covered && !overJourney;
      for (let k = 0; k < items.length; k++) {
        let v = '';
        if (perItem) {
          const c = centres[k]!;
          v = headWipe.r - headWipe.feather * 0.5 > Math.hypot(c.x - headWipe.ox, c.y - headWipe.oy) ? headWipe.to : headWipe.from;
        }
        if (v !== itemSurf[k]) {
          itemSurf[k] = v;
          if (v) items[k]!.dataset.surface = v;
          else delete items[k]!.dataset.surface;
        }
      }
      // over the journey the header takes the pair of the world beneath it
      const wk = overJourney && !covered ? (journey.wipe < 0.5 ? journey.worldFrom : journey.worldTo) : '';
      const pk = wk ? `${getThemeId()}|${wk}` : '';
      if (pk !== lastPair) {
        lastPair = pk;
        pairSet = applyVars(el, wk ? heroPairVars(wk) : {}, pairSet);
      }
    }, 30);
    return () => {
      un();
      ro.disconnect();
      window.removeEventListener('resize', measureItems);
      items.forEach((it) => delete it.dataset.surface);
      applyVars(el, {}, pairSet);
    };
  }, [tier]);

  return (
    <>
      <header ref={header} className={`site-header${open ? ' is-menu-open' : ''}`} data-surface="dark">
        <TLink to={to('/')} className="hd-logo" aria-label={c.a11y.homeLink} onClick={() => setOpen(false)} data-hd-in="">
          <Monogram size={30} />
          <Wordmark a={c.brand.wordA} b={c.brand.wordB} />
        </TLink>
        <div className="hd-right">
          {config.features.pauseControl && tier !== 'static' && (
            <button
              type="button"
              className="hd-icon hd-hide-open"
              data-hd-in=""
              inert={open}
              aria-pressed={paused}
              aria-label={paused ? c.a11y.playMotion : c.a11y.pauseMotion}
              onClick={() => setMotionPaused(!paused)}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                {paused ? <path d="M5 3.5 L12.5 8 L5 12.5 Z" fill="currentColor" /> : <path d="M5 3.5 V12.5 M11 3.5 V12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
              </svg>
            </button>
          )}
          <span data-hd-in="" className="hd-hide-open" inert={open}>
            <LanguageSwitcher />
          </span>
          {config.features.headerCta && (
            <TLink
              ref={cta}
              to={to(config.routes.templates)}
              className="pill pill-ghost hide-sm hd-cta hd-hide-open"
              data-hd-in=""
              data-magnetic=""
              inert={open}
              onPointerEnter={setFillOrigin}
            >
              <span className="pill-fill" aria-hidden="true" />
              <span className="pill-arrow" aria-hidden="true">
                <Arrow size={14} />
              </span>
              <RollText>{c.header.cta}</RollText>
              <span className="pill-dots" aria-hidden="true">
                <i />
                <i />
              </span>
            </TLink>
          )}
          {config.features.menu && (
            <span data-hd-in="">
              <button
                ref={(el) => {
                  menuBtn.current = el;
                  menuMag.current = el;
                }}
                type="button"
                className="pill pill-ghost menu-btn"
                data-magnetic=""
                aria-expanded={open}
                aria-controls="site-menu"
                // the label holds the word on screen ("Open menu" holds "Menu", "Close menu" holds "Close"; the same in
                // Hindi), as WCAG 2.5.3 asks; it is needed because phones show only the icon. The word parked out of
                // view is hidden once its roll ends (index.css .menu-label), so it is not counted as shown (axe
                // label-content-name-mismatch, F02, 2026-12-07)
                aria-label={open ? c.a11y.menuClose : c.a11y.menuOpen}
                onPointerEnter={setFillOrigin}
                onClick={() => setOpen((o) => !o)}
              >
                <span className="pill-fill" aria-hidden="true" />
                <span aria-hidden="true" className="menu-icon" data-open={open}>
                  <i />
                  <i />
                </span>
                <span aria-hidden="true" className="menu-label" data-open={open}>
                  <span>{c.header.menu}</span>
                  <span>{c.header.close}</span>
                </span>
              </button>
            </span>
          )}
        </div>
      </header>
      {config.features.menu && <Menu open={open} onClose={() => setOpen(false)} buttonRef={menuBtn} />}
    </>
  );
}
