// LOVE-11 evidence capture — the detailed guide and the restored LOVE-style blocks (OD-36).
// Read-only against the preview build; no check, tolerance or measuring method is defined here.
// Usage: node scripts/love11-capture.mjs [url]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const base = (process.argv[2] || 'http://localhost:5331').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/love-11-evidence';
fs.mkdirSync(outDir, { recursive: true });
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const baseline = JSON.parse(fs.readFileSync('C:/Users/sagar/Downloads/ih-worktrees/love-10-evidence/baseline.json', 'utf8'));
const OLD = Object.keys(baseline.viewports['1440x900'].secs);
const NEW = ['#guide', '#capabilities', '#customise', '#personalise', '#gifts', '#gallery'];
const ALL = [...OLD, ...NEW];

const report = { base, when: new Date().toISOString(), checks: {}, console: [], shots: [], heights: {}, overflow: [], flows: {}, reduced: {} };
const failures = [];
const expect = (name, cond, detail) => {
  report.checks[name] = { pass: !!cond, detail };
  if (!cond) failures.push(`${name}: ${JSON.stringify(detail).slice(0, 900)}`);
};
const shot = async (page, name, opts = {}) => {
  const file = path.join(outDir, `love11-${name}.png`);
  await page.screenshot({ path: file, ...opts });
  report.shots.push(file);
  return file;
};
const elShot = async (page, selector, name) => {
  const el = await page.$(selector);
  if (!el) return null;
  await el.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const file = path.join(outDir, `love11-${name}.png`);
  await el.screenshot({ path: file });
  report.shots.push(file);
  return file;
};
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
const open = async (w, h, opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') report.console.push({ vp: `${w}x${h}`, type: m.type(), text: m.text().slice(0, 240) }); });
  page.on('pageerror', (e) => report.console.push({ vp: `${w}x${h}`, type: 'pageerror', text: String(e).slice(0, 240) }));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  return { ctx, page };
};
const measure = (page, sels) => page.evaluate((sels) => {
  const secs = {};
  for (const sel of sels) {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    secs[sel] = r ? { top: Math.round(r.top + window.scrollY), height: Math.round(r.height * 100) / 100 } : null;
  }
  return { secs, docHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth };
}, sels);
const overflowProbe = (page) => page.evaluate(() => {
  const de = document.documentElement;
  const wide = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) {
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') continue;
      let a = el.parentElement, clipped = false;
      while (a && a !== document.body) { const c2 = getComputedStyle(a); if (/(hidden|clip|auto|scroll)/.test(c2.overflowX)) { clipped = true; break; } a = a.parentElement; }
      if (!clipped) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}:${Math.round(r.left)}-${Math.round(r.right)}`);
    }
  }
  return { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, wide: wide.slice(0, 8) };
});

// ---------------------------------------------------------------- 1. English @1440: content, interactions, heights, captures
{
  const { ctx, page } = await open(1440, 900);
  const m = await measure(page, ALL);
  const oldDelta = {};
  let oldMax = 0;
  for (const s of OLD) {
    const a = baseline.viewports['1440x900'].secs[s].height;
    const b = m.secs[s]?.height ?? -1;
    const pct = a ? +(((b - a) / a) * 100).toFixed(2) : 0;
    oldDelta[s] = { baseline: a, now: b, pct };
    if (Math.abs(pct) > oldMax) oldMax = Math.abs(pct);
  }
  report.heights.en1440 = { doc: m.docHeight, baselineDoc: baseline.viewports['1440x900'].docHeight, old: oldDelta, oldMaxAbsPct: oldMax, added: Object.fromEntries(NEW.map((s) => [s, m.secs[s]])) };
  expect('existing 13 sections unchanged @1440 (every Δ0 vs LOVE-10 baseline, reference ±8 % intact)', oldMax === 0, oldDelta);
  expect('six new sections present with height @1440', NEW.every((s) => (m.secs[s]?.height ?? 0) > 200), NEW.map((s) => [s, m.secs[s]?.height]));

  const dom = await page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const text = (sel) => [...document.querySelectorAll(sel)].map((e) => norm(e.textContent));
    const guideCards = [...document.querySelectorAll('#guide .guide-card')].map((c) => ({
      n: norm(c.querySelector('.guide-n')?.textContent),
      title: norm(c.querySelector('h3')?.textContent),
      labels: [...c.querySelectorAll('.guide-row dt')].map((d) => norm(d.textContent)),
      values: [...c.querySelectorAll('.guide-row dd')].map((d) => norm(d.textContent)),
    }));
    const caps = [...document.querySelectorAll('#capabilities .caps-item')].map((c) => ({ t: norm(c.querySelector('h3')?.textContent), d: norm(c.querySelector('p')?.textContent) }));
    const ps = [...document.querySelectorAll('#personalise .ps-card')].map((c) => ({
      greet: norm(c.querySelector('.ps-greet')?.textContent),
      fns: [...c.querySelectorAll('.ps-fn-n')].map((e) => norm(e.textContent)),
      foot: norm(c.querySelector('.ps-foot')?.textContent),
    }));
    const psCaps = text('#personalise .ps-cap');
    const gifts = [...document.querySelectorAll('#gifts .gf-card')].map((c) => ({ t: norm(c.querySelector('blockquote p')?.textContent), by: norm(c.querySelector('figcaption')?.textContent) }));
    const shots = [...document.querySelectorAll('#gallery .gl-item')].map((it) => ({
      img: it.querySelector('img')?.getAttribute('src'),
      loaded: (it.querySelector('img')?.naturalWidth ?? 0) > 0,
      alt: it.querySelector('img')?.getAttribute('alt'),
      caption: norm(it.querySelector('.gl-cap span')?.textContent),
      wm: norm(it.querySelector('.gl-wm')?.textContent),
    }));
    const anchors = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href'));
    const badAnchors = anchors.filter((h) => h !== '#' && !document.getElementById(h.slice(1)));
    return {
      guideCards,
      caps,
      ps,
      psCaps,
      gifts,
      shots,
      protectedBadge: !!document.querySelector('#gallery .gl-badge'),
      galleryNote: norm(document.querySelector('#gallery .gl-note')?.textContent),
      customiseSwatches: document.querySelectorAll('#customise .cz-sw').length,
      customiseFields: document.querySelectorAll('#customise .cz-input').length,
      giftLink: document.querySelector('#gifts .gf-link')?.getAttribute('href'),
      guideNote: norm(document.querySelector('#guide .guide-note')?.textContent),
      anchors: anchors.length,
      badAnchors,
      body: document.body.innerText,
    };
  });
  report.flows.dom = { guideTitles: dom.guideCards.map((c) => c.title), capsTitles: dom.caps.map((c) => c.t), guestGreets: dom.ps.map((p) => p.greet), shots: dom.shots, anchors: dom.anchors, badAnchors: dom.badAnchors };

  const FIELDS = ['What it is', 'Where it comes from', 'How you get it', 'What you see', 'What it changes'];
  const TITLES = ['Choose a template', 'Customise', 'Personalise for each guest', 'RSVP and functions', 'Blessings and shagun', 'Photo gallery', 'Start from your card', 'Publish and share'];
  expect('guide: 8 step cards, in order, each with the 5 guide questions answered (non-empty)', dom.guideCards.length === 8 && dom.guideCards.every((c, i) => c.title === TITLES[i] && c.n === String(i + 1).padStart(2, '0') && c.labels.join('|') === FIELDS.join('|') && c.values.every((v) => v.length > 10)), dom.guideCards.map((c) => ({ title: c.title, labels: c.labels.length, minVal: Math.min(...c.values.map((v) => v.length)) })));
  const ocr = dom.guideCards[6]?.values.join(' ') ?? '';
  const pageText = dom.body;
  expect('guide step 07: honest AI-free OCR wording (local OCR engine, no AI call/API cost, 98 % gate) and no "AI reads your card" claim', /local OCR engine/i.test(ocr) && /no AI call, no API cost/i.test(ocr) && /98 %/.test(ocr) && /AI fallback may be used for the failing fields only/i.test(ocr) && !/AI reads your card|our AI provider|processed by our AI/i.test(pageText), { ocr, bad: /AI reads your card|our AI provider|processed by our AI/i.test(pageText) });
  expect('guide covers the 8 required steps (template → customise → personalise → RSVP → blessings/shagun → gallery → card import → publish/share)', TITLES.every((t) => dom.guideCards.some((c) => c.title === t)), dom.guideCards.map((c) => c.title));

  expect('capabilities: 6 items + greeting field + preview card', dom.caps.length === 6 && dom.customiseSwatches === 5 && dom.customiseFields === 3, { caps: dom.caps.length, swatches: dom.customiseSwatches, fields: dom.customiseFields });
  // interaction: type a name in capabilities
  await page.fill('#caps-name', 'Aarav');
  await page.waitForTimeout(120);
  const capsTyped = await page.evaluate(() => ({ dear: document.querySelector('#capabilities .caps-dear')?.textContent?.trim(), foot: document.querySelector('#capabilities .caps-foot')?.textContent?.trim() }));
  await page.fill('#caps-name', '');
  await page.waitForTimeout(120);
  const capsCleared = await page.evaluate(() => document.querySelector('#capabilities .caps-dear')?.textContent?.trim());
  report.flows.capsTyped = { typed: capsTyped, cleared: capsCleared };
  expect('capabilities greeting follows the typed name and falls back to the sample guest', capsTyped.dear === 'Dear Aarav,' && /for Aarav$/.test(capsTyped.foot || '') && capsCleared === 'Dear Riya,', { capsTyped, capsCleared });

  expect('personalise: 3 guest cards with their own functions (3 / 1 / 2 rows) and captions', dom.ps.length === 3 && dom.ps[0].greet === 'Dear Riya,' && dom.ps[1].greet === 'Dear Mr Mehta,' && dom.ps[2].greet === 'Dear Ananya,' && dom.ps[0].fns.length === 3 && dom.ps[1].fns.length === 1 && dom.ps[2].fns.length === 2 && dom.psCaps.length === 3, { ps: dom.ps, psCaps: dom.psCaps });
  expect('gifts: 6 sample wish cards + link to the shagun band', dom.gifts.length === 6 && dom.gifts.every((g) => g.t.length > 5 && g.by.length > 1) && dom.giftLink === '#shagun', { n: dom.gifts.length, link: dom.giftLink });
  expect('gallery: 6 sample tiles loaded, Preview watermark on each, protected-viewing badge + Sample images note', dom.shots.length === 6 && dom.shots.every((s) => s.loaded && s.wm === 'Preview' && s.alt && s.caption) && dom.protectedBadge && /Sample images/.test(dom.galleryNote), dom.shots);
  expect('anchors: every in-page link resolves (0 bad)', dom.badAnchors.length === 0, { anchors: dom.anchors, bad: dom.badAnchors });

  // interaction: customise editor updates the card
  const czBefore = await page.evaluate(() => ({ names: document.querySelector('#customise .cz-names')?.textContent?.trim(), bg: getComputedStyle(document.querySelector('#customise .cz-card')).backgroundColor }));
  await page.fill('#customise .cz-input >> nth=0', 'Kabir & Sara');
  await page.fill('#customise .cz-input >> nth=1', '12 December 2026');
  await page.fill('#customise .cz-input >> nth=2', 'The Garden Pavilion');
  await page.click('#customise .cz-sw >> nth=2');
  await page.waitForTimeout(350);
  const czAfter = await page.evaluate(() => ({ names: document.querySelector('#customise .cz-names')?.textContent?.trim(), date: document.querySelector('#customise .cz-date')?.textContent?.trim(), venue: document.querySelector('#customise .cz-venue')?.textContent?.trim(), bg: getComputedStyle(document.querySelector('#customise .cz-card')).backgroundColor, checked: document.querySelector('#customise .cz-sw input:checked')?.value }));
  report.flows.customise = { before: czBefore, after: czAfter };
  expect('customise preview follows the fields and the colour swatch', czAfter.names === 'Kabir & Sara' && czAfter.date === '12 December 2026' && czAfter.venue === 'The Garden Pavilion' && czAfter.bg !== czBefore.bg && czAfter.checked === '2', { before: czBefore, after: czAfter });
  // reset for the captures
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  // overflow at 1440
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'en', vp: '1440x900', ...ov });
  expect('overflow none at 1440', ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);

  // captures
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); });
  await page.waitForTimeout(200);
  await shot(page, '1440-en-full', { fullPage: true });
  for (const [sel, name] of [['#guide', 'guide'], ['#guide .guide-card >> nth=6', 'guide-step-07'], ['#capabilities', 'capabilities'], ['#customise', 'customise'], ['#personalise', 'personalise'], ['#gifts', 'gifts'], ['#gallery', 'gallery']]) {
    const el = await page.$(sel);
    if (el) {
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      const file = path.join(outDir, `love11-1440-en-${name}.png`);
      await el.screenshot({ path: file });
      report.shots.push(file);
    }
  }
  await ctx.close();
}

// ---------------------------------------------------------------- 2. Hindi @1440: translated guide renders, heights reported, capture
{
  const { ctx, page } = await open(1440, 900);
  await page.click('.lang-btn');
  await page.waitForSelector('.lang-pop');
  await page.click('.lang-option[data-code="hi"]');
  await page.waitForFunction(() => document.documentElement.lang === 'hi');
  await page.waitForTimeout(300);
  const hi = await page.evaluate(() => ({
    cards: document.querySelectorAll('#guide .guide-card').length,
    labels: [...document.querySelectorAll('#guide .guide-card:first-child .guide-row dt')].map((d) => d.textContent.trim()),
    title: document.querySelector('#guide h2')?.textContent?.trim(),
    ps: document.querySelectorAll('#personalise .ps-card').length,
    gl: document.querySelectorAll('#gallery .gl-item').length,
    gf: document.querySelectorAll('#gifts .gf-card').length,
  }));
  const mh = await measure(page, ALL);
  report.heights.hi1440 = { doc: mh.docHeight, added: Object.fromEntries(NEW.map((s) => [s, mh.secs[s]?.height])) };
  expect('hi @1440: guide renders 8 cards in Hindi with translated field labels', hi.cards === 8 && /[\u0900-\u097F]/.test(hi.labels[0] || '') && /[\u0900-\u097F]/.test(hi.title || '') && hi.ps === 3 && hi.gl === 6 && hi.gf === 6, hi);
  const ovh = await overflowProbe(page);
  report.overflow.push({ page: 'hi', vp: '1440x900', ...ovh });
  expect('overflow none at 1440 (hi)', ovh.scrollWidth <= 1440 && ovh.wide.length === 0, ovh);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); });
  await page.waitForTimeout(200);
  await shot(page, '1440-hi-full', { fullPage: true });
  const gEl = await page.$('#guide');
  if (gEl) { await gEl.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); const f = path.join(outDir, 'love11-1440-hi-guide.png'); await gEl.screenshot({ path: f }); report.shots.push(f); }
  await ctx.close();
}

// ---------------------------------------------------------------- 3. 390: overflow, captures
{
  const { ctx, page } = await open(390, 844);
  const m = await measure(page, ALL);
  report.heights.en390 = { doc: m.docHeight, added: Object.fromEntries(NEW.map((s) => [s, m.secs[s]?.height])) };
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'en', vp: '390x844', ...ov });
  expect('overflow none at 390', ov.scrollWidth <= 390 && ov.wide.length === 0, ov);
  expect('six new sections render at 390', NEW.every((s) => (m.secs[s]?.height ?? 0) > 200), NEW.map((s) => [s, m.secs[s]?.height]));
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); });
  await page.waitForTimeout(200);
  await shot(page, '390-en-full', { fullPage: true });
  for (const [sel, name] of [['#guide', 'guide'], ['#capabilities', 'capabilities'], ['#customise', 'customise'], ['#personalise', 'personalise'], ['#gifts', 'gifts'], ['#gallery', 'gallery']]) {
    const el = await page.$(sel);
    if (el) { await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(150); const f = path.join(outDir, `love11-390-en-${name}.png`); await el.screenshot({ path: f }); report.shots.push(f); }
  }
  await ctx.close();
}

// ---------------------------------------------------------------- 4. 1280 overflow + reduced motion
{
  const { ctx, page } = await open(1280, 800);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'en', vp: '1280x800', ...ov });
  expect('overflow none at 1280', ov.scrollWidth <= 1280 && ov.wide.length === 0, ov);
  await ctx.close();
}
{
  const { ctx, page } = await open(1440, 900, { reducedMotion: 'reduce' });
  const rm = await page.evaluate(() => ({ cards: document.querySelectorAll('#guide .guide-card').length, visible: (document.querySelector('#guide')?.getBoundingClientRect().height ?? 0) > 200, shotsVisible: [...document.querySelectorAll('#gallery .gl-item')].every((e) => e.getBoundingClientRect().height > 50) }));
  report.reduced = rm;
  expect('prefers-reduced-motion: guide and gallery still render fully', rm.cards === 8 && rm.visible && rm.shotsVisible, rm);
  await ctx.close();
}

expect('console: 0 errors / 0 warnings across every context', report.console.length === 0, report.console);
report.failures = failures;
await browser.close();
const file = path.join(outDir, 'love11-report.json');
fs.writeFileSync(file, JSON.stringify(report, null, 2));
const passed = Object.values(report.checks).filter((c) => c.pass).length;
const total = Object.values(report.checks).length;
console.log(`checks: ${passed}/${total} pass`);
console.log(`console entries: ${report.console.length}`);
console.log(`en 1440 doc ${report.heights.en1440.doc} (baseline ${report.heights.en1440.baselineDoc}); old sections max Δ ${report.heights.en1440.oldMaxAbsPct}%`);
console.log(`new @1440: ${NEW.map((s) => `${s} ${report.heights.en1440.added[s]?.height}`).join(', ')}`);
console.log(`hi 1440 doc ${report.heights.hi1440.doc}; en 390 doc ${report.heights.en390.doc}`);
console.log(`shots: ${report.shots.length}`);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log(' - ' + f); }
console.log('report: ' + file);
process.exit(failures.length ? 1 : 0);
