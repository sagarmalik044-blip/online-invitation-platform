// A copy of the auditor's scripts/qa/break/contrast.mjs (unchanged method: rendered background with all text made
// transparent, median and worst tenth) with two corrections for reading the results:
//  1. text colours computed as color(srgb r g b / a) (any color-mix() colour) are read on the 0..1 scale; the original
//     reads their numbers as 0..255, so a light colour counts as near black;
//  2. each failing row says which element is on top at the text's centre (document.elementFromPoint), to tell text
//     hidden under another layer from text a visitor sees.
// Masked text (a section during a colour wipe, A2-03) is still measured: judge those rows on screenshots.
//   node scripts/qa/contrast-rendered.mjs <profile> <lang> <section ids, comma list, or all>   (from prototype/web, preview on 5174)
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const lib = await import(pathToFileURL(path.join(process.cwd(), 'scripts/qa/break/lib.mjs')).href);
const { launch, newPage, sleep, BASE, openAndWait, PNG } = lib;
const [profile = 'desk-1x', lang = 'en', only = 'all'] = process.argv.slice(2);
const want = only === 'all' ? null : new Set(only.split(','));
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const [x, y] = a > b ? [a, b] : [b, a]; return (x + 0.05) / (y + 0.05); };

const browser = await launch();
const { page, context } = await newPage(browser, profile);
await openAndWait(page, `${BASE}${lang === 'hi' ? '/hi/' : '/'}`);
await sleep(1500);
await page.mouse.move(2, 2);
const dpr = profile === 'touch' ? 3 : profile === 'desk-2x' ? 2 : 1;
const spots = await page.evaluate(() => {
  const ids = ['approach', 'featured', 'capabilities', 'collections', 'how', 'customise', 'assistant', 'personalise', 'gifts', 'gallery', 'families', 'faq', 'celebrate', 'start'];
  const out = [];
  for (const id of ids) {
    const e = document.getElementById(id);
    if (!e) continue;
    const r = e.getBoundingClientRect();
    const top = r.top + scrollY;
    const steps = Math.max(1, Math.ceil(r.height / innerHeight));
    for (let k = 0; k < steps; k++) out.push([id, Math.round(top + k * innerHeight * 0.9)]);
  }
  return out;
});
const fails = [];
let checked = 0;
for (const [id, y] of spots) {
  if (want && !want.has(id)) continue;
  await page.evaluate((yy) => window.__ihMeasure.goto(yy), y);
  await sleep(1600);
  const items = await page.evaluate(() => {
    const effOp = (e) => { let o = 1; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; o *= Number(cs.opacity); } return o; };
    const parse = (s) => {
      const n = s.match(/-?[\d.]+(e-?\d+)?/g).map(Number);
      // color(srgb r g b / a): channels 0..1; rgb()/rgba(): 0..255
      if (s.startsWith('color(')) return { rgb: n.slice(0, 3).map((v) => v * 255), a: n[3] ?? 1 };
      return { rgb: n.slice(0, 3), a: n[3] ?? 1 };
    };
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('script, style, svg, [inert], .menu.is-closed, .route-wipe, .stage-canvas')) continue;
      if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 6 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) continue;
      const op = effOp(el);
      if (op < 0.5) continue;
      const cs = getComputedStyle(el);
      const c = parse(cs.color);
      const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const onTop = !t ? 'none' : t === el || el.contains(t) || t.contains(el) ? 'self' : `${t.tagName.toLowerCase()}.${String(t.className).split(' ')[0]}`;
      out.push({ t: el.textContent.trim().slice(0, 32), cls: String(el.className).split(' ')[0], box: [r.left, r.top, r.right, r.bottom], rgb: c.rgb, a: c.a * op, large: size >= 24 || (bold && size >= 18.66), size, raw: cs.color, onTop });
    }
    return out;
  });
  if (!items.length) continue;
  await page.addStyleTag({ content: '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important;text-decoration-color:transparent!important;transition:none!important}' }).then((h) => h.evaluate((s) => s.setAttribute('data-audit', '1')));
  await sleep(120);
  const png = PNG.sync.read(await page.screenshot());
  await page.evaluate(() => document.querySelectorAll('style[data-audit]').forEach((s) => s.remove()));
  for (const it of items) {
    const [x0, y0, x1, y1] = it.box.map((v) => Math.round(v * dpr));
    const cols = [];
    for (let yy = y0; yy < y1; yy += 2) for (let xx = x0; xx < x1; xx += 2) { const i = (yy * png.width + xx) * 4; cols.push([png.data[i], png.data[i + 1], png.data[i + 2]]); }
    if (!cols.length) continue;
    const tl = (bg) => L(...it.rgb.map((c, k) => c * it.a + bg[k] * (1 - it.a)));
    const rs = cols.map((bg) => ratio(tl(bg), L(...bg))).sort((a, b) => a - b);
    const med = rs[Math.floor(rs.length / 2)], worst = rs[Math.floor(rs.length * 0.1)];
    checked++;
    const need = it.large ? 3 : 4.5;
    if (med < need || worst < need * 0.85) fails.push({ section: id, y, text: it.t, cls: it.cls, need, median: +med.toFixed(2), worstTenth: +worst.toFixed(2), color: it.raw, a: +it.a.toFixed(2), onTop: it.onTop });
  }
}
console.log(`## ${profile} ${lang} checked ${checked}, under ${fails.length}`);
for (const f of fails) console.log(`  ${f.section} y${f.y} ${f.cls} "${f.text.slice(0, 26)}" med ${f.median} worst ${f.worstTenth} need ${f.need} a${f.a} top:${f.onTop} ${f.color}`);
await context.close();
await browser.close();
