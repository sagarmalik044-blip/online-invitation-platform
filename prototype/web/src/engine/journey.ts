/**
 * The multi-hero journey model, shared by the DOM (copy, rail, 2d layers) and the 3D stage.
 * Scroll position inside the pinned journey section becomes:
 *  - `hero` and per-hero hold progress `u[]`, a `flight` progress between heroes and a continuous camera coordinate `cam`;
 *  - the colour world pair (`worldFrom`, `worldTo`) with a scrubbed, reversible `wipe` and a latched cursor origin;
 *  - the frame (inset, radius, vertical offset) for the contraction at the end, as the reference's hero frame does.
 * Everything is written into one preallocated object and read by the ticker (never React state).
 */
import config from '../config/site.config.json';
import { range, smoothstep, ease } from './spring';
import { wipeOrigin } from './pointer';
import { scrollState } from './scroll';
import { damp } from './ticker';
import { getTheme, type WorldId } from '../theme/theme';

export type HeroId = 'name' | 'invite' | 'rings' | 'occasions';
const KNOWN: HeroId[] = ['name', 'invite', 'rings', 'occasions'];

/**
 * A hero can anchor the colour wipe of the flight that leaves it (run 4: the invitation story opens the next world
 * from the venue doorway, not from the pointer). Written every frame by whoever draws that hero (the 3D stage or the
 * 2d storyboard): `hero` is the journey index, `x`/`y` viewport px, `t` the frame time it was written (ms).
 */
export const wipeAnchor = { hero: -1, x: 0, y: 0, t: 0 };

/** wipe window [start, end] (share of the flight) for flights leaving a hero; default 0.1..0.9 */
const flightWipe = ((config.journey as { flightWipe?: Record<string, number[]> }).flightWipe ?? {}) as Record<string, number[]>;

interface Seg {
  kind: 'hold' | 'flight' | 'exit';
  hero: number;
  a: number;
  b: number;
}

export const OCCASIONS = config.occasions as WorldId[];

export const journey = {
  mounted: false,
  heroes: (config.journey.heroes as HeroId[]).filter((h) => KNOWN.includes(h)),
  top: 0,
  vh: 800,
  total: 1,
  segs: [] as Seg[],
  /** smoothed scroll inside the journey (px) */
  y: 0,
  hero: 0,
  u: [0, 0, 0, 0],
  flight: 0,
  cam: 0,
  exit: 0,
  occ: 0,
  progress: 0,
  worldFrom: 'name' as string,
  worldTo: 'name' as string,
  wipe: 0,
  originX: 0,
  originY: 0,
  surface: 'dark' as 'dark' | 'light',
  /** frame of the card in viewport px */
  inset: 0,
  radius: 0,
  offsetY: 0,
  /** 0..1 share of the viewport the card still covers */
  coverage: 1,
  /** true while the opening owns the scene (journey outputs frozen at hero 0) */
  opening: true,
  /**
   * hero one in its inset frame (owner decision L-36, config `journey.heroFrame`): whether it is on, the frame's rect
   * at rest in viewport px (measured by Journey.tsx), and how far hero one has moved up with the page (px)
   */
  framed: false,
  frame: { x: 0, y: 0, w: 0, h: 0, r: 0 },
  heroShift: 0,
  version: 0,
};

let latched = false;
let lastPair = '';

export function layoutJourney(top: number, vh: number) {
  const segs: Seg[] = [];
  let y = 0;
  const hold = config.journey.holdVh as Record<string, number>;
  journey.heroes.forEach((h, i) => {
    const len = ((hold[h] ?? 120) / 100) * vh;
    segs.push({ kind: 'hold', hero: i, a: y, b: y + len });
    y += len;
    if (i < journey.heroes.length - 1) {
      const f = (config.journey.flightVh / 100) * vh;
      segs.push({ kind: 'flight', hero: i, a: y, b: y + f });
      y += f;
    }
  });
  const ex = (config.journey.exitVh / 100) * vh;
  segs.push({ kind: 'exit', hero: journey.heroes.length - 1, a: y, b: y + ex });
  y += ex;
  journey.segs = segs;
  journey.total = y;
  journey.top = top;
  journey.vh = vh;
  journey.version++;
}

