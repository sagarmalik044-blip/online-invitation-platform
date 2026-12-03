/**
 * Scroll service. Scroll position drives every scroll-linked animation; Lenis keeps the native scroll
 * position (so ScrollTrigger and the page stay in sync) and smooths it to the measured reference
 * behaviour (motion-audit.md rows 13 to 17 and 48 to 51; values in site.config.json `scroll`):
 * - wheel: delta 1:1 with a cap per event, one exponential at `lambda` per second;
 * - keyboard: arrows and page keys move fixed steps with the same kind of smoothing, at their own measured rates
 *   (`keyboard.arrowLambda`, `keyboard.pageLambda`);
 * - touch (owner decision L-33, 3D-tier phones only): 1:1 follow, then a glide whose start speed is
 *   a share of the finger speed (capped) and which decays at `glideLambda` per second.
 * Native scroll stays native everywhere else (2d tier, in-app browsers, reduced motion, switch off).
 * Everything else reads `scrollState` (refs, never React state).
 */
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { addTick } from './ticker';
import config from '../config/site.config.json';

gsap.registerPlugin(ScrollTrigger);

export type ScrollMode = 'native' | 'wheel' | 'touch';
export const scrollState = { y: 0, velocity: 0, smooth: false, direction: 1 as 1 | -1, locked: false, mode: 'native' as ScrollMode };

const S = config.scroll;
const lerpOf = (lambda: number) => Math.min(1, lambda / 60);
/**
 * Marks the html element while smoothing is on (styles and the scroll indicator read it). Not `lenis-*`: Lenis
 * removes every class with that prefix from the html element whenever its own state classes change, which
 * silently dropped the earlier `lenis-on` class (found 2026-11-18).
 */
export const SMOOTH_CLASS = 'ih-smooth';

let lenis: Lenis | null = null;
let lenisMode: ScrollMode = 'native';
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

// ------------------------------------------------------------------ touch glide (L-33)
const touchSamples: { t: number; y: number }[] = [];
/** a touch glide is running; it stops where it is once stopPx are left (the reference's glide stops, it does not creep) */
let gliding = false;
function touchSpeed(end: number): number {
  // finger speed in px/s over the finger's last velocitySamples moves (within velocityWindowMs before the last one);
  // positive when the finger moves up (page scrolls down). The window ends at the last move, not at the release: a
  // release that is handled late found no move inside a window ending at the release, and the flick threw nothing.
  // A finger that rested for more than holdMs before it lifted throws nothing.
  const b = touchSamples[touchSamples.length - 1];
  if (!b || end - b.t > S.touch.holdMs) return 0;
  const recent = touchSamples.filter((s) => b.t - s.t <= S.touch.velocityWindowMs).slice(-S.touch.velocitySamples);
  const a = recent[0];
  if (!a || a === b) return 0;
  return ((a.y - b.y) / Math.max(1, b.t - a.t)) * 1000;
}

type VirtualData = { deltaX: number; deltaY: number; event: WheelEvent | TouchEvent };
function onVirtual(data: VirtualData): boolean {
  const e = data.event;
  if (e.type === 'wheel') {
    const cap = S.wheelCapPx;
    if (cap > 0) data.deltaY = Math.max(-cap, Math.min(cap, data.deltaY));
    return true;
  }
  if (e.type === 'touchstart' || e.type === 'touchmove') {
    const t = (e as TouchEvent).touches[0];
    if (e.type === 'touchstart') {
      touchSamples.length = 0;
      gliding = false;
    }
    if (t) touchSamples.push({ t: performance.now(), y: t.clientY });
    if (touchSamples.length > 24) touchSamples.shift();
    return true;
  }
  if (e.type === 'touchend' && lenis && lenisMode === 'touch') {
    const v = touchSpeed(performance.now());
    touchSamples.length = 0;
    // zero deltas make Lenis treat the release as a tap (no built-in inertia); the measured glide runs instead
    data.deltaX = 0;
    data.deltaY = 0;
    if (Math.abs(v) > 30) {
      const v0 = Math.sign(v) * Math.min(Math.abs(v) * S.touch.releaseFactor, S.touch.maxStartSpeed);
      const l = lenis;
      queueMicrotask(() => {
        l.scrollTo(l.targetScroll + v0 / S.touch.glideLambda, { lerp: lerpOf(S.touch.glideLambda), programmatic: false });
        gliding = true;
      });
    }
    return true;
  }
  return true;
}

