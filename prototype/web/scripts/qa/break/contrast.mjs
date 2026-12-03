// A03 on RENDERED pixels: for every visible text element at several places on Home, the computed text colour against
// the real background under it (captured with all text made transparent, so gradients, grain, vignettes, glows and
// the 3D canvas count). Reports pairs under 4.5:1 (3:1 for large text) using the median background and the 90th
// percentile (worst tenth) of the background under the text box.
//   node contrast.mjs [profile=desk-1x] [lang=en] [query=]
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, openAndWait, log, PNG } from './lib.mjs';

const [profile = 'desk-1x', lang = 'en', query = ''] = process.argv.slice(2);
const dir = capDir('contrast');
const LOG = path.join(dir, 'contrast.jsonl');
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const [x, y] = a > b ? [a, b] : [b, a]; return (x + 0.05) / (y + 0.05); };

const browser = await launch();
const { page, context } = await newPage(browser, profile);
await openAndWait(page, `${BASE}${lang === 'hi' ? '/hi/' : '/'}${query}`);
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
  const f = document.querySelector('.site-footer');
  if (f) out.push(['footer', Math.round(f.getBoundingClientRect().top + scrollY)]);
  return out;
});
const fails = [];
let checked = 0;
for (const [id, y] of spots) {
  await page.evaluate((yy) => window.__ihMeasure.goto(yy), y);
  await sleep(1600);
  const items = await page.evaluate(() => {
    const effOp = (e) => { let o = 1; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; o *= Number(cs.opacity); } return o; };
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('script, style, svg, [inert], .menu.is-closed, .route-wipe, .stage-canvas')) continue;
      if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 6 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) continue;
      const op = effOp(el);
      if (op < 0.5) continue;
      const cs = getComputedStyle(el);
      const m = cs.color.match(/[\d.]+/g).map(Number);
      const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
      out.push({ t: el.textContent.trim().slice(0, 32), cls: String(el.className).split(' ')[0], box: [r.left, r.top, r.right, r.bottom], rgb: m.slice(0, 3), a: (m[3] ?? 1) * op, large: size >= 24 || (bold && size >= 18.66), size });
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
    const lums = [], cols = [];
    for (let yy = y0; yy < y1; yy += 2) for (let xx = x0; xx < x1; xx += 2) { const i = (yy * png.width + xx) * 4; cols.push([png.data[i], png.data[i + 1], png.data[i + 2]]); }
    if (!cols.length) continue;
    // blend the text colour over each background pixel (alpha), then contrast
    const tl = (bg) => L(...it.rgb.map((c, k) => c * it.a + bg[k] * (1 - it.a)));
    const rs = cols.map((bg) => ratio(tl(bg), L(...bg))).sort((a, b) => a - b);
    const med = rs[Math.floor(rs.length / 2)], worst = rs[Math.floor(rs.length * 0.1)];
    checked++;
    const need = it.large ? 3 : 4.5;
    if (med < need || worst < need * 0.85) fails.push({ section: id, y, text: it.t, cls: it.cls, size: it.size, need, median: +med.toFixed(2), worstTenth: +worst.toFixed(2), color: `rgb(${it.rgb.join(',')}) a${it.a.toFixed(2)}` });
  }
  await page.screenshot({ path: path.join(dir, `${profile}-${lang}${query.replace(/[^a-z0-9]+/gi, '-')}-${id}-${y}.png`) });
}
const uniq = [];
const seen = new Set();
for (const f of fails) { const k = f.section + f.text; if (!seen.has(k)) { seen.add(k); uniq.push(f); } }
log(LOG, { profile, lang, query, spots: spots.length, textBoxesChecked: checked, under: uniq.length, list: uniq.slice(0, 60) });
await context.close();
await browser.close();
