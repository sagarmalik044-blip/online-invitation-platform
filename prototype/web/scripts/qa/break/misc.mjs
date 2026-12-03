// Misc audits: (1) which text elements sit at fractional device pixels (A05 failing sub-check), (2) bytes transferred
// per tier on load and after a pass through Home (spec budgets: 3D assets <= 4 MB high, <= 1.5 MB mid), (3) touch
// targets under 44 px on the phone profile across Home (C03), (4) sticky hover / tap highlight on touch.
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, openAndWait, log } from './lib.mjs';

const dir = capDir('misc');
const LOG = path.join(dir, 'misc.jsonl');
const browser = await launch();

// (1) fractional text
for (const profile of ['desk-1x', 'desk-2x']) {
  const { page, context } = await newPage(browser, profile);
  await openAndWait(page, `${BASE}/`);
  await sleep(2500);
  await page.mouse.move(5, 5);
  const d = profile === 'desk-2x' ? 2 : 1;
  const list = await page.evaluate((dd) => {
    const out = [];
    for (const el of document.querySelectorAll('h1, h2, h3, p, .ln-i, .feat-name')) {
      const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(el).transform);
      if (!m) continue;
      const v = m[1].split(',').map(Number);
      const off = [v[4] * dd, v[5] * dd];
      if (off.some((x) => Math.abs(x - Math.round(x)) > 0.05) && el.getBoundingClientRect().height > 0) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${el.textContent.trim().slice(0, 30)}" translate ${v[4].toFixed(2)},${v[5].toFixed(2)} top ${Math.round(el.getBoundingClientRect().top)}`);
    }
    return out;
  }, d);
  log(LOG, { part: 'fractional text (hero 1, as sharpness.mjs)', profile, list });
  await context.close();
}

// (2) transfer per tier
for (const [profile, q] of [['desk-1x', '?tier=3d-high'], ['desk-1x', '?tier=3d-low'], ['desk-1x', '?tier=2d'], ['touch', '?tier=3d-low'], ['touch', '']]) {
  const { page, context, cdp } = await newPage(browser, profile);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const bytes = new Map();
  const types = {};
  cdp.on('Network.loadingFinished', (e) => bytes.set(e.requestId, e.encodedDataLength));
  const urls = new Map();
  cdp.on('Network.responseReceived', (e) => urls.set(e.requestId, { url: e.response.url, type: e.type, mime: e.response.mimeType }));
  await openAndWait(page, `${BASE}/${q}`);
  await sleep(1500);
  const sum = () => { let s = 0; const by = {}; for (const [id, b] of bytes) { s += b; const u = urls.get(id); const k = u ? (/\.(js)(\?|$)/.test(u.url) ? 'js' : /\.css/.test(u.url) ? 'css' : /\.(woff2?|ttf)/.test(u.url) ? 'font' : /\.(png|jpe?g|webp|avif|ktx2|hdr|exr|svg)/.test(u.url) ? 'image/texture' : /\.(glb|gltf|bin|drc)/.test(u.url) ? 'geometry' : u.type) : 'other'; by[k] = (by[k] || 0) + b; } return { totalKB: Math.round(s / 1024), byKB: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round(v / 1024)])) }; };
  const atOpen = sum();
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 600) { await page.evaluate((yy) => window.__ihMeasure.goto(yy), y); await sleep(80); }
  await sleep(1500);
  const afterPass = sum();
  const big = [...bytes].map(([id, b]) => [urls.get(id)?.url?.replace(BASE, '') || id, Math.round(b / 1024)]).sort((a, b) => b[1] - a[1]).slice(0, 8);
  log(LOG, { part: 'transfer', profile, q, tier: await page.evaluate(() => document.documentElement.dataset.tier), atOpen, afterPass, largest: big });
  await context.close();
}

// (3)+(4) touch targets and hover on the phone
{
  const { page, context } = await newPage(browser, 'touch');
  await openAndWait(page, `${BASE}/`);
  await sleep(1200);
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  const small = new Map();
  for (let y = 0; y < H; y += 600) {
    await page.evaluate((yy) => window.__ihMeasure.goto(yy), y);
    await sleep(120);
    const s = await page.evaluate(() => {
      const out = [];
      for (const e of document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="radio"], [tabindex="0"]')) {
        if (e.closest('[inert], [aria-hidden="true"]')) continue;
        const cs = getComputedStyle(e);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        // a radio inside a label: the label is the target
        const t = e.type === 'radio' || e.type === 'checkbox' ? e.closest('label') || e : e;
        const r = t.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight || r.width === 0) continue;
        if (r.width < 44 || r.height < 44) {
          // inline text links inside a sentence are exempt (WCAG 2.5.8 inline exception)
          const inline = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentElement && e.parentElement.textContent.trim().length > e.textContent.trim().length + 10;
          if (!inline) out.push(`${(e.closest('section, footer, header') || {}).id || (e.closest('section, footer, header')?.className || '-').toString().split(' ')[0]}: ${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 18)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      }
      return out;
    });
    s.forEach((x) => small.set(x.replace(/ \d+x\d+$/, ''), x));
  }
  const tap = await page.evaluate(() => { const b = document.querySelector('.menu-btn'); return { tapHighlight: getComputedStyle(b).webkitTapHighlightColor, hoverNone: matchMedia('(hover: none)').matches }; });
  log(LOG, { part: 'touch targets under 44 px (phone, Home)', count: small.size, list: [...small.values()].slice(0, 40), tap });
  await context.close();
}
await browser.close();
