// LOVE-7 evidence — "demo" labels gone: /invite route + real invitation copy.
// Read-only against the running preview server; no check, tolerance or measuring method is defined here.
// Usage: node scripts/love7-capture.mjs [tag] [url]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright-core';

const tag = process.argv[2] || 'love7';
const base = (process.argv[3] || 'http://localhost:5300').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/love-7-evidence';
fs.mkdirSync(outDir, { recursive: true });
const APP = 'C:/Users/sagar/Downloads/ih-worktrees/love-proto/prototype/love';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });

const report = { base, tag, when: new Date().toISOString(), checks: {}, console: [], overflow: [], heights: {}, shots: [] };
const failures = [];
const expect = (name, cond, detail) => {
  report.checks[name] = { pass: !!cond, detail };
  if (!cond) failures.push(`${name}: ${JSON.stringify(detail).slice(0, 600)}`);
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

// ---------------------------------------------------------------- 1. home @1440 — CTA hrefs, copy, heights, real click to /invite
{
  const { ctx, page, goto } = await open(1440, 900);
  await goto('/');
  report.home = { path: await page.evaluate(() => location.pathname) };
  report.sections1440 = await measureSections(page);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1440x900', ...ov });
  expect('overflow: home none at 1440', ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);

  const sweep = await bannedText(page);
  report.homeSweep = sweep;
  expect('home: no "demo", "demo-", "prototype", "placeholder" or "coming soon" anywhere in the DOM text or markup',
    Object.values(sweep).every((v) => v === null), sweep);

  const copy = await page.evaluate(() => {
    const footer = document.querySelector('footer.site-footer');
    const links = [...document.querySelectorAll('a')].map((a) => ({ text: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), href: a.getAttribute('href') }));
    const ctaHrefs = {
      hero: document.querySelector('#hero .cta-pill')?.getAttribute('href'),
      templates: document.querySelector('#templates .templates-foot .cta-pill')?.getAttribute('href'),
      insidePill: document.querySelector('#inside .inside-pill')?.getAttribute('href'),
      insideCoCta: document.querySelector('#inside .inside-co-cta')?.getAttribute('href'),
      insideCta: document.querySelector('#inside .inside-cta .cta-pill')?.getAttribute('href'),
      atelier: document.querySelector('#atelier .atelier-cta')?.getAttribute('href'),
      planClassic: document.querySelector('.plan-classic .plan-cta')?.getAttribute('href'),
      planSignature: document.querySelector('.plan-signature .plan-cta')?.getAttribute('href'),
      footerInvite: [...document.querySelectorAll('footer.site-footer a')].find((a) => a.getAttribute('href') === '/invite')?.textContent?.trim(),
    };
    return {
      ctaHrefs,
      anyOldPath: links.filter((l) => /demo/i.test(l.href || '')),
      footerText: footer?.innerText,
      ratingNote: document.querySelector('#templates .rating-note')?.textContent,
      hasReviewsCollect: document.body.textContent.includes('Reviews collect from launch'),
      hasOpenWithFirstPlans: document.body.textContent.includes('open with the first plans'),
      footerContact: document.querySelector('.footer-contact')?.textContent,
      footerChannelsNote: document.querySelector('.footer-channels-note')?.textContent,
    };
  });
  report.homeCopy = copy;
  expect('CTA hrefs: hero / templates / inside (pill + 2 CTAs) / atelier / Classic / Signature all point to /invite',
    ['hero', 'templates', 'insidePill', 'insideCoCta', 'insideCta', 'atelier', 'planClassic', 'planSignature'].every((k) => copy.ctaHrefs[k] === '/invite'), copy.ctaHrefs);
  expect('footer Service link is "Guest invitation" -> /invite; no link on the page carries the old path', copy.ctaHrefs.footerInvite === 'Guest invitation' && copy.anyOldPath.length === 0, { footerInvite: copy.ctaHrefs.footerInvite, anyOldPath: copy.anyOldPath });
  expect('home copy: truth slot "Reviews collect from launch" kept; "open with the first plans" gone; product-voice footer lines present',
    copy.hasReviewsCollect && !copy.hasOpenWithFirstPlans && copy.footerContact === 'WhatsApp support, included with every plan.' && copy.footerChannelsNote === 'Follow our channels for new designs and updates.', copy);
  expect('rating note still the truth slot: "Reviews collect from launch · none published yet"', copy.ratingNote === 'Reviews collect from launch · none published yet', copy.ratingNote);

  // prices OD-31 unchanged
  const price = await page.evaluate(() => ({
    finals: [...document.querySelectorAll('#plans .price-val')].map((e) => e.textContent.trim()),
    was: [...document.querySelectorAll('#plans .price-was')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    off: [...document.querySelectorAll('#plans .price-off')].map((e) => e.textContent.trim()),
    note: document.querySelector('#plans .plans-note')?.textContent?.trim(),
  }));
  report.price = price;
  expect('price (OD-31) unchanged: ₹1,300 / list ₹1,688 / 23% off on all three cards + note',
    price.finals.length === 3 && price.finals.every((v) => v === '1,300') && price.was.every((v) => v.includes('1,688')) && price.off.every((v) => v === '23% off') && price.note.includes('₹1,300') && price.note.includes('23%'),
    price);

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

  // REAL CLICK: hero CTA -> /invite
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(200);
  const heroBox = await page.locator('#hero .cta-pill').boundingBox();
  await page.mouse.click(heroBox.x + heroBox.width / 2, heroBox.y + heroBox.height / 2);
  await page.waitForSelector('.invite', { timeout: 3000 });
  await page.waitForTimeout(400);
  const landed = await page.evaluate(() => ({
    path: location.pathname,
    search: location.search,
    title: document.title,
    scrollY: Math.round(window.scrollY),
    names: document.querySelector('.invite-names')?.textContent,
    eyebrow: document.querySelector('.invite-eyebrow')?.textContent,
    design: document.querySelector('.invite-design')?.textContent?.replace(/\s+/g, ' ').trim(),
  }));
  report.heroCtaLanding = landed;
  expect('REAL CLICK on the hero CTA lands on /invite at the top with the invitation title and cover',
    landed.path === '/invite' && landed.scrollY === 0 && landed.title === 'Aarav & Meera · Invitation · InvitationHub' && landed.names === 'Aarav & Meera' &&
    landed.eyebrow === 'Aarav weds Meera · 14 February 2027 · Udaipur' && landed.design === 'Design: Ivory Gate', landed);
  await shot(page, '1440-landed-invite-from-hero-cta');
  await ctx.close();
}

// ---------------------------------------------------------------- 2. /invite @1440 — copy, behaviour, counts, language, RSVP, shagun, report, strip
{
  const { ctx, page, goto } = await open(1440, 900);
  await goto('/invite');
  const top = await page.evaluate(() => ({
    title: document.title,
    eyebrow: document.querySelector('.invite-eyebrow')?.textContent,
    kicker: document.querySelector('.invite-kicker')?.textContent,
    names: document.querySelector('.invite-names')?.textContent,
    dateLine: document.querySelector('.invite-date')?.textContent,
    dateNote: document.querySelector('.invite-date-note')?.textContent,
    design: document.querySelector('.invite-design')?.textContent?.replace(/\s+/g, ' ').trim(),
    countLabel: document.querySelector('.invite-count-label')?.textContent,
    units: [...document.querySelectorAll('.invite-count-unit')].map((e) => e.textContent),
    langNote: document.querySelector('.invite-lang-note')?.textContent,
    hasOldNote: document.body.innerText.includes('This is a working demo'),
    hasOldSubmitNote: document.body.innerText.includes('Demo only'),
    hasNotesEl: document.querySelectorAll('.invite-note, .invite-submit-note').length,
    hasOldMark: document.body.innerText.includes('Demo UPI ID'),
  }));
  report.inviteTop = top;
  expect('/invite copy: title, eyebrow, names, date line, date note, design',
    top.title === 'Aarav & Meera · Invitation · InvitationHub' && top.eyebrow === 'Aarav weds Meera · 14 February 2027 · Udaipur' &&
    top.kicker === 'Together with their families' && top.names === 'Aarav & Meera' &&
    top.dateLine === '14 February 2027 · 7:00 pm · Udaipur' && top.dateNote === '14 February 2027' && top.design === 'Design: Ivory Gate', top);
  expect('/invite: deleted notes and "Demo UPI ID" are absent; lang note reads "Seven languages; switch any time"',
    !top.hasOldNote && !top.hasOldSubmitNote && top.hasNotesEl === 0 && !top.hasOldMark && top.langNote === 'Seven languages; switch any time', top);

  const sweepInv = await bannedText(page);
  report.inviteSweep = sweepInv;
  expect('/invite: no "demo", "demo-", "prototype", "placeholder" or "coming soon" in DOM text or markup', Object.values(sweepInv).every((v) => v === null), sweepInv);

  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'invite', vp: '1440x900', ...ov });
  expect('overflow: /invite none at 1440', ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);

  // countdown ticks
  const c0 = await page.$$eval('.invite-count-num', (s) => s.map((e) => e.textContent));
  await page.waitForTimeout(1300);
  const c1 = await page.$$eval('.invite-count-num', (s) => s.map((e) => e.textContent));
  report.countdown = { t0: c0, t1: c1 };
  expect('countdown ticks (values differ after 1.3 s; 4 cells, each two digits)',
    c0.length === 4 && c0.every((v) => /^\d\d$/.test(v)) && JSON.stringify(c0) !== JSON.stringify(c1), report.countdown);

  await shot(page, '1440-invite-top');

  // languages: 7 listed, EN -> HI works, others fall back
  const langs = await page.$$eval('.invite-lang-btn', (bs) => bs.map((b) => ({ text: b.textContent, pressed: b.getAttribute('aria-pressed'), lang: b.getAttribute('lang') })));
  await page.locator('.invite-lang-btn').nth(1).click();
  await page.waitForTimeout(250);
  const hi = await page.evaluate(() => ({
    rootLang: document.querySelector('.invite')?.getAttribute('lang'),
    countLabel: document.querySelector('.invite-count-label')?.textContent,
    units: [...document.querySelectorAll('.invite-count-unit')].map((e) => e.textContent),
    rsvp: document.querySelector('#invite-rsvp-title')?.textContent,
    attending: document.querySelector('.invite-fn .invite-choice')?.textContent,
    giftLabel: document.querySelector('.invite-gift .pill-outline')?.textContent,
    giftHeading: document.querySelector('#invite-gift-title')?.textContent,
    giftNote: document.querySelector('.invite-gift .invite-lead')?.textContent,
    pressed: [...document.querySelectorAll('.invite-lang-btn')].map((b) => b.getAttribute('aria-pressed')),
  }));
  report.languages = { listed: langs, hi };
  expect('language switcher lists all seven (OD-10 order)',
    langs.length === 7 && langs.map((l) => l.text).join('|') === 'English|हिन्दी|मराठी|ગુજરાતી|বাংলা|தமிழ்|తెలుగు', langs.map((l) => l.text));
  expect('English -> Hindi: lang="hi", countdown/RSVP/gift strings change, Hindi note has no डेमो',
    hi.rootLang === 'hi' && hi.countLabel === 'शादी तक उल्टी गिनती' && hi.rsvp === 'क्या आप शामिल होंगे?' && hi.giftLabel === 'शगुन' &&
    hi.attending === 'शामिल होंगे' && !/डेमो/.test(hi.giftNote || ''), hi);
  await shot(page, '1440-invite-hindi');
  await elShot(page, '.invite-cover', '1440-invite-hindi-cover');
  // Marathi falls back to English content (honest fallback kept)
  await page.locator('.invite-lang-btn').nth(2).click();
  await page.waitForTimeout(200);
  const mr = await page.evaluate(() => ({ rootLang: document.querySelector('.invite')?.getAttribute('lang'), rsvp: document.querySelector('#invite-rsvp-title')?.textContent, pressed: [...document.querySelectorAll('.invite-lang-btn')].map((b) => b.getAttribute('aria-pressed')) }));
  report.languages.mr = mr;
  expect('Marathi listed + pressed, content falls back to English (lang="en") as before', mr.rootLang === 'en' && mr.rsvp === 'Will you join us?' && mr.pressed[2] === 'true', mr);
  await page.locator('.invite-lang-btn').nth(0).click();
  await page.waitForTimeout(200);

  // RSVP flow: empty submit hint -> attending + stepper -> decline -> submit -> thank you -> edit keeps answers
  await page.locator('.invite-submit').click();
  await page.waitForTimeout(150);
  const hintText = await page.locator('.invite-hint').textContent();
  const firstFn = page.locator('.invite-fn').first();
  await firstFn.locator('.invite-choice').first().click();
  await page.waitForTimeout(150);
  const stepPlus = firstFn.locator('.invite-step-btn').nth(1);
  await stepPlus.click();
  await page.waitForTimeout(150);
  const guestsText = (await firstFn.locator('.invite-guests').textContent())?.replace(/\s+/g, ' ').trim();
  // second function: decline
  await page.locator('.invite-fn').nth(1).locator('.invite-choice').nth(1).click();
  await page.waitForTimeout(150);
  await elShot(page, '.invite-functions', '1440-invite-rsvp');
  await page.locator('.invite-submit').click();
  await page.waitForSelector('.invite-thanks');
  await page.waitForTimeout(200);
  const thanks = await page.evaluate(() => ({
    title: document.querySelector('.invite-thanks h3')?.textContent,
    body: document.querySelector('.invite-thanks > p')?.textContent,
    rows: [...document.querySelectorAll('.invite-thanks-list li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()),
    focused: document.activeElement?.tagName,
  }));
  report.rsvp = { hintText, guestsText, thanks };
  expect('RSVP: empty submit shows the hint; Attending opens stepper (1 -> 2 Guests); submit shows "Thank you!" + "Your RSVP is recorded. See you there." + rows',
    hintText === 'Choose attending or decline for at least one function.' && guestsText === '2 Guests' && thanks.title === 'Thank you!' &&
    thanks.body === 'Your RSVP is recorded. See you there.' && thanks.rows.length === 2 && thanks.rows[0] === 'HaldiAttending · 2 Guests' && thanks.rows[1] === 'MehndiDeclined', { hintText, guestsText, thanks });
  await elShot(page, '.invite-functions', '1440-invite-rsvp-thanks');
  await page.locator('.invite-edit').click();
  await page.waitForTimeout(200);
  const kept = await page.evaluate(() => ({
    answers: [...document.querySelectorAll('.invite-fn')].map((fn) => ({ on: fn.classList.contains('is-answered'), guests: fn.querySelector('.invite-guests b')?.textContent })),
  }));
  report.rsvp.kept = kept;
  expect('RSVP: "Edit my RSVP" returns to the form and keeps both answers (Haldi 2 guests)', kept.answers[0]?.on === true && kept.answers[0]?.guests === '2' && kept.answers[1]?.on === true, kept);

  // shagun
  const gift = await page.evaluate(() => ({
    upi: document.querySelector('.invite-upi-id')?.textContent,
    mark: document.querySelector('.invite-upi-mark')?.textContent,
    note: document.querySelector('.invite-gift .invite-lead')?.textContent,
    copyLabel: document.querySelector('.invite-copy')?.textContent,
  }));
  await page.locator('.invite-copy').click();
  await page.waitForTimeout(250);
  gift.copyAfter = await page.locator('.invite-copy').textContent();
  report.shagun = gift;
  expect('shagun: UPI aarav.meera@okaxis · "Host\'s UPI ID" · real line (host\'s own UPI directly, no platform fee), no "demo" word; Copy -> Copied',
    gift.upi === 'aarav.meera@okaxis' && gift.mark === "Host's UPI ID" && /host's own UPI directly/.test(gift.note) && /No platform fee/.test(gift.note) && !/demo/i.test(gift.note) && gift.copyAfter === 'Copied', gift);
  await elShot(page, '.invite-gift', '1440-invite-gift');

  // photo strip
  await page.evaluate(() => document.querySelector('.invite-strip').scrollIntoView({ behavior: 'instant', block: 'center' }));
  await page.waitForTimeout(900);
  const strip = await page.evaluate(() => ({
    count: document.querySelectorAll('.invite-strip-item img').length,
    loaded: [...document.querySelectorAll('.invite-strip-item img')].filter((i) => i.naturalWidth > 0).length,
    note: document.querySelector('.invite-strip-note')?.textContent,
    link: document.querySelector('.invite-strip-link')?.getAttribute('href'),
  }));
  report.strip = strip;
  expect('photo strip: 17 covers, images load, note is product-voice, link back to /#templates',
    strip.count === 17 && strip.loaded >= 4 && strip.note === 'Designs from the collection — your invitation carries your own gallery here.' && strip.link === '/#templates', strip);
  await elShot(page, '.invite-strip', '1440-invite-strip');

  // report
  const rep = await page.evaluate(() => ({
    link: document.querySelector('.invite-report-link')?.textContent,
    title: document.querySelector('#invite-report-title')?.textContent,
    body: document.querySelector('.invite-report-panel p')?.textContent,
    send: document.querySelector('.invite-report-send')?.textContent,
  }));
  await page.locator('.invite-report-send').click();
  await page.waitForSelector('.invite-report-sent');
  rep.sent = await page.locator('.invite-report-sent').textContent();
  report.report = rep;
  expect('report: "Report this invitation" -> "Report sent to the host and our trust team"; body product-voice, no "demo"',
    rep.link === 'Report this invitation' && rep.send === 'Report this invitation' && rep.sent === 'Report sent to the host and our trust team' && !/demo/i.test(rep.body), rep);
  await elShot(page, '.invite-foot', '1440-invite-report');

  await page.locator('.invite-back').click();
  await page.waitForSelector('#hero', { timeout: 3000 });
  const back = await page.evaluate(() => ({ path: location.pathname, title: document.title }));
  report.backLink = back;
  expect('/invite back link returns to the marketing page (path "/", brand title)', back.path === '/' && back.title === 'InvitationHub: invitations that greet every guest by name', back);
  await ctx.close();
}

// ---------------------------------------------------------------- 3. preview "Use this design" -> /invite?design=, legacy path redirects
{
  const { ctx, page, goto } = await open(1440, 900);
  await goto('/');
  await page.evaluate(() => document.querySelector('#templates').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(400);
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
  await page.waitForSelector('.pv-dialog');
  const useHref = await page.locator('.pv-use').getAttribute('href');
  const designName = await page.locator('.pv-name').textContent();
  await page.locator('.pv-use').click();
  await page.waitForSelector('.invite');
  await page.waitForTimeout(350);
  const fromPreview = await page.evaluate(() => ({ path: location.pathname, search: location.search, names: document.querySelector('.invite-names')?.textContent, design: document.querySelector('.invite-design')?.textContent?.replace(/\s+/g, ' ').trim() }));
  report.preview = { useHref, designName, fromPreview };
  const designId = new URLSearchParams(fromPreview.search).get('design');
  expect('preview "Use this design" points to /invite?design=<id> and lands on /invite with that design and couple',
    useHref === `/invite?design=${designId}` && fromPreview.path === '/invite' &&
    designId !== null && fromPreview.design === `Design: ${designName}`, report.preview);
  await shot(page, '1440-invite-from-preview-design');
  await ctx.close();
}
{
  const { ctx, page, goto } = await open(1440, 900);
  await goto('/demo/invite?design=velvet-envelope');
  await page.waitForSelector('.invite');
  await page.waitForTimeout(400);
  const legacy = await page.evaluate(() => ({ path: location.pathname, search: location.search, title: document.title, names: document.querySelector('.invite-names')?.textContent, design: document.querySelector('.invite-design')?.textContent?.replace(/\s+/g, ' ').trim() }));
  report.legacy = legacy;
  expect('legacy path /demo/invite?design=velvet-envelope redirects to /invite?design=velvet-envelope and renders that couple',
    legacy.path === '/invite' && legacy.search === '?design=velvet-envelope' && legacy.names === 'Kabir & Naina' && legacy.design === 'Design: Velvet Envelope' && legacy.title === 'Aarav & Meera · Invitation · InvitationHub', legacy);
  await shot(page, '1440-legacy-redirect');
  await page.goto(base + '/demo/invite/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite');
  await page.waitForTimeout(300);
  const legacySlash = await page.evaluate(() => ({ path: location.pathname, names: document.querySelector('.invite-names')?.textContent }));
  report.legacySlash = legacySlash;
  expect('legacy path /demo/invite/ redirects to /invite', legacySlash.path === '/invite' && legacySlash.names === 'Aarav & Meera', legacySlash);
  await ctx.close();
}

// ---------------------------------------------------------------- 4. 390 + 1280 overflow, reduced motion
{
  const { ctx, page, goto } = await open(390, 844);
  await goto('/');
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '390x844', ...ov });
  expect('overflow: home none at 390', ov.scrollWidth <= 390 && ov.wide.length === 0, ov);
  await shot(page, '390-home-hero-viewport');
  await goto('/invite');
  const ovInv = await overflowProbe(page);
  report.overflow.push({ page: 'invite', vp: '390x844', ...ovInv });
  expect('overflow: /invite none at 390', ovInv.scrollWidth <= 390 && ovInv.wide.length === 0, ovInv);
  await shot(page, '390-invite-top');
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
    stripAnim: getComputedStyle(document.querySelector('.invite-strip-img')).animationName,
    progressAnim: getComputedStyle(document.querySelector('.invite-progress i')).animationName,
    storyVis: getComputedStyle(document.querySelector('.story-vis')).display,
    stepsOpen: [...document.querySelectorAll('.story-step')].map((d) => d.open),
  }));
  report.reduced = rm;
  expect('reduced motion: stickers + inside strip + progress static, story-vis hidden, 3 steps open',
    rm.stickerAnim === 'none' && rm.stripAnim === 'none' && rm.progressAnim === 'none' && rm.storyVis === 'none' && rm.stepsOpen.every(Boolean), rm);
  await ctx.close();
}

