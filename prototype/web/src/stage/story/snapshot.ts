/**
 * A raster copy of the opened invitation for the far beats of the story, where the phone is small and her body can
 * pass in front of it: there the screen must be drawn inside WebGL (real depth occlusion), not as a DOM overlay.
 * It is drawn from a hidden, untransformed copy of the very same DOM screen (state "open"): every word is placed at
 * the position the browser laid it out at (one Range per word), with the computed font, colour and spacing, so the
 * copy matches the DOM screen it replaces; boxes, rules and the SVG line art are drawn from their computed styles.
 * Rendered at 2x the screen's CSS size and mipmapped, so it stays crisp when small. Runs once (and on a language
 * change), never per frame.
 */
const W = 360;
const H = 798;

function alphaOf(c: string): number {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return c === 'transparent' ? 0 : 1;
  const p = m[1]!.split(/[ ,/]+/).filter(Boolean);
  return p.length >= 4 ? parseFloat(p[3]!) : 1;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function radiusOf(cs: CSSStyleDeclaration, w: number, h: number): number {
  const v = cs.borderTopLeftRadius;
  if (v.endsWith('%')) return (parseFloat(v) / 100) * Math.min(w, h);
  return parseFloat(v) || 0;
}

async function svgImage(svg: SVGSVGElement, w: number, h: number): Promise<HTMLImageElement | null> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const src = Array.from(svg.querySelectorAll<SVGElement>('*'));
  const dst = Array.from(clone.querySelectorAll<SVGElement>('*'));
  const color = getComputedStyle(svg).color;
  src.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const d = dst[i]!;
    const fill = cs.fill === 'currentcolor' ? color : cs.fill;
    const stroke = cs.stroke === 'currentcolor' ? color : cs.stroke;
    d.setAttribute('fill', fill);
    d.setAttribute('stroke', stroke);
    d.setAttribute('stroke-width', cs.strokeWidth);
    d.setAttribute('stroke-linecap', cs.strokeLinecap);
    d.setAttribute('stroke-linejoin', cs.strokeLinejoin);
    if (cs.opacity !== '1') d.setAttribute('opacity', cs.opacity);
    d.removeAttribute('class');
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  clone.removeAttribute('class');
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

/** Draws the opened state of `root` (a `.ps.ps--open` element, untransformed) into a canvas at `scale`. */
export async function snapshotOpened(root: HTMLElement, scale = 2): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = Math.round(W * scale);
  c.height = Math.round(H * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  const r0 = root.getBoundingClientRect();
  const view = root.querySelector<HTMLElement>('.ps-view');
  ctx.save();
  rr(ctx, 0, 0, W, H, 40);
  ctx.clip();
  ctx.fillStyle = getComputedStyle(root).getPropertyValue('--brand-pearl') || '#f5f0e7';
  ctx.fillRect(0, 0, W, H);
  if (!view) {
    ctx.restore();
    return c;
  }
  const range = document.createRange();
  const draw = async (el: Element) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const r = el.getBoundingClientRect();
    const x = r.left - r0.left;
    const y = r.top - r0.top;
    if (el instanceof SVGSVGElement) {
      const img = await svgImage(el, r.width, r.height);
      if (img) ctx.drawImage(img, x, y, r.width, r.height);
      return;
    }
    const e = el as HTMLElement;
    ctx.globalAlpha = parseFloat(cs.opacity) || 1;
    // backgrounds (a rotated element is the rule's diamond)
    if (alphaOf(cs.backgroundColor) > 0 && r.width > 0 && r.height > 0) {
      ctx.fillStyle = cs.backgroundColor;
      if (cs.transform !== 'none' && e.tagName === 'B') {
        const cx = x + r.width / 2;
        const cy = y + r.height / 2;
        const k = r.width / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - k);
        ctx.lineTo(cx + k, cy);
        ctx.lineTo(cx, cy + k);
        ctx.lineTo(cx - k, cy);
        ctx.closePath();
        ctx.fill();
      } else {
        rr(ctx, x, y, r.width, r.height, radiusOf(cs, r.width, r.height));
        ctx.fill();
      }
    }
    if (e.classList.contains('tpl')) {
      const g = ctx.createRadialGradient(x + r.width / 2, y, 0, x + r.width / 2, y, r.width * 1.1);
      g.addColorStop(0, 'rgba(255,255,255,0.3)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, r.width, r.height);
    }
    // borders (uniform), the frame's inner hairline, and inset outlines drawn as box-shadows
    const bw = parseFloat(cs.borderTopWidth) || 0;
    if (bw > 0) {
      ctx.strokeStyle = cs.borderTopColor;
      ctx.lineWidth = bw;
      ctx.strokeRect(x + bw / 2, y + bw / 2, r.width - bw, r.height - bw);
      if (e.classList.contains('tpl-frame')) {
        const a = getComputedStyle(e, '::after');
        const ib = parseFloat(a.borderTopWidth) || 0.75;
        ctx.strokeStyle = a.borderTopColor || cs.borderTopColor;
        ctx.lineWidth = ib;
        const ins = bw + 4;
        ctx.strokeRect(x + ins + ib / 2, y + ins + ib / 2, r.width - 2 * ins - ib, r.height - 2 * ins - ib);
      }
    }
    const sh = cs.boxShadow;
    if (sh && sh !== 'none' && sh.includes('inset')) {
      const m = sh.match(/(rgba?\([^)]+\)|#[0-9a-f]+)\s+0px\s+0px\s+0px\s+([\d.]+)px\s+inset/i) ?? sh.match(/inset\s+0px\s+0px\s+0px\s+([\d.]+)px\s+(rgba?\([^)]+\)|#[0-9a-f]+)/i);
      if (m) {
        const col = m[1]!.startsWith('rgb') || m[1]!.startsWith('#') ? m[1]! : m[2]!;
        const wpx = parseFloat(m[1]!.startsWith('rgb') || m[1]!.startsWith('#') ? m[2]! : m[1]!);
        ctx.strokeStyle = col;
        ctx.lineWidth = wpx;
        rr(ctx, x + wpx / 2, y + wpx / 2, r.width - wpx, r.height - wpx, radiusOf(cs, r.width, r.height) - wpx / 2);
        ctx.stroke();
      }
    }
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent ?? '';
        if (!text.trim()) continue;
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        ctx.fillStyle = cs.color;
        const cctx = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
        if ('letterSpacing' in cctx) cctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
        ctx.textBaseline = 'alphabetic';
        const asc = ctx.measureText('Hg').fontBoundingBoxAscent;
        const upper = cs.textTransform === 'uppercase';
        const re = /\S+/g;
        let mm: RegExpExecArray | null;
        while ((mm = re.exec(text))) {
          range.setStart(node, mm.index);
          range.setEnd(node, mm.index + mm[0].length);
          const rects = range.getClientRects();
          const wr = rects[0];
          if (!wr) continue;
          ctx.fillText(upper ? mm[0].toLocaleUpperCase() : mm[0], wr.left - r0.left, wr.top - r0.top + asc);
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        await draw(node as Element);
      }
    }
    ctx.globalAlpha = 1;
  };
  await draw(view);
  ctx.restore();
  return c;
}
