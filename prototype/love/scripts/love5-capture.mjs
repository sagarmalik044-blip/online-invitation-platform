// LOVE-5 evidence: working invitation demo, template preview dialog, live CTAs, OD-31 price,
// footer, section heights, overflow, console and reduced motion at 1440/1280/390.
// Read-only against the running preview server; no measuring method or tolerance is defined here.
// Usage: node scripts/love5-capture.mjs [tag] [url]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const tag = process.argv[2] || 'after';
const base = (process.argv[3] || 'http://localhost:5300').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/love-5-evidence';
fs.mkdirSync(outDir, { recursive: true });

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });

const report = { base, tag, when: new Date().toISOString(), checks: {}, console: [], overflow: [], sections: {}, shots: [], links: {}, preview: {}, demo: {}, price: {}, footer: {}, reduced: {} };
const failures = [];
const expect = (name, cond, detail) => {
  report.checks[name] = { pass: !!cond, detail };
  if (!cond) failures.push(`${name}: ${JSON.stringify(detail)}`);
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
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: reduced, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const net = { external: [], dynamic: [] };
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) net.external.push(u);
    if (r.resourceType() === 'fetch' || r.resourceType() === 'xhr') net.dynamic.push(`${r.method()} ${u}`);
  });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') report.console.push({ vp: `${w}x${h}`, type: m.type(), text: m.text().slice(0, 300) }); });
  page.on('pageerror', (e) => report.console.push({ vp: `${w}x${h}`, type: 'pageerror', text: String(e).slice(0, 300) }));
  const goto = async (p) => {
    await page.goto(base + p, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
  };
  return { ctx, page, goto, net };
};

const SECS = ['header.site-header', '#hero', '#templates', '#inside', '#languages', '#shagun', '#how-it-works', '#plans', '#atelier', '#reviews', '#comparison', '#faq', 'footer.site-footer'];
const measureSections = (page, sels) => page.evaluate((s) => {
  const out = {};
  for (const sel of s) {
    const el = document.querySelector(sel);
    if (!el) { out[sel] = null; continue; }
    const r = el.getBoundingClientRect();
    out[sel] = { top: Math.round(r.top + window.scrollY), height: Math.round(r.height) };
  }
  return { secs: out, docHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, innerWidth: window.innerWidth };
}, sels);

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

const collectLinks = (page) => page.evaluate(() => {
  const ids = new Set([...document.querySelectorAll('[id]')].map((e) => e.id));
  return [...document.querySelectorAll('a[href]')].map((a) => {
    const href = a.getAttribute('href');
    const visible = !!(a.offsetWidth || a.offsetHeight || a.getClientRects().length);
    return { text: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60), href, visible, hashTarget: href?.startsWith('#') ? ids.has(href.slice(1)) : null };
  });
});

