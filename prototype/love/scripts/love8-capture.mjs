// LOVE-8 evidence — the invitation page is gone (OD-32): one marketing page, real CTA targets.
// Read-only against the running preview server; no check, tolerance or measuring method is defined here.
// Usage: node scripts/love8-capture.mjs [tag] [url]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright-core';

const tag = process.argv[2] || 'love8';
const base = (process.argv[3] || 'http://localhost:5300').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/love-8-evidence';
fs.mkdirSync(outDir, { recursive: true });
const APP = 'C:/Users/sagar/Downloads/ih-worktrees/love-proto/prototype/love';
const DIST = path.join(APP, 'dist');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });

const report = { base, tag, when: new Date().toISOString(), checks: {}, console: [], overflow: [], heights: {}, clicks: [], paths: {}, shots: [], src: {}, dist: {} };
const failures = [];
const expect = (name, cond, detail) => {
  report.checks[name] = { pass: !!cond, detail };
  if (!cond) failures.push(`${name}: ${JSON.stringify(detail).slice(0, 700)}`);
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
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: 1,
    reducedMotion: reduced,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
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

const bannedText = (page) => page.evaluate(() => {
  const text = document.body.innerText;
  const html = document.documentElement.outerHTML;
  const re = /\bdemo\b/i;
  const re2 = /demo-/i;
  const reProto = /prototype/i;
  const rePlace = /placeholder|coming soon/i;
  const find = (s, r) => { const m = r.exec(s); return m ? s.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ') : null; };
  return {
    textDemo: find(text, re), textDemoClass: find(text, re2), textProto: find(text, reProto), textPlace: find(text, rePlace),
    htmlDemo: find(html, re), htmlDemoClass: find(html, re2), htmlProto: find(html, reProto),
  };
});

const anchorsProbe = (page) => page.evaluate(() => {
  const out = [];
  for (const a of document.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href');
    let exists = null;
    if (href && href.startsWith('#') && href.length > 1) exists = !!document.getElementById(decodeURIComponent(href.slice(1)));
    out.push({ text: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50), href, exists, visible: a.offsetParent !== null, cls: String(a.className).slice(0, 40) });
  }
  const bad = out.filter((a) => !(a.href && a.href.startsWith('#') && a.href.length > 1 && a.exists === true));
  return { count: out.length, bad, hashOnly: bad.length === 0, hashEmpty: out.filter((a) => a.href === '#').length, hrefs: out };
});

const settle = async (page, maxMs = 4500) => {
  const t0 = Date.now();
  let last = null, stable = 0;
  while (Date.now() - t0 < maxMs) {
    await page.waitForTimeout(120);
    const y = await page.evaluate(() => Math.round(window.scrollY));
    if (y === last) { stable++; if (stable >= 2) break; } else { stable = 0; last = y; }
  }
  return page.evaluate(() => Math.round(window.scrollY));
};

const resetToTop = async (page) => {
  await page.evaluate(() => { history.replaceState(null, '', location.pathname + location.search); window.scrollTo({ top: 0, behavior: 'instant' }); });
  await page.waitForTimeout(120);
};

const landInfo = (page, id) => page.evaluate((id) => {
  const el = document.getElementById(id);
  const r = el ? el.getBoundingClientRect() : null;
  const de = document.documentElement;
  return {
    hash: location.hash, path: location.pathname,
    scrollY: Math.round(window.scrollY), maxScroll: Math.round(de.scrollHeight - window.innerHeight),
    top: r ? Math.round(r.top) : null, bottom: r ? Math.round(r.bottom) : null,
    inView: r ? r.top < window.innerHeight && r.bottom > 0 : false,
  };
}, id);

const landingOk = (info, id) => {
  if (info.hash !== '#' + id) return false;
  if (!info.inView) return false;
  if (id === 'footer') return Math.abs(info.scrollY - info.maxScroll) <= 2;
  if (id === 'top') return info.scrollY <= 1;
  return info.top !== null && Math.abs(info.top - 88) <= 3;
};

const clickAndVerify = async (page, selector, expectId, name, opts = {}) => {
  await resetToTop(page);
  const loc = page.locator(selector).first();
  if (!(await loc.count())) { report.clicks.push({ name, selector, error: 'not found' }); return null; }
  const label = ((await loc.textContent()) || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const href = await loc.getAttribute('href');
  await loc.click();
  const t0 = Date.now();
  let info = null;
  while (Date.now() - t0 < 3000) {
    info = await page.evaluate(() => ({ hash: location.hash }));
    if (info.hash === '#' + expectId) break;
    await page.waitForTimeout(80);
  }
  await settle(page);
  info = await landInfo(page, expectId);
  const ok = landingOk(info, expectId);
  const row = { name, selector, label, href, expect: '#' + expectId, ...info, ok };
  report.clicks.push(row);
  if (opts.capture) await shot(page, opts.capture);
  return row;
};

// ---------------------------------------------------------------- 1. home @1440 — heights, copy, anchors, CTAs
{
  const { ctx, page, goto } = await open(1440, 900);
  await goto('/');
  report.home = {
    path: await page.evaluate(() => location.pathname),
    title: await page.evaluate(() => document.title),
    h1: await page.evaluate(() => document.querySelector('h1')?.innerText.replace(/\s+/g, ' ').trim()),
  };
  report.sections1440 = await measureSections(page);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1440x900', ...ov });
  expect('overflow: home none at 1440', ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);

  const sweep = await bannedText(page);
  report.homeSweep = sweep;
  expect('home: no "demo", "demo-", "prototype", "placeholder" or "coming soon" anywhere in the DOM text or markup',
    Object.values(sweep).every((v) => v === null), sweep);

  // old invitation page gone: no element carries an `invite` class or id; its copy is absent
  const gone = await page.evaluate(() => {
    const text = document.body.innerText;
    const nodes = [...document.querySelectorAll('[class*="invite"], [id*="invite"]')].map((e) => (e.className || e.id).toString().slice(0, 50));
    const strings = ['Aarav weds Meera', 'Together with their families', 'Four days, four ceremonies', 'Report this invitation', 'Copy UPI ID', 'aarav.meera@okaxis', 'Send RSVP', 'Edit my RSVP'];
    return { nodes, present: strings.filter((s) => text.includes(s)) };
  });
  report.inviteGone = gone;
  expect('invitation page gone: 0 DOM elements with invite* class/id; none of its copy on the home page', gone.nodes.length === 0 && gone.present.length === 0, gone);

  const anch = await anchorsProbe(page);
  report.anchors1440 = anch;
  expect('anchors @1440: every a[href] is #id and every target exists (0 bad), 0 href="#"', anch.count > 0 && anch.bad.length === 0 && anch.hashEmpty === 0, { count: anch.count, bad: anch.bad, hashEmpty: anch.hashEmpty });

  // CTA href snapshot (static, before clicking)
  const copy = await page.evaluate(() => {
    const a = (sel) => document.querySelector(sel)?.getAttribute('href') ?? null;
    const q = (sel) => document.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    return {
      hero: a('#hero .cta-pill'),
      heroLabel: q('#hero .cta-pill'),
      templatesFoot: a('#templates .templates-foot .cta-pill'),
      templatesFootLabel: q('#templates .templates-foot .cta-pill'),
      insidePill: a('#inside .inside-pill'),
      insidePillLabel: q('#inside .inside-pill'),
      insideCoCta: a('#inside .inside-co-cta'),
      insideCta: a('#inside .inside-cta .cta-pill'),
      insideCtaLabel: q('#inside .inside-cta .cta-pill'),
      atelier: a('#atelier .atelier-cta'),
      atelierLabel: q('#atelier .atelier-cta'),
      planClassic: a('.plan-classic .plan-cta'),
      planClassicLabel: q('.plan-classic .plan-cta'),
      planSignature: a('.plan-signature .plan-cta'),
      planSignatureLabel: q('.plan-signature .plan-cta'),
      planAtelier: a('.plan-atelier .plan-cta'),
      planAtelierLabel: q('.plan-atelier .plan-cta'),
      planAtelier2: a('.plan-atelier .plan-cta2'),
      planAtelier2Label: q('.plan-atelier .plan-cta2'),
      footerGuest: [...document.querySelectorAll('footer.site-footer a')].find((x) => x.textContent.trim() === 'Guest invitation')?.getAttribute('href') ?? null,
      footerGuestLabel: [...document.querySelectorAll('footer.site-footer a')].find((x) => x.textContent.trim() === 'Guest invitation')?.textContent?.trim() ?? null,
      allHrefs: [...document.querySelectorAll('a[href]')].map((x) => x.getAttribute('href')),
      footerText: document.querySelector('footer.site-footer')?.innerText,
      ratingNote: document.querySelector('#templates .rating-note')?.textContent,
    };
  });
  report.homeLinks = copy;
  expect('CTA hrefs retargeted: hero / templates / inside CTA / atelier -> #plans; inside pill -> #inside; plan CTAs -> #footer; footer "Guest invitation" -> #inside',
    copy.hero === '#plans' && copy.templatesFoot === '#plans' && copy.insidePill === '#inside' && copy.insideCta === '#plans' &&
    copy.insideCoCta === '#plans' && copy.atelier === '#plans' && copy.planClassic === '#footer' && copy.planSignature === '#footer' &&
    copy.planAtelier === '#footer' && copy.planAtelier2 === '#footer' && copy.footerGuest === '#inside', copy);
  expect('no link on the page points at /invite or /demo/invite (or any non-hash path)',
    copy.allHrefs.every((h) => h && h.startsWith('#') && h.length > 1), copy.allHrefs.filter((h) => !h || !h.startsWith('#') || h.length < 2));
  expect('labels kept: "Create my Invitation" (hero/templates/inside/atelier), "Live preview" pill, "Use this design", "Guest invitation"',
    copy.heroLabel === 'Create my Invitation' && copy.templatesFootLabel === 'Create my Invitation' && copy.insidePillLabel === 'Live preview' &&
    copy.insideCtaLabel === 'Create my Invitation' && copy.atelierLabel === 'Create my Invitation' && copy.footerGuestLabel === 'Guest invitation', copy);

  // prices OD-31 unchanged
  const price = await page.evaluate(() => ({
    finals: [...document.querySelectorAll('#plans .price-val')].map((e) => e.textContent.trim()),
    was: [...document.querySelectorAll('#plans .price-was')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    off: [...document.querySelectorAll('#plans .price-off')].map((e) => e.textContent.trim()),
    note: document.querySelector('#plans .plans-note')?.textContent?.trim(),
  }));
  report.price = price;
  expect('price (OD-31) unchanged: ₹1,300 / list ₹1,688 / 23% off on all three cards + note',
    price.finals.length === 3 && price.finals.every((v) => v === '1,300') && price.was.every((v) => v.includes('1,688')) &&
    price.off.every((v) => v === '23% off') && price.note.includes('₹1,300') && price.note.includes('23%'), price);

  // content blocks kept
  const content = await page.evaluate(() => ({
    insideRows: [...document.querySelectorAll('#inside .inside-list li')].map((li) => li.querySelector('h3')?.textContent),
    insideCoRows: document.querySelectorAll('#inside .inside-co li').length,
    languageChips: [...document.querySelectorAll('#languages .lang-chip')].map((e) => e.textContent),
    shagunCards: [...document.querySelectorAll('#shagun .band-card')].length,
    comparisonRows: document.querySelectorAll('#comparison .compare-row').length - 1,
    occasionCards: document.querySelectorAll('#comparison .occasion-card').length,
    faqItems: document.querySelectorAll('#faq .faq-item').length,
    plans: document.querySelectorAll('#plans .plan').length,
    templateCards: document.querySelectorAll('#templates .cover-card').length,
    storySteps: document.querySelectorAll('#how-it-works .story-step').length,
  }));
  report.content = content;
  expect('kept: 7 inside rows, 7 language chips, 3 shagun cards, 7 comparison rows + 4 occasions, 8 FAQ, 3 plans, 17 template cards, 3 story steps',
    content.insideRows.length === 7 && content.insideCoRows === 7 && content.languageChips.length === 7 && content.shagunCards === 3 &&
    content.comparisonRows === 7 && content.occasionCards === 4 && content.faqItems === 8 && content.plans === 3 && content.templateCards === 17 && content.storySteps === 3, content);

  // type table unchanged
  const type = await page.evaluate(() => {
    const cs = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const c = getComputedStyle(el);
      return { size: c.fontSize, lh: c.lineHeight, ls: c.letterSpacing, weight: c.fontWeight };
    };
    return { heroLine: cs('#hero-title .hero-line'), templatesH2: cs('#templates-title'), plansH3: cs('#plans-title'), planName: cs('.plan-name'), storyH3: cs('.story-step h3') };
  });
  report.type = type;
  expect('type table unchanged (h1 60/60, h2 60/60, plans h3 48/48, plan name 30/36, story 46/50.6)',
    type.heroLine?.size === '60px' && type.heroLine?.lh === '60px' && type.heroLine?.weight === '900' &&
    type.templatesH2?.size === '60px' && type.templatesH2?.lh === '60px' &&
    type.plansH3?.size === '48px' && type.plansH3?.lh === '48px' &&
    type.planName?.size === '30px' && type.planName?.lh === '36px' &&
    type.storyH3?.size === '46px' && type.storyH3?.lh === '50.6px', type);

  await shot(page, '1440-home-full', { fullPage: true });
  await elShot(page, '#hero', '1440-home-hero');

  // ---- real clicks: header, hero, in-page CTAs, footer ----
  await resetToTop(page);
  const brand = await clickAndVerify(page, 'header.site-header .brand', 'top', 'header brand');
  expect('real click: header brand -> #top', !!brand && brand.ok, brand);

  const navCount = await page.locator('.site-nav a').count();
  for (let i = 0; i < navCount; i++) {
    await resetToTop(page);
    const link = page.locator('.site-nav a').nth(i);
    const label = (await link.textContent()).trim();
    const href = await link.getAttribute('href');
    await resetToTop(page);
    await link.click();
    const t0 = Date.now();
    while (Date.now() - t0 < 3000) { if ((await page.evaluate(() => location.hash)) === href) break; await page.waitForTimeout(80); }
    await settle(page);
    const info = await landInfo(page, href.slice(1));
    const row = { name: `header nav: ${label}`, label, href, expect: href, ...info, ok: landingOk(info, href.slice(1)) };
    report.clicks.push(row);
    expect(`real click: header nav "${label}" (${href}) lands on its section`, row.ok, row);
  }

  const heroClick = await clickAndVerify(page, '#hero .cta-pill', 'plans', 'hero CTA "Create my Invitation"', { capture: '1440-hero-cta-landed-plans' });
  expect('real click: hero CTA "Create my Invitation" -> #plans (section at the top of the viewport)', !!heroClick && heroClick.ok, heroClick);

  const tplClick = await clickAndVerify(page, '#templates .templates-foot .cta-pill', 'plans', 'templates foot CTA "Create my Invitation"');
  expect('real click: templates foot CTA "Create my Invitation" -> #plans', !!tplClick && tplClick.ok, tplClick);

  const pillClick = await clickAndVerify(page, '#inside .inside-pill', 'inside', '"Live preview" pill -> #inside', { capture: '1440-inside-pill-landed-inside' });
  expect('real click: "Live preview" pill (live-invitation style link) -> #inside', !!pillClick && pillClick.ok, pillClick);

  const insideCta = await clickAndVerify(page, '#inside .inside-cta .cta-pill', 'plans', 'inside CTA "Create my Invitation"');
  expect('real click: inside CTA "Create my Invitation" -> #plans', !!insideCta && insideCta.ok, insideCta);

  const atelierClick = await clickAndVerify(page, '#atelier .atelier-cta', 'plans', 'atelier CTA "Create my Invitation"');
  expect('real click: atelier CTA "Create my Invitation" -> #plans', !!atelierClick && atelierClick.ok, atelierClick);

  const planClicks = [];
  for (const [sel, name] of [
    ['.plan-classic .plan-cta', 'plan Classic CTA "Choose Classic"'],
    ['.plan-signature .plan-cta', 'plan Signature CTA "Choose Signature"'],
    ['.plan-atelier .plan-cta', 'plan Atelier CTA "Start bespoke"'],
    ['.plan-atelier .plan-cta2', 'plan Atelier CTA 2 "Talk to us first"'],
  ]) {
    const r = await clickAndVerify(page, sel, 'footer', name, name.startsWith('plan Classic') ? { capture: '1440-footer-after-plan-cta' } : {});
    planClicks.push(r);
  }
  expect('real clicks: all 4 plan CTAs -> #footer (contact block in view at the bottom)', planClicks.every((r) => r && r.ok), planClicks);

  const storyClicks = [];
  for (const [sel, id, name] of [
    ['.step-1 .step-link', 'plans', 'story step 1 "Compare plans"'],
    ['.step-2 .step-link', 'inside', 'story step 2 "See what\'s inside"'],
    ['.step-3 .step-link', 'faq', 'story step 3 "Read the FAQ"'],
  ]) storyClicks.push(await clickAndVerify(page, sel, id, name, sel === '.step-2 .step-link' ? { capture: '1440-story-see-whats-inside-landed-inside' } : {}));
  expect('real clicks: story step links -> #plans / #inside / #faq', storyClicks.every((r) => r && r.ok), storyClicks);

  const occClick = await clickAndVerify(page, '.occasion-card .occasion-link', 'plans', 'comparison occasion link "See the plans"');
  expect('real click: comparison occasion link -> #plans', !!occClick && occClick.ok, occClick);

  const guestClick = await clickAndVerify(page, 'footer.site-footer a[href="#inside"]', 'inside', 'footer "Guest invitation"');
  expect('real click: footer "Guest invitation" -> #inside', !!guestClick && guestClick.ok, guestClick);

  // every footer link
  const footerCount = await page.locator('footer.site-footer a').count();
  const footerRows = [];
  for (let i = 0; i < footerCount; i++) {
    const a = page.locator('footer.site-footer a').nth(i);
    const label = (await a.textContent()).trim();
    const href = await a.getAttribute('href');
    await resetToTop(page);
    await page.locator('footer.site-footer a').nth(i).click();
    const t0 = Date.now();
    while (Date.now() - t0 < 3000) { if ((await page.evaluate(() => location.hash)) === href) break; await page.waitForTimeout(80); }
    await settle(page);
    const info = await landInfo(page, href.slice(1));
    const row = { name: `footer: ${label}`, label, href, expect: href, ...info, ok: landingOk(info, href.slice(1)) };
    footerRows.push(row);
    if (label !== 'Guest invitation') report.clicks.push(row);
  }
  report.footerClicks = footerRows;
  expect('real clicks: every footer link lands on its section', footerRows.every((r) => r.ok), footerRows.filter((r) => !r.ok));

  // ---- template preview: open by a real click on the centre card, "Use this design" -> #plans ----
  await resetToTop(page);
  await page.evaluate(() => document.querySelector('#templates').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(500);
  const centerIdx = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.cover-card')];
    let best = { i: -1, x: 1e9 };
    cards.forEach((el, i) => {
      const m = /translate3d\((-?[\d.]+)px/.exec(el.style.transform || '');
      const x = m ? parseFloat(m[1]) : 1e9;
      if (Math.abs(x) < Math.abs(best.x)) best = { i, x };
    });
    return best.i;
  });
  const hit = await page.evaluate((i) => {
    const el = document.querySelectorAll('.cover-card')[i];
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height * 0.35) };
  }, centerIdx);
  await page.mouse.click(hit.x, hit.y);
  await page.waitForSelector('.pv-dialog', { timeout: 3000 });
  await page.waitForTimeout(250);
  const pvOpen = await page.evaluate(() => ({
    dialog: !!document.querySelector('.pv-dialog'),
    useHref: document.querySelector('.pv-use')?.getAttribute('href'),
    useText: document.querySelector('.pv-use')?.textContent?.replace(/\s+/g, ' ').trim(),
    name: document.querySelector('.pv-name')?.textContent,
    count: document.querySelector('.pv-count')?.textContent?.trim(),
    coverVisible: (() => { const r = document.querySelector('.pv-cover')?.getBoundingClientRect(); return r ? r.width > 100 && r.height > 200 : false; })(),
    rootInert: document.getElementById('root')?.hasAttribute('inert'),
  }));
  report.previewDialog = pvOpen;
  expect('preview dialog opens on a real card click: cover rendered, name/counter, "Use this design" href="#plans"',
    pvOpen.dialog && pvOpen.useHref === '#plans' && pvOpen.useText === 'Use this design' && pvOpen.coverVisible && pvOpen.rootInert, pvOpen);
  await shot(page, '1440-preview-open');

  await page.locator('.pv-use').click();
  await page.waitForSelector('.pv-dialog', { state: 'detached', timeout: 3000 });
  const t0 = Date.now();
  while (Date.now() - t0 < 3000) { if ((await page.evaluate(() => location.hash)) === '#plans') break; await page.waitForTimeout(80); }
  await settle(page);
  const useLand = await page.evaluate(() => ({
    dialog: !!document.querySelector('.pv-dialog'),
    hash: location.hash,
    bodyOverflow: document.body.style.overflow,
    rootInert: document.getElementById('root')?.hasAttribute('inert'),
    plans: (() => { const r = document.getElementById('plans').getBoundingClientRect(); return { top: Math.round(r.top), inView: r.top < window.innerHeight && r.bottom > 0 }; })(),
    scrollY: Math.round(window.scrollY),
  }));
  report.useDesign = useLand;
  expect('real click: "Use this design" closes the preview (inert/overflow restored) and lands on #plans',
    !useLand.dialog && useLand.hash === '#plans' && useLand.bodyOverflow !== 'hidden' && !useLand.rootInert && useLand.plans.inView && Math.abs(useLand.plans.top - 88) <= 3, useLand);
  await shot(page, '1440-use-design-landed-plans');

  await ctx.close();
}