// ------------------------------------------------------------------ keyboard steps (own measured rates)
const NATIVE_KEYS_INSIDE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="listbox"], [role="menu"], [role="slider"], [role="tablist"], [role="radiogroup"], [data-keys-native]';
function onKey(e: KeyboardEvent) {
  if (!lenis || lenisMode !== 'wheel' || !S.keyboard.enabled || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if (scrollState.locked) return;
  const target = e.target as HTMLElement | null;
  if (target && target.closest?.(NATIVE_KEYS_INSIDE)) return;
  const page = window.innerHeight * S.keyboard.pageFraction;
  let to: number | null = null;
  // the reference's arrow step settles faster than its page step (179 and 196 ms to 90 percent), so each has a rate
  let lambda = S.lambda;
  const from = lenis.targetScroll;
  switch (e.key) {
    case 'ArrowDown': to = from + S.keyboard.arrowPx; lambda = S.keyboard.arrowLambda; break;
    case 'ArrowUp': to = from - S.keyboard.arrowPx; lambda = S.keyboard.arrowLambda; break;
    case 'PageDown': to = from + page; lambda = S.keyboard.pageLambda; break;
    case 'PageUp': to = from - page; lambda = S.keyboard.pageLambda; break;
    case ' ':
      if (!S.keyboard.space || (target && target.closest?.('button, a, summary, [role="button"]'))) return;
      to = from + (e.shiftKey ? -page : page);
      lambda = S.keyboard.pageLambda;
      break;
    case 'Home': to = 0; break;
    case 'End': to = lenis.limit; break;
    default: return;
  }
  e.preventDefault();
  lenis.scrollTo(Math.max(0, Math.min(lenis.limit, to)), { lerp: lerpOf(lambda), programmatic: false });
}

/**
 * Turns smoothing on in one of two modes, or off. `wheel`: fine-pointer desktops on the configured tiers;
 * `touch`: phones on the tiers of L-33. Anything else is native.
 */
export function setSmoothScroll(mode: ScrollMode) {
  bindNative();
  if (lenis && mode !== lenisMode) {
    unTick?.();
    unTick = null;
    window.removeEventListener('keydown', onKey);
    lenis.destroy();
    lenis = null;
    document.documentElement.classList.remove(SMOOTH_CLASS);
  }
  lenisMode = mode;
  scrollState.mode = mode;
  if (mode !== 'native' && !lenis) {
    lenis = new Lenis({
      autoRaf: false,
      lerp: lerpOf(S.lambda),
      smoothWheel: mode === 'wheel',
      wheelMultiplier: S.wheelMultiplier,
      syncTouch: mode === 'touch',
      touchMultiplier: 1,
      anchors: false,
      virtualScroll: onVirtual as unknown as (d: unknown) => boolean,
    });
    lenis.on('scroll', (l: Lenis) => {
      scrollState.y = l.scroll;
      scrollState.velocity = l.velocity * 60;
      if (l.direction) scrollState.direction = l.direction > 0 ? 1 : -1;
      ScrollTrigger.update();
    });
    unTick = addTick((_dt, time) => {
      const l = lenis;
      if (!l) return;
      l.raf(time * 1000);
      // the touch glide ends where it is once stopPx are left: an exponential creeps on for a second more, while the
      // reference is still 2.26 s after a medium release (touch row M3, release to still)
      if (gliding && Math.abs(l.targetScroll - l.animatedScroll) < S.touch.stopPx) {
        gliding = false;
        l.scrollTo(l.animatedScroll, { immediate: true, force: true });
      }
    }, -10);
    if (mode === 'wheel') window.addEventListener('keydown', onKey);
    document.documentElement.classList.add(SMOOTH_CLASS);
    if (scrollState.locked) lenis.stop();
  }
  scrollState.smooth = !!lenis;
  scrollState.y = window.scrollY;
}

/** The mode the config allows for this tier and input (owner decision L-33; spec 1.2). */
export function scrollModeFor(tier: string, touch: boolean, reducedMotion: boolean): ScrollMode {
  if (!config.features.smoothScroll || reducedMotion) return 'native';
  if (touch) return S.touch.enabled && (S.touch.tiers as string[]).includes(tier) ? 'touch' : 'native';
  return (S.desktopTiers as string[]).includes(tier) ? 'wheel' : 'native';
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
