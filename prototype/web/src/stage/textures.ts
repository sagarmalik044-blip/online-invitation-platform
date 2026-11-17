/**
 * Procedural canvas textures (no downloaded images, MR-10): paper with grain and fibres, the envelope front with its
 * fold seams, the lined flap, and the invitation card faces (drawn with the page's own fonts, so the guest line
 * follows the language). All drawn once; the card redraws on language change.
 *
 * Run 3 (visual QA, QA-24): every printed gold element is drawn twice, into the colour map (as the metal's colour)
 * and into a "foil" map whose green channel scales roughness and blue channel is metalness, so gold foil is a real
 * metallic, smoother surface that catches the studio light, never an emissive glow. The card is set like stationery:
 * one continuous foil frame across the fold, the guest's name in the serif italic, spaced small capitals for the
 * lines around it, generous margins. Paper carries soft cotton fibres, not plain noise.
 */
import * as THREE from 'three';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** deterministic noise so every load looks the same */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, seed: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const r = rng(seed);
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i]! + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1]! + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2]! + n * 0.9));
  }
  ctx.putImageData(img, 0, 0);
}

/** soft cotton fibres: many short, faint, slightly curved strokes, lighter and darker than the paper */
function fibres(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, seed: number) {
  const r = rng(seed);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = r() * w;
    const y = r() * h;
    const len = 6 + r() * 22;
    const a = r() * Math.PI;
    const light = r() > 0.5;
    ctx.strokeStyle = light ? 'rgba(255,255,255,0.22)' : 'rgba(120,100,80,0.06)';
    ctx.lineWidth = 0.6 + r() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (r() - 0.5) * 4, y + Math.sin(a) * len * 0.5 + (r() - 0.5) * 4, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
}

function tex(c: HTMLCanvasElement, srgb = true, aniso = 4): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export interface Palette {
  pearl: string;
  gold: string;
  goldDeep: string;
  goldHi: string;
  wine: string;
  ink: string;
  rose: string;
  metalGold: string;
  metalRose: string;
}

/** paper areas: roughness factor 1 (x material roughness), metalness 0; foil: roughness about 0.3, metalness 1 */
const MR_PAPER = 'rgb(0,255,0)';
const MR_FOIL = 'rgb(0,96,255)';

/** Ivory paper with grain and fibres (the plain envelope faces and the back of the card). */
export function paperTexture(p: Palette, size = 512): THREE.CanvasTexture {
  const [c, ctx] = canvas(size, size);
  ctx.fillStyle = p.pearl;
  ctx.fillRect(0, 0, size, size);
  fibres(ctx, size, size, 520, 5);
  grain(ctx, size, size, 7, 7);
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1.4);
  return t;
}

/** Front of the envelope (the pocket): paper, fold seams with soft shading; no printed border. */
export function envelopeFrontTexture(p: Palette, w = 1024, h = 670): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = p.pearl;
  ctx.fillRect(0, 0, w, h);
  fibres(ctx, w, h, 1400, 13);
  const cx = w / 2;
  const cy = h * 0.52;
  // the bottom flap is a touch lighter, the side flaps a touch darker toward the centre: real folded paper
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(cx, cy);
  ctx.lineTo(w, h);
  ctx.closePath();
  const bg = ctx.createLinearGradient(0, cy, 0, h);
  bg.addColorStop(0, 'rgba(255,255,255,0.10)');
  bg.addColorStop(1, 'rgba(255,255,255,0.02)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();
  for (const side of [0, 1]) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(side ? w : 0, 0);
    ctx.lineTo(cx, cy);
    ctx.lineTo(side ? w : 0, h);
    ctx.closePath();
    const sg = ctx.createLinearGradient(side ? w : 0, 0, cx, 0);
    sg.addColorStop(0, 'rgba(60,45,35,0.0)');
    sg.addColorStop(1, 'rgba(60,45,35,0.06)');
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.restore();
  }
  // the seams: a fine shadow line with a fine highlight beside it
  const seam = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(70,52,40,0.16)';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(x0 + 2, y0 - 1);
    ctx.lineTo(x1 + 2, y1 - 1);
    ctx.stroke();
    ctx.restore();
  };
  seam(0, h, cx, cy);
  seam(w, h, cx, cy);
  grain(ctx, w, h, 6, 11);
  return tex(c);
}