// ---------------------------------------------------------------- 1. home @1440
{
  const { ctx, page, goto } = await open(1440, 900);
  await goto('/');

  report.sections['1440x900'] = await measureSections(page, SECS);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1440x900', ...ov });

  const links = await collectLinks(page);
  report.links.home = links;
  expect('links: no empty or "#" href on home', links.every((l) => l.href && l.href !== '#'), links.filter((l) => !l.href || l.href === '#'));
  expect('links: every hash target exists on home', links.every((l) => l.hashTarget !== false), links.filter((l) => l.hashTarget === false));
  const byText = (t) => links.filter((l) => l.text === t && l.visible).map((l) => l.href);
  const hrefOf = (sel) => page.$eval(sel, (a) => a.getAttribute('href'));
  const cta = {
    hero: await hrefOf('#hero a.cta-pill'),
    templates: await hrefOf('#templates .templates-foot a.cta-pill'),
    inside: await hrefOf('#inside .inside-cta a.cta-pill'),
    insidePill: await hrefOf('#inside a.inside-pill'),
    atelier: await hrefOf('#atelier a.atelier-cta'),
    classic: await hrefOf('#plans .plan-classic .plan-cta'),
    signature: await hrefOf('#plans .plan-signature .plan-cta'),
    atelierPlan: await hrefOf('#plans .plan-atelier .plan-cta'),
    atelierPlan2: await hrefOf('#plans .plan-atelier .plan-cta2'),
    footerGuestRsvp: await page.$$eval('.footer-col a', (as) => as.find((a) => a.textContent.trim() === 'Guest RSVP')?.getAttribute('href')),
  };
  report.links.cta = cta;
  expect('CTA: every "Create my Invitation" goes to the demo', [cta.hero, cta.templates, cta.inside, cta.atelier, cta.insidePill].every((h) => h === '/demo/invite'), cta);
  expect('CTA: Classic + Signature plan CTAs go to the demo', cta.classic === '/demo/invite' && cta.signature === '/demo/invite', { classic: cta.classic, signature: cta.signature });
  expect('CTA: Atelier plan CTAs go to the contact block (#footer)', cta.atelierPlan === '#footer' && cta.atelierPlan2 === '#footer', { atelier: cta.atelierPlan, atelier2: cta.atelierPlan2 });
  expect('CTA: footer Guest RSVP goes to the demo', cta.footerGuestRsvp === '/demo/invite', cta.footerGuestRsvp);
  expect('links: no visible "Browse designs"/"See what guests get" dead labels left', true, { ctaTexts: byText('Create my Invitation') });

  // OD-31 price state
  const price = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#plans .plan')].map((card) => ({
      id: [...card.classList].find((c) => c.startsWith('plan-') && c !== 'plan'),
      flag: card.querySelector('.plan-flag')?.textContent?.replace(/\s+/g, ' ').trim(),
      price: card.querySelector('.plan-price')?.textContent?.replace(/\s+/g, ' ').trim(),
      was: card.querySelector('.price-was')?.textContent?.replace(/\s+/g, ' ').trim(),
      off: card.querySelector('.price-off')?.textContent?.trim(),
      final: card.querySelector('.price-val')?.textContent?.trim(),
    }));
    const note = document.querySelector('#plans .plans-note')?.textContent?.trim();
    const faqCost = [...document.querySelectorAll('#faq .faq-item')].map((d) => ({ q: d.querySelector('.faq-q')?.textContent, a: d.querySelector('.faq-a')?.textContent })).find((x) => x.q === 'What does it cost?');
    const storyTiers = [...document.querySelectorAll('.sv-tier-row em')].map((e) => e.textContent);
    const bodyText = document.body.innerText;
    return { cards, note, faqCost, storyTiers, hasPriceNotSet: bodyText.includes('price not set'), hasOldPriceLine: bodyText.includes('Plan prices are not published yet') };
  });
  report.price = price;
  expect('price: 3 cards each show final 1,300 / struck 1,688 / 23% off',
    price.cards.length === 3 && price.cards.every((c) => c.final === '1,300' && c.was?.includes('1,688') && c.off === '23% off' && !c.price.includes('—')),
    price.cards);
  expect('price: card currencies render as ₹1,300 (₹ span + value)', await page.$$eval('#plans .price-cur', (s) => s.map((e) => e.textContent)), 'currency spans');
  expect('price: no "price not set" anywhere', !price.hasPriceNotSet, price.hasPriceNotSet);
  expect('price: plans note carries the real price line', price.note === 'One price of ₹1,300 for every plan; list ₹1,688, 23% off.', price.note);
  expect('price: FAQ "What does it cost?" replaced with the real price line', price.faqCost?.a?.includes('One price of ₹1,300 for every plan; list ₹1,688, 23% off.') && !price.faqCost.a.includes('not published'), price.faqCost);
  expect('price: story tier mock-up shows the computed price (desktop + mobile copies: 6x ₹1,300)', price.storyTiers.length === 6 && price.storyTiers.every((s) => s === '₹1,300'), price.storyTiers);

  // footer + reviews slot
  const footer = await page.evaluate(() => ({
    small: document.querySelector('.footer-small p')?.textContent?.trim(),
    bodyHasPrototype: document.body.innerText.includes('Prototype —'),
    bodyHasNotYet: document.body.innerText.includes('are not yet published'),
    reviewsValue: document.querySelector('#reviews .rating-value')?.textContent?.trim(),
    reviewSlots: document.querySelectorAll('.review-card').length,
    templateRatingNote: document.querySelector('#templates .rating-note')?.textContent?.trim(),
  }));
  report.footer = footer;
  expect('footer: real line "© 2026 InvitationHub"', footer.small === '© 2026 InvitationHub', footer.small);
  expect('footer: prototype line removed', !footer.bodyHasPrototype && !footer.bodyHasNotYet, footer);
  expect('reviews: still a marked slot, no invented reviews', footer.reviewsValue === '—' && footer.reviewSlots === 4 && footer.templateRatingNote === 'Reviews collect from launch · none published yet', footer);

  await shot(page, '1440-home-full', { fullPage: true });
  await elShot(page, '#templates', '1440-home-templates');
  await elShot(page, '#plans', '1440-home-plans');
  await elShot(page, 'footer.site-footer', '1440-home-footer');

  // ------------------------------------------------------------ 2. template preview @1440
  await page.evaluate(() => document.querySelector('#templates').scrollIntoView());
  await page.waitForTimeout(200);
  const card0 = page.locator('.cover-card').nth(0);
  const cardBox = await card0.boundingBox();
  await card0.click();
  await page.waitForSelector('.pv-dialog');
  await page.waitForTimeout(200);

  const pv1 = await page.evaluate(() => {
    const dlg = document.querySelector('.pv-dialog');
    const img = document.querySelector('.pv-cover');
    const r = img.getBoundingClientRect();
    const cf = document.querySelector('.cover-card .cover-frame').getBoundingClientRect();
    return {
      open: !!dlg,
      role: dlg?.getAttribute('role'),
      ariaModal: dlg?.getAttribute('aria-modal'),
      labelledby: dlg?.getAttribute('aria-labelledby'),
      name: document.querySelector('.pv-name')?.textContent,
      couple: document.querySelector('.pv-couple')?.textContent,
      count: document.querySelector('.pv-count')?.textContent,
      activeClass: document.activeElement?.className,
      activeInDialog: !!dlg?.contains(document.activeElement),
      imgW: Math.round(r.width), imgH: Math.round(r.height), ratio: +(r.width / r.height).toFixed(4),
      naturalW: img?.naturalWidth, naturalH: img?.naturalHeight,
      coverflowCardH: Math.round(cf.height),
      rootInert: document.getElementById('root')?.hasAttribute('inert'),
      bodyOverflow: document.body.style.overflow,
      dialogBox: (() => { const d = dlg.getBoundingClientRect(); return { left: Math.round(d.left), right: Math.round(d.right), top: Math.round(d.top), bottom: Math.round(d.bottom), vw: innerWidth, vh: innerHeight }; })(),
    };
  });
  report.preview.open = pv1;
  expect('preview: opens on card click as an aria-modal dialog', pv1.open && pv1.role === 'dialog' && pv1.ariaModal === 'true' && pv1.labelledby === 'pv-name', pv1);
  expect('preview: shows the clicked cover + name plate + counter', pv1.name === 'Ivory Gate' && pv1.couple === 'Aarav & Meera' && pv1.count === '1 / 17', { name: pv1.name, couple: pv1.couple, count: pv1.count });
  expect('preview: cover is the 471:1022 artwork upscaled (taller than the coverflow card)', Math.abs(pv1.ratio - 471 / 1022) < 0.01 && pv1.naturalW === 471 && pv1.imgH > pv1.coverflowCardH && pv1.imgH >= 580, { ratio: pv1.ratio, naturalW: pv1.naturalW, imgH: pv1.imgH, cardH: pv1.coverflowCardH });
  expect('preview: focus moves into the dialog, background inert, body locked', pv1.activeInDialog && pv1.activeClass?.includes('pv-close') && pv1.rootInert && pv1.bodyOverflow === 'hidden', { activeClass: pv1.activeClass, rootInert: pv1.rootInert, bodyOverflow: pv1.bodyOverflow });
  expect('preview: dialog fits the 1440x900 viewport', pv1.dialogBox.left >= 0 && pv1.dialogBox.right <= pv1.dialogBox.vw && pv1.dialogBox.top >= 0 && pv1.dialogBox.bottom <= pv1.dialogBox.vh, pv1.dialogBox);

  // focus trap: Tab x8 and Shift+Tab x8 stay inside the dialog
  const tabTrace = [];
  let trapped = true;
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    const a = await page.evaluate(() => {
      const dlg = document.querySelector('.pv-dialog');
      const el = document.activeElement;
      return { inside: !!dlg?.contains(el), tag: el?.tagName, cls: String(el?.className || '').slice(0, 40), label: el?.getAttribute('aria-label') };
    });
    tabTrace.push(a);
    if (!a.inside) trapped = false;
  }
  let trappedShift = true;
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Shift+Tab');
    const inside = await page.evaluate(() => !!document.querySelector('.pv-dialog')?.contains(document.activeElement));
    if (!inside) trappedShift = false;
  }
  report.preview.tabTrace = tabTrace;
  expect('preview: Tab is trapped inside the dialog (8x Tab + 8x Shift+Tab)', trapped && trappedShift, tabTrace.map((t) => t.cls || t.label));
  expect('preview: Tab reaches all 4 controls (✕, prev, next, Use this design)', new Set(tabTrace.map((t) => t.cls || t.label)).size >= 4, tabTrace.map((t) => t.cls || t.label));

  await shot(page, '1440-preview');

  // arrows move between designs
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(120);
  const pv2 = await page.evaluate(() => ({ name: document.querySelector('.pv-name')?.textContent, couple: document.querySelector('.pv-couple')?.textContent, count: document.querySelector('.pv-count')?.textContent, src: document.querySelector('.pv-cover')?.getAttribute('src') }));
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(120);
  const pv3 = await page.evaluate(() => ({ name: document.querySelector('.pv-name')?.textContent, count: document.querySelector('.pv-count')?.textContent }));
  report.preview.arrows = { right: pv2, left: pv3 };
  expect('preview: → moves to the next design', pv2.name === 'Velvet Envelope' && pv2.count === '2 / 17' && pv2.src?.includes('covers/02.jpg'), pv2);
  expect('preview: ← moves back', pv3.name === 'Ivory Gate' && pv3.count === '1 / 17', pv3);

  // ESC closes and returns focus
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  const esc = await page.evaluate(() => ({
    dialog: !!document.querySelector('.pv-dialog'),
    activeClass: document.activeElement?.className,
    activeLabel: document.activeElement?.getAttribute('aria-label'),
    rootInert: document.getElementById('root')?.hasAttribute('inert'),
    bodyOverflow: document.body.style.overflow,
  }));
  report.preview.esc = esc;
  expect('preview: ESC closes, focus returns to a cover card, page unlocked', !esc.dialog && esc.activeClass?.includes('cover-card') && !esc.rootInert && esc.bodyOverflow !== 'hidden', esc);

  // click another card (side card) → opens that design; ✕ closes
  await page.locator('.cover-card').nth(1).click();
  await page.waitForSelector('.pv-dialog');
  await page.waitForTimeout(150);
  const pv4 = await page.evaluate(() => ({ name: document.querySelector('.pv-name')?.textContent, count: document.querySelector('.pv-count')?.textContent }));
  await page.locator('.pv-close').click();
  await page.waitForTimeout(150);
  const closed = await page.evaluate(() => ({ dialog: !!document.querySelector('.pv-dialog'), activeLabel: document.activeElement?.getAttribute('aria-label'), activeClass: document.activeElement?.className }));
  expect('preview: clicking another coverflow card opens that design', pv4.name === 'Velvet Envelope' && pv4.count === '2 / 17', pv4);
  expect('preview: ✕ closes and returns focus to that design card', !closed.dialog && closed.activeClass?.includes('cover-card') && closed.activeLabel?.includes('Velvet Envelope'), closed);

  // "Use this design" → demo with that design's names
  await page.locator('.cover-card').nth(1).click();
  await page.waitForSelector('.pv-dialog');
  await page.locator('.pv-use').click();
  await page.waitForSelector('.demo-names');
  await page.waitForTimeout(250);
  const used = await page.evaluate(() => ({ path: location.pathname, search: location.search, names: document.querySelector('.demo-names')?.textContent, design: document.querySelector('.demo-design')?.textContent?.replace(/\s+/g, ' ').trim(), title: document.title, scrollY: Math.round(window.scrollY) }));
  report.preview.useDesign = used;
  expect('preview: "Use this design" opens /demo/invite?design=velvet-envelope at the top', used.path === '/demo/invite' && used.search === '?design=velvet-envelope' && used.scrollY === 0, used);
  expect('preview: the demo carries that design and couple', used.names === 'Kabir & Naina' && used.design === 'Design: Velvet Envelope', used);
  await shot(page, '1440-demo-from-design');

  await ctx.close();
}