// ---------------------------------------------------------------- 2. /invite, /demo/invite, unknown path — all serve the one page
for (const [where, label] of [
  ['/invite', 'invite'],
  ['/invite?design=velvet-envelope', 'invite-design'],
  ['/demo/invite?design=velvet-envelope', 'demo-invite'],
  ['/some-unknown-path', 'unknown'],
]) {
  const { ctx, page, goto } = await open(1440, 900);
  await goto(where);
  const info = await page.evaluate(() => ({
    path: location.pathname,
    search: location.search,
    title: document.title,
    hero: !!document.querySelector('#hero'),
    h1: document.querySelector('#hero-title')?.innerText.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 80),
    sections: document.querySelectorAll('main > section').length,
    inviteNodes: document.querySelectorAll('[class*="invite"], [id*="invite"]').length,
    hasCouple: /Aarav weds Meera|Together with their families|Four days, four ceremonies/.test(document.body.innerText),
    docHeight: document.documentElement.scrollHeight,
  }));
  const anch = await anchorsProbe(page);
  const ov = await overflowProbe(page);
  report.paths[label] = { where, ...info, anchors: anch.count, anchorsBad: anch.bad.length, overflow: ov.scrollWidth <= 1440 && ov.wide.length === 0 };
  expect(`path ${where}: serves the marketing page (no redirect, no invitation page, no 404)`,
    info.hero && info.sections === 11 && info.title === 'InvitationHub: invitations that greet every guest by name' &&
    info.h1.includes('one beautiful link') && info.h1.includes('for every guest') && info.h1.includes('and every function') &&
    info.inviteNodes === 0 && !info.hasCouple &&
    info.path === where.split('?')[0] && anch.bad.length === 0 && ov.scrollWidth <= 1440 && ov.wide.length === 0, info);
  if (label === 'invite') await shot(page, '1440-path-invite-renders-home');
  await ctx.close();
}

