// C04: layout from 320 to 1920 px, portrait and landscape, English and Hindi. Walks Home in steps of 0.75 of a screen
// and records (1) horizontal overflow of the document, (2) visible text that runs past the left or right edge,
// (3) text clipped sideways inside its own box, (4) header items that overlap or leave the screen, (5) text boxes that
// overlap other text boxes in the sections below the journey; saves captures of the top and of several sections.
//   node layout.mjs [langs=en,hi] [sizes=all|320x568,...]
import path from 'node:path';
import { launch, sleep, BASE, capDir, customPage, watchErrors, openAndWait, tierOf, log } from './lib.mjs';

const [langs = 'en,hi', sizesArg = 'all'] = process.argv.slice(2);
const ALL = [
  // [w, h, mobile/touch]
  [320, 568, true], [375, 667, true], [390, 844, true], [412, 915, true],
  [568, 320, true], [844, 390, true], [915, 412, true],
  [768, 1024, true], [1024, 768, true],
  [1280, 800, false], [1440, 900, false], [1920, 1080, false],
];
const sizes = sizesArg === 'all' ? ALL : sizesArg.split(',').map((s) => { const [w, h] = s.split('x').map(Number); return ALL.find((a) => a[0] === w && a[1] === h) || [w, h, w < 1100]; });
const dir = capDir('layout');
const LOG = path.join(dir, 'layout.jsonl');
const browser = await launch();

const probe = () => {
  const iw = innerWidth;
  const effOp = (e) => { let o = 1; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; o *= Number(cs.opacity); } return o; };
  const leaves = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('script, style, svg, canvas, [inert], .menu.is-closed')) continue;
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!own) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) continue;
    leaves.push([el, r]);
  }
  const out = { sw: document.documentElement.scrollWidth, bodySw: document.body.scrollWidth, iw, edge: [], clipped: [] };
  for (const [el, r] of leaves) {
    if (effOp(el) < 0.3) continue;
    const name = (el.id ? '#' + el.id : '') + '.' + String(el.className || el.tagName).split(' ')[0] + ' "' + el.textContent.trim().slice(0, 24) + '"';
    if (r.right > iw + 1 || r.left < -1) {
      // ignore text inside a horizontally scrolling row (the collections carousel) or a clipping ancestor
      let clipAnc = null;
      for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (/(auto|scroll|hidden|clip)/.test(cs.overflowX)) { clipAnc = n; break; } }
      const ar = clipAnc ? clipAnc.getBoundingClientRect() : null;
      const visibleInAnc = !ar || (r.right > ar.left && r.left < ar.right && ar.right <= iw + 1 && ar.left >= -1);
      if (!clipAnc || !visibleInAnc || (ar && (ar.right > iw + 1 || ar.left < -1))) out.edge.push(`${name} x ${Math.round(r.left)}..${Math.round(r.right)}`);
    }
    const cs = getComputedStyle(el);
    if (/(hidden|clip)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2 && cs.textOverflow !== 'ellipsis') out.clipped.push(`${name} scrollW ${el.scrollWidth} > ${el.clientWidth}`);
  }
  return out;
};

const headerProbe = () => {
  const h = document.querySelector('header, .site-header, .hd');
  if (!h) return { missing: true };
  const vis = (e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.1 && r.width > 0 && r.height > 0; };
  const items = [...h.querySelectorAll('a, button, [role="radio"], .hd-logo, select')].filter(vis).map((e) => ({ n: (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 20), r: e.getBoundingClientRect() }));
  const overlaps = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i].r, b = items[j].r;
    if (a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom) continue; // nested
    if (b.left >= a.left && b.right <= a.right && b.top >= a.top && b.bottom <= a.bottom) continue;
    const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ix > 1 && iy > 1) overlaps.push(`${items[i].n} x ${items[j].n} (${Math.round(ix)}x${Math.round(iy)})`);
  }
  const off = items.filter((i) => i.r.right > innerWidth + 1 || i.r.left < -1).map((i) => i.n);
  const small = items.filter((i) => i.r.width < 44 || i.r.height < 44).map((i) => `${i.n} ${Math.round(i.r.width)}x${Math.round(i.r.height)}`);
  return { height: Math.round(h.getBoundingClientRect().height), items: items.map((i) => i.n), overlaps, off, under44: small };
};

