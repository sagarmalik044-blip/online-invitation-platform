// LOVE-10 evidence capture — sticky language switcher (OD-10 / OD-10a, owner instruction 2026-12-15 OD-36).
// Read-only against the running preview build; no check, tolerance or measuring method is defined here.
// Usage: node scripts/love10-capture.mjs [url]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const base = (process.argv[2] || 'http://localhost:5312').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/love-10-evidence';
fs.mkdirSync(outDir, { recursive: true });
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const baseline = JSON.parse(fs.readFileSync(path.join(outDir, 'baseline.json'), 'utf8'));
const SECS = Object.keys(baseline.viewports['1440x900'].secs);
const ENDONYMS = [
  ['en', 'English'],
  ['hi', 'हिन्दी'],
  ['mr', 'मराठी'],
  ['gu', 'ગુજરાતી'],
  ['bn', 'বাংলা'],
  ['ta', 'தமிழ்'],
  ['te', 'తెలుగు'],
];

const report = { base, when: new Date().toISOString(), checks: {}, console: [], shots: [], heights: {}, overflow: [], keyboard: {}, flows: {}, glow: {}, reduced: {} };
const failures = [];
const expect = (name, cond, detail) => {
  report.checks[name] = { pass: !!cond, detail };
  if (!cond) failures.push(`${name}: ${JSON.stringify(detail).slice(0, 800)}`);
};
const shot = async (page, name, opts = {}) => {
  const file = path.join(outDir, `love10-${name}.png`);
  await page.screenshot({ path: file, ...opts });
  report.shots.push(file);
  return file;
};
const elShot = async (page, selector, name) => {
  const el = await page.$(selector);
  if (!el) return null;
  const file = path.join(outDir, `love10-${name}.png`);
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
const measure = (page) => page.evaluate((sels) => {
  const secs = {};
  for (const sel of sels) {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    secs[sel] = r ? { top: Math.round(r.top + window.scrollY), height: Math.round(r.height * 100) / 100 } : null;
  }
  return { secs, docHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth };
}, SECS);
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
const sectionDelta = (secs, prev) => {
  const rows = {};
  let maxAbs = 0;
  for (const s of SECS) {
    const a = prev[s].height;
    const b = secs[s].height;
    const pct = +(((b - a) / a) * 100).toFixed(2);
    rows[s] = { baseline: a, now: b, pct };
    if (Math.abs(pct) > maxAbs) maxAbs = Math.abs(pct);
  }
  return { rows, maxAbs };
};

// ---------------------------------------------------------------- 1. English @1440: sticky, glow, popup, keyboard, heights, captures
{
  const { ctx, page } = await open(1440, 900);
  const init = await page.evaluate(() => {
    const b = document.querySelector('.lang-btn');
    const h = document.querySelector('.site-header');
    const cs = getComputedStyle(h);
    const r = b.getBoundingClientRect();
    return { lang: document.documentElement.lang, title: document.title, sticky: cs.position, top: cs.top, btnText: b.querySelector('.lang-btn-name')?.textContent?.trim(), label: b.getAttribute('aria-label'), target: { w: Math.round(r.width), h: Math.round(r.height) }, glow: b.classList.contains('is-glow'), anim: getComputedStyle(b).animationName };
  });
  report.flows.enInit = init;
  expect('en default: html lang=en, title English, button shows "English"', init.lang === 'en' && init.btnText === 'English' && /invitations that greet every guest by name/.test(init.title), init);
  expect('header is sticky (position sticky, top 0) and the switcher sits in it', init.sticky === 'sticky' && init.top === '0px', { sticky: init.sticky, top: init.top });
  expect('switcher touch target ≥ 44×44', init.target.h >= 44 && init.target.w >= 44, init.target);
  expect('glow class + lang-glow animation at start of a first visit', init.glow && init.anim === 'lang-glow', { glow: init.glow, anim: init.anim });
  await shot(page, '1440-en-glow', { clip: { x: 1100, y: 0, width: 340, height: 90 } });
  await page.waitForTimeout(2800);
  const afterGlow = await page.evaluate(() => ({ glow: document.querySelector('.lang-btn').classList.contains('is-glow') }));
  expect('glow ends after its 2.6 s animation', !afterGlow.glow, afterGlow);

  const mEn = await measure(page);
  const en1440 = sectionDelta(mEn.secs, baseline.viewports['1440x900'].secs);
  report.heights.en1440 = { doc: mEn.docHeight, baselineDoc: baseline.viewports['1440x900'].docHeight, ...en1440 };
  expect('en @1440 heights unchanged vs baseline (every section, doc 12,472)', mEn.docHeight === baseline.viewports['1440x900'].docHeight && en1440.maxAbs === 0, { doc: [baseline.viewports['1440x900'].docHeight, mEn.docHeight], maxAbs: en1440.maxAbs });
  const ovEn = await overflowProbe(page);
  report.overflow.push({ page: 'en', vp: '1440x900', ...ovEn });
  expect('overflow none at 1440 (en)', ovEn.scrollWidth <= 1440 && ovEn.wide.length === 0, ovEn);
  await shot(page, '1440-en-full', { fullPage: true });
  await elShot(page, '.site-header', '1440-en-header');

  // sticky while scrolled deep in the page
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 6000); });
  await page.waitForTimeout(250);
  const stickyMid = await page.evaluate(() => { const h = document.querySelector('.site-header').getBoundingClientRect(); const b = document.querySelector('.lang-btn').getBoundingClientRect(); return { scrollY: Math.round(window.scrollY), headerTop: Math.round(h.top), btnTop: Math.round(b.top), btnBottom: Math.round(b.bottom), visible: b.top >= 0 && b.bottom <= window.innerHeight }; });
  report.flows.stickyMidPage = stickyMid;
  expect('switcher stays visible after scrolling to y=6000 (sticky header top 0)', stickyMid.scrollY >= 5900 && stickyMid.headerTop === 0 && stickyMid.visible, stickyMid);
  await shot(page, '1440-en-scrolled-sticky', { clip: { x: 0, y: 0, width: 1440, height: 110 } });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);

  // open popup: dialog + listbox + 7 endonyms in their own script
  await page.click('.lang-btn');
  await page.waitForSelector('.lang-pop[role="dialog"]');
  await shot(page, '1440-en-popup', { clip: { x: 1000, y: 0, width: 440, height: 480 } });
  const pop = await page.evaluate(() => {
    const p = document.querySelector('.lang-pop');
    const opts = [...p.querySelectorAll('[role="option"]')];
    return {
      role: p.getAttribute('role'),
      labelled: p.getAttribute('aria-labelledby'),
      listbox: p.querySelectorAll('[role="listbox"]').length,
      options: opts.map((o) => { const r = o.getBoundingClientRect(); return { code: o.dataset.code, text: o.querySelector('.lang-option-endonym')?.textContent?.trim(), lang: o.getAttribute('lang'), selected: o.getAttribute('aria-selected'), h: Math.round(r.height), w: Math.round(r.width) }; }),
      focused: document.activeElement?.dataset?.code || null,
      expanded: document.querySelector('.lang-btn').getAttribute('aria-expanded'),
    };
  });
  report.flows.popup = pop;
  expect('popup is role=dialog with a role=listbox and 7 role=option rows', pop.role === 'dialog' && pop.listbox === 1 && pop.options.length === 7, { role: pop.role, listbox: pop.listbox, n: pop.options.length });
  expect('7 endonyms in their own script (lang attr = code, text exact)', ENDONYMS.every(([code, end], i) => pop.options[i]?.code === code && pop.options[i]?.text === end && pop.options[i]?.lang === code), pop.options);
  expect('options are ≥ 44 px tall', pop.options.every((o) => o.h >= 44), pop.options.map((o) => o.h));
  expect('focus moved into the list (current language) and aria-expanded=true', pop.focused === 'en' && pop.expanded === 'true', { focused: pop.focused, expanded: pop.expanded });

  // keyboard: arrows, Home/End, Tab trap, Esc returns focus
  const kb = {};
  await page.keyboard.press('ArrowDown'); kb.arrowDown = await page.evaluate(() => document.activeElement?.dataset?.code);
  await page.keyboard.press('ArrowUp'); kb.arrowUp = await page.evaluate(() => document.activeElement?.dataset?.code);
  await page.keyboard.press('End'); kb.end = await page.evaluate(() => document.activeElement?.dataset?.code);
  await page.keyboard.press('Home'); kb.home = await page.evaluate(() => document.activeElement?.dataset?.code);
  kb.tabStays = [];
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); kb.tabStays.push(await page.evaluate(() => ({ inside: !!document.activeElement?.closest('.lang-pop'), what: document.activeElement?.className || document.activeElement?.dataset?.code || '' }))); }
  kb.shiftTabStays = [];
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+Tab'); kb.shiftTabStays.push(await page.evaluate(() => ({ inside: !!document.activeElement?.closest('.lang-pop'), what: document.activeElement?.className || document.activeElement?.dataset?.code || '' }))); }
  await page.keyboard.press('Escape');
  kb.afterEsc = await page.evaluate(() => ({ pop: !!document.querySelector('.lang-pop'), focus: document.activeElement?.className || '', expanded: document.querySelector('.lang-btn').getAttribute('aria-expanded') }));
  report.keyboard = kb;
  expect('ArrowDown/Up and End/Home move through the options', kb.arrowDown === 'hi' && kb.arrowUp === 'en' && kb.end === 'te' && kb.home === 'en', kb);
  expect('Tab / Shift+Tab stay inside the dialog (focus trap)', kb.tabStays.every((x) => x.inside) && kb.shiftTabStays.every((x) => x.inside), { tab: kb.tabStays, shiftTab: kb.shiftTabStays });
  expect('Esc closes the popup, sets aria-expanded=false and returns focus to the button', !kb.afterEsc.pop && kb.afterEsc.expanded === 'false' && /lang-btn/.test(kb.afterEsc.focus), kb.afterEsc);
  await ctx.close();
}