// ---------------------------------------------------------------- 3. 390 + 1280 overflow, mobile CTA, reduced motion
{
  const { ctx, page, goto } = await open(390, 844);
  await goto('/');
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '390x844', ...ov });
  expect('overflow: home none at 390', ov.scrollWidth <= 390 && ov.wide.length === 0, ov);
  const anch = await anchorsProbe(page);
  expect('anchors @390: every a[href] is #id and every target exists (0 bad), 0 href="#"', anch.count > 0 && anch.bad.length === 0 && anch.hashEmpty === 0, { count: anch.count, bad: anch.bad });
  await shot(page, '390-home-hero-viewport');

  // mobile compact CTA inside #inside -> #plans
  await resetToTop(page);
  const coCta = page.locator('#inside .inside-co-cta');
  const coVisible = await coCta.isVisible();
  const coHref = await coCta.getAttribute('href');
  await page.evaluate(() => document.querySelector('#inside').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(300);
  await page.locator('#inside .inside-co-cta').click();
  const t0 = Date.now();
  while (Date.now() - t0 < 3000) { if ((await page.evaluate(() => location.hash)) === '#plans') break; await page.waitForTimeout(80); }
  await settle(page);
  const coLand = await landInfo(page, 'plans');
  const coRow = { name: 'mobile inside compact CTA', href: coHref, visible: coVisible, expect: '#plans', ...coLand, ok: landingOk(coLand, 'plans') };
  report.clicks.push(coRow);
  expect('390: compact inside CTA is visible, href="#plans", real click lands on #plans', coVisible && coHref === '#plans' && coRow.ok, coRow);

  // mobile menu: opens and its link lands on #faq
  await resetToTop(page);
  await page.locator('.menu-btn').click();
  await page.waitForTimeout(250);
  const menu = await page.evaluate(() => ({
    hidden: document.querySelector('#mobile-menu').hidden,
    links: [...document.querySelectorAll('#mobile-menu a')].map((a) => ({ label: a.textContent.trim(), href: a.getAttribute('href') })),
  }));
  report.mobileMenu = menu;
  expect('390: mobile menu opens with the 5 nav links, all #hash',
    menu.hidden === false && menu.links.length === 5 && menu.links.every((l) => l.href.startsWith('#')), menu);
  await page.locator('#mobile-menu a').nth(4).click();
  const t1 = Date.now();
  while (Date.now() - t1 < 3000) { if ((await page.evaluate(() => location.hash)) === '#faq') break; await page.waitForTimeout(80); }
  await settle(page);
  const faqLand = await landInfo(page, 'faq');
  const menuRow = { name: 'mobile menu FAQ', expect: '#faq', ...faqLand, ok: landingOk(faqLand, 'faq') };
  report.clicks.push(menuRow);
  expect('390: mobile menu FAQ click lands on #faq', menuRow.ok, menuRow);
  await ctx.close();
}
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
    stripAnim: getComputedStyle(document.querySelector('.inside-tour-img')).animationName,
    progressAnim: getComputedStyle(document.querySelector('.inside-tour-progress i')).animationName,
    storyVis: getComputedStyle(document.querySelector('.story-vis')).display,
    stepsOpen: [...document.querySelectorAll('.story-step')].map((d) => d.open),
  }));
  report.reduced = rm;
  expect('reduced motion: stickers + inside strip + progress static, story-vis hidden, 3 steps open',
    rm.stickerAnim === 'none' && rm.stripAnim === 'none' && rm.progressAnim === 'none' && rm.storyVis === 'none' && rm.stepsOpen.every(Boolean), rm);
  await ctx.close();
}

