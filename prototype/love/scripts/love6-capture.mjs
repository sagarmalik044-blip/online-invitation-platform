// LOVE-6 evidence — AUDIT-2 fixes LAUD-01…08 on prototype/love.
// Read-only against the running preview server; no check, tolerance or measuring method is defined here.
// Usage: node scripts/love6-capture.mjs [tag] [url]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright-core';

const tag = process.argv[2] || 'love6';
const base = (process.argv[3] || 'http://localhost:5300').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/love-6-evidence';
fs.mkdirSync(outDir, { recursive: true });
const APP = 'C:/Users/sagar/Downloads/ih-worktrees/love-proto/prototype/love';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });

const report = { base, tag, when: new Date().toISOString(), checks: {}, console: [], overflow: [], heights: {}, laud: {}, shots: [] };
const failures = [];
const expect = (name, cond, detail) => {
  report.checks[name] = { pass: !!cond, detail };
  if (!cond) failures.push(`${name}: ${JSON.stringify(detail).slice(0, 500)}`);
};
const shot = async (page, name, opts = {}) => {
  const file = path.join(outDir, `${tag}-${name}.png`);
  await page.screenshot({ path: file, ...opts });
  report.shots.push(file);
  return file;
};
const elShot = async (page, selector, name) => {
  const el = await page.$(selector);
  if (!el) return null;
  const file = path.join(outDir, `${tag}-${name}.png`);
  await el.screenshot({ path: file });
  report.shots.push(file);
  return file;
};

const open = async (w, h, reduced = 'no-preference') => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: reduced });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') report.console.push({ vp: `${w}x${h}`, type: m.type(), text: m.text().slice(0, 300) }); });
  page.on('pageerror', (e) => report.console.push({ vp: `${w}x${h}`, type: 'pageerror', text: String(e).slice(0, 300) }));
  const goto = async (p) => {
    await page.goto(base + p, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
  };
  return { ctx, page, goto };
};

const SECS = ['header.site-header', '#hero', '#templates', '#inside', '#languages', '#shagun', '#how-it-works', '#plans', '#atelier', '#reviews', '#comparison', '#faq', 'footer.site-footer'];
const measureSections = (page) => page.evaluate((sels) => {
  const out = {};
  for (const sel of sels) {
    const el = document.querySelector(sel);
    if (!el) { out[sel] = null; continue; }
    const r = el.getBoundingClientRect();
    out[sel] = { top: Math.round(r.top + window.scrollY), height: Math.round(r.height) };
  }
  return { secs: out, docHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, innerWidth: window.innerWidth };
}, SECS);

const overflowProbe = (page) => page.evaluate(() => {
  const de = document.documentElement;
  const clipped = (el) => {
    let a = el.parentElement;
    while (a && a !== document.body) {
      const cs = getComputedStyle(a);
      if (/(hidden|clip|auto|scroll)/.test(cs.overflowX)) return true;
      a = a.parentElement;
    }
    return false;
  };
  const wide = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) {
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') continue;
      if (clipped(el)) continue;
      wide.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), left: Math.round(r.left), right: Math.round(r.right) });
    }
  }
  return { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, innerWidth: window.innerWidth, wide: wide.slice(0, 8) };
});

