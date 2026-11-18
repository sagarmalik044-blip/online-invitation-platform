/**
 * The story phone's screen (hero two), shared by the 3D stage and the 2d storyboard. Framework-agnostic.
 *
 * 1. ScreenAnim: the scroll-scrubbed life inside the screen (typing, the link arriving, the tap, the invitation
 *    opening behind a gate, its lines rising from masks). A pure function of the hero's hold progress `u`, so it
 *    scrubs both ways. Transforms and clip-paths only; text is never half transparent while a beat holds.
 * 2. overlay + placeOverlay(): the 3D tiers lay the DOM screen over the canvas, aligned to the projected corners of
 *    the 3D screen plane. Sharpness rules (owner: "sharp, not faded"):
 *     - when the screen faces the camera squarely (the reading beats) the projected quad is an axis-aligned
 *       rectangle: the screen is placed with a plain translate snapped to whole device pixels and scaled in paint,
 *       so text is rasterised at its final size on the pixel grid (no resampling at all);
 *     - while it moves, a matrix3d homography maps it onto the quad; the screen is pre-scaled in paint to the next
 *       2 % step above its projected size, so the compositor never magnifies the layer (no blur). Never below the
 *       size it has when it holds square to the camera (1 before the first hold): while it flies in from afar the
 *       compositor only minifies that one raster, instead of re-painting the screen at every step (each re-paint of
 *       the screen cost 50 to 230 ms per frame on the reference laptop, P2-01, 2026-11-18);
 *     - inside the screen every moving part uses 2D transforms, so they paint into the screen's own layer (3D
 *       transforms made each part a separate layer that was re-rastered at every scale step);
 *     - the part behind the venue's light curtain is cut away with a clip-path (crisp occlusion, no fade).
 * No allocations per frame beyond the style strings that change.
 */
import config from '../config/site.config.json';

const B = config.story.beats;
export const SCREEN_W = config.story.screen.width;
export const SCREEN_H = config.story.screen.height;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const range = (a: number, b: number, x: number) => clamp01((x - a) / (b - a));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out3 = (t: number) => 1 - Math.pow(1 - t, 3);
const out4 = (t: number) => 1 - Math.pow(1 - t, 4);

/** rising lines of the opened invitation: [start, end] as offsets from the "opens" beat */
const RISE: Record<string, [number, number]> = {
  crest: [0.1, 0.135],
  greet: [0.108, 0.142],
  line: [0.122, 0.156],
  nameA: [0.132, 0.168],
  amp: [0.142, 0.172],
  nameB: [0.148, 0.182],
  rule: [0.158, 0.186],
  date: [0.164, 0.192],
  venue: [0.17, 0.198],
  rsvp: [0.178, 0.206],
  foot: [0.186, 0.212],
};

/** beat times inside the hero (shares of the hold); exported for the 3D stage and the 2d storyboard */
export const T = {
  typingIn: [B.arrives, B.arrives + 0.035] as const,
  linkIn: [B.arrives + 0.05, B.arrives + 0.1] as const,
  typingStatus: [B.arrives, B.arrives + 0.075] as const,
  tap: [B.opens - 0.014, B.opens + 0.02] as const,
  view: [B.opens + 0.012, B.opens + 0.062] as const,
  gate: [B.opens + 0.062, B.opens + 0.112] as const,
  /** the invitation is fully set */
  settled: B.opens + 0.215,
};

interface Rise {
  el: HTMLElement;
  a: number;
  b: number;
  last: string;
}

export class ScreenAnim {
  private stack: HTMLElement | null;
  private link: HTMLElement | null;
  private typing: HTMLElement | null;
  private card: HTMLElement | null;
  private ripple: HTMLElement | null;
  private online: HTMLElement | null;
  private typingT: HTMLElement | null;
  private view: HTMLElement | null;
  private doorL: HTMLElement | null;
  private doorR: HTMLElement | null;
  private rises: Rise[] = [];
  private hLink = 120;
  private hTyping = 40;
  private gap = 8;
  private last: Record<string, string> = {};
  private lastU = -1;