// ---------------------------------------------------------------- 4. heights @1440 vs reference + LOVE-7 baseline
{
  const baselines = {
    'header.site-header': 81, '#hero': 1274, '#templates': 1254, '#inside': 1327, '#languages': 454, '#shagun': 547,
    '#how-it-works': 2278, '#plans': 1075, '#atelier': 715, '#reviews': 639, '#comparison': 1261, '#faq': 1073, 'footer.site-footer': 483,
  };
  const ref = { 'header.site-header': 81, '#hero': 1244, '#templates': 1254, '#inside': 1240, '#how-it-works': 2234, '#plans': 1097, '#atelier': 723, '#reviews': 644, '#comparison': 1244, '#faq': 1103, 'footer.site-footer': 561 };
  const now = report.sections1440.secs;
  const table = {};
  let within = true;
  let drift = true;
  for (const sel of Object.keys(baselines)) {
    const cur = now[sel]?.height ?? null;
    const base = baselines[sel];
    const r = ref[sel];
    const row = { love7: base, now: cur, deltaLove7Pct: cur == null ? null : +(((cur - base) / base) * 100).toFixed(1) };
    if (Math.abs(row.deltaLove7Pct ?? 0) > 3) drift = false;
    if (r != null) {
      row.ref = r;
      row.vsRefPct = cur == null ? null : +(((cur - r) / r) * 100).toFixed(1);
      if (sel !== 'footer.site-footer') {
        row.inside8 = Math.abs((cur - r) / r) <= 0.08;
        if (!row.inside8) within = false;
      } else {
        row.inside8 = 'accepted content-driven';
      }
    } else {
      row.ref = null;
      row.vsRefPct = null;
      row.inside8 = 'new band (LOVE-4)';
    }
    table[sel] = row;
  }
  report.heights = { table, doc1440: report.sections1440.docHeight, love7Doc: 12463, refDoc: 11424, within8: within, within3OfLove7: drift };
  expect('heights @1440: every section with a reference value is inside ±8 % (footer content-driven, accepted)', within, table);
  expect('heights @1440: no section drifted more than 3 % from the LOVE-7 baseline (layout untouched)', drift, Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v.deltaLove7Pct])));
}