// ---------------------------------------------------------------- 1. home @1440 — LAUD-04, 07, 08, 01, heights
{
  const { ctx, page, goto } = await open(1440, 900);
  await goto('/');
  report.sections1440 = await measureSections(page);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1440x900', ...ov });
  expect('overflow: home none at 1440', ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);

  // LAUD-04 — h1 computed type (and the other sampled roles unchanged)
  const type = await page.evaluate(() => {
    const cs = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const c = getComputedStyle(el);
      return { family: c.fontFamily, weight: c.fontWeight, style: c.fontStyle, size: c.fontSize, lh: c.lineHeight, ls: c.letterSpacing, transform: c.textTransform };
    };
    return {
      heroLine: cs('#hero-title .hero-line'),
      heroTitle: cs('#hero-title'),
      templatesH2: cs('#templates-title'),
      plansH3: cs('#plans-title'),
      planName: cs('.plan-name'),
      storyH3: cs('.story-step h3'),
    };
  });
  report.laud.type = type;
  expect('LAUD-04 h1 line-height is 60px at 1440 (was 61.2)',
    type.heroLine?.size === '60px' && type.heroLine?.lh === '60px' && type.heroLine?.ls === '-1.5px' && type.heroLine?.weight === '900',
    type.heroLine);
  expect('type: other sampled roles unchanged (h2 60/60, plans h3 48/48, plan name 30/36, story 46/50.6)',
    type.templatesH2?.size === '60px' && type.templatesH2?.lh === '60px' &&
    type.plansH3?.size === '48px' && type.plansH3?.lh === '48px' &&
    type.planName?.size === '30px' && type.planName?.lh === '36px' &&
    type.storyH3?.size === '46px' && type.storyH3?.lh === '50.6px',
    { h2: type.templatesH2, plansH3: type.plansH3, planName: type.planName, story: type.storyH3 });

  // LAUD-07 — inside row 06 wording
  const inside06 = await page.evaluate(() => {
    const li = document.querySelectorAll('.inside-list li')[5];
    return { n: li?.querySelector('.inside-n')?.textContent, title: li?.querySelector('h3')?.textContent, body: li?.querySelector('p')?.textContent, whole: document.body.innerText.includes('sees them the moment they arrive') };
  });
  report.laud.inside06 = inside06;
  expect('LAUD-07 inside row 06 says notified + unlocks when they choose (old "sees them the moment" gone)',
    inside06.body === 'Guests upload as they happen; the host is notified the moment they arrive and unlocks the set when they choose.' && inside06.whole === false,
    inside06);

  // LAUD-08 — Signature flag
  const flags = await page.evaluate(() => ({
    flags: [...document.querySelectorAll('#plans .plan-flag')].map((e) => e.textContent.trim()),
    signature: document.querySelector('.plan-signature .plan-flag')?.textContent?.trim(),
    hasMostChosen: document.body.innerText.includes('Most chosen'),
  }));
  report.laud.flags = flags;
  expect('LAUD-08 Signature badge reads "Recommended"; "Most chosen" absent', flags.signature === 'Recommended' && flags.hasMostChosen === false && flags.flags.join('|') === 'Classic|Recommended|By consultation', flags);

  // price still OD-31 (regression)
  const price = await page.evaluate(() => ({
    finals: [...document.querySelectorAll('#plans .price-val')].map((e) => e.textContent.trim()),
    was: [...document.querySelectorAll('#plans .price-was')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    off: [...document.querySelectorAll('#plans .price-off')].map((e) => e.textContent.trim()),
    note: document.querySelector('#plans .plans-note')?.textContent?.trim(),
  }));
  report.price = price;
  expect('price (OD-31) still ₹1,300 / list ₹1,688 / 23% off on all three cards + note',
    price.finals.length === 3 && price.finals.every((v) => v === '1,300') && price.was.every((v) => v.includes('1,688')) && price.off.every((v) => v === '23% off') && price.note.includes('₹1,300') && price.note.includes('23%'),
    price);

  // LAUD-01 — clean art rendered + no brand-bearing art referenced
  const art = await page.evaluate(async () => {
    const info = (img) => img ? { src: img.getAttribute('src'), currentSrc: img.currentSrc, nw: img.naturalWidth, nh: img.naturalHeight, complete: img.complete, ok: img.naturalWidth > 0 } : null;
    const waitImg = (img) => img && !img.complete ? new Promise((res) => { img.addEventListener('load', res, { once: true }); img.addEventListener('error', res, { once: true }); setTimeout(res, 4000); }) : Promise.resolve();
    const chat = document.querySelector('.sv-link-card img');
    const strip = document.querySelector('.demo-strip-img');
    await Promise.all([waitImg(chat), waitImg(strip)]);
    const all = [...document.querySelectorAll('img')].map((i) => i.getAttribute('src') || '');
    const bgs = [...document.querySelectorAll('*')].map((e) => getComputedStyle(e).backgroundImage).filter((b) => b && b !== 'none');
    const bad = [...all, ...bgs].filter((s) => /beatriz|stainedglass-strip-780w|stainedglass-strip-390w|loveinvite-stainedglass/i.test(s));
    return { chat: info(chat), strip: info(strip), allCount: all.length, bad, outsideRules: [] };
  });
  report.laud.art = art;
  expect('LAUD-01 story chat uses tdy-wa-link-clean.webp (loaded 1024x848)',
    art.chat?.src === '/art/tdy-wa-link-clean.webp' && art.chat?.ok && art.chat?.nw === 1024 && art.chat?.nh === 848, art.chat);
  expect('LAUD-01 inside phone uses stainedglass-strip-clean.jpg (loaded 780x12900)',
    art.strip?.src === '/art/stainedglass-strip-clean.jpg' && art.strip?.ok && art.strip?.nw === 780 && art.strip?.nh === 12900, art.strip);
  expect('LAUD-01 no img/background references the brand-bearing originals', art.bad.length === 0, art.bad);

  // source-level check: no component/css references the originals
  const srcFiles = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(tsx|ts|css)$/.test(e.name)) srcFiles.push(f); } };
  walk(path.join(APP, 'src'));
  const refs = srcFiles.filter((f) => /tdy-wa-link-beatriz|stainedglass-strip-780w|stainedglass-strip-390w|loveinvite-stainedglass-strip/.test(fs.readFileSync(f, 'utf8')));
  report.laud.artSourceRefs = refs.map((f) => path.relative(APP, f).replace(/\\/g, '/'));
  expect('LAUD-01 no src component/stylesheet names a brand-bearing original', refs.length === 0, report.laud.artSourceRefs);

  await shot(page, '1440-home-full', { fullPage: true });
  await elShot(page, '#hero', '1440-hero');
  await elShot(page, '#inside', '1440-inside');
  await elShot(page, '#plans', '1440-plans');
  await elShot(page, '#inside .inside-phone', '1440-inside-phone');

  // story chat visual (layer 3 visible around section top + 1400)
  const storyTop = await page.evaluate(() => document.querySelector('#how-it-works').getBoundingClientRect().top + window.scrollY);
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), storyTop + 1500);
  await page.waitForTimeout(500);
  const layer3 = await page.evaluate(() => {
    const l = document.querySelector('.story-layer.layer-3');
    return { opacity: l ? getComputedStyle(l).opacity : null, chatImg: document.querySelector('.sv-chat .sv-link-card img')?.currentSrc, visualTop: Math.round(document.querySelector('.story-vis').getBoundingClientRect().top) };
  });
  report.laud.storyLayer3 = layer3;
  expect('LAUD-01 story layer 3 visible for the capture at scroll +1500', layer3.opacity && parseFloat(layer3.opacity) > 0.5, layer3);
  await elShot(page, '.story-vis', '1440-story-visual-chat');

  // ------------------------------------------------------------ 2. coverflow behaviour @1440 (LAUD-03)
  await page.evaluate(() => document.querySelector('#templates').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.__ev = [];
    for (const t of ['pointerdown', 'pointerup', 'click']) {
      document.addEventListener(t, (e) => {
        const card = e.target.closest?.('.cover-card');
        const all = [...document.querySelectorAll('.cover-card')];
        window.__ev.push({ t, target: `${e.target.tagName}.${String(e.target.className || '').split(' ')[0]}`, closestCard: card ? all.indexOf(card) : -1 });
      }, true);
    }
  });
  const centered = () => page.evaluate(() => {
    const cards = [...document.querySelectorAll('.cover-card')];
    let best = { i: -1, x: 1e9 };
    cards.forEach((el, i) => {
      const m = /translate3d\((-?[\d.]+)px/.exec(el.style.transform || '');
      const x = m ? parseFloat(m[1]) : 1e9;
      if (Math.abs(x) < Math.abs(best.x)) best = { i, x };
    });
    return best.i;
  });
  const c0 = await centered();
  const target = (c0 + 1) % 17;
  await page.evaluate(() => { window.__ev = []; });
  const hit = await page.evaluate((i) => {
    const el = document.querySelectorAll('.cover-card')[i];
    const r = el.getBoundingClientRect();
    const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height * 0.35);
    const top = document.elementFromPoint(x, y);
    return { x, y, hitTag: top?.tagName, hitClosest: top?.closest?.('.cover-card') ? [...document.querySelectorAll('.cover-card')].indexOf(top.closest('.cover-card')) : -1, scrollY: Math.round(window.scrollY), rect: { left: Math.round(r.left), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } };
  }, target);
  report.laud.clickHit = hit;
  await page.mouse.click(hit.x, hit.y);
  let dialogOpened = true;
  try { await page.waitForSelector('.pv-dialog', { timeout: 2000 }); } catch { dialogOpened = false; }
  const clickRes = await page.evaluate(() => ({
    events: window.__ev,
    dialog: !!document.querySelector('.pv-dialog'),
    name: document.querySelector('.pv-name')?.textContent,
    count: document.querySelector('.pv-count')?.textContent,
  }));
  const expectName = await page.evaluate((i) => document.querySelectorAll('.cover-card')[i]?.getAttribute('aria-label'), target);
  report.laud.click = { c0, target, dialogOpened, ...clickRes, expectLabel: expectName };
  expect('LAUD-03 real mouse click on a side card reaches that card (pointerdown + click on the card, dialog open)',
    hit.hitClosest === target && clickRes.dialog && clickRes.events.some((e) => e.t === 'pointerdown' && e.closestCard === target) && clickRes.events.some((e) => e.t === 'click' && e.closestCard === target) && !clickRes.events.some((e) => e.t === 'click' && e.closestCard === -1) && clickRes.count === `${target + 1} / 17`,
    { hit, clickRes });
  await shot(page, '1440-preview-from-side-card');
  if (clickRes.dialog) await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  const afterClose = { centered: await centered(), dialog: await page.$('.pv-dialog') !== null };
  report.laud.click.afterClose = afterClose;
  expect('LAUD-03 after closing, that card is the centred card', !afterClose.dialog && afterClose.centered === target, { target, afterClose });

  // drag still works (300 px left)
  await page.evaluate(() => document.querySelector('#templates').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(250);
  const dragFrom = await centered();
  const cfBox = await page.locator('.coverflow').boundingBox();
  const cx = cfBox.x + cfBox.width / 2, cy = cfBox.y + cfBox.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let s = 1; s <= 12; s++) await page.mouse.move(cx - (300 * s) / 12, cy, { steps: 1 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  const dragTo = await centered();
  report.laud.drag = { from: dragFrom, to: dragTo };
  expect('LAUD-03 drag still works: 300 px left drag advances the centre by one card', dragTo === (dragFrom + 1) % 17, report.laud.drag);

  // horizontal wheel works, page not scrolled
  await page.mouse.move(cx, cy);
  const yBefore = await page.evaluate(() => Math.round(window.scrollY));
  const wheelFrom = await centered();
  await page.mouse.wheel(120, 0);
  await page.waitForTimeout(350);
  const wheelTo = await centered();
  const yAfter = await page.evaluate(() => Math.round(window.scrollY));
  report.laud.wheelH = { from: wheelFrom, to: wheelTo, yBefore, yAfter };
  expect('LAUD-03 horizontal wheel still advances one card and does not scroll the page', wheelTo === (wheelFrom + 1) % 17 && yBefore === yAfter, report.laud.wheelH);
  // vertical wheel scrolls the page and keeps the card
  await page.mouse.wheel(0, 140);
  await page.waitForTimeout(350);
  const yAfterV = await page.evaluate(() => Math.round(window.scrollY));
  const wheelV = await centered();
  report.laud.wheelV = { yAfterV, wheelV, unchanged: wheelV === wheelTo };
  expect('LAUD-03 vertical wheel scrolls the page and keeps the centre card', yAfterV !== yAfter && wheelV === wheelTo, report.laud.wheelV);

  // keyboard works
  await page.evaluate(() => document.querySelector('#templates').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.locator('.coverflow').focus();
  await page.keyboard.press('End');
  await page.waitForTimeout(300);
  const kEnd = await centered();
  await page.keyboard.press('Home');
  await page.waitForTimeout(300);
  const kHome = await centered();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  const kRight = await centered();
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(300);
  const kLeft = await centered();
  report.laud.keyboard = { end: kEnd, home: kHome, right: kRight, left: kLeft };
  expect('LAUD-03 keyboard still works: End 16, Home 0, ArrowRight 1, ArrowLeft 0', kEnd === 16 && kHome === 0 && kRight === 1 && kLeft === 0, report.laud.keyboard);

  await ctx.close();
}

// ---------------------------------------------------------------- 3. home @390 — LAUD-02 stickers + overflow
{
  const { ctx, page, goto } = await open(390, 844);
  await goto('/');
  report.sections390 = await measureSections(page);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '390x844', ...ov });
  expect('overflow: home none at 390', ov.scrollWidth <= 390 && ov.wide.length === 0, ov);

  const stickers = await page.evaluate(() => {
    const hero = document.querySelector('#hero').getBoundingClientRect();
    const phone = document.querySelector('.hero-phone').getBoundingClientRect();
    const out = {};
    for (const el of document.querySelectorAll('#hero .sticker')) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const id = [...el.classList].find((c) => c.startsWith('sticker-') && c !== 'sticker-')?.slice(8);
      out[id] = {
        cls: el.className, src: el.getAttribute('src'),
        left: Math.round(r.left * 10) / 10, top: Math.round((r.top + window.scrollY) * 10) / 10,
        w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10,
        relTop: Math.round((r.top - hero.top) * 10) / 10,
        cssLeft: parseFloat(cs.left), cssTop: parseFloat(cs.top), cssW: parseFloat(cs.width),
        right: Math.round(r.right * 10) / 10, bottom: Math.round(r.bottom * 10) / 10,
        opacity: cs.opacity, display: cs.display,
        overlapPhone: Math.max(0, Math.round(Math.max(0, Math.min(r.right, phone.right) - Math.max(r.left, phone.left)) * Math.max(0, Math.min(r.bottom, phone.bottom) - Math.max(r.top, phone.top)))),
      };
    }
    const hcs = getComputedStyle(document.querySelector('#hero'));
    return { stickers: out, hero: { top: Math.round(hero.top + window.scrollY), h: Math.round(hero.height), w: Math.round(hero.width) }, phone: { left: Math.round(phone.left), right: Math.round(phone.right), top: Math.round(phone.top + window.scrollY), bottom: Math.round(phone.bottom + window.scrollY) }, dead: { arch: document.querySelectorAll('.sticker-arch').length, palace: document.querySelectorAll('.sticker-palace').length }, heroOverflow: hcs.overflow };
  });
  report.laud.stickers390 = stickers;

  const REF390 = {
    swans: { x: 1, y: 518, w: 77 }, locket: { x: 326, y: 534, w: 61 }, envelope: { x: -3, y: 750, w: 76 },
    rings: { x: 310, y: 749, w: 79 }, bouquet: { x: 0, y: 941, w: 76 }, villa: { x: 292, y: 994, w: 96 },
  };
  const refHeroH = 1060;
  const stickersOk = Object.entries(REF390).every(([id, ref]) => {
    const s = stickers.stickers[id];
    if (!s) return false;
    return Math.abs(s.left - ref.x) <= 2 && Math.abs(s.w - ref.w) <= 1 && s.opacity === '1' && s.display !== 'none';
  });
  expect('LAUD-02 all six stickers at 390 match the reference 390 x + width (swans 1/77, locket 326/61, envelope -3/76, rings 310/79, bouquet 0/76, villa 292/96)',
    stickersOk && Object.keys(stickers.stickers).length === 6, stickers.stickers);
  const yScaleOk = Object.entries(REF390).every(([id, ref]) => {
    const s = stickers.stickers[id];
    if (!s) return false;
    // untransformed CSS top (the float animations move the rendered rect by up to ±14 px)
    const predictedCssTop = ((ref.y - 65) / refHeroH) * stickers.hero.h;
    return Math.abs(s.cssTop - predictedCssTop) <= 2 && Math.abs(s.cssLeft - (ref.x / 390) * 390) <= 1.5 && Math.abs(s.cssW - ref.w) <= 1;
  });
  expect('LAUD-02 sticker CSS placement matches the reference 390 proportions: left = ref x/390, top = ref offset/1060 of the 1105 px hero, width = ref width',
    yScaleOk,
    Object.fromEntries(Object.entries(REF390).map(([id, ref]) => [id, { cssLeft: stickers.stickers[id]?.cssLeft, cssTop: stickers.stickers[id]?.cssTop, predictedTop: Math.round((((ref.y - 65) / refHeroH) * stickers.hero.h) * 10) / 10, cssW: stickers.stickers[id]?.cssW }])));
  expect('LAUD-02 no sticker area is hidden behind the phone (intersection area 0 px² for all six; ref x=292 keeps the villa clear of the 212 px phone at 89..301)',
    Object.values(stickers.stickers).every((s) => s.overlapPhone === 0),
    { phone: stickers.phone, overlapAreaPx2: Object.fromEntries(Object.entries(stickers.stickers).map(([k, v]) => [k, v.overlapPhone])) });
  expect('LAUD-02 dead selectors .sticker-arch / .sticker-palace are gone (ids are swans/villa)', stickers.dead.arch === 0 && stickers.dead.palace === 0 && stickers.stickers.swans?.cls.includes('sticker-swans') && stickers.stickers.villa?.cls.includes('sticker-villa'), stickers.dead);

  await elShot(page, '#hero', '390-hero');
  await shot(page, '390-home-full', { fullPage: true });
  await shot(page, '390-hero-viewport');
  await ctx.close();
}