  constructor(readonly root: HTMLElement) {
    const q = (k: string) => root.querySelector<HTMLElement>(`[data-ps="${k}"]`);
    this.stack = q('stack');
    this.link = q('link');
    this.typing = q('typing');
    this.card = q('card');
    this.ripple = q('ripple');
    this.online = q('online');
    this.typingT = q('typing-t');
    this.view = q('view');
    this.doorL = q('door-l');
    this.doorR = q('door-r');
    root.querySelectorAll<HTMLElement>('[data-rise]').forEach((el) => {
      const w = RISE[el.dataset.rise ?? ''];
      if (w) this.rises.push({ el: el.firstElementChild as HTMLElement, a: B.opens + w[0], b: B.opens + w[1], last: '' });
    });
    this.measure();
  }

  /** layout sizes of the bubbles (phone px, unaffected by transforms); call after fonts or language change */
  measure() {
    if (this.link) this.hLink = this.link.offsetHeight || this.hLink;
    if (this.typing) this.hTyping = this.typing.offsetHeight || this.hTyping;
    if (this.stack) {
      const g = parseFloat(getComputedStyle(this.stack).rowGap || '8');
      this.gap = Number.isFinite(g) ? g : 8;
    }
    this.lastU = -1;
  }

  private set(el: HTMLElement | null, key: string, prop: 'transform' | 'clipPath' | 'opacity' | 'visibility', v: string) {
    // "shown" is written as inherit, never visible: a child must hide with its screen (the overlay hides by its
    // own visibility; an explicit "visible" on a child would keep that child drawn after the screen is gone)
    const val = prop === 'visibility' && v === 'visible' ? 'inherit' : v;
    if (!el || this.last[key] === val) return;
    this.last[key] = val;
    el.style[prop] = val;
  }

