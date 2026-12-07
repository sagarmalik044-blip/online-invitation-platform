import { useEffect, useRef } from 'react';
import { scrollState } from '../engine/scroll';
import { addTick } from '../engine/ticker';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { TLink } from '../components/TLink';
import { useTransition } from '../components/RouteTransition';
import { Arrow } from '../components/Arrow';
import { useSurface } from '../theme/useSurface';
import { routeOf, type RouteKey } from '../app/routes';

/**
 * "Keep scrolling to continue" (reference B11): the last screen of every page. Once the page is at its end,
 * scrolling on fills a hairline labelled "next page": every bit of wheel, finger or key travel adds to it (config
 * `keepScrolling`: fullPx of travel fills it, as on the reference, about 30 wheel notches); while input continues it
 * never loses ground; after a short hold without input it drains slowly. When it is full the route wipe opens the
 * next page. It only fills from real input at the end of the page, so a page that mounts at a stale scroll position
 * never navigates on its own. A plain "Go now" link is always there for keyboard and assistive-technology users.
 * Static tier: the link only.
 */
export function KeepScrolling() {
  const { c, to, bare } = useLang();
  const { tier } = useTier();
  const { go } = useTransition();
  const zone = useRef<HTMLDivElement>(null);
  const fillEl = useRef<HTMLDivElement>(null);
  const chain = config.continueChain as Record<string, string>;
  // a page under a route continues as that route does (a template's page as the templates page, an occasion's page
  // as the occasions page)
  const own = routeOf(bare);
  const nextKey = ((own ? chain[config.routes[own]] : undefined) ?? 'home') as RouteKey;
  const nextPath = to(config.routes[nextKey]);
  const nextName = c.nav[nextKey];
  const auto = tier !== 'static';
  const surface = useSurface('continue');

  useEffect(() => {
    if (!auto || !zone.current || !config.features.keepScrolling) return;
    const K = config.keepScrolling;
    let p = 0;
    let shown = -1;
    let lastInput = -1e9;
    let fired = false;
    let touchY: number | null = null;
    // a spin still running from the page before must not fill this page's bar too: input counts once the visitor has
    // scrolled anywhere above this page's end (the input is then for this page) or after a quiet moment of
    // armQuietMs; on a page that opens already at its end, a continuing spin waits for that pause
    let armed = false;
    let lastSeen = performance.now();
    const atEnd = () => scrollState.y >= document.documentElement.scrollHeight - window.innerHeight - K.edgePx;
    const add = (d: number) => {
      if (!armed) {
        const now = performance.now();
        if (!atEnd() || now - lastSeen >= K.armQuietMs) armed = true;
        lastSeen = now;
        if (!armed) return;
      }
      if (fired || !(d > 0) || scrollState.locked || !atEnd()) return;
      p = Math.min(1, p + d / K.fullPx);
      lastInput = performance.now();
      if (p >= 1 - 1e-6) {
        fired = true;
        console.info('[continue] opening the next page:', nextPath);
        go(nextPath);
      }
    };
    const onWheel = (e: WheelEvent) => add(Math.min(e.deltaY * (e.deltaMode === 1 ? 40 : 1), config.scroll.wheelCapPx));
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowDown') add(config.scroll.keyboard.arrowPx);
      else if (e.key === 'PageDown') add(window.innerHeight * config.scroll.keyboard.pageFraction);
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (y == null || touchY == null) return;
      // the finger moving up asks for more page
      add(touchY - y);
      touchY = y;
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    const un = addTick((dt) => {
      if (!fired && p > 0 && performance.now() - lastInput > K.holdMs) p = Math.max(0, p - K.drainPerSec * dt);
      if (p === shown) return;
      shown = p;
      const el = fillEl.current;
      if (el) {
        el.style.transform = `scaleX(${p.toFixed(4)})`;
        el.parentElement?.setAttribute('aria-valuenow', String(Math.round(p * 100)));
      }
    }, 25);
    return () => {
      un();
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
    };
  }, [auto, go, nextPath]);

  if (!config.features.keepScrolling) return null;
  if (!auto) {
    return (
      <div className="continue-static" data-surface={surface}>
        <TLink to={nextPath} className="arrow-link">
          <span className="arrow">
            <Arrow />
          </span>
          <span className="label">{nextName}</span>
        </TLink>
      </div>
    );
  }
  return (
    <div ref={zone} className="continue-zone" data-surface={surface}>
      <div className="continue-sticky">
        <div className="continue-inner">
          <p className="t-eyebrow continue-label">{c.continue.label}</p>
          <p className="continue-name t-display" aria-hidden="true">
            {nextName}
          </p>
          <div className="continue-row">
            <span className="t-eyebrow continue-next">{c.continue.next}</span>
            <div className="continue-track" role="progressbar" aria-label={c.a11y.progress} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
              <div ref={fillEl} className="continue-fill" />
            </div>
            <TLink to={nextPath} className="pill pill-ghost">
              <span>
                {c.continue.go}: {nextName}
              </span>
              <Arrow size={15} />
            </TLink>
          </div>
        </div>
      </div>
    </div>
  );
}