// ---------------------------------------------------------------- 4b. demo smoke @1440 (regression)
{
  const { ctx, page, goto } = await open(1440, 900);
  await goto('/demo/invite');
  const demo = await page.evaluate(() => ({
    path: location.pathname,
    names: document.querySelector('.demo-names')?.textContent,
    countNums: [...document.querySelectorAll('.demo-count-num')].map((e) => e.textContent),
    stripCount: document.querySelectorAll('.demo-strip-item img').length,
  }));
  await page.evaluate(() => document.querySelector('.demo-strip').scrollIntoView({ behavior: 'instant', block: 'center' }));
  await page.waitForTimeout(900);
  demo.stripLoaded = await page.evaluate(() => [...document.querySelectorAll('.demo-strip-item img')].filter((i) => i.naturalWidth > 0).length);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'demo', vp: '1440x900', ...ov });
  report.demoSmoke = demo;
  expect('demo smoke: /demo/invite renders (names, 4 countdown cells, 17-cover strip loads) and no overflow at 1440',
    demo.path === '/demo/invite' && demo.names === 'Aarav & Meera' && demo.countNums.length === 4 && demo.countNums.every((v) => /^\d\d$/.test(v)) && demo.stripCount === 17 && demo.stripLoaded >= 4 && ov.scrollWidth <= 1440 && ov.wide.length === 0,
    { demo, ov });
  await ctx.close();
}