// ---------------------------------------------------------------- 2. one-click switch en→hi, capture, heights, remember reload, mr capture
{
  const { ctx, page } = await open(1440, 900);
  await page.evaluate(() => { window.__stayMarker = 'same-document'; });
  await page.click('.lang-btn');
  await page.waitForSelector('.lang-pop');
  const t0 = Date.now();
  await page.click('.lang-option[data-code="hi"]');
  await page.waitForFunction(() => document.documentElement.lang === 'hi');
  const switchMs = Date.now() - t0;
  const hi = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    marker: window.__stayMarker,
    title: document.title,
    meta: document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
    h1: document.querySelector('.hero-title')?.innerText || '',
    heroSub: document.querySelector('.hero-sub')?.textContent || '',
    nav: [...document.querySelectorAll('.site-nav a')].map((a) => a.textContent.trim()),
    btn: document.querySelector('.lang-btn-name')?.textContent?.trim(),
    label: document.querySelector('.lang-btn')?.getAttribute('aria-label'),
    stored: localStorage.getItem('ih.lang'),
    popOpen: !!document.querySelector('.lang-pop'),
    focus: document.activeElement?.className || '',
    price: [...document.querySelectorAll('#plans .price-val')].map((e) => e.textContent.trim()),
    priceOff: [...document.querySelectorAll('#plans .price-off')].map((e) => e.textContent.trim()),
    faqCost: [...document.querySelectorAll('.faq-a')].pop()?.textContent?.trim() || '',
    rows7: [...document.querySelectorAll('#inside .inside-list li')].length,
  }));
  report.flows.hi = { switchMs, ...hi };
  expect('one click on हिन्दी switches with no reload (window marker kept)', hi.marker === 'same-document' && hi.popOpen === false, { marker: hi.marker, popOpen: hi.popOpen, switchMs });
  expect('documentElement.lang=hi, title/meta/hero/nav/button in Hindi', hi.lang === 'hi' && /[\u0900-\u097F]/.test(hi.h1) && /[\u0900-\u097F]/.test(hi.title) && /[\u0900-\u097F]/.test(hi.meta) && hi.nav[0] === 'होम' && hi.btn === 'हिन्दी', { lang: hi.lang, btn: hi.btn, nav: hi.nav });
  expect('choice remembered (localStorage ih.lang=hi) and focus returns to the button', hi.stored === 'hi' && /lang-btn/.test(hi.focus), { stored: hi.stored, focus: hi.focus });
  expect('OD-31 price + 23% off render in Hindi, 7 inside rows kept', hi.price.every((v) => v === '1,300') && hi.priceOff.every((v) => /23/.test(v)) && hi.rows7 === 7, { price: hi.price, off: hi.priceOff, rows7: hi.rows7 });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); });
  await page.waitForTimeout(250);
  await shot(page, '1440-hi-full', { fullPage: true });
  await elShot(page, '.site-header', '1440-hi-header');
  await elShot(page, '#plans', '1440-hi-plans');
  await elShot(page, '#faq', '1440-hi-faq');
  const mHi = await measure(page);
  const hi1440 = sectionDelta(mHi.secs, baseline.viewports['1440x900'].secs);
  report.heights.hi1440 = { doc: mHi.docHeight, ...hi1440 };
  expect('hi @1440: every section within ±8 % of the English baseline, doc within ±8 %', hi1440.maxAbs <= 8 && Math.abs((mHi.docHeight - 12472) / 12472) * 100 <= 8, { maxAbs: hi1440.maxAbs, doc: mHi.docHeight });
  const ovHi = await overflowProbe(page);
  report.overflow.push({ page: 'hi', vp: '1440x900', ...ovHi });
  expect('overflow none at 1440 (hi)', ovHi.scrollWidth <= 1440 && ovHi.wide.length === 0, ovHi);

  // reload keeps Hindi before first render
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.lang === 'hi');
  await page.evaluate(() => document.fonts.ready);
  const remembered = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector('.hero-title')?.innerText || '', btn: document.querySelector('.lang-btn-name')?.textContent?.trim(), stored: localStorage.getItem('ih.lang') }));
  report.flows.rememberedHi = remembered;
  expect('reload remembers Hindi (html lang, dictionary, button)', remembered.lang === 'hi' && /[\u0900-\u097F]/.test(remembered.h1) && remembered.btn === 'हिन्दी' && remembered.stored === 'hi', remembered);

  // one click to Marathi, capture + heights
  await page.click('.lang-btn');
  await page.waitForSelector('.lang-pop');
  await page.click('.lang-option[data-code="mr"]');
  await page.waitForFunction(() => document.documentElement.lang === 'mr');
  await page.waitForTimeout(250);
  const mr = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector('.hero-title')?.innerText || '', btn: document.querySelector('.lang-btn-name')?.textContent?.trim(), stored: localStorage.getItem('ih.lang') }));
  report.flows.mr = mr;
  expect('one click switches to मराठी (html lang=mr, button मराठी, stored)', mr.lang === 'mr' && mr.btn === 'मराठी' && mr.stored === 'mr' && /[\u0900-\u097F]/.test(mr.h1), mr);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); });
  await page.waitForTimeout(200);
  await shot(page, '1440-mr-full', { fullPage: true });
  await elShot(page, '.site-header', '1440-mr-header');
  const mMr = await measure(page);
  const mr1440 = sectionDelta(mMr.secs, baseline.viewports['1440x900'].secs);
  report.heights.mr1440 = { doc: mMr.docHeight, ...mr1440 };
  expect('mr @1440: every section within ±8 % of the English baseline, doc within ±8 %', mr1440.maxAbs <= 8 && Math.abs((mMr.docHeight - 12472) / 12472) * 100 <= 8, { maxAbs: mr1440.maxAbs, doc: mMr.docHeight });

  // back to English in one click
  await page.click('.lang-btn');
  await page.waitForSelector('.lang-pop');
  await page.click('.lang-option[data-code="en"]');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  const back = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector('.hero-title')?.innerText || '', stored: localStorage.getItem('ih.lang'), title: document.title }));
  report.flows.backEn = back;
  expect('one click back to English restores copy, title and storage', back.lang === 'en' && /ONE BEAUTIFUL LINK/i.test(back.h1) && back.stored === 'en' && /invitations that greet/.test(back.title), back);
  await ctx.close();
}