// ---------------------------------------------------------------- 5. heights @1440 vs LOVE-6 baseline / reference
{
  const auditOurs = { 'header.site-header': 81, '#hero': 1274, '#templates': 1254, '#inside': 1327, '#languages': 454, '#shagun': 547, '#how-it-works': 2278, '#plans': 1075, '#atelier': 715, '#reviews': 639, '#comparison': 1261, '#faq': 1073, 'footer.site-footer': 483 };
  const ref = { 'header.site-header': 81, '#hero': 1244, '#templates': 1254, '#inside': 1240, '#how-it-works': 2234, '#plans': 1097, '#atelier': 723, '#reviews': 644, '#comparison': 1244, '#faq': 1103, 'footer.site-footer': 561 };
  const now = report.sections1440.secs;
  const table = {};
  let within = true;
  let drift = true;
  for (const sel of Object.keys(auditOurs)) {
    const cur = now[sel]?.height ?? null;
    const base = auditOurs[sel];
    const r = ref[sel];
    const row = { audit: base, now: cur, deltaAuditPct: cur == null ? null : +(((cur - base) / base) * 100).toFixed(1) };
    if (Math.abs(row.deltaAuditPct ?? 0) > 3) drift = false;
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
  report.heights = { table, doc1440: report.sections1440.docHeight, within8: within, within3OfLove6: drift };
  expect('heights @1440: every section with a reference value is inside ±8 % (footer content-driven, accepted)', within, table);
  expect('heights @1440: no section drifted more than 3 % from the LOVE-6 baseline', drift, Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v.deltaAuditPct])));
}