  /** `u`: hold progress of the story hero (0..1). */
  update(u: number) {
    if (Math.abs(u - this.lastU) < 1e-5) return;
    this.lastU = u;
    // the message stack: the link's slot starts below the bottom edge; the typing bubble raises the stack by its
    // own height, then the link message takes the slot and the stack rises the rest of the way
    const ty = inOut(range(T.typingIn[0], T.typingIn[1], u));
    const lk = inOut(range(T.linkIn[0], T.linkIn[1], u));
    const full = this.hLink + this.gap;
    const typ = this.hTyping + this.gap;
    const off = full - typ * ty - (full - typ) * lk;
    this.set(this.stack, 'stack', 'transform', `translate(0, ${off.toFixed(2)}px)`);
    // typing bubble: grows from its tail, then gathers into the link message (scales into it, never scattered)
    const tv = ty > 0.001 && lk < 0.999;
    this.set(this.typing, 'typV', 'visibility', tv ? 'visible' : 'hidden');
    if (tv) {
      const sc = 0.6 + 0.4 * out3(ty);
      this.set(this.typing, 'typT', 'transform', `scale(${sc.toFixed(4)})`);
      this.set(this.typing, 'typO', 'opacity', (1 - lk).toFixed(3));
    }
    // the link message unfolds from the typing bubble's size to its own (a clip, so it stays crisp)
    const lv = lk > 0.001;
    this.set(this.link, 'lnkV', 'visibility', lv ? 'visible' : 'hidden');
    if (lv) {
      const e = out4(lk);
      const rx = (1 - e) * 62;
      const by = (1 - e) * Math.max(0, ((this.hLink - this.hTyping) / this.hLink) * 100);
      this.set(this.link, 'lnkC', 'clipPath', e >= 0.999 ? 'none' : `inset(0 ${rx.toFixed(2)}% ${by.toFixed(2)}% 0 round 12px)`);
    }
    const typing = u >= T.typingStatus[0] && u < T.typingStatus[1];
    this.set(this.online, 'on', 'visibility', typing ? 'hidden' : 'visible');
    this.set(this.typingT, 'tt', 'visibility', typing ? 'visible' : 'hidden');
    // the tap: a soft press on the preview card and a ripple from the touch point
    const tp = range(T.tap[0], T.tap[1], u);
    const press = Math.sin(Math.PI * tp);
    this.set(this.card, 'cardT', 'transform', `scale(${(1 - 0.025 * press).toFixed(4)})`);
    this.set(this.ripple, 'ripV', 'visibility', tp > 0.001 && tp < 0.999 ? 'visible' : 'hidden');
    if (tp > 0.001 && tp < 0.999) {
      this.set(this.ripple, 'ripT', 'transform', `translate(-50%, -50%) scale(${(0.2 + 2.4 * out3(tp)).toFixed(3)})`);
      this.set(this.ripple, 'ripO', 'opacity', (0.42 * (1 - tp)).toFixed(3));
    }
    // the app's browser view slides up over the chat
    const v = range(T.view[0], T.view[1], u);
    const ve = inOut(v);
    this.set(this.view, 'viewV', 'visibility', v > 0.0005 ? 'visible' : 'hidden');
    this.set(this.view, 'viewT', 'transform', `translate(0, ${((1 - ve) * 100).toFixed(3)}%)`);
    // the gate glides open from the seam
    const g = inOut(range(T.gate[0], T.gate[1], u));
    this.set(this.doorL, 'dl', 'transform', `translate(${(-g * 101).toFixed(3)}%, 0)`);
    this.set(this.doorR, 'dr', 'transform', `translate(${(g * 101).toFixed(3)}%, 0)`);
    // lines rise from their masks
    for (const r of this.rises) {
      const k = out4(range(r.a, r.b, u));
      const t = k >= 0.9995 ? 'none' : `translate(0, ${((1 - k) * 105).toFixed(2)}%)`;
      if (t !== r.last) {
        r.last = t;
        r.el.style.transform = t;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// overlay placement (3D tiers)

export const overlay = {
  /** the positioned element (gets the translate or matrix3d) */
  quad: null as HTMLElement | null,
  /** the 360 x 798 screen inside it (scaled in paint) */
  screen: null as HTMLElement | null,
  sheen: null as HTMLElement | null,
  anim: null as ScreenAnim | null,
  shown: false,
  mode: '' as '' | 'snap' | 'matrix',
  lastT: '',
  lastS: '',
  lastClip: '',
  lastSheen: '',
  lastSize: '',
  /** debug: projected scale, mode */
  scale: 0,
  /** the paint scale the screen had when it last held square to the camera (0 until the first hold) */
  holdK: 0,
  /** true while warmOverlay() paints the screen's states (the journey then leaves the screen's state alone) */
  warming: false,
};

export function registerOverlay(quad: HTMLElement | null, screen: HTMLElement | null) {
  overlay.quad = quad;
  overlay.screen = screen;
  overlay.sheen = screen?.querySelector<HTMLElement>('[data-ps="sheen"]') ?? null;
  overlay.anim = screen ? new ScreenAnim(screen) : null;
  overlay.shown = false;
  overlay.mode = '';
  overlay.lastT = overlay.lastS = overlay.lastClip = overlay.lastSheen = overlay.lastSize = '';
  if (quad) quad.style.visibility = 'hidden';
}

export function hideOverlay() {
  if (!overlay.quad || !overlay.shown) return;
  overlay.shown = false;
  overlay.quad.style.visibility = 'hidden';
}

/**
 * GPU warm-up of the screen (P2-01, 2026-11-18). The first time the browser paints the screen's parts (rounded
 * clips, the unfolding link, the sliding view, the gate, a perspective transform) its GPU rasteriser compiles new
 * shaders, which cost 35 to 230 ms per frame on the reference laptop and showed as stalls when the scroll reached
 * hero two. This paints those states once, one per frame, at 1 % opacity while the loader still covers the page (the
 * stage host runs it before the opening's visible beat: run during the beat, the compiles stalled the gather, P2-13),
 * so the compiles happen there. Calls `onDone` when finished; returns a function that cancels a warm-up still running.
 */
export function warmOverlay(onDone: () => void = () => {}): () => void {
  const q = overlay.quad;
  const s = overlay.screen;
  const anim = overlay.anim;
  if (!q || !s || !anim) {
    onDone();
    return () => {};
  }
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    onDone();
  };
  // painted at the size the screen has when it holds (the stage measures it), so the glyphs are the same
  const k = overlay.holdK || 1;
  const cx = Math.round((window.innerWidth - SCREEN_W * k) / 2);
  const cy = Math.round((window.innerHeight - SCREEN_H * k) / 2);
  // hold progress of the screen's states, each painted flat and under a perspective transform (a pointer tilt
  // turns the screen a little off square, and the browser then rasters it with perspective shaders)
  const states = [0.02, B.arrives + 0.03, B.arrives + 0.075, B.opens, B.opens + 0.04, B.opens + 0.09, B.opens + 0.15, B.opens + 0.25];
  const steps: [number, boolean][] = states.flatMap((u): [number, boolean][] => [
    [u, false],
    [u, true],
  ]);
  let i = 0;
  let raf = 0;
  // each state is held for a few frames: raster runs asynchronously, and a state replaced too soon is never rastered
  const HOLD_FRAMES = 3;
  let held = 0;
  const restore = () => {
    overlay.warming = false;
    q.style.opacity = '';
    q.style.visibility = 'hidden';
    q.style.transform = '';
    s.style.transform = '';
    overlay.shown = false;
    overlay.lastT = overlay.lastS = overlay.lastSize = '';
    anim.update(0);
  };
  const step = () => {
    if (overlay.shown) {
      // the real placement took over
      overlay.warming = false;
      finish();
      return;
    }
    overlay.warming = true;
    if (held > 0 && held < HOLD_FRAMES) {
      held++;
      raf = requestAnimationFrame(step);
      return;
    }
    held = 1;
    const st = steps[i++];
    if (!st) {
      restore();
      finish();
      return;
    }
    anim.update(st[0]);
    q.style.width = `${(SCREEN_W * k).toFixed(2)}px`;
    q.style.height = `${(SCREEN_H * k).toFixed(2)}px`;
    s.style.transform = `scale(${k.toFixed(5)})`;
    q.style.transform = st[1] ? `translate(${cx}px, ${cy}px) perspective(900px) rotateY(18deg) rotateX(6deg)` : `translate(${cx}px, ${cy}px)`;
    q.style.opacity = '0.01';
    q.style.visibility = 'visible';
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(raf);
    if (!overlay.shown && i > 0) restore();
    finish();
  };
}

const STEP = Math.log(1.02);
/** the screen's wake fade (ms) */
const WAKE_MS = 240;
const clipPts = new Float64Array(24);
const clipTmp = new Float64Array(24);
const RECT = [0, 0, SCREEN_W, 0, SCREEN_W, SCREEN_H, 0, SCREEN_H];

/**
 * Place the screen on the projected quad.
 * `p`: TL, TR, BR, BL as x,y pairs in viewport CSS px.
 * `d`: optional signed distances of the four corners to a clipping plane (the part with d < 0 is cut away).
 * `sheen`: -1..1, where the glass reflection band sits.
 */
export function placeOverlay(p: Float64Array, d: Float64Array | null, sheen: number) {
  const q = overlay.quad;
  const s = overlay.screen;
  if (!q || !s) return;
  if (!overlay.shown) {
    overlay.shown = true;
    q.style.opacity = '';
    q.style.visibility = 'visible';
    // the screen wakes with a short fade when it comes on (the phone arrives with its screen off)
    q.animate([{ opacity: 0 }, { opacity: 1 }], { duration: WAKE_MS, easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)' });
  }
  const dpr = window.devicePixelRatio || 1;
  const x0 = p[0]!, y0 = p[1]!, x1 = p[2]!, y1 = p[3]!, x2 = p[4]!, y2 = p[5]!, x3 = p[6]!, y3 = p[7]!;
  const topW = Math.hypot(x1 - x0, y1 - y0);
  const botW = Math.hypot(x2 - x3, y2 - y3);
  const lftH = Math.hypot(x3 - x0, y3 - y0);
  const rgtH = Math.hypot(x2 - x1, y2 - y1);
  const eps = 0.2;
  const rect =
    Math.abs(y1 - y0) < eps && Math.abs(y2 - y3) < eps && Math.abs(x3 - x0) < eps && Math.abs(x2 - x1) < eps && Math.abs(topW - botW) < eps && Math.abs(lftH - rgtH) < eps;
  let t: string;
  let k: number;
  if (rect) {
    // squarely facing: translate on the device pixel grid, exact scale in paint (no resampling)
    k = topW / SCREEN_W;
    overlay.holdK = k;
    const X = Math.round(x0 * dpr) / dpr;
    const Y = Math.round(y0 * dpr) / dpr;
    t = `translate(${X}px, ${Y}px)`;
    overlay.mode = 'snap';
  } else {
    // homography from the pre-scaled screen box (0,0)-(w,h) to the quad
    const sc = Math.max(topW, botW) / SCREEN_W;
    const step = Math.exp(Math.ceil(Math.log(Math.max(1e-3, sc)) / STEP - 1e-6) * STEP);
    k = Math.max(step, overlay.holdK || 1);
    const w = SCREEN_W * k;
    const h = SCREEN_H * k;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    let a: number, b: number, c: number, dd: number, e: number, f: number, g: number, hh: number;
    if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
      a = x1 - x0;
      b = x3 - x0;
      c = x0;
      dd = y1 - y0;
      e = y3 - y0;
      f = y0;
      g = 0;
      hh = 0;
    } else {
      const det = dx1 * dy2 - dx2 * dy1;
      if (Math.abs(det) < 1e-9) {
        hideOverlay();
        return;
      }
      g = (dx3 * dy2 - dx2 * dy3) / det;
      hh = (dx1 * dy3 - dx3 * dy1) / det;
      a = x1 - x0 + g * x1;
      b = x3 - x0 + hh * x3;
      c = x0;
      dd = y1 - y0 + g * y1;
      e = y3 - y0 + hh * y3;
      f = y0;
    }
    t = `matrix3d(${n9(a / w)},${n9(dd / w)},0,${n9(g / w)},${n9(b / h)},${n9(e / h)},0,${n9(hh / h)},0,0,1,0,${n9(c)},${n9(f)},0,1)`;
    overlay.mode = 'matrix';
  }
  overlay.scale = k;
  if (t !== overlay.lastT) {
    overlay.lastT = t;
    q.style.transform = t;
  }
  const sk = `scale(${k.toFixed(5)})`;
  if (sk !== overlay.lastS) {
    overlay.lastS = sk;
    s.style.transform = sk;
    const size = `${(SCREEN_W * k).toFixed(2)}px`;
    if (size !== overlay.lastSize) {
      overlay.lastSize = size;
      q.style.width = size;
      q.style.height = `${(SCREEN_H * k).toFixed(2)}px`;
    }
  }
  // occlusion by a plane (the venue's light curtain): clip the part behind it
  let clip = 'none';
  if (d) {
    const allIn = d[0]! >= 0 && d[1]! >= 0 && d[2]! >= 0 && d[3]! >= 0;
    if (!allIn) {
      const n = clipPolygon(d);
      if (n < 3) clip = 'inset(50% 50% 50% 50%)';
      else {
        let str = 'polygon(';
        for (let i = 0; i < n; i++) str += `${i ? ',' : ''}${clipPts[i * 2]!.toFixed(1)}px ${clipPts[i * 2 + 1]!.toFixed(1)}px`;
        clip = str + ')';
      }
    }
  }
  if (clip !== overlay.lastClip) {
    overlay.lastClip = clip;
    s.style.clipPath = clip;
  }
  if (overlay.sheen) {
    const sh = `translate(${(sheen * 46).toFixed(1)}%, 0)`;
    if (sh !== overlay.lastSheen) {
      overlay.lastSheen = sh;
      overlay.sheen.style.transform = sh;
    }
  }
}

const n9 = (v: number) => (Math.abs(v) < 1e-12 ? '0' : v.toPrecision(9));

/** Sutherland-Hodgman clip of the screen rectangle (phone px) against d >= 0 (d is affine over the rectangle) */
function clipPolygon(d: Float64Array): number {
  let n = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const di = d[i]!;
    const dj = d[j]!;
    const xi = RECT[i * 2]!, yi = RECT[i * 2 + 1]!, xj = RECT[j * 2]!, yj = RECT[j * 2 + 1]!;
    if (di >= 0) {
      clipTmp[n * 2] = xi;
      clipTmp[n * 2 + 1] = yi;
      n++;
    }
    if ((di >= 0) !== (dj >= 0)) {
      const t = di / (di - dj);
      clipTmp[n * 2] = xi + (xj - xi) * t;
      clipTmp[n * 2 + 1] = yi + (yj - yi) * t;
      n++;
    }
  }
  for (let i = 0; i < n * 2; i++) clipPts[i] = clipTmp[i]!;
  return n;
}