/** Inside of the flap and the back: deep lining with a fine foil lattice (geometric, faith-neutral). */
export function liningTextures(p: Palette, size = 512): { map: THREE.CanvasTexture; foil: THREE.CanvasTexture } {
  const [c, ctx] = canvas(size, size);
  const [cm, m] = canvas(size, size);
  ctx.fillStyle = p.wine;
  ctx.fillRect(0, 0, size, size);
  m.fillStyle = MR_PAPER;
  m.fillRect(0, 0, size, size);
  const step = 32;
  for (const [k, col] of [
    [ctx, mixHex(p.metalGold, p.goldDeep, 0.35)],
    [m, MR_FOIL],
  ] as const) {
    k.strokeStyle = col;
    k.lineWidth = 1.1;
    for (let i = -size; i < size * 2; i += step) {
      k.beginPath();
      k.moveTo(i, 0);
      k.lineTo(i + size, size);
      k.stroke();
      k.beginPath();
      k.moveTo(i, size);
      k.lineTo(i + size, 0);
      k.stroke();
    }
  }
  grain(ctx, size, size, 5, 21);
  const map = tex(c);
  const foil = tex(cm, false);
  for (const t of [map, foil]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
  }
  return { map, foil };
}

export interface CardText {
  cover: string;
  greeting: string;
  line: string;
  sub: string;
  foot: string;
  lang: string;
}

function fonts(lang: string) {
  const deva = lang === 'hi';
  return {
    deva,
    serif: deva ? '600 FONTSIZEpx "Noto Sans Devanagari Variable", sans-serif' : 'italic 400 FONTSIZEpx "Instrument Serif", Georgia, serif',
    caps: deva ? '500 FONTSIZEpx "Noto Sans Devanagari Variable", sans-serif' : '500 FONTSIZEpx "Bricolage Grotesque Variable", sans-serif',
  };
}
const font = (f: string, px: number) => f.replace('FONTSIZE', String(px));

/** fit `text` into maxW by shrinking the size; returns the size used */
function fitText(ctx: CanvasRenderingContext2D, text: string, f: string, px: number, maxW: number): number {
  let s = px;
  ctx.font = font(f, s);
  while (ctx.measureText(text).width > maxW && s > 10) {
    s -= 2;
    ctx.font = font(f, s);
  }
  return s;
}

/** the brand spark: an eight-pointed star of light (geometric, faith-neutral) */
function spark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.2;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** a hairline rule with a small diamond in its middle */
function rule(ctx: CanvasRenderingContext2D, cx: number, y: number, half: number) {
  ctx.fillRect(cx - half, y - 0.75, half - 14, 1.5);
  ctx.fillRect(cx + 14, y - 0.75, half - 14, 1.5);
  ctx.save();
  ctx.translate(cx, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-4, -4, 8, 8);
  ctx.restore();
}

type FrameEdges = { top: boolean; bottom: boolean };

/** the double foil frame; open at the fold, so the two halves of the card read as one sheet */
function frame(ctx: CanvasRenderingContext2D, w: number, h: number, e: FrameEdges) {
  const draw = (inset: number, lw: number) => {
    const x0 = inset;
    const x1 = w - inset;
    const y0 = e.top ? inset : -10;
    const y1 = e.bottom ? h - inset : h + 10;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x0, y1);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1, y1);
    if (e.bottom) ctx.lineTo(x0, y1);
    ctx.stroke();
  };
  draw(30, 3);
  draw(42, 1.2);
}

/** letter-spaced capitals (latin only; Devanagari keeps its natural spacing and has no case) */
function capsText(ctx: CanvasRenderingContext2D, text: string, deva: boolean, x: number, y: number, spacingPx: number) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  const prev = c.letterSpacing;
  if (!deva && 'letterSpacing' in c) c.letterSpacing = `${spacingPx}px`;
  ctx.fillText(deva ? text : text.toUpperCase(), x + (deva ? 0 : spacingPx / 2), y);
  if (!deva && 'letterSpacing' in c) c.letterSpacing = prev ?? '0px';
}

export interface Face {
  map: THREE.CanvasTexture;
  foil: THREE.CanvasTexture;
}

/**
 * Card faces at the card's own aspect (`aspect` = width / height of one half): `cover` (outside of the folded card),
 * `top` (inside, upper half), `bottom` (inside, lower half, with the guest's name) and `back` (outside, lower half).
 */