/** Scroll offset (document px) at which hero `i` (and optionally occasion `k`) is fully shown. */
export function scrollForHero(i: number, k = -1): number {
  const s = journey.segs.find((g) => g.kind === 'hold' && g.hero === i);
  if (!s) return journey.top;
  if (k >= 0 && journey.heroes[i] === 'occasions') {
    const n = Math.max(1, OCCASIONS.length - 1);
    const u = 0.04 + (k / n) * 0.92;
    return journey.top + s.a + u * (s.b - s.a);
  }
  return journey.top + s.a + (s.b - s.a) * (i === 0 ? 0 : 0.18);
}

function worldOfHero(i: number, end: boolean): string {
  const h = journey.heroes[i];
  if (h === 'occasions') return OCCASIONS[end ? OCCASIONS.length - 1 : 0] ?? 'wedding';
  return h ?? 'name';
}

const tmp = { x: 0, y: 0 };

/** Recompute all outputs; call once per frame from the journey tick. */
export function updateJourney(dt: number) {
  const target = scrollState.y - journey.top;
  // Lenis already smooths on the high tier; native scroll gets a light, frame-rate independent damping
  journey.y = scrollState.smooth ? target : journey.y + (target - journey.y) * damp(14, dt);
  if (Math.abs(target - journey.y) < 0.05) journey.y = target;
  const y = journey.opening ? 0 : journey.y;
  const u = journey.u;
  for (let i = 0; i < 4; i++) u[i] = 0;
  journey.flight = 0;
  journey.exit = 0;

  let seg = journey.segs[0];
  for (let i = 0; i < journey.segs.length; i++) {
    const s = journey.segs[i]!;
    seg = s;
    if (y < s.b) break;
  }
  if (!seg) return;
  // hero one in its frame moves up 1:1 with the page until its block (one screen tall) has left, through its short
  // hold and on into the flight to hero two, whose start then shows in the scene rising below it (L-36)
  const s0 = journey.segs[0];
  journey.heroShift = journey.framed && s0 ? Math.min(journey.vh, Math.max(0, y - s0.a)) : 0;
  const p = range(seg.a, seg.b, y);
  journey.hero = seg.hero;
  for (let i = 0; i < seg.hero; i++) u[i] = 1;
  if (seg.kind === 'hold') {
    u[seg.hero] = p;
    journey.cam = seg.hero;
  } else if (seg.kind === 'flight') {
    u[seg.hero] = 1;
    journey.flight = p;
    journey.cam = seg.hero + ease.inOutCubic(p);
  } else {
    u[seg.hero] = 1;
    journey.exit = p;
    journey.cam = seg.hero;
  }
  journey.progress = range(0, journey.total, y);

  // occasions: dwell on each token, turn between them
  const oi = journey.heroes.indexOf('occasions');
  if (oi >= 0) {
    const m = Math.max(1, OCCASIONS.length - 1);
    const raw = range(0.04, 0.96, u[oi] ?? 0) * m;
    const k = Math.min(Math.floor(raw), m - 1);
    const f = raw - k;
    journey.occ = raw >= m ? m : k + smoothstep(0.25, 0.75, f);
  }

  // colour worlds and the scrubbed wipe
  let from: string;
  let to: string;
  let w = 0;
  if (seg.kind === 'flight') {
    from = worldOfHero(seg.hero, true);
    to = worldOfHero(seg.hero + 1, false);
    const win = flightWipe[journey.heroes[seg.hero] ?? ''];
    w = win && win.length === 2 ? smoothstep(win[0]!, win[1]!, p) : smoothstep(0.1, 0.9, p);
  } else if (journey.heroes[seg.hero] === 'occasions' && seg.kind === 'hold') {
    const m = OCCASIONS.length - 1;
    const raw = range(0.04, 0.96, p) * m;
    const k = Math.min(Math.floor(raw), Math.max(0, m - 1));
    from = OCCASIONS[k] ?? 'wedding';
    to = OCCASIONS[Math.min(k + 1, m)] ?? from;
    w = raw >= m ? 1 : smoothstep(0.3, 0.7, raw - k);
  } else {
    from = to = worldOfHero(seg.hero, seg.kind === 'exit' || seg.hero < journey.hero);
  }
  const pair = `${from}>${to}`;
  if (pair !== lastPair) {
    latched = false;
    lastPair = pair;
  }
  if (w > 0.001 && w < 0.999) {
    if (!latched) {
      // a hero that anchors its outgoing wipe (fresh within the last half second) wins over the pointer
      const anchored = seg.kind === 'flight' && wipeAnchor.hero === seg.hero && performance.now() - wipeAnchor.t < 500;
      if (anchored) {
        tmp.x = wipeAnchor.x;
        tmp.y = wipeAnchor.y;
      } else wipeOrigin(tmp, { x: window.innerWidth * 0.5, y: window.innerHeight * 0.55 });
      journey.originX = tmp.x;
      journey.originY = tmp.y;
      latched = true;
    }
  } else latched = false;
  journey.worldFrom = from;
  journey.worldTo = to;
  journey.wipe = w;
  const worlds = getTheme().worlds as Record<string, { surface: string }>;
  const sKey = w < 0.5 ? from : to;
  journey.surface = (worlds[sKey]?.surface as 'dark' | 'light') ?? 'dark';

  // frame: contracts into a rounded card during the exit, then travels up with the page
  const fr = config.journey.frame;
  const insetMax = window.innerWidth < 768 ? fr.insetMobilePx : fr.insetPx;
  const c = ease.outCubic(range(0.05, 0.75, journey.exit));
  journey.inset = insetMax * c;
  journey.radius = fr.radiusPx * c;
  const pinEnd = journey.top + journey.total;
  journey.offsetY = Math.min(0, pinEnd - scrollState.y);
  journey.coverage = Math.max(0, 1 + journey.offsetY / journey.vh);
}