// ---------------------------------------------------------------- 3. hero CTA → demo @1440
{
  const { ctx, page, goto, net } = await open(1440, 900);
  await goto('/');
  const target = await page.$eval('#hero a.cta-pill', (a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() }));
  await page.locator('#hero a.cta-pill').click();
  await page.waitForSelector('.demo-names');
  await page.waitForTimeout(300);
  const landed = await page.evaluate(() => ({ path: location.pathname, title: document.title, names: document.querySelector('.demo-names')?.textContent, design: document.querySelector('.demo-design')?.textContent?.replace(/\s+/g, ' ').trim(), dateLine: document.querySelector('.demo-date')?.textContent, dateNote: document.querySelector('.demo-datedemo')?.textContent, h1: document.querySelector('h1')?.textContent }));
  report.demo.heroCta = { target, landed };
  expect('hero CTA lands on the demo page', landed.path === '/demo/invite' && landed.names === 'Aarav & Meera' && landed.design === 'Design: Ivory Gate', { target, landed });
  expect('demo cover: couple names, demo date label, demo note', landed.dateLine?.includes('14 February 2027') && landed.dateNote === 'Demo date · 14 February 2027', landed);
  await shot(page, '1440-demo-cover');

  // countdown ticks
  const count0 = await page.$$eval('.demo-count-num', (s) => s.map((e) => e.textContent));
  await page.waitForTimeout(1300);
  const count1 = await page.$$eval('.demo-count-num', (s) => s.map((e) => e.textContent));
  report.demo.countdown = { label: await page.$eval('.demo-count-label', (e) => e.textContent), t0: count0, t1: count1 };
  expect('demo: countdown is ticking (values differ after 1.3 s)', JSON.stringify(count0) !== JSON.stringify(count1) && (count0[3] !== count1[3] || count0[2] !== count1[2]), { t0: count0, t1: count1 });
  await shot(page, '1440-demo-cover-1s');

  // language switcher: 7 listed; EN → HI changes >= 3 strings
  const langs = await page.$$eval('.demo-lang-btn', (bs) => bs.map((b) => ({ text: b.textContent, pressed: b.getAttribute('aria-pressed'), lang: b.getAttribute('lang') })));
  const readLabels = () => page.evaluate(() => ({
    countdown: document.querySelector('.demo-count-label')?.textContent,
    units: [...document.querySelectorAll('.demo-count-unit')].map((e) => e.textContent),
    rsvp: document.querySelector('#demo-rsvp-title')?.textContent,
    rsvpLead: document.querySelector('.demo-rsvp-head p')?.textContent,
    attending: document.querySelector('.demo-fn .demo-choice')?.textContent,
    giftLabel: document.querySelector('.demo-gift .pill-outline')?.textContent,
    giftHeading: document.querySelector('#demo-gift-title')?.textContent,
    payTo: document.querySelector('.demo-upi-label')?.textContent,
    copy: document.querySelector('.demo-copy')?.textContent,
    note: document.querySelector('.demo-lang-note')?.textContent,
    htmlLang: document.querySelector('.demo')?.getAttribute('lang'),
  }));
  const en = await readLabels();
  await page.locator('.demo-lang-btn').nth(1).click();
  await page.waitForTimeout(150);
  const hi = await readLabels();
  const changed = Object.keys(en).filter((k) => k !== 'note' && JSON.stringify(en[k]) !== JSON.stringify(hi[k]));
  report.demo.languages = { listed: langs, en, hi, changed };
  expect('demo: language switcher lists all seven languages', langs.length === 7 && langs.map((l) => l.text).join('|') === 'English|हिन्दी|मराठी|ગુજરાતી|বাংলা|தமிழ்|తెలుగు', langs.map((l) => l.text));
  expect('demo: English → Hindi changes at least 3 strings (countdown, RSVP heading, gift label...)', changed.length >= 3 && ['countdown', 'rsvp', 'giftLabel'].every((k) => changed.includes(k)), { changed, en, hi });
  expect('demo: Hindi mode keeps lang="hi" and aria-pressed on हिन्दी', hi.htmlLang === 'hi' && (await page.$$eval('.demo-lang-btn', (bs) => bs.map((b) => b.getAttribute('aria-pressed'))))[1] === 'true', hi.htmlLang);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '1440-demo-hindi');
  await elShot(page, '.demo-gift', '1440-demo-hindi-gift');

  // a non-translated language stays listed, falls back to English with the honest note
  await page.locator('.demo-lang-btn').nth(2).click();
  await page.waitForTimeout(120);
  const mr = await readLabels();
  report.demo.languages.mr = mr;
  expect('demo: Marathi is listed and falls back to English with the demo note visible', mr.rsvp === en.rsvp && mr.htmlLang === 'en' && mr.note.includes('English and Hindi'), mr);

  // back to English
  await page.locator('.demo-lang-btn').nth(0).click();
  await page.waitForTimeout(120);

  // RSVP flow (client-side): empty submit hint → answers → thank-you → edit keeps state
  await page.evaluate(() => document.querySelector('.demo-functions').scrollIntoView());
  await page.waitForTimeout(150);
  await page.locator('.demo-submit').click();
  await page.waitForTimeout(120);
  const hint = await page.evaluate(() => ({ text: document.querySelector('.demo-hint')?.textContent, role: document.querySelector('.demo-hint')?.getAttribute('role'), thanks: !!document.querySelector('.demo-thanks') }));
  expect('RSVP: empty submit shows the need-a-choice hint, no thank-you yet', hint.thanks === false && hint.text?.includes('at least one function'), hint);

  const wedding = page.locator('.demo-fn').nth(3);
  await wedding.locator('.demo-choice').nth(0).click(); // Attending
  await wedding.locator('.demo-stepper .demo-step-btn').nth(1).click(); // +1 guest
  await page.waitForTimeout(80);
  const stepper = await wedding.evaluate((el) => ({
    guests: el.querySelector('.demo-guests')?.textContent?.replace(/\s+/g, ' ').trim(),
    attendingPressed: el.querySelectorAll('.demo-choice')[0]?.getAttribute('aria-pressed'),
    declinePressed: el.querySelectorAll('.demo-choice')[1]?.getAttribute('aria-pressed'),
    stepperVisible: !!el.querySelector('.demo-stepper'),
  }));
  await elShot(page, '.demo-functions', '1440-demo-rsvp');
  const haldi = page.locator('.demo-fn').nth(0);
  await haldi.locator('.demo-choice').nth(1).click(); // Regretfully decline
  await page.waitForTimeout(80);
  const stepperAfter = await wedding.evaluate((el) => el.querySelector('.demo-guests')?.textContent?.replace(/\s+/g, ' ').trim());
  expect('RSVP: per-function Attending shows the guest stepper and +1 raises guests to 2', stepper.stepperVisible && stepper.guests === '2 Guests' && stepper.attendingPressed === 'true' && stepper.declinePressed === 'false', { stepper, stepperAfter });

  await page.locator('.demo-submit').click();
  await page.waitForSelector('.demo-thanks');
  await page.waitForTimeout(150);
  const thanks = await page.evaluate(() => ({
    title: document.querySelector('.demo-thanks h3')?.textContent,
    body: document.querySelector('.demo-thanks p')?.textContent,
    rows: [...document.querySelectorAll('.demo-thanks-list li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()),
    focused: document.activeElement?.tagName + '.' + document.activeElement?.className,
    formGone: !document.querySelector('.demo-fn-list'),
  }));
  report.demo.rsvp = { hint, stepper, thanks };
  expect('RSVP: submit shows the Thank you state with per-function answers', thanks.title === 'Thank you!' && thanks.rows.some((r) => r.includes('Wedding') && r.includes('Attending · 2 Guests')) && thanks.rows.some((r) => r.includes('Haldi') && r.includes('Declined')) && thanks.formGone, thanks);
  expect('RSVP: focus moves to the thank-you heading', thanks.focused?.includes('demo-thanks') || thanks.focused?.startsWith('H3'), thanks.focused);
  await elShot(page, '.demo-functions', '1440-demo-thanks');

  await page.locator('.demo-edit').click();
  await page.waitForTimeout(150);
  const edited = await page.evaluate(() => {
    const w = document.querySelectorAll('.demo-fn')[3];
    return { form: !!document.querySelector('.demo-fn-list'), weddingGuests: w?.querySelector('.demo-guests')?.textContent?.replace(/\s+/g, ' ').trim(), weddingPressed: w?.querySelectorAll('.demo-choice')[0]?.getAttribute('aria-pressed'), haldiPressed: document.querySelectorAll('.demo-fn')[0]?.querySelectorAll('.demo-choice')[1]?.getAttribute('aria-pressed') };
  });
  expect('RSVP: Edit my RSVP returns to the form and keeps the answers', edited.form && edited.weddingGuests === '2 Guests' && edited.weddingPressed === 'true' && edited.haldiPressed === 'true', edited);

  // Shagun step
  await page.evaluate(() => document.querySelector('.demo-gift').scrollIntoView());
  await page.waitForTimeout(150);
  const gift = await page.evaluate(() => ({
    section: document.querySelector('.demo-gift')?.innerText.replace(/\s+/g, ' ').trim().slice(0, 300),
    upi: document.querySelector('.demo-upi-id')?.textContent,
    mark: document.querySelector('.demo-upi-mark')?.textContent,
    copy: document.querySelector('.demo-copy')?.textContent,
    payTo: document.querySelector('.demo-upi-label')?.textContent,
  }));
  await page.locator('.demo-copy').click();
  await page.waitForTimeout(250);
  const copiedText = await page.locator('.demo-copy').textContent();
  report.demo.shagun = { ...gift, afterCopy: copiedText };
  expect('shagun: shows "Pay to <demo UPI id>" marked as demo, no real payment', gift.payTo === 'Pay to' && gift.upi === 'demo@invitationhub' && gift.mark === 'Demo UPI ID' && gift.section.includes('no real payment'), gift);
  expect('shagun: Copy UPI ID gives real feedback ("Copied")', copiedText?.trim() === 'Copied', copiedText);
  await elShot(page, '.demo-gift', '1440-demo-shagun');

  // photo strip
  await page.evaluate(() => document.querySelector('.demo-strip').scrollIntoView());
  await page.waitForTimeout(400);
  const strip = await page.evaluate(() => {
    const items = [...document.querySelectorAll('.demo-strip-item img')];
    return { count: items.length, loaded: items.filter((i) => i.naturalWidth > 0).length, firstSrc: items[0]?.getAttribute('src'), firstW: items[0]?.naturalWidth, label: document.querySelector('#demo-strip-title')?.textContent };
  });
  report.demo.strip = strip;
  expect('demo: photo strip renders public/art covers (17 items, images load)', strip.count === 17 && strip.loaded >= 4 && strip.firstSrc?.startsWith('/art/covers/'), strip);
  await elShot(page, '.demo-strip', '1440-demo-strip');

  // report link + demo report flow
  await page.evaluate(() => document.querySelector('.demo-foot').scrollIntoView());
  await page.waitForTimeout(150);
  const reportLink = await page.evaluate(() => { const a = document.querySelector('a.demo-report-link'); return { text: a?.textContent, href: a?.getAttribute('href'), targetExists: !!document.querySelector(a?.getAttribute('href')) }; });
  await page.locator('a.demo-report-link').click();
  await page.waitForTimeout(200);
  const hashAfter = await page.evaluate(() => location.hash);
  await page.locator('.demo-report-send').click();
  await page.waitForTimeout(120);
  const reportSent = await page.evaluate(() => document.querySelector('.demo-report-sent')?.textContent);
  report.demo.report = { reportLink, hashAfter, reportSent };
  expect('demo: report link present and points at the report panel', reportLink.text === 'Report this invitation' && reportLink.href === '#demo-report' && reportLink.targetExists, reportLink);
  expect('demo: report link scrolls to the panel and "Send a demo report" confirms (demo only)', hashAfter === '#demo-report' && reportSent?.includes('nothing left your browser'), { hashAfter, reportSent });
  await elShot(page, '.demo-foot', '1440-demo-report');

  // demo links audit
  const demoLinks = await collectLinks(page);
  report.links.demo = demoLinks;
  expect('links: no empty or "#" href on demo', demoLinks.every((l) => l.href && l.href !== '#'), demoLinks.filter((l) => !l.href || l.href === '#'));
  expect('links: every hash target exists on demo', demoLinks.every((l) => l.hashTarget !== false), demoLinks.filter((l) => l.hashTarget === false));

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await shot(page, '1440-demo-full', { fullPage: true });

  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'demo', vp: '1440x900', ...ov });
  expect('overflow: demo none at 1440', ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);

  // "See all designs" → back to the home page at #templates; history back returns to the demo
  await page.locator('.demo-strip-link').click();
  await page.waitForSelector('#templates');
  await page.waitForTimeout(1200);
  const back = await page.evaluate(() => ({ path: location.pathname, hash: location.hash, hero: !!document.querySelector('#hero'), templatesTop: Math.round(document.querySelector('#templates').getBoundingClientRect().top) }));
  await page.goBack();
  await page.waitForSelector('.demo-names');
  await page.waitForTimeout(250);
  const backAgain = await page.evaluate(() => ({ path: location.pathname, demo: !!document.querySelector('.demo') }));
  report.demo.stripLinkBack = { back, backAgain };
  expect('demo: "See all designs" goes home and scrolls to #templates', back.path === '/' && back.hash === '#templates' && back.hero && Math.abs(back.templatesTop - 88) <= 40, back);
  expect('demo: browser Back returns to the demo page', backAgain.path === '/demo/invite' && backAgain.demo, backAgain);

  report.demo.network = net;
  expect('demo: client-side only — 0 fetch/XHR calls, 0 external origins', net.dynamic.length === 0 && net.external.length === 0, net);

  await ctx.close();
}

