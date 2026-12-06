// E02: contrast of every line of the template preview (the invitation card on the phone and the desktop page) for
// every design in the catalogue and each of its colour variations, against the card's own paper colour. A finished
// template with a live demo (L-38) shows its real invitation instead of a drawn card; its words are checked on the
// invitation itself by invite-contrast.mjs (every variation, English and Hindi), so it is listed here as skipped.
// Colours computed as color(srgb ...) (color-mix) are read on the 0..1 scale. Large text (24 px, or 18.66 px bold)
// needs 3:1, the rest 4.5:1.
//   node scripts/qa/market-contrast.mjs   (from prototype/web, preview on 5174)
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const { launch, newPage, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const cat = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/catalogue.json'), 'utf8'));
const browser = await launch();
const { context, page } = await newPage(browser, 'desk-1x');
const fails = [];
let checked = 0;
let first = true;
const skipped = [];
for (const it of cat.items) {
  if (it.demo) {
    skipped.push(it.slug);
    continue;
  }
  await page.goto(`http://localhost:5174/templates/${it.slug}`, { waitUntil: 'commit' });
  if (first) {
    await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
    first = false;
  }
  await page.waitForSelector('input[name="td-variation"]', { timeout: 30000 });
  await sleep(600);
  const n = await page.$$eval('input[name="td-variation"]', (l) => l.length);
  for (let v = 0; v < n; v++) {
    for (const device of ['phone', 'desktop']) {
      await page.click(`input[name="td-variation"][value="${v}"]`, { force: true });
      await page.click(`input[name="td-device"][value="${device}"]`, { force: true });
      await sleep(350);
      const rows = await page.evaluate(() => {
        const parse = (s) => {
          const n = s.match(/-?[\d.]+(e-?\d+)?/g).map(Number);
          return s.startsWith('color(') ? { c: n.slice(0, 3).map((x) => x * 255), a: n[3] ?? 1 } : { c: n.slice(0, 3), a: n[3] ?? 1 };
        };
        const lin = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
        const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const stage = document.querySelector('.td-stage');
        const card = stage.querySelector('.tpl, .td-page');
        if (!card) return [{ err: 'no card' }];
        const out = [];
        for (const el of card.querySelectorAll('*')) {
          if (!Array.from(el.childNodes).some((x) => x.nodeType === 3 && x.textContent.trim().length > 1)) continue;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          // the preview is decorative for assistive technology (aria-hidden) but must still read for the eye
          if (r.width < 2 || cs.visibility === 'hidden' || cs.display === 'none' || el.classList.contains('td-mark')) continue;
          let bgEl = el;
          let bg = null;
          for (; bgEl && bgEl !== stage; bgEl = bgEl.parentElement) {
            const b = getComputedStyle(bgEl).backgroundColor;
            const p = parse(b);
            if (p.a > 0.5) { bg = p.c; break; }
          }
          if (!bg) bg = parse(getComputedStyle(card).getPropertyValue('--brand-pearl').trim() ? getComputedStyle(card).color : 'rgb(255,255,255)').c;
          const fg = parse(cs.color);
          const mixed = fg.c.map((x, k) => x * fg.a + bg[k] * (1 - fg.a));
          const a = L(mixed), b = L(bg);
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
          out.push({ cls: String(el.className).split(' ')[0], t: el.textContent.trim().slice(0, 24), ratio: +ratio.toFixed(2), need: size >= 24 || (bold && size >= 18.66) ? 3 : 4.5 });
        }
        return out;
      });
      for (const r of rows) {
        if (r.err) { fails.push(`${it.slug} v${v} ${device}: ${r.err}`); continue; }
        checked++;
        if (r.ratio < r.need) fails.push(`${it.slug} v${v} ${device}: ${r.cls} "${r.t}" ${r.ratio} (need ${r.need})`);
      }
    }
  }
}
console.log(`checked ${checked} text lines in ${cat.items.length - skipped.length} designs; under the need: ${fails.length}`);
if (skipped.length) console.log(`skipped (live demo, checked by invite-contrast.mjs): ${skipped.join(', ')}`);
for (const f of fails.slice(0, 60)) console.log(`  ${f}`);
await context.close();
await browser.close();