// ---------------------------------------------------------------- 5. source + dist scans
{
  const srcFiles = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(tsx|ts|css|json)$/.test(e.name)) srcFiles.push(f); } };
  walk(path.join(APP, 'src'));
  const inviteHits = [];
  const pathHits = [];
  const demoHits = [];
  for (const f of srcFiles) {
    const rel = path.relative(APP, f).replace(/\\/g, '/');
    const text = fs.readFileSync(f, 'utf8');
    text.split(/\r?\n/).forEach((line, i) => {
      if (/invite/i.test(line)) inviteHits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 160)}`);
      if (/\/invite\b|\/demo\/invite|["'`]\/demo\b/.test(line)) pathHits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 160)}`);
      if (/demo/i.test(line)) demoHits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 160)}`);
    });
  }
  const goneFiles = ['src/components/Invite.tsx', 'src/components/InviteDemo.tsx', 'src/components/AppLink.tsx', 'src/styles/invite.css', 'src/styles/demo.css'].filter((p) => fs.existsSync(path.join(APP, p)));
  report.src = { files: srcFiles.length, inviteHits, pathHits, demoHits, goneFiles, hasRouteStrings: inviteHits.filter((h) => /['"`]\/(demo\/)?invite\b|INVITE_PATH|isInvitePath|isLegacyInvitePath|<Invite|import Invite/.test(h)) };
  expect('src: Invite.tsx, InviteDemo.tsx, AppLink.tsx, invite.css, demo.css are all gone', goneFiles.length === 0, goneFiles);
  expect('src: 0 lines with /invite or /demo route path; 0 lines with /demo/i', pathHits.length === 0 && demoHits.length === 0, { pathHits, demoHits });
  expect('src: grep -rin "invite" shows only content/comments (no route, component or link)',
    report.src.hasRouteStrings.length === 0 && inviteHits.length > 0, { hits: inviteHits, routeStrings: report.src.hasRouteStrings });

  // dist scan
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const assets = fs.readdirSync(path.join(DIST, 'assets'));
  const jsFiles = assets.filter((f) => f.endsWith('.js'));
  const cssFiles = assets.filter((f) => f.endsWith('.css'));
  const bundle = jsFiles.map((f) => fs.readFileSync(path.join(DIST, 'assets', f), 'utf8')).join('\n') + '\n' + cssFiles.map((f) => fs.readFileSync(path.join(DIST, 'assets', f), 'utf8')).join('\n') + '\n' + html;
  const routeInDist = [...bundle.matchAll(/["'`]\/(?:demo\/)?invite\b/g)].map((m) => m[0]);
  const demoInDist = /\bdemo\b|demo-/i.test(bundle);
  const inviteClassInDist = /\binvite-[a-z]/i.test(bundle) || /class[^>]*\binvite\b/.test(bundle);
  report.dist = {
    indexSha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(DIST, 'index.html'))).digest('hex'),
    js: jsFiles, css: cssFiles, routeInDist: routeInDist.slice(0, 10), routeCount: routeInDist.length, demoInDist, inviteClassInDist,
  };
  expect('dist: no /invite or /demo/invite route literal, no "demo" word, no invite* class in the shipped bundle', routeInDist.length === 0 && !demoInDist && !inviteClassInDist, report.dist);
}

expect('console: 0 errors / 0 warnings across every page and viewport', report.console.length === 0, report.console);
expect('overflow: no page overflow at any measured viewport', report.overflow.every((o) => o.scrollWidth <= o.innerWidth && o.wide.length === 0), report.overflow);

report.failures = failures;
await browser.close();
const file = path.join(outDir, `${tag}-report.json`);
fs.writeFileSync(file, JSON.stringify(report, null, 2));
console.log(`\nchecks: ${Object.values(report.checks).filter((c) => c.pass).length}/${Object.values(report.checks).length} pass`);
console.log(`clicks: ${report.clicks.filter((c) => c.ok).length}/${report.clicks.length} landed ok`);
console.log(`console entries: ${report.console.length}`);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log(' - ' + f); }
console.log('report: ' + file);
process.exit(failures.length ? 1 : 0);