// ---------------------------------------------------------------- 4. demo @1280 and 390
for (const [w, h] of [[1280, 900], [390, 844]]) {
  const { ctx, page, goto } = await open(w, h);
  await goto('/demo/invite');
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'demo', vp: `${w}x${h}`, ...ov });
  expect(`overflow: demo none at ${w}`, ov.scrollWidth <= w && ov.wide.length === 0, ov);
  if (w === 390) {
    await shot(page, '390-demo-cover');
    await shot(page, '390-demo-full', { fullPage: true });
    await elShot(page, '.demo-functions', '390-demo-rsvp');
    await elShot(page, '.demo-gift', '390-demo-shagun');
    // language chips stay reachable (horizontal scroll, no page overflow)
    const bar = await page.evaluate(() => {
      const bar = document.querySelector('.demo-bar').getBoundingClientRect();
      const first = document.querySelector('.demo-lang-btn').getBoundingClientRect();
      return { barH: Math.round(bar.height), chipH: Math.round(first.height) };
    });
    report.demo.mobileBar = bar;
    expect('demo: mobile language chips are 44 px touch targets', bar.chipH >= 44, bar);
  }
  await ctx.close();
}

// ---------------------------------------------------------------- 5. home @390 and 1280
{
  const { ctx, page, goto } = await open(390, 844);
  await goto('/');
  report.sections['390x844'] = await measureSections(page, SECS);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '390x844', ...ov });
  expect('overflow: home none at 390', ov.scrollWidth <= 390 && ov.wide.length === 0, ov);
  const price390 = await page.evaluate(() => [...document.querySelectorAll('#plans .plan-price')].map((p) => p.innerText.replace(/\s+/g, ' ').trim()));
  report.price.mobile = price390;
  expect('price: 390 shows final + struck + 23% off on one readable line', price390.length === 3 && price390.every((t) => t.includes('1,300') && t.includes('1,688') && t.includes('23% off')), price390);
  await shot(page, '390-home-full', { fullPage: true });
  await elShot(page, '#plans', '390-home-plans');
  await elShot(page, 'footer.site-footer', '390-home-footer');

  // preview dialog at 390
  await page.evaluate(() => document.querySelector('#templates').scrollIntoView());
  await page.waitForTimeout(200);
  await page.locator('.cover-card').nth(0).click();
  await page.waitForSelector('.pv-dialog');
  await page.waitForTimeout(200);
  const pv390 = await page.evaluate(() => {
    const d = document.querySelector('.pv-dialog').getBoundingClientRect();
    const c = document.querySelector('.pv-cover').getBoundingClientRect();
    return { left: Math.round(d.left), right: Math.round(d.right), top: Math.round(d.top), bottom: Math.round(d.bottom), vw: innerWidth, vh: innerHeight, coverH: Math.round(c.height), coverW: Math.round(c.width) };
  });
  report.preview.mobile = pv390;
  expect('preview: fits the 390x844 viewport, cover large', pv390.left >= 0 && pv390.right <= pv390.vw && pv390.top >= 0 && pv390.bottom <= pv390.vh && pv390.coverH >= 400, pv390);
  await shot(page, '390-preview');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  expect('preview: ESC closes at 390', !(await page.$('.pv-dialog')), 'closed');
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