// ---------------------------------------------------------------- 4. 1280 overflow + reduced motion + demo smoke
{
  const { ctx, page, goto } = await open(1280, 900);
  await goto('/');
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1280x900', ...ov });
  expect('overflow: home none at 1280', ov.scrollWidth <= 1280 && ov.wide.length === 0, ov);
  await ctx.close();
}
{
  const { ctx, page, goto } = await open(1440, 900, 'reduce');
  await goto('/');
  const rm = await page.evaluate(() => ({
    stickerAnim: getComputedStyle(document.querySelector('.sticker')).animationName,
    stripAnim: getComputedStyle(document.querySelector('.demo-strip-img')).animationName,
    storyVis: getComputedStyle(document.querySelector('.story-vis')).display,
    stepsOpen: [...document.querySelectorAll('.story-step')].map((d) => d.open),
  }));
  report.reduced = rm;
  expect('reduced motion: stickers + strip static, story-vis hidden, 3 steps open', rm.stickerAnim === 'none' && rm.stripAnim === 'none' && rm.storyVis === 'none' && rm.stepsOpen.every(Boolean), rm);
  await ctx.close();
}

// ---------------------------------------------------------------- 5. heights vs AUDIT-2 baseline and reference @1440
{
  const auditOurs = { 'header.site-header': 81, '#hero': 1277, '#templates': 1254, '#inside': 1308, '#languages': 454, '#shagun': 547, '#how-it-works': 2278, '#plans': 1075, '#atelier': 715, '#reviews': 639, '#comparison': 1261, '#faq': 1073, 'footer.site-footer': 483 };
  const ref = { 'header.site-header': 81, '#hero': 1244, '#templates': 1254, '#inside': 1240, '#how-it-works': 2234, '#plans': 1097, '#atelier': 723, '#reviews': 644, '#comparison': 1244, '#faq': 1103, 'footer.site-footer': 561 };
  const now = report.sections1440.secs;
  const table = {};
  let within = true;
  for (const sel of Object.keys(auditOurs)) {
    const cur = now[sel]?.height ?? null;
    const base = auditOurs[sel];
    const r = ref[sel];
    const row = { audit: base, now: cur, deltaAuditPct: cur == null ? null : +(((cur - base) / base) * 100).toFixed(1) };
    if (r != null) {
      row.ref = r;
      row.vsRefPct = cur == null ? null : +(((cur - r) / r) * 100).toFixed(1);
      if (sel !== 'footer.site-footer') {
        row.inside8 = Math.abs((cur - r) / r) <= 0.08;
        if (!row.inside8) within = false;
      } else {
        row.inside8 = 'accepted content-driven';
      }
    }
    table[sel] = row;
  }
  report.heights = { table, doc1440: report.sections1440.docHeight, within8: within };
  expect('heights @1440: every section with a reference value is inside ±8 % (footer content-driven, accepted)', within, table);
  expect('heights @1440: no section drifted more than 3 % from the AUDIT-2 baseline', Object.values(table).every((r) => Math.abs(r.deltaAuditPct) <= 3), Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v.deltaAuditPct])));
}