export function cardTextures(p: Palette, t: CardText, aspect: number): Record<'cover' | 'top' | 'bottom' | 'back', Face> {
  const W = 1024;
  const H = Math.round(W / aspect);
  const f = fonts(t.lang);
  const make = (edges: FrameEdges | null, draw: (ctx: CanvasRenderingContext2D, foil: (fn: (k: CanvasRenderingContext2D) => void) => void) => void, flip = false) => {
    const [c, ctx] = canvas(W, H);
    const [cm, m] = canvas(W, H);
    if (flip) {
      // the cover is seen after the top half has turned over: draw it upside down so it reads upright
      for (const k of [ctx, m]) {
        k.translate(W, H);
        k.rotate(Math.PI);
      }
    }
    ctx.fillStyle = p.pearl;
    ctx.fillRect(0, 0, W, H);
    fibres(ctx, W, H, 1600, 3 + H);
    m.fillStyle = MR_PAPER;
    m.fillRect(0, 0, W, H);
    // foil elements are drawn into both canvases: colour = the metal, foil map = metallic and smoother. Stamped foil
    // presses into the paper: a faint shadow edge under it gives the foil definition on ivory, as on real stationery
    const foilTone = mixHex(p.metalGold, p.goldDeep, 0.55);
    const foil = (fn: (k: CanvasRenderingContext2D) => void) => {
      ctx.save();
      ctx.translate(0, 2);
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = ctx.strokeStyle = '#6b5232';
      fn(ctx);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = ctx.strokeStyle = foilTone;
      fn(ctx);
      ctx.restore();
      m.save();
      m.fillStyle = m.strokeStyle = MR_FOIL;
      fn(m);
      m.restore();
    };
    if (edges) foil((k) => frame(k, W, H, edges));
    draw(ctx, foil);
    grain(ctx, W, H, 5, 3);
    return { map: tex(c, true, 8), foil: tex(cm, false, 8) };
  };
  const ink = p.ink;
  const cover = make(
    { top: true, bottom: true },
    (ctx, foil) => {
      foil((k) => {
        spark(k, W / 2, H * 0.3, 22);
        k.textAlign = 'center';
        k.textBaseline = 'middle';
        const s = fitText(k, t.cover, f.serif, f.deva ? 64 : 92, W - 260);
        k.font = font(f.serif, s);
        k.fillText(t.cover, W / 2, H * 0.56);
        rule(k, W / 2, H * 0.74, 120);
      });
      void ctx;
    },
    true,
  );
  const top = make({ top: true, bottom: false }, (ctx, foil) => {
    foil((k) => {
      spark(k, W / 2, H * 0.46, 30);
      rule(k, W / 2, H * 0.66, 150);
      k.textAlign = 'center';
      k.textBaseline = 'middle';
      const s = fitText(k, f.deva ? t.cover : t.cover.toUpperCase(), f.caps, f.deva ? 34 : 24, W - 300);
      k.font = font(f.caps, s);
      capsText(k, t.cover, f.deva, W / 2, H * 0.78, 7);
    });
    void ctx;
  });
  const bottom = make({ top: false, bottom: true }, (ctx, foil) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    let s = fitText(ctx, t.greeting, f.serif, f.deva ? 72 : 104, W - 220);
    ctx.font = font(f.serif, s);
    ctx.fillStyle = p.wine;
    ctx.fillText(t.greeting, W / 2, H * 0.3);
    s = fitText(ctx, f.deva ? t.line : t.line.toUpperCase(), f.caps, f.deva ? 38 : 26, W - 280);
    ctx.font = font(f.caps, s);
    ctx.fillStyle = ink;
    capsText(ctx, t.line, f.deva, W / 2, H * 0.45, 6);
    s = fitText(ctx, t.sub, f.serif, f.deva ? 34 : 46, W - 300);
    ctx.font = font(f.serif, s);
    ctx.globalAlpha = 0.82;
    ctx.fillText(t.sub, W / 2, H * 0.57);
    ctx.globalAlpha = 1;
    foil((k) => {
      rule(k, W / 2, H * 0.68, 110);
      k.textAlign = 'center';
      k.textBaseline = 'alphabetic';
      const s2 = fitText(k, f.deva ? t.foot : t.foot.toUpperCase(), f.caps, f.deva ? 28 : 19, W - 320);
      k.font = font(f.caps, s2);
      capsText(k, t.foot, f.deva, W / 2, H * 0.8, 5);
    });
  });
  const back = make(null, () => {});
  return { cover, top, bottom, back };
}

/**
 * A soft shadow: a rectangle with smooth falloff on every side (contact shadow of the card on the envelope).
 * Computed per pixel (separable smoothstep profiles), so it needs no canvas filter support.
 */
export function shadowTexture(w = 128, h = 160, soft = 0.22): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  const ss = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const py = ss(0, soft, v) * ss(0, soft, 1 - v);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const a = py * ss(0, soft, u) * ss(0, soft, 1 - u);
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, false, 1);
}

/** linear mix of two #rrggbb colours (sRGB) */
function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const m = (s: number) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t);
  return `#${((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1)}`;
}

/** lighten (+) or darken (-) a hex colour */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Soft round glow (kept for the 2d fallbacks' parity; no 3D object uses an additive glow any more). */
export function glowTexture(size = 128): THREE.CanvasTexture {
  const [c, ctx] = canvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return tex(c, false, 1);
}
