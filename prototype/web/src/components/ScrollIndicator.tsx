import { useEffect, useRef } from 'react';
import { addTick } from '../engine/ticker';
import { SMOOTH_CLASS, scrollState } from '../engine/scroll';
import { config } from '../app/i18n';

/**
 * Scroll indicator (reference B12). On the smooth-scroll tiers the native scroll bar is hidden, as on the
 * reference: locking the scroll for the opening, the menu or a page change then never shifts the page sideways
 * (the bar used to appear and disappear, resizing the page and the 3D canvas). This thin bar shows the position
 * instead. It fades in when the page starts to move and fades out a while after it stops (timings measured on the
 * reference, config `scrollIndicator`). Decorative only (aria-hidden); scrolling stays native for assistive
 * technology, keyboard and touch.
 */
export function ScrollIndicator() {
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cfg = config.scrollIndicator;
    const el = root.current;
    const b = bar.current;
    if (!cfg.enabled || !el || !b) return;
    el.style.setProperty('--si-in', `${cfg.fadeInMs}ms`);
    el.style.setProperty('--si-out', `${cfg.fadeOutMs}ms`);
    let lastY = scrollState.y;
    let lastMove = -1e9;
    let visible = false;
    let lastH = '';
    let lastT = '';
    // page and track sizes are read only when they change (reading them every frame forced a layout each frame)
    const doc = document.documentElement;
    let pageH = doc.scrollHeight;
    let track = el.clientHeight;
    const ro = new ResizeObserver(() => {
      pageH = doc.scrollHeight;
      track = el.clientHeight;
    });
    ro.observe(document.body);
    ro.observe(el);
    const un = addTick(() => {
      const now = performance.now();
      const max = pageH - window.innerHeight;
      // movement below half a pixel per frame (the very end of the smoothing) does not count
      if (Math.abs(scrollState.y - lastY) > cfg.moveThresholdPx) lastMove = now;
      lastY = scrollState.y;
      const on = doc.classList.contains(SMOOTH_CLASS) && max > 0 && now - lastMove < cfg.hideAfterMoveMs;
      if (on !== visible) {
        visible = on;
        el.classList.toggle('is-on', on);
      }
      if (!visible) return;
      const h = Math.max(cfg.minThumbPx, (track * window.innerHeight) / pageH);
      const y = (track - h) * Math.min(1, Math.max(0, scrollState.y / max));
      const hs = `${h.toFixed(1)}px`;
      const ts = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      if (hs !== lastH) {
        b.style.height = hs;
        lastH = hs;
      }
      if (ts !== lastT) {
        b.style.transform = ts;
        lastT = ts;
      }
    }, 20);
    return () => {
      un();
      ro.disconnect();
    };
  }, []);

  if (!config.scrollIndicator.enabled) return null;
  return (
    <div ref={root} className="scroll-ind" aria-hidden="true" data-follow-surface="">
      <div ref={bar} className="scroll-ind-bar" />
    </div>
  );
}