// ---------------------------------------------------------------- 6. LAUD-05 MANIFEST vs disk + LAUD-06 docs
{
  const ART = path.join(APP, 'public', 'art');
  const manifest = fs.readFileSync(path.join(ART, 'MANIFEST.md'), 'utf8');
  const listed = [];
  for (const line of manifest.split('\n')) {
    const m = /^\|\s*(\d+)\s*\|\s*`([^`]+)`/.exec(line);
    if (!m) continue;
    const m2 = /\|\s*([\d,]+)\s*\|\s*[^|]+\|\s*[A-Z]+\s*\|\s*`([0-9a-f]{64})`/.exec(line);
    listed.push({ n: +m[1], p: m[2], line, bytes: m2 ? +m2[1].replace(/,/g, '') : null, sha: m2 ? m2[2] : null });
  }
  const actual = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else {
        const rel = path.relative(ART, full).replace(/\\/g, '/');
        if (rel !== 'MANIFEST.md') actual.push(rel);
      }
    }
  })(ART);
  const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  const listedSet = new Set(listed.map((x) => x.p));
  const actualSet = new Set(actual);
  const unlisted = actual.filter((a) => !listedSet.has(a)).sort();
  const missing = listed.map((x) => x.p).filter((p) => !actualSet.has(p)).sort();
  const bad = [];
  for (const row of listed) {
    const fp = path.join(ART, row.p);
    if (!fs.existsSync(fp) || !row.sha) { bad.push({ p: row.p, why: 'unparsed or missing' }); continue; }
    const data = fs.readFileSync(fp);
    if (data.length !== row.bytes) bad.push({ p: row.p, why: 'bytes', disk: data.length, manifest: row.bytes });
    if (sha(fp) !== row.sha) bad.push({ p: row.p, why: 'sha256' });
  }
  const bytesTotal = actual.reduce((s, a) => s + fs.statSync(path.join(ART, a)).size, 0);
  const summaryOk = manifest.includes(`| **present under \`public/art/\` (all 52 files, excluding \`MANIFEST.md\`)** | **52** | **${bytesTotal.toLocaleString('en-US')}** |`);
  const originals = ['tdy-wa-link-beatriz.webp', 'stainedglass-strip-780w.jpg', 'stainedglass-strip-390w.jpg', 'loveinvite-stainedglass-strip-2k-v3.jpg'].map((p) => {
    const row = listed.find((r) => r.p === p);
    return { p, sha: sha(path.join(ART, p)), matchesRow: !!row && row.sha === sha(path.join(ART, p)) };
  });
  report.laud.manifest = { rows: listed.length, files: actual.length, unlisted, missing, bad, bytesTotal, summaryOk, originals, clean: ['tdy-wa-link-clean.webp', 'stainedglass-strip-clean.jpg'].map((p) => { const fp = path.join(ART, p); return { p, bytes: fs.statSync(fp).size, sha: sha(fp), listed: listedSet.has(p) }; }) };
  expect('LAUD-05 MANIFEST rows == files on disk (52 = 52); 0 unlisted, 0 missing, 0 hash/size mismatches', listed.length === 52 && actual.length === 52 && unlisted.length === 0 && missing.length === 0 && bad.length === 0, report.laud.manifest);
  expect('LAUD-05 MANIFEST summary count + bytes match the disk and the original brand-bearing files are untouched',
    summaryOk && originals.every((o) => o.matchesRow) && report.laud.manifest.clean.every((c) => c.listed), { summaryOk, originals, clean: report.laud.manifest.clean });

  // LAUD-06 docs
  const readme = fs.readFileSync(path.join(APP, 'README.md'), 'utf8');
  const assets = fs.readFileSync(path.join(APP, 'ASSETS.md'), 'utf8');
  const stale = ['Rail.tsx', 'Compare.tsx', 'Bricolage', 'Instrument Serif', 'no image files are shipped', 'No image files are shipped', 'Nothing from loveinvite.in is used', 'nothing from loveinvite.in is used', '10/10 PASS', '0.98 / 0.99 / 0.99'];
  const readmeHits = stale.filter((s) => readme.includes(s));
  const assetsHits = stale.filter((s) => assets.includes(s));
  const must = { readme: ['checks.mjs', 'public/art', 'OD-29', '@fontsource', 'OFL-1.1', 'stainedglass-strip-clean', 'tdy-wa-link-clean', 'InviteDemo', 'Recommended'], assets: ['@fontsource', 'OFL-1.1', 'public/art/MANIFEST.md', '52 files', 'LAUD-01', 'OD-31'] };
  const readmeMissing = must.readme.filter((s) => !readme.includes(s));
  const assetsMissing = must.assets.filter((s) => !assets.includes(s));
  report.laud.docs = { readmeLen: readme.length, assetsLen: assets.length, readmeHits, assetsHits, readmeMissing, assetsMissing };
  expect('LAUD-06 README.md + ASSETS.md rewritten: no LOVE-2 stale strings (Rail.tsx/Bricolage/no image files/10 of 10) and current facts present',
    readmeHits.length === 0 && assetsHits.length === 0 && readmeMissing.length === 0 && assetsMissing.length === 0, report.laud.docs);
}

expect('console: 0 errors / 0 warnings across every page and viewport', report.console.length === 0, report.console);
expect('overflow: no page overflow at any measured viewport', report.overflow.every((o) => o.scrollWidth <= o.innerWidth && o.wide.length === 0), report.overflow);

report.failures = failures;
await browser.close();
const file = path.join(outDir, `${tag}-report.json`);
fs.writeFileSync(file, JSON.stringify(report, null, 2));
console.log(`\nchecks: ${Object.values(report.checks).filter((c) => c.pass).length}/${Object.values(report.checks).length} pass`);
console.log(`console entries: ${report.console.length}`);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log(' - ' + f); }
console.log('report: ' + file);
process.exit(failures.length ? 1 : 0);
