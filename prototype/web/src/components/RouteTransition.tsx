import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, type Location } from 'react-router';
import { gsap } from 'gsap';
import { barePath, config, contentFor, langFromPath, loadLang, useLang } from '../app/i18n';
import { ScrollTrigger, lockScroll, scrollToTop } from '../engine/scroll';
import { useTier } from '../app/useTier';
import { wipeOrigin } from '../engine/pointer';
import { applyVars, backdropFlat, heroPairVars, surfaceFor, surfaceOf } from '../theme/theme';
import { Monogram, Wordmark } from './Logo';
import { bandMask, bandOpacity, discMask, edgeTint, featherFor } from '../engine/wipe';
import { cubicBezier } from '../engine/ease';
import { pageLeave } from '../app/pageLeave';
import { routeOf } from '../app/routes';
import { chunkFor } from '../pages/chunks';

interface Ctx {
  go: (to: string) => void;
  /** the location whose page is on screen: it follows the address only under the full cover (null: outside) */
  location: Location | null;
  /** true for one frame under the cover while the old page is gone and the new one not yet mounted */
  blank: boolean;
}
const TransitionCtx = createContext<Ctx>({ go: () => {}, location: null, blank: false });
export const useTransition = () => useContext(TransitionCtx);

/** the card window's growth: slow while it is small, then fast, as the reference's reveal (config `route.window.ease`) */
const windowEase = cubicBezier(config.route.window.ease);

/**
 * The cover with an invitation-card hole (config `route.window`): a rounded rectangle centred on the screen, grown
 * by `p` (0..1, eased here) from nothing to just past the size that covers every corner, its tilt easing from
 * `tiltFrom` to `tiltTo`. Returned as an even-odd clip path (the screen minus the card), so no mask image is drawn.
 */
function windowHole(W: number, H: number, p: number): string {
  const C = config.route.window;
  const e = windowEase(Math.min(1, Math.max(0, p)));
  if (e <= 0.0005) return 'none';
  const th = ((C.tiltFrom + (C.tiltTo - C.tiltFrom) * e) * Math.PI) / 180;
  const cx = W / 2;
  const cy = H / 2;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  // base half sizes (height 1); the scale that makes the tilted card cover all four corners
  const bw = 0.5 * C.aspect;
  const bh = 0.5;
  let need = 0;
  for (const [x, y] of [[0, 0], [W, 0], [W, H], [0, H]] as const) {
    const dx = x - cx;
    const dy = y - cy;
    const lx = dx * cos + dy * sin;
    const ly = -dx * sin + dy * cos;
    need = Math.max(need, Math.abs(lx) / bw, Math.abs(ly) / bh);
  }
  const k = e * need * 1.04;
  const hw = bw * k;
  const hh = bh * k;
  const r = Math.min(hw, hh) * C.radius;
  const pt = (lx: number, ly: number) => `${(cx + lx * cos - ly * sin).toFixed(1)} ${(cy + lx * sin + ly * cos).toFixed(1)}`;
  const arc = (lx: number, ly: number) => `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${pt(lx, ly)}`;
  const card =
    `M${pt(-hw + r, -hh)}L${pt(hw - r, -hh)}${arc(hw, -hh + r)}L${pt(hw, hh - r)}${arc(hw - r, hh)}` +
    `L${pt(-hw + r, hh)}${arc(-hw, hh - r)}L${pt(-hw, -hh + r)}${arc(-hw + r, -hh)}Z`;
  return `path(evenodd, "M0 0H${W}V${H}H0Z${card}")`;
}