const textOverlap = () => {
  const effOp = (e) => { let o = 1; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; o *= Number(cs.opacity); } return o; };
  const els = [];
  for (const el of document.querySelectorAll('main section:not(#journey) *, footer *')) {
    if (el.closest('[aria-hidden="true"], svg')) continue;
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue;
    if (effOp(el) < 0.5) continue;
    els.push([el, r]);
  }
  const hits = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const [ea, a] = els[i], [eb, b] = els[j];
    if (ea.contains(eb) || eb.contains(ea)) continue;
    const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ix <= 2 || iy <= 2) continue;
    const share = (ix * iy) / Math.min(a.width * a.height, b.width * b.height);
    if (share > 0.15) hits.push(`"${ea.textContent.trim().slice(0, 18)}" x "${eb.textContent.trim().slice(0, 18)}" ${Math.round(share * 100)}%`);
  }
  return hits.slice(0, 8);
};

for (const lang of langs.split(',')) for (const [w, h, mobile] of sizes) {
  const tag = `${lang}-${w}x${h}`;
  const { page, context } = await customPage(browser, { width: w, height: h, dpr: 1, mobile, touch: mobile });
  const errors = watchErrors(page);
  const open = await openAndWait(page, `${BASE}${lang === 'hi' ? '/hi/' : '/'}`);
  const row = { tag, mobile, open: open.ok, openMs: open.ms, tier: (await tierOf(page)).cls };
  if (!open.ok) { log(LOG, { ...row, errors }); await page.screenshot({ path: path.join(dir, `${tag}-stuck.png`) }); await context.close(); continue; }
  await sleep(900);
  row.header = await page.evaluate(headerProbe);
  await page.screenshot({ path: path.join(dir, `${tag}-00-top.png`) });
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  const overflow = new Set(), edge = new Set(), clipped = new Set();
  for (let y = 0; y < H; y += Math.round(h * 0.75)) {
    await page.evaluate((yy) => window.__ihMeasure.goto(yy), y);
    await sleep(200);
    const p = await page.evaluate(probe);
    if (p.sw > p.iw + 1 || p.bodySw > p.iw + 1) overflow.add(`y${y}: scrollWidth ${p.sw}/${p.bodySw} > ${p.iw}`);
    p.edge.forEach((e) => edge.add(e));
    p.clipped.forEach((e) => clipped.add(e));
  }
  row.pageHeight = H;
  row.overflow = [...overflow].slice(0, 6);
  row.overflowCount = overflow.size;
  row.edgeText = [...edge].slice(0, 10);
  row.edgeCount = edge.size;
  row.clipped = [...clipped].slice(0, 8);
  row.clippedCount = clipped.size;
  // section captures and text overlap
  row.overlaps = {};
  for (const id of ['capabilities', 'collections', 'how', 'customise', 'personalise', 'gifts', 'faq', 'celebrate', 'start', 'footer']) {
    const b = await page.evaluate((i) => { const e = i === 'footer' ? document.querySelector('.site-footer') : document.getElementById(i); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height }; }, id);
    if (!b) { row.overlaps[id] = 'missing'; continue; }
    const y = id === 'how' || id === 'celebrate' ? b.top + (b.h - h) * 0.6 : b.top + Math.max(0, (b.h - h) / 2);
    await page.evaluate((yy) => window.__ihMeasure.goto(yy), Math.round(Math.max(0, y)));
    await sleep(1400);
    const ov = await page.evaluate(textOverlap);
    if (ov.length) row.overlaps[id] = ov;
    await page.screenshot({ path: path.join(dir, `${tag}-${id}.png`) });
  }
  // menu open at this size
  const mb = await page.$('.menu-btn');
  if (mb) {
    await page.evaluate(() => window.__ihMeasure.goto(0));
    await sleep(600);
    await mb.click().catch(() => {});
    await sleep(1400);
    row.menu = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.menu-card')].map((c) => { const r = c.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) }; });
      return { cards, offscreen: cards.filter((c) => c.r > innerWidth + 1 || c.l < -1 || c.b > innerHeight + 1).length };
    });
    await page.screenshot({ path: path.join(dir, `${tag}-menu.png`) });
  }
  row.errors = errors.slice(0, 5);
  log(LOG, row);
  await context.close();
}
await browser.close();