const n1 = (v: number) => (Math.round(v * 10) / 10).toString();
/** a rounded rectangle as path data (clockwise) */
function rrect(x: number, y: number, w: number, h: number, r: number): string {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  if (q < 0.05) return `M${n1(x)} ${n1(y)}H${n1(x + w)}V${n1(y + h)}H${n1(x)}Z`;
  const a = `A${n1(q)} ${n1(q)} 0 0 1`;
  return `M${n1(x + q)} ${n1(y)}H${n1(x + w - q)}${a} ${n1(x + w)} ${n1(y + q)}V${n1(y + h - q)}${a} ${n1(x + w - q)} ${n1(y + h)}H${n1(x + q)}${a} ${n1(x)} ${n1(y + h - q)}V${n1(y + q)}${a} ${n1(x + q)} ${n1(y)}Z`;
}

/**
 * CSS clip of the layer that draws hero one's scene (the canvas, or the 2d layer) while hero one sits in its frame
 * (L-36): the frame, raised by hero one's movement, plus the full-width scene rising below hero one's block (its
 * bottom is the viewport's bottom at rest), so the flight to hero two starts on a full screen with no cut. `settle`
 * (0..1) grows the clip from the full screen into the frame at the end of the opening. '' when nothing is clipped.
 */
export function heroFrameClip(W: number, H: number, settle = 1): string {
  if (!journey.framed || !journey.mounted || journey.frame.w <= 0 || settle <= 0) return '';
  if (journey.hero > 0 || journey.exit > 0) return '';
  const F = journey.frame;
  const s = journey.heroShift;
  const below = H - s;
  if (below <= 0) return '';
  const k = Math.min(1, settle);
  const x = F.x * k;
  const y = (F.y - s) * k;
  const w = W - (W - F.w) * k;
  const h = H - (H - F.h) * k;
  let d = rrect(x, y, w, h, F.r * k);
  if (below < H - 0.5) d += rrect(0, below, W, H - below + 1, 0);
  return `path('${d}')`;
}

/** Opening finished: the journey takes over from scroll position 0. */
export function releaseJourney() {
  journey.opening = false;
}

export function heroIndex(id: HeroId) {
  return journey.heroes.indexOf(id);
}

/** Scroll offset (document px) at which hero `i` is at hold progress `u` (0..1). */
export function scrollForHold(i: number, u: number): number {
  const s = journey.segs.find((g) => g.kind === 'hold' && g.hero === i);
  if (!s) return journey.top;
  return journey.top + s.a + Math.max(0, Math.min(1, u)) * (s.b - s.a);
}

/** the laid-out segments (measurement and capture helpers) */
export function journeySegments() {
  return journey.segs.map((s) => ({ ...s }));
}