/**
 * Route transition (brief Part E; reference B09, timings in config `route`): the address changes at once, as on
 * the reference, while the page on screen stays until it is covered (the routes render `location` from this
 * context). From an open menu the menu folds first. Then the destination pair's colour wipes in as a circle from
 * the pointer (the focused element on keyboard, the touch point on touch) led by a soft band of light; the page
 * swaps under the full cover and settles; then the new page appears in an invitation-card window that grows from
 * the centre and un-tilts until it fills the screen (the reference also reveals through a shape growing from the
 * centre). The cover is plain, as on the reference (config `route.mark` brings back the wordmark with a light
 * sweep). Timed and interruptible: a click while covering re-targets the pending page, a click while revealing
 * shrinks the window again from its current size. The shared 3D canvas is not torn down. Static tier / reduced
 * motion: a short fade only.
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
  const pairSet = useRef<string[]>([]);
  const [dest, setDest] = useState('');
  // the page on screen and the address can differ during a transition
  const [shown, setShown] = useState<Location>(location);
  const [blank, setBlank] = useState(false);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const locRef = useRef(location);
  // read through refs, so `go` (and with it every page under this provider) does not change when the address does
  const navRef = useRef(navigate);
  navRef.current = navigate;
  const tierRef = useRef(tier);
  tierRef.current = tier;

  const paint = useCallback(() => {
    const s = st.current;
    const el = cover.current;
    const rg = ring.current;
    if (!el || !rg) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (s.mode === 'reveal') {
      // the new page in an invitation-card window that grows from the centre and un-tilts until it fills the screen
      el.style.maskImage = 'none';
      el.style.webkitMaskImage = 'none';
      el.style.clipPath = windowHole(W, H, s.p);
      rg.style.opacity = '0';
      return;
    }
    el.style.clipPath = 'none';
    const far = Math.hypot(Math.max(s.ox, W - s.ox), Math.max(s.oy, H - s.oy));
    const feather = featherFor(W, H);
    const e = 1 - Math.pow(1 - Math.min(1, s.p), 1.7);
    const r = e * (far + feather + 30);
    const at = `circle at ${s.ox.toFixed(0)}px ${s.oy.toFixed(0)}px`;
    const m = discMask(at, r, feather);
    el.style.maskImage = m;
    el.style.webkitMaskImage = m;
    // the second colour layer: a soft lift of the destination colour just inside the edge (no gold ring, QA-33)
    const band = bandMask(at, r, feather);
    rg.style.maskImage = band;
    rg.style.webkitMaskImage = band;
    rg.style.opacity = bandOpacity(s.p).toFixed(3);
  }, []);

  // the address moved without a transition (back and forward buttons, a plain navigate): show its page at once
  useEffect(() => {
    locRef.current = location;
    if (st.current.mode === 'idle' && !pending.current) setShown(location);
  }, [location]);

  const finishNav = useCallback(() => {
    pending.current = null;
    st.current.navigated = true;
    scrollToTop(true);
    // under the full cover, the page on screen becomes the address's page: the old page leaves in one frame and the
    // new one mounts in the next, so neither frame carries both (together they made a 167 ms frame, B15); the old
    // page's sections only stop their animations, they do not restore a DOM that is going away (pageLeave)
    pageLeave.active = true;
    setBlank(true);
    requestAnimationFrame(() => {
      setShown(locRef.current);
      setBlank(false);
      requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        document.getElementById('main')?.focus({ preventScroll: true });
      });
    });
  }, []);

  const done = useCallback(() => {
    const el = root.current!;
    el.setAttribute('aria-hidden', 'true');
    el.classList.remove('is-on');
    st.current.mode = 'idle';
    st.current.p = 0;
    lockScroll(false);
    tl.current = null;
    // a navigation requested after the swap already happened runs now; an address that moved on meanwhile is shown
    if (pending.current) goRef.current(pending.current);
    else if (locRef.current.pathname !== shownRef.current.pathname) setShown(locRef.current);
  }, []);

  const go = useCallback(
    (to: string) => {
      const el = root.current;
      const navigate = navRef.current;
      const tier = tierRef.current;
      if (!el) return navigate(to);
      const s = st.current;
      if (to === shownRef.current.pathname && s.mode === 'idle') {
        scrollToTop(false);
        return;
      }
      // the page's name and colours from its path alone (a query such as ?occasion= keeps the page's pair, and a page
      // under a route takes that route's: a template's page the templates page's, an occasion's the occasions')
      const bare = barePath(to.split(/[?#]/)[0] ?? to);
      const name = routeOf(bare);
      // a page or a language that loads on demand: fetched now, and the swap under the cover waits for both (`gate`
      // below)
      const page = chunkFor(bare);
      const words = loadLang(langFromPath(to));
      const ready = page && words ? Promise.all([page, words]) : (page ?? words);
      setDest(name ? contentFor(langFromPath(to)).nav[name] : '');
      pending.current = to;
      const fresh = s.mode === 'idle';
      const menuOpen = !!document.querySelector('#site-menu:not(.is-closed)');
      // claimed before the address changes, so the page on screen stays until it is covered
      if (fresh) s.mode = 'cover';
      // the address changes at once, as on the reference
      if (to !== locRef.current.pathname) navigate(to);
      // still covering and the page has not swapped yet: the new destination simply replaces the pending one
      if (!fresh && s.mode === 'cover' && !s.navigated && tl.current?.isActive()) return;
      if (!fresh && s.navigated && s.mode === 'cover') return; // runs from done()
      const reduced = tier === 'static' || !config.features.routeWipes;
      // the destination's own pair (L-34a): home opens on the first hero's world, a page on its own surface
      const destKey = name === 'home' ? 'w:name' : name ? surfaceFor(`${name}Page`) : 'dark';
      cover.current!.style.background = backdropFlat(destKey, config.route.coverTone === 'accent' ? 'accent' : 'ground');
      ring.current!.style.background = edgeTint(destKey);
      el.dataset.surface = surfaceOf(destKey);
      pairSet.current = applyVars(el, destKey.startsWith('w:') ? heroPairVars(destKey.slice(2)) : {}, pairSet.current);
      el.setAttribute('aria-hidden', 'false');
      el.classList.add('is-on');
      lockScroll(true);
      tl.current?.kill();
      s.navigated = false;
      const m = mark.current!;
      // under the full cover, before the swap: hold the timeline until an on-demand page's chunk is in
      const gate = (line: gsap.core.Timeline) => () => {
        if (!ready) return;
        line.pause();
        const resume = () => line.resume();
        ready.then(resume, resume);
      };
      if (reduced) {
        s.mode = 'cover';
        s.p = 1.3;
        paint();
        const rt = gsap.timeline({ onComplete: done });
        rt.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: 'none' })
          .add(gate(rt))
          .add(finishNav)
          .to(el, { opacity: 0, duration: 0.16, ease: 'none', delay: 0.06 })
          .set(el, { opacity: 1 });
        tl.current = rt;
        return;
      }
      gsap.set(el, { opacity: 1 });
      const R = config.route;
      const t = gsap.timeline({ onComplete: done });
      if (s.mode === 'reveal') {
        // close the hole again from its current size, from the same point
        t.to(s, { p: 0, duration: 0.15 + 0.4 * s.p, ease: 'power3.inOut', onUpdate: paint }).add(() => {
          s.mode = 'cover';
          s.p = 1.3;
          paint();
        });
      } else {
        s.mode = 'cover';
        s.p = 0;
        paint();
        // from an open menu, the menu folds first (as on the reference)
        if (menuOpen) t.to({}, { duration: R.afterMenuSec });
        t.add(() => {
          const o = { x: 0, y: 0 };
          wipeOrigin(o, { x: window.innerWidth / 2, y: window.innerHeight / 2 });
          s.ox = o.x;
          s.oy = o.y;
        });
        t.to(s, { p: 1, duration: R.coverSec, ease: 'power3.inOut', onUpdate: paint });
      }
      // the new page renders and settles under the cover before the hole opens (its first frames are heavy: the
      // render, layout and scroll measurements would otherwise freeze the opening): at least settleFrames frames,
      // then until two frames in a row are short again (at most settleMaxMs)
      const settle = () => {
        t.pause();
        let n = 0;
        let quiet = 0;
        let last = performance.now();
        const started = last;
        const step = (now: number) => {
          quiet = now - last < 25 ? quiet + 1 : 0;
          last = now;
          n++;
          if ((n >= R.settleFrames && quiet >= 2) || now - started > R.settleMaxMs) t.resume();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      };
      if (R.mark) {
        t.fromTo(m, { opacity: 0, y: 14, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'expo.out' }, '-=0.3')
          .fromTo(m.querySelector('.rt-sweep'), { xPercent: -130 }, { xPercent: 130, duration: 0.8, ease: 'power2.inOut' }, '<0.05')
          .add(gate(t), '-=0.35')
          .add(finishNav)
          .add(settle)
          .to(m, { opacity: 0, y: -10, duration: 0.28, ease: 'power2.inOut' }, '+=0.05');
      } else {
        gsap.set(m, { opacity: 0 });
        t.add(gate(t)).add(finishNav).add(settle).to({}, { duration: R.holdSec });
      }
      t.add(() => {
        s.mode = 'reveal';
        s.p = 0;
        paint();
      }).to(s, { p: 1, duration: R.revealSec, ease: 'none', onUpdate: paint });
      tl.current = t;
    },
    [paint, finishNav, done],
  );
  goRef.current = go;

  // keep document language and title in sync with the route
  useEffect(() => {
    document.documentElement.lang = langFromPath(location.pathname);
    document.title = c.meta.title;
  }, [location.pathname, c]);

  const value = useMemo(() => ({ go, location: shown, blank }), [go, shown, blank]);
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