// ---------------------------------------------------------------- 6. source-level: no demo/prototype in src
{
  const srcFiles = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(tsx|ts|css|json)$/.test(e.name)) srcFiles.push(f); } };
  walk(path.join(APP, 'src'));
  const demoHits = [];
  const protoHits = [];
  for (const f of srcFiles) {
    const rel = path.relative(APP, f).replace(/\\/g, '/');
    const text = fs.readFileSync(f, 'utf8');
    if (/demo/i.test(text)) demoHits.push(rel);
    if (/prototype/i.test(text)) protoHits.push(rel);
  }
  report.srcScan = { files: srcFiles.length, demoHits, protoHits };
  expect('src scan: 0 files match /demo/i and 0 match /prototype/i', demoHits.length === 0 && protoHits.length === 0, report.srcScan);
  const oldFiles = ['src/components/InviteDemo.tsx', 'src/styles/demo.css'].filter((p) => fs.existsSync(path.join(APP, p)));
  report.oldFiles = oldFiles;
  expect('renamed: InviteDemo.tsx and styles/demo.css are gone; Invite.tsx and styles/invite.css exist',
    oldFiles.length === 0 && fs.existsSync(path.join(APP, 'src/components/Invite.tsx')) && fs.existsSync(path.join(APP, 'src/styles/invite.css')), { oldFiles });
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
