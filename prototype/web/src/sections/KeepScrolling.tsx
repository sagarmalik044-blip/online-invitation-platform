import { useLayoutEffect, useRef } from 'react';
import { ScrollTrigger } from '../engine/scroll';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { TLink } from '../components/TLink';
import { useTransition } from '../components/RouteTransition';
import { Arrow } from '../components/Arrow';

type RouteKey = keyof typeof config.routes;

/**
 * "Keep scrolling to continue" (reference row 22): a dark band at the very end. Scrolling on through it fills a
 * gold hairline labelled "next page"; when it is full, the route wipe opens the next page. It is armed only after
 * the reader has been in the upper half of the zone since this page mounted (a page that mounts at a stale scroll
 * position, or a short page, never navigates on its own). A plain "Go now" link is always there for keyboard
 * and assistive-technology users. Static tier: the link only.
 */
export function KeepScrolling() {
  const { c, to, bare } = useLang();
  const { tier } = useTier();
  const { go } = useTransition();
  const zone = useRef<HTMLDivElement>(null);
  const fillEl = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLParagraphElement>(null);
  const nextKey = ((config.continueChain as Record<string, string>)[bare] ?? 'home') as RouteKey;
  const nextPath = to(config.routes[nextKey]);
  const nextName = c.nav[nextKey];
  const auto = tier !== 'static';

  useLayoutEffect(() => {
    if (!auto || !zone.current) return;
    let armed = false;
    let fired = false;
    const st = ScrollTrigger.create({
      trigger: zone.current,
      start: 'top bottom',
      end: 'bottom bottom',
      onUpdate: (self) => {
        const p = self.progress;
        const f = Math.max(0, Math.min(1, (p - 0.35) / 0.6));
        if (fillEl.current) {
          fillEl.current.style.transform = `scaleX(${f.toFixed(4)})`;
          fillEl.current.parentElement?.setAttribute('aria-valuenow', String(Math.round(f * 100)));
        }
        if (name.current) name.current.style.transform = `translate3d(0, ${((1 - p) * 60).toFixed(1)}px, 0)`;
        if (p < 0.5) {
          armed = true;
          fired = false;
        }
        if (p >= 0.985 && armed && !fired) {
          fired = true;
          console.info('[continue] opening the next page:', nextPath);
          go(nextPath);
        }
      },
    });
    return () => st.kill();
  }, [auto, go, nextPath]);

  if (!config.features.keepScrolling) return null;
  if (!auto) {
    return (
      <div className="continue-static" data-surface="dark">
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
    <div ref={zone} className="continue-zone" data-surface="dark">
      <div className="continue-sticky">
        <div className="continue-inner">
          <p className="t-eyebrow continue-label">{c.continue.label}</p>
          <p ref={name} className="continue-name t-display" aria-hidden="true">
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