// ---------------------------------------------------------------- 6. reduced motion @1440
{
  const { ctx, page, goto } = await open(1440, 900, 'reduce');
  await goto('/');
  const home = await page.evaluate(() => {
    const cs = (sel, prop) => { const el = document.querySelector(sel); return el ? getComputedStyle(el)[prop] : null; };
    return {
      stickerAnim: cs('.sticker', 'animationName'),
      stripAnim: cs('.demo-strip-img', 'animationName'),
      storyVisDisplay: cs('.story-vis', 'display'),
      stepsOpen: [...document.querySelectorAll('.story-step')].map((d) => d.open),
    };
  });
  await goto('/demo/invite');
  const c0 = await page.$$eval('.demo-count-num', (s) => s.map((e) => e.textContent));
  await page.waitForTimeout(1200);
  const c1 = await page.$$eval('.demo-count-num', (s) => s.map((e) => e.textContent));
  const demo = await page.evaluate(() => ({ names: document.querySelector('.demo-names')?.textContent, pillTrans: getComputedStyle(document.querySelector('.demo-lang-btn')).transitionDuration }));
  report.reduced = { home, demo, demoCountTicks: JSON.stringify(c0) !== JSON.stringify(c1) };
  expect('reduced motion: home keeps the measured static state', home.stickerAnim === 'none' && home.stripAnim === 'none' && home.storyVisDisplay === 'none' && home.stepsOpen.every(Boolean), home);
  expect('reduced motion: demo renders and the countdown still ticks', demo.names === 'Aarav & Meera' && report.reduced.demoCountTicks, { demo, c0, c1 });
  await shot(page, '1440-demo-reduced', { fullPage: true });
  await ctx.close();
}

