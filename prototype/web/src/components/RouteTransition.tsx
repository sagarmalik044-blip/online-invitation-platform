import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { gsap } from 'gsap';
import { barePath, config, contentFor, langFromPath, useLang } from '../app/i18n';
import { ScrollTrigger, lockScroll, scrollToTop } from '../engine/scroll';
import { useTier } from '../app/useTier';
import { wipeOrigin } from '../engine/pointer';
import { backdropCss } from '../theme/theme';
import { Monogram, Wordmark } from './Logo';
import { bandMask, bandOpacity, discMask, edgeTint, featherFor } from '../engine/wipe';

interface Ctx {
  go: (to: string) => void;
}
const TransitionCtx = createContext<Ctx>({ go: () => {} });
export const useTransition = () => useContext(TransitionCtx);

const NAMES: Record<string, 'home' | 'templates' | 'about'> = { '/': 'home', '/templates': 'templates', '/about': 'about' };

/**
 * Route transition (brief Part E; reference row 21): the destination colour wipes in as a circle from the
 * pointer (the focused element on keyboard, the touch point on touch) led by a ring of light; the wordmark glows
 * in the middle with a light sweep while the route swaps underneath; then the new page is revealed through a
 * hole that opens from the same point. Timed and interruptible: a click while covering re-targets the pending
 * page, a click while revealing closes the hole again from its current size. The shared 3D canvas is not torn
 * down. Static tier / reduced motion: a short fade only.
 */
export function TransitionProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { tier } = useTier();
  const { c, lang } = useLang();
  const root = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const st = useRef({ p: 0, mode: 'idle' as 'idle' | 'cover' | 'reveal', ox: 0, oy: 0, navigated: false });
  const pending = useRef<string | null>(null);
  const goRef = useRef<(to: string) => void>(() => {});
  const [dest, setDest] = useState('');

  const paint = useCallback(() => {
    const s = st.current;
    const el = cover.current;
    const rg = ring.current;
    if (!el || !rg) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const far = Math.hypot(Math.max(s.ox, W - s.ox), Math.max(s.oy, H - s.oy));
    const feather = featherFor(W, H);
    const e = 1 - Math.pow(1 - Math.min(1, s.p), 1.7);
    const r = e * (far + feather + 30);
    const at = `circle at ${s.ox.toFixed(0)}px ${s.oy.toFixed(0)}px`;
    const m = discMask(at, r, feather, s.mode === 'reveal');
    el.style.maskImage = m;
    el.style.webkitMaskImage = m;
    // the second colour layer: a soft lift of the destination colour just inside the edge (no gold ring, QA-33)
    const band = bandMask(at, r, feather);
    rg.style.maskImage = band;
    rg.style.webkitMaskImage = band;
    rg.style.opacity = bandOpacity(s.p).toFixed(3);
  }, []);

  const finishNav = useCallback(() => {
    const target = pending.current;
    pending.current = null;
    st.current.navigated = true;
    scrollToTop(true);
    if (target) navigate(target);
    requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      document.getElementById('main')?.focus({ preventScroll: true });
    });
  }, [navigate]);

  const done = useCallback(() => {
    const el = root.current!;
    el.setAttribute('aria-hidden', 'true');
    el.classList.remove('is-on');
    st.current.mode = 'idle';
    st.current.p = 0;
    lockScroll(false);
    tl.current = null;
    // a navigation requested after the swap already happened runs now
    if (pending.current) goRef.current(pending.current);
  }, []);

  const go = useCallback(
    (to: string) => {
      const el = root.current;
      if (!el) return navigate(to);
      const s = st.current;
      if (to === location.pathname && s.mode === 'idle') {
        scrollToTop(false);
        return;
      }
      const name = NAMES[barePath(to)];
      setDest(name ? contentFor(langFromPath(to)).nav[name] : '');
      pending.current = to;
      // still covering and the page has not swapped yet: the new destination simply replaces the pending one
      if (s.mode === 'cover' && !s.navigated && tl.current?.isActive()) return;
      if (s.mode !== 'idle' && s.navigated && s.mode === 'cover') return; // runs from done()
      const reduced = tier === 'static' || !config.features.routeWipes;
      const destKey = barePath(to) === '/' ? 'w:name' : 'dark';
      cover.current!.style.background = backdropCss(destKey);
      ring.current!.style.background = edgeTint(destKey);
      el.setAttribute('aria-hidden', 'false');
      el.classList.add('is-on');
      lockScroll(true);
      tl.current?.kill();
      s.navigated = false;
      const m = mark.current!;
      if (reduced) {
        s.mode = 'cover';
        s.p = 1.3;
        paint();
        tl.current = gsap
          .timeline({ onComplete: done })
          .fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: 'none' })
          .add(finishNav)
          .to(el, { opacity: 0, duration: 0.16, ease: 'none', delay: 0.06 })
          .set(el, { opacity: 1 });
        return;
      }
      gsap.set(el, { opacity: 1 });
      const t = gsap.timeline({ onComplete: done });
      if (s.mode === 'reveal') {
        // close the hole again from its current size, from the same point
        t.to(s, { p: 0, duration: 0.15 + 0.4 * s.p, ease: 'power3.inOut', onUpdate: paint }).add(() => {
          s.mode = 'cover';
          s.p = 1.3;
          paint();
        });
      } else {
        const o = { x: 0, y: 0 };
        wipeOrigin(o, { x: window.innerWidth / 2, y: window.innerHeight / 2 });
        s.ox = o.x;
        s.oy = o.y;
        s.mode = 'cover';
        s.p = 0;
        paint();
        t.to(s, { p: 1, duration: 0.74, ease: 'power3.inOut', onUpdate: paint });
      }
      t.fromTo(m, { opacity: 0, y: 14, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'expo.out' }, '-=0.3')
        .fromTo(m.querySelector('.rt-sweep'), { xPercent: -130 }, { xPercent: 130, duration: 0.8, ease: 'power2.inOut' }, '<0.05')
        .add(finishNav, '-=0.35')
        .to(m, { opacity: 0, y: -10, duration: 0.28, ease: 'power2.inOut' }, '+=0.05')
        .add(() => {
          s.mode = 'reveal';
          s.p = 0;
          paint();
        })
        .to(s, { p: 1, duration: 0.9, ease: 'expo.inOut', onUpdate: paint });
      tl.current = t;
    },
    [navigate, location.pathname, tier, paint, finishNav, done],
  );
  goRef.current = go;

  // keep document language and title in sync with the route
  useEffect(() => {
    document.documentElement.lang = langFromPath(location.pathname);
    document.title = c.meta.title;
  }, [location.pathname, c]);

  const value = useMemo(() => ({ go }), [go]);
  return (
    <TransitionCtx.Provider value={value}>
      {children}
      <div ref={root} className="route-wipe" aria-hidden="true" data-surface="dark" data-surface-local="">
        <div ref={cover} className="rt-cover" />
        <div ref={ring} className="rt-ring" />
        <div ref={mark} className="rt-mark" lang={lang}>
          <div className="rt-brand">
            <Monogram size={46} />
            <Wordmark a={c.brand.wordA} b={c.brand.wordB} />
            <span className="rt-sweep" />
          </div>
          <p className="rt-dest t-eyebrow">
            {c.transition.to}
            {dest ? ` · ${dest}` : ''}
          </p>
        </div>
      </div>
    </TransitionCtx.Provider>
  );
}
