import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { useTransition } from './RouteTransition';
import { addTick, damp } from '../engine/ticker';
import { scrollState } from '../engine/scroll';
import { pointer, wipeOrigin } from '../engine/pointer';
import { subscribeTheme, surfaceOf } from '../theme/theme';
import { config } from '../app/i18n';
import { useTier } from '../app/useTier';
import { range, smoothstep } from '../engine/spring';
import { Wipe } from '../engine/wipe';

interface Stop {
  top: number;
  key: string;
  lead: number;
  el: HTMLElement;
}

/**
 * The page's colour field, fixed behind everything (brief Part E):
 * - section changes are cursor-origin colour wipes, scrubbed by scroll and fully reversible: a feathered disc of
 *   the next section's colour grows from the pointer (focused element on keyboard, touch point on touch), led by
 *   a soft ring of light;
 * - the soft cursor glow follows the pointer with damped lag and changes colour over links, cards and buttons;
 * - it sets the document's text surface (dark, light, wine), so every colour token flips with the background.
 * Sections declare `data-surface` (and optionally `data-wipe-lead` in viewport heights to start earlier).
 */
export function Backdrop() {
  // the page on screen, not the address: during a page change the address moves first (RouteTransition)
  const address = useLocation();
  const shown = useTransition().location;
  const pathname = (shown ?? address).pathname;
  const { tier } = useTier();
  const base = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const glowHover = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stops: Stop[] = [];
    let vh = window.innerHeight;
    const measure = () => {
      vh = window.innerHeight;
      const els = Array.from(document.querySelectorAll<HTMLElement>('main [data-surface]:not([data-surface-local])'));
      stops = els.map((e) => ({
        top: e.getBoundingClientRect().top + window.scrollY,
        key: e.dataset.surface || 'dark',
        lead: Number(e.dataset.wipeLead ?? 0),
        el: e,
      }));
      stops.sort((a, b) => a.top - b.top);
    };
    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(document.body);
    const wipe = new Wipe({ base: base.current!, top: top.current!, ring: ring.current! });
    const unTheme = subscribeTheme(() => {
      wipe.reset();
      // sections change their surface with the look (L-34a): read them again once React has re-rendered
      requestAnimationFrame(measure);
    });

    let lastSurface = '';
    let latched = false;
    let pairKey = '';
    const o = { x: 0, y: 0 };
    let gx = window.innerWidth / 2;
    let gy = window.innerHeight / 2;
    let hover = 0;
    let hoverTarget = 0;
    const onOver = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      hoverTarget = t.closest('a, button, [data-glow]') ? 1 : 0;
    };
    document.addEventListener('pointerover', onOver, { passive: true });
    const wipes = config.features.sectionWipes && tier !== 'static';

    let fading: HTMLElement | null = null;
    let lastHead = '';
    const un = addTick((dt) => {
      const y = scrollState.y;
      let from = stops[0]?.key ?? 'dark';
      let to = from;
      let w = 0;
      let outgoing: HTMLElement | null = null;
      for (let i = 1; i < stops.length; i++) {
        const b = stops[i]!;
        // run 3 (QA-34): the wipe runs while the new chapter's edge rises from 60 % to 10 % of the viewport, not as
        // soon as it appears, so the reader has finished the chapter above
        const a0 = b.top - vh * (0.6 + b.lead);
        const a1 = b.top - vh * (0.1 + b.lead);
        if (y < a0) break;
        if (y >= a1) {
          from = to = b.key;
          continue;
        }
        from = stops[i - 1]!.key;
        to = b.key;
        w = range(a0, a1, y);
        outgoing = stops[i - 1]!.el;
        break;
      }
      // the chapter that is ending fades out early, before the new colour reaches its words (ink text on the incoming
      // dark disc was unreadable, QA-34)
      if (fading && fading !== outgoing) {
        fading.style.opacity = '';
        fading = null;
      }
      if (outgoing && from !== to && wipes) {
        outgoing.style.opacity = (1 - smoothstep(0.02, 0.38, w)).toFixed(3);
        fading = outgoing;
      }
      if (!wipes && w > 0) {
        // static tier / switched off: no wipes beyond a change at the midpoint
        from = to = w < 0.5 ? from : to;
        w = 0;
      }
      const s = w < 0.5 ? surfaceOf(from) : surfaceOf(to);
      if (s !== lastSurface) {
        // html keeps the attribute for the scripts that read it (header, cursor); the chrome that follows the page's
        // colours (this backdrop's glow, the scroll indicator) takes the surface on its own element, so a change does
        // not restyle the whole page
        document.documentElement.dataset.surface = s;
        document.querySelectorAll<HTMLElement>('[data-follow-surface]').forEach((e) => (e.dataset.surface = s));
        lastSurface = s;
      }
      const pk = `${from}>${to}`;
      if (pk !== pairKey) {
        pairKey = pk;
        latched = false;
      }
      if (w > 0.0005 && w < 0.9995) {
        if (!latched) {
          wipeOrigin(o, { x: window.innerWidth * 0.5, y: window.innerHeight * 0.85 });
          // the cursor gives the horizontal origin; the new colour always rises from the side the new chapter comes
          // in from (low in the frame), never from the middle of the words being read
          o.y = Math.max(o.y, window.innerHeight * 0.82);
          latched = true;
        }
      } else latched = false;
      wipe.update(from, to, w, o.x, o.y, window.innerWidth, window.innerHeight);
      // the header takes the new colours when the disc actually reaches the header strip (QA-35)
      let head = w < 0.5 ? surfaceOf(from) : surfaceOf(to);
      if (from !== to && wipes) head = wipe.r - wipe.feather * 0.5 > o.y - 38 ? surfaceOf(to) : surfaceOf(from);
      if (head !== lastHead) {
        document.documentElement.dataset.headSurface = head;
        lastHead = head;
      }

      // cursor glow with damped lag (fine pointers only)
      if (glow.current && glowHover.current && pointer.fine && tier !== 'static') {
        const k = damp(3.2, dt);
        const px = pointer.inside ? pointer.x : window.innerWidth / 2;
        const py = pointer.inside ? pointer.y : window.innerHeight * 0.4;
        gx += (px - gx) * k;
        gy += (py - gy) * k;
        hover += (hoverTarget - hover) * damp(7, dt);
        const tr = `translate3d(${gx.toFixed(1)}px, ${gy.toFixed(1)}px, 0)`;
        glow.current.style.transform = tr;
        glowHover.current.style.transform = tr;
        glowHover.current.style.opacity = (hover * 0.9).toFixed(3);
        glow.current.style.opacity = (pointer.inside ? 1 - hover * 0.5 : 0.4).toFixed(3);
      }
    }, 6);
    return () => {
      un();
      ro.disconnect();
      unTheme();
      if (fading) fading.style.opacity = '';
      delete document.documentElement.dataset.headSurface;
      document.removeEventListener('pointerover', onOver);
    };
  }, [pathname, tier]);

  return (
    <div className="backdrop" aria-hidden="true" data-follow-surface="">
      <div ref={base} className="bd-layer" />
      <div ref={top} className="bd-layer bd-top" />
      <div ref={ring} className="bd-layer bd-ring" />
      {config.features.cursorGlow && (
        <>
          <div ref={glow} className="bd-glow" />
          <div ref={glowHover} className="bd-glow bd-glow-hover" />
        </>
      )}
    </div>
  );
}
