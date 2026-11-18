/**
 * DOM colour wipe (brief Part E): a base layer in the current colour; the next colour revealed through a circular
 * mask that grows from the origin; and a second layer just inside the edge.
 * Used by the page backdrop (sections), the 2d journey frame (colour worlds), the menu and the route transition.
 * Writes styles only when a value changes; per frame only two masks and one opacity move.
 *
 * Run 3 (visual QA, QA-33): the edge is wide and soft (it was a 20 px gold ring that drew a hard beige circle), and
 * the second layer is a faint lift of the new colour itself, never gold.
 */
import { backdropCss, getTheme, mix, surfaceOf } from '../theme/theme';

export interface WipeEls {
  base: HTMLElement;
  top: HTMLElement;
  /** the second layer: a soft lift of the new colour just inside the edge */
  ring: HTMLElement;
}

/** the soft edge width in px for a viewport */
export const featherFor = (width: number, height: number) => Math.max(28, Math.min(width, height) * 0.04);

/** CSS mask for the disc of the new colour (`hole` inverts it: the reveal of a route transition) */
export function discMask(at: string, r: number, feather: number, hole = false): string {
  const a = Math.max(0, r - feather).toFixed(0);
  const b = Math.max(0.5, r).toFixed(0);
  return hole ? `radial-gradient(${at}, transparent ${a}px, #000 ${b}px)` : `radial-gradient(${at}, #000 ${a}px, transparent ${b}px)`;
}

/** CSS mask for the second layer: a wide, soft band just inside the edge */
export function bandMask(at: string, r: number, feather: number): string {
  const c = r - feather * 0.55;
  const w = feather * 0.6;
  return `radial-gradient(${at}, transparent ${Math.max(0, c - w).toFixed(0)}px, #000 ${Math.max(0.5, c).toFixed(0)}px, transparent ${Math.max(1, c + w).toFixed(0)}px)`;
}

/** the colour of the second layer for a surface or world key: the new colour, lifted a little toward its light */
export function edgeTint(key: string): string {
  const t = getTheme();
  if (key.startsWith('w:')) {
    const w = t.worlds[key.slice(2) as keyof typeof t.worlds];
    return w ? mix(w.center, w.light, 0.16) : t.surfaces.dark.raised;
  }
  const all = t.surfaces as Record<string, typeof t.surfaces.dark>;
  const s = all[surfaceOf(key)] ?? t.surfaces.dark;
  return surfaceOf(key) === 'light' ? s.raised : mix(s.raised, s.fg, 0.07);
}

/** opacity of the second layer for a wipe progress 0..1 */
export const bandOpacity = (p: number) => 0.55 * Math.sin(Math.PI * Math.min(1, p * 1.05));

export class Wipe {
  private lastBase = '';
  private lastTop = '';
  private idle = false;
  /** the disc radius and edge width of the last update (px), for coverage tests */
  r = 0;
  feather = 0;
  constructor(private els: WipeEls) {}

  /** forget cached colours (theme change) */
  reset() {
    this.lastBase = '';
    this.lastTop = '';
  }

  update(from: string, to: string, w: number, ox: number, oy: number, width: number, height: number) {
    const { base, top, ring } = this.els;
    if (w <= 0.0005 || w >= 0.9995) {
      const k = w >= 0.9995 ? to : from;
      if (k !== this.lastBase) {
        base.style.background = backdropCss(k);
        this.lastBase = k;
      }
      if (!this.idle) {
        top.style.opacity = '0';
        ring.style.opacity = '0';
        this.idle = true;
      }
      this.r = w >= 0.9995 ? 1e6 : 0;
      return;
    }
    this.idle = false;
    if (from !== this.lastBase) {
      base.style.background = backdropCss(from);
      this.lastBase = from;
    }
    if (to !== this.lastTop) {
      top.style.background = backdropCss(to);
      ring.style.background = edgeTint(to);
      this.lastTop = to;
    }
    const far = Math.hypot(Math.max(ox, width - ox), Math.max(oy, height - oy));
    const feather = featherFor(width, height);
    // fast at first, long soft settle: the small-circle moment is brief, the large sweep unhurried
    const e = 1 - Math.pow(1 - w, 1.7);
    const r = e * (far + feather + 30);
    this.r = r;
    this.feather = feather;
    const at = `circle at ${ox.toFixed(0)}px ${oy.toFixed(0)}px`;
    const main = discMask(at, r, feather);
    top.style.opacity = '1';
    top.style.maskImage = main;
    top.style.webkitMaskImage = main;
    const band = bandMask(at, r, feather);
    ring.style.opacity = bandOpacity(w).toFixed(3);
    ring.style.maskImage = band;
    ring.style.webkitMaskImage = band;
  }
}

