/**
 * Scroll service. Native scroll stays native (spec §1.2); Lenis smoothing is opt-in and only switched on
 * for the 3d-high tier with a fine pointer and no reduced motion. Lenis is driven by the shared ticker
 * and keeps ScrollTrigger in sync. Everything else reads `scrollState` (refs, never React state).
 * Tuning follows the reference measurement (motion-audit.md row 8): fast start, long soft tail,
 * still after about 0.7 s.
 */
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { addTick } from './ticker';

gsap.registerPlugin(ScrollTrigger);

export const scrollState = { y: 0, velocity: 0, smooth: false, direction: 1 as 1 | -1, locked: false };

let lenis: Lenis | null = null;
let unTick: (() => void) | null = null;
let nativeBound = false;

function bindNative() {
  if (nativeBound) return;
  nativeBound = true;
  let lastY = window.scrollY;
  let lastT = performance.now();
  window.addEventListener(
    'scroll',
    () => {
      if (lenis) return;
      const t = performance.now();
      const y = window.scrollY;
      scrollState.velocity = ((y - lastY) / Math.max(1, t - lastT)) * 1000;
      if (y !== lastY) scrollState.direction = y > lastY ? 1 : -1;
      scrollState.y = y;
      lastY = y;
      lastT = t;
    },
    { passive: true },
  );
}

export function setSmoothScroll(enabled: boolean) {
  bindNative();
  if (enabled && !lenis) {
    // lerp 0.14 = exponential decay of about 8.4 per second: within 1 % after about 0.55 s, still by 0.7 s
    lenis = new Lenis({ autoRaf: false, lerp: 0.14, smoothWheel: true, wheelMultiplier: 0.9, anchors: false });
    lenis.on('scroll', (l: Lenis) => {
      scrollState.y = l.scroll;
      scrollState.velocity = l.velocity * 60;
      if (l.direction) scrollState.direction = l.direction > 0 ? 1 : -1;
      ScrollTrigger.update();
    });
    unTick = addTick((_dt, time) => lenis?.raf(time * 1000), -10);
    document.documentElement.classList.add('lenis-on');
    if (scrollState.locked) lenis.stop();
  } else if (!enabled && lenis) {
    unTick?.();
    unTick = null;
    lenis.destroy();
    lenis = null;
    document.documentElement.classList.remove('lenis-on');
  }
  scrollState.smooth = !!lenis;
  scrollState.y = window.scrollY;
}

export function scrollToTop(immediate = true) {
  if (lenis) lenis.scrollTo(0, { immediate, force: true });
  else window.scrollTo({ top: 0, behavior: immediate ? 'instant' : 'smooth' });
  if (immediate) scrollState.y = 0;
}

/** Programmatic scroll to a document offset (rail, carousel buttons, occasion links). */
export function scrollToY(y: number, opts: { immediate?: boolean; duration?: number } = {}) {
  const reduced = document.documentElement.classList.contains('static-tier');
  if (lenis) lenis.scrollTo(y, { immediate: !!opts.immediate || reduced, duration: opts.duration ?? 1.2, force: true });
  else window.scrollTo({ top: y, behavior: opts.immediate || reduced ? 'instant' : 'smooth' });
}

export function scrollToEl(el: HTMLElement, offset = -80) {
  const y = el.getBoundingClientRect().top + window.scrollY + offset;
  scrollToY(y);
}

export function lockScroll(locked: boolean) {
  scrollState.locked = locked;
  if (lenis) {
    if (locked) lenis.stop();
    else lenis.start();
  }
  document.documentElement.classList.toggle('scroll-locked', locked);
}

export { ScrollTrigger };