// ---------------------------------------------------------------- 3. all seven languages: switch + heights @1440 + overflow, reduced motion, 390
{
  const { ctx, page } = await open(1440, 900);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  report.heights.all1440 = {};
  for (const code of ['hi', 'mr', 'gu', 'bn', 'ta', 'te']) {
    await page.click('.lang-btn');
    await page.waitForSelector('.lang-pop');
    await page.click(`.lang-option[data-code="${code}"]`);
    await page.waitForFunction((c) => document.documentElement.lang === c, code);
    await page.waitForTimeout(200);
    const m = await measure(page);
    const d = sectionDelta(m.secs, baseline.viewports['1440x900'].secs);
    const over = Object.entries(d.rows).filter(([, r]) => Math.abs(r.pct) > 8).map(([k, r]) => `${k} ${r.pct > 0 ? '+' : ''}${r.pct}%`);
    report.heights.all1440[code] = { doc: m.docHeight, docPct: +(((m.docHeight - 12472) / 12472) * 100).toFixed(2), maxAbs: d.maxAbs, over8: over };
    const ov = await overflowProbe(page);
    report.overflow.push({ page: code, vp: '1440x900', ...ov });
    expect(`${code} @1440: overflow none`, ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);
  }
  await ctx.close();
}
{
  // 390 captures: en header + hi popup + hi full
  const { ctx, page } = await open(390, 844);
  await shot(page, '390-en-header', { clip: { x: 0, y: 0, width: 390, height: 110 } });
  const mEn390 = await measure(page);
  const en390 = sectionDelta(mEn390.secs, baseline.viewports['390x844'].secs);
  report.heights.en390 = { doc: mEn390.docHeight, baselineDoc: baseline.viewports['390x844'].docHeight, maxAbs: en390.maxAbs };
  expect('en @390 heights unchanged vs baseline (doc 14,695)', mEn390.docHeight === baseline.viewports['390x844'].docHeight && en390.maxAbs === 0, { doc: [baseline.viewports['390x844'].docHeight, mEn390.docHeight], maxAbs: en390.maxAbs });
  const ovEn390 = await overflowProbe(page);
  report.overflow.push({ page: 'en', vp: '390x844', ...ovEn390 });
  expect('overflow none at 390 (en)', ovEn390.scrollWidth <= 390 && ovEn390.wide.length === 0, ovEn390);
  await page.click('.lang-btn');
  await page.waitForSelector('.lang-pop');
  await shot(page, '390-en-popup', { clip: { x: 0, y: 0, width: 390, height: 480 } });
  await page.click('.lang-option[data-code="hi"]');
  await page.waitForFunction(() => document.documentElement.lang === 'hi');
  await page.waitForTimeout(250);
  await shot(page, '390-hi-header', { clip: { x: 0, y: 0, width: 390, height: 110 } });
  await shot(page, '390-hi-full', { fullPage: true });
  await page.click('.lang-btn');
  await page.waitForSelector('.lang-pop');
  await shot(page, '390-hi-popup', { clip: { x: 0, y: 0, width: 390, height: 480 } });
  await page.keyboard.press('Escape');
  const ovHi390 = await overflowProbe(page);
  report.overflow.push({ page: 'hi', vp: '390x844', ...ovHi390 });
  expect('overflow none at 390 (hi)', ovHi390.scrollWidth <= 390 && ovHi390.wide.length === 0, ovHi390);
  await ctx.close();
}
{
  // reduced motion
  const { ctx, page } = await open(1440, 900, { reducedMotion: 'reduce' });
  const rm = await page.evaluate(() => { const b = document.querySelector('.lang-btn'); return { glow: b.classList.contains('is-glow'), anim: getComputedStyle(b).animationName, text: b.querySelector('.lang-btn-name')?.textContent?.trim() }; });
  await page.click('.lang-btn');
  await page.waitForSelector('.lang-pop');
  await page.click('.lang-option[data-code="hi"]');
  await page.waitForFunction(() => document.documentElement.lang === 'hi');
  const rmSwitch = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector('.hero-title')?.innerText || '' }));
  report.reduced = { rm, rmSwitch };
  expect('prefers-reduced-motion: no glow class, animation none, switcher still works', !rm.glow && rm.anim === 'none' && rm.text === 'English' && rmSwitch.lang === 'hi' && /[\u0900-\u097F]/.test(rmSwitch.h1), report.reduced);
  await ctx.close();
}