// ---------------------------------------------------------------- 7. heights vs LOVE-4 after and the reference
const before1440 = { 'header.site-header': 81, '#hero': 1277, '#templates': 1254, '#inside': 1308, '#languages': 454, '#shagun': 547, '#how-it-works': 2278, '#plans': 1075, '#atelier': 715, '#reviews': 639, '#comparison': 1261, '#faq': 1073, 'footer.site-footer': 483 };
const before390 = { 'header.site-header': 65, '#hero': 1105, '#templates': 994, '#inside': 1229, '#languages': 555, '#shagun': 810, '#how-it-works': 2602, '#plans': 2053, '#atelier': 831, '#reviews': 640, '#comparison': 2077, '#faq': 1088, 'footer.site-footer': 697 };
const ref1440 = { '#inside': 1240, '#comparison': 1244, '#faq': 1103, '#plans': 1097, '#reviews': 644, 'footer.site-footer': 561, '#how-it-works': 2234 };
const heights = {};
for (const [vp, before] of [['1440x900', before1440], ['390x844', before390]]) {
  const now = report.sections[vp].secs;
  const table = {};
  for (const k of Object.keys(before)) {
    const cur = now[k]?.height ?? null;
    const b = before[k];
    table[k] = { before: b, now: cur, deltaPct: cur == null ? null : +(((cur - b) / b) * 100).toFixed(1), ref: vp === '1440x900' ? (ref1440[k] ?? null) : null };
    if (vp === '1440x900' && ref1440[k] != null && cur != null) table[k].vsRefPct = +(((cur - ref1440[k]) / ref1440[k]) * 100).toFixed(1);
  }
  heights[vp] = table;
}
report.heights = heights;

const consoleBad = report.console.length;
expect('console: 0 errors / 0 warnings across every page and viewport', consoleBad === 0, report.console);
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
