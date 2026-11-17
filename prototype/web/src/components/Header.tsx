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
import { Menu } from './Menu';
import { RollText, setFillOrigin, useMagnetic } from './Micro';
import { Arrow } from './Arrow';

/**
 * Header: the lockup on the left; pause-motion, language, call to action and menu on the right.
 * It tucks away while reading down and returns on the way up (a deliberate difference from the reference,
 * which keeps its header fixed), adapts to the surface beneath it, and enters after the opening with the
 * reference's interface timing (rise 48 px, expo-out, 0.1 s offsets).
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
    let acc = 0;
    let lastY = scrollState.y;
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
      const s = openRef.current ? 'dark' : overJourney ? journey.surface : (ds.headSurface ?? ds.surface ?? 'dark');
      if (s !== lastSurface) {
        el.dataset.surface = s;
        lastSurface = s;
      }
    }, 30);
    return un;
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
              className="pill pill-ghost hide-sm hd-hide-open"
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