expect('console: 0 errors / 0 warnings across every context', report.console.length === 0, report.console);
report.failures = failures;
await browser.close();
const file = path.join(outDir, 'love10-report.json');
fs.writeFileSync(file, JSON.stringify(report, null, 2));
const passed = Object.values(report.checks).filter((c) => c.pass).length;
const total = Object.values(report.checks).length;
console.log(`checks: ${passed}/${total} pass`);
console.log(`console entries: ${report.console.length}`);
console.log(`en 1440 doc ${report.heights.en1440.doc} (baseline ${report.heights.en1440.baselineDoc}) max Δ ${report.heights.en1440.maxAbs}%`);
console.log(`en 390 doc ${report.heights.en390.doc} (baseline ${report.heights.en390.baselineDoc}) max Δ ${report.heights.en390.maxAbs}%`);
console.log(`hi 1440 doc ${report.heights.hi1440.doc} max Δ ${report.heights.hi1440.maxAbs}%`);
console.log(`mr 1440 doc ${report.heights.mr1440.doc} max Δ ${report.heights.mr1440.maxAbs}%`);
for (const [k, v] of Object.entries(report.heights.all1440)) console.log(`  ${k} 1440 doc ${v.doc} (${v.docPct >= 0 ? '+' : ''}${v.docPct}%) max Δ ${v.maxAbs}% over8: ${v.over8.length ? v.over8.join('; ') : 'none'}`);
console.log(`shots: ${report.shots.length}`);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log(' - ' + f); }
console.log('report: ' + file);
process.exit(failures.length ? 1 : 0);
