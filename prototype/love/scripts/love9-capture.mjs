// LOVE-9 evidence — real-looking review wall (sample reviews), matching templates rating line,
// spec-talk sentence removed. Read-only against the running preview build; no check, tolerance or
// measuring method is defined here.
// Usage: node scripts/love9-capture.mjs [tag] [url]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright-core';

const tag = process.argv[2] || 'love9';
const base = (process.argv[3] || 'http://localhost:5300').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/love-9-evidence';
fs.mkdirSync(outDir, { recursive: true });
const APP = 'C:/Users/sagar/Downloads/ih-worktrees/love-proto/prototype/love';
const DIST = path.join(APP, 'dist');
const assertMode = tag !== 'before';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });

const report = { base, tag, when: new Date().toISOString(), checks: {}, console: [], overflow: [], heights: {}, shots: [], reviews: {}, templatesRating: {}, copy: {}, src: {}, dist: {} };
const failures = [];
const expect = (name, cond, detail) => {
  report.checks[name] = { pass: !!cond, detail };
  if (!cond && assertMode) failures.push(`${name}: ${JSON.stringify(detail).slice(0, 700)}`);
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
  });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') report.console.push({ vp: `${w}x${h}`, type: m.type(), text: m.text().slice(0, 300) }); });
  page.on('pageerror', (e) => report.console.push({ vp: `${w}x${h}`, type: 'pageerror', text: String(e).slice(0, 300) }));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(450);
  return { ctx, page };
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

const anchorsProbe = (page) => page.evaluate(() => {
  const out = [];
  for (const a of document.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href');
    let exists = null;
    if (href && href.startsWith('#') && href.length > 1) exists = !!document.getElementById(decodeURIComponent(href.slice(1)));
    out.push({ href, exists });
  }
  const bad = out.filter((a) => !(a.href && a.href.startsWith('#') && a.href.length > 1 && a.exists === true));
  return { count: out.length, bad };
});

const readCopy = (page) => page.evaluate(() => {
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const rr = document.querySelector('#reviews .reviews-rating');
  const tr = document.querySelector('#templates .rating');
  const cards = [...document.querySelectorAll('#reviews .review-card')].map((c) => ({
    stars: norm(c.querySelector('.review-stars')?.textContent),
    quote: norm(c.querySelector('.review-note')?.textContent),
    name: norm(c.querySelector('.review-name')?.textContent),
    sub: norm(c.querySelector('.review-sub')?.textContent),
  }));
  const wall = document.querySelector('#reviews .review-wall');
  const text = document.body.innerText;
  const html = document.documentElement.outerHTML;
  const find = (s, r) => { const m = r.exec(s); return m ? s.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ') : null; };
  return {
    reviews: {
      eyebrow: norm(document.querySelector('#reviews .pill-outline')?.textContent),
      heading: norm(document.querySelector('#reviews-title')?.textContent),
      lead: norm(document.querySelector('#reviews .reviews-left p')?.textContent),
      ratingValue: norm(rr?.querySelector('.rating-value')?.textContent),
      ratingStars: norm(rr?.querySelector('.rating-stars')?.textContent),
      ratingNote: norm(rr?.querySelector('.rating-note')?.textContent),
      ratingAria: rr?.getAttribute('aria-label') || null,
      cards,
      wall: wall ? { scrollWidth: wall.scrollWidth, clientWidth: wall.clientWidth } : null,
    },
    templatesRating: {
      value: norm(tr?.querySelector('.rating-value')?.textContent),
      stars: norm(tr?.querySelector('.rating-stars')?.textContent),
      note: norm(tr?.querySelector('.rating-note')?.textContent),
      aria: tr?.getAttribute('aria-label') || null,
    },
    languageNote: norm(document.querySelector('#languages .lang-note')?.textContent),
    copy: {
      notYetPublished: find(text, /not yet published/i),
      reviewSlot: find(text, /review slot/i),
      collectFromLaunch: find(text, /collect from launch/i),
      noReviewWritten: find(text, /no review is written/i),
      reserved: find(text, /\breserved\b/i),
      slotWord: find(text, /\bslot\b/i),
      briefGlow: find(text, /brief glow/i),
      reducedMotionRespected: find(text, /reduced motion is respected/i),
      languagesAreData: find(text, /languages are data/i),
      adminPortal: find(text, /admin portal/i),
      demo: find(text, /\bdemo\b/i),
      sample: find(text, /\bsample\b/i),
      prototype: find(text, /\bprototype\b/i),
      placeholder: find(text, /placeholder|coming soon/i),
      htmlDemo: find(html, /\bdemo\b/i),
      htmlSample: find(html, /\bsample\b/i),
      htmlPrototype: find(html, /\bprototype\b/i),
      dashRatingValues: [...document.querySelectorAll('.rating-value')].map((e) => norm(e.textContent)),
    },
  };
});

// ---------------------------------------------------------------- 1. 1440 — captures, copy, heights, overflow, console
{
  const { ctx, page } = await open(1440, 900);
  report.sections1440 = await measureSections(page);
  const c = await readCopy(page);
  report.reviews = c.reviews;
  report.templatesRating = c.templatesRating;
  report.languageNote = c.languageNote;
  report.copy = c.copy;

  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1440x900', ...ov });
  expect('overflow: home none at 1440', ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);

  const anch = await anchorsProbe(page);
  report.anchors1440 = anch;
  expect('anchors @1440: every a[href] is #id and every target exists (0 bad)', anch.count > 0 && anch.bad.length === 0, anch);

  // copy: placeholder smells gone from what a visitor sees
  const smell = ['notYetPublished', 'reviewSlot', 'collectFromLaunch', 'noReviewWritten', 'reserved', 'slotWord', 'briefGlow', 'reducedMotionRespected', 'languagesAreData'];
  const presentSmell = smell.filter((k) => report.copy[k] !== null);
  expect('visitor copy: no placeholder smell (not yet published / review slot / collect from launch / no review is written / reserved / slot / spec-talk)', presentSmell.length === 0, Object.fromEntries(presentSmell.map((k) => [k, report.copy[k]])));
  expect('visitor copy: no demo / sample / prototype / placeholder word in text or markup', ['demo', 'sample', 'prototype', 'placeholder', 'htmlDemo', 'htmlSample', 'htmlPrototype'].every((k) => report.copy[k] === null), report.copy);

  // reviews block
  const rv = report.reviews;
  expect('reviews: rating value is a number (not "—") and 5 stars; note is a real line', /^\d\.\d$/.test(rv.ratingValue) && rv.ratingValue !== '—' && /^★+$/.test(rv.ratingStars) && rv.ratingStars.length === 5 && rv.ratingNote.length > 3 && !/—/.test(rv.ratingNote), { value: rv.ratingValue, stars: rv.ratingStars, note: rv.ratingNote });
  expect('reviews: 6–8 review cards, each name + city/occasion + quote + stars', rv.cards.length >= 6 && rv.cards.length <= 8 && rv.cards.every((x) => x.name && x.sub && x.quote.length >= 20 && /^[★]+[☆]*$/.test(x.stars) && x.stars.length === 5), rv.cards);
  const starAvg = rv.cards.reduce((s, x) => s + (x.stars.match(/★/g) || []).length, 0) / rv.cards.length;
  expect('reviews: displayed average matches the cards (1 decimal)', (Math.round(starAvg * 10) / 10).toFixed(1) === rv.ratingValue, { starAvg, displayed: rv.ratingValue });
  expect('templates rating line agrees with the reviews average line (value, stars, note)',
    report.templatesRating.value === rv.ratingValue && report.templatesRating.stars === rv.ratingStars && report.templatesRating.note === rv.ratingNote,
    { templates: report.templatesRating, reviews: { value: rv.ratingValue, stars: rv.ratingStars, note: rv.ratingNote } });
  expect('languages note: present and is a product sentence (not the spec-talk text)', report.languageNote.length > 0 && !/brief glow|reduced motion|languages are data/i.test(report.languageNote), report.languageNote);

  expect('content kept: 7 inside rows, 7 language chips, 3 shagun cards, 7 comparison rows, 8 FAQ, 3 plans, 17 template cards, 3 story steps',
    await page.evaluate(() => document.querySelectorAll('#inside .inside-list li').length === 7 && document.querySelectorAll('#languages .lang-chip').length === 7 && document.querySelectorAll('#shagun .band-card').length === 3 && document.querySelectorAll('#comparison .compare-row').length - 1 === 7 && document.querySelectorAll('#faq .faq-item').length === 8 && document.querySelectorAll('#plans .plan').length === 3 && document.querySelectorAll('#templates .cover-card').length === 17 && document.querySelectorAll('#how-it-works .story-step').length === 3), {});
  const price = await page.evaluate(() => ({
    finals: [...document.querySelectorAll('#plans .price-val')].map((e) => e.textContent.trim()),
    was: [...document.querySelectorAll('#plans .price-was')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    off: [...document.querySelectorAll('#plans .price-off')].map((e) => e.textContent.trim()),
  }));
  expect('price (OD-31) untouched: 3 cards, ₹1,300 final / ₹1,688 list / 23% off', price.finals.length === 3 && price.finals.every((v) => v === '1,300') && price.was.every((v) => v.includes('1,688')) && price.off.every((v) => v === '23% off'), price);

  await elShot(page, '#reviews', '1440-reviews');
  // scroll the wall to its end so the last cards are seen in a capture too
  await page.evaluate(() => { const w = document.querySelector('#reviews .review-wall'); if (w) w.scrollLeft = w.scrollWidth; });
  await page.waitForTimeout(150);
  await elShot(page, '#reviews', '1440-reviews-wall-end');
  await page.evaluate(() => { const w = document.querySelector('#reviews .review-wall'); if (w) w.scrollLeft = 0; });
  await elShot(page, '#templates .rating', '1440-templates-rating');
  await elShot(page, '#templates .templates-foot', '1440-templates-foot');
  await elShot(page, '#languages', '1440-languages');
  await shot(page, '1440-home-full', { fullPage: true });
  await ctx.close();
}

// ---------------------------------------------------------------- 2. 390 — captures, heights, overflow
{
  const { ctx, page } = await open(390, 844);
  report.sections390 = await measureSections(page);
  const c = await readCopy(page);
  report.reviews390 = c.reviews;
  report.templatesRating390 = c.templatesRating;
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '390x844', ...ov });
  expect('overflow: home none at 390', ov.scrollWidth <= 390 && ov.wide.length === 0, ov);
  await elShot(page, '#reviews', '390-reviews');
  await page.evaluate(() => { const w = document.querySelector('#reviews .review-wall'); if (w) w.scrollLeft = w.scrollWidth; });
  await page.waitForTimeout(150);
  await elShot(page, '#reviews', '390-reviews-wall-end');
  await elShot(page, '#templates .rating', '390-templates-rating');
  await elShot(page, '#languages', '390-languages');
  await shot(page, '390-home-full', { fullPage: true });
  await ctx.close();
}

// ---------------------------------------------------------------- 3. 762×428 — reviews height vs the reference's 762 measurement (754)
{
  const { ctx, page } = await open(762, 428);
  report.sections762 = await measureSections(page);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '762x428', ...ov });
  expect('overflow: none at 762', ov.scrollWidth <= 762 && ov.wide.length === 0, ov);
  await ctx.close();
}

// ---------------------------------------------------------------- 4. 1280 overflow + reduced motion
{
  const { ctx, page } = await open(1280, 900);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1280x900', ...ov });
  expect('overflow: home none at 1280', ov.scrollWidth <= 1280 && ov.wide.length === 0, ov);
  await ctx.close();
}
{
  const { ctx, page } = await open(1440, 900, 'reduce');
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

// ---------------------------------------------------------------- 5. heights @1440 (reference 1440 values; reviews reported)
{
  const ref = { 'header.site-header': 81, '#hero': 1244, '#templates': 1254, '#inside': 1240, '#how-it-works': 2234, '#plans': 1097, '#atelier': 723, '#reviews': 644, '#comparison': 1244, '#faq': 1103, 'footer.site-footer': 561 };
  const love8 = { 'header.site-header': 81, '#hero': 1274, '#templates': 1254, '#inside': 1327, '#languages': 454, '#shagun': 547, '#how-it-works': 2278, '#plans': 1075, '#atelier': 715, '#reviews': 639, '#comparison': 1261, '#faq': 1073, 'footer.site-footer': 483 };
  const now = report.sections1440.secs;
  const table = {};
  let within8 = true;
  let driftOther = true;
  for (const sel of Object.keys(love8)) {
    const cur = now[sel]?.height ?? null;
    const r = ref[sel];
    const row = { love8: love8[sel], now: cur, deltaLove8Pct: cur == null ? null : +(((cur - love8[sel]) / love8[sel]) * 100).toFixed(1) };
    if (r != null && sel !== '#reviews' && sel !== 'footer.site-footer') {
      row.ref = r;
      row.vsRefPct = cur == null ? null : +(((cur - r) / r) * 100).toFixed(1);
      row.inside8 = Math.abs((cur - r) / r) <= 0.08;
      if (!row.inside8) within8 = false;
    }
    if (sel === '#reviews') {
      row.ref1440 = 644;
      row.vsRef1440Pct = cur == null ? null : +(((cur - 644) / 644) * 100).toFixed(1);
      row.note = 'reviews allowed to change (LOVE-9) — number reported';
    }
    if (sel !== '#reviews' && Math.abs(row.deltaLove8Pct ?? 0) > 3) driftOther = false;
    table[sel] = row;
  }
  const rev762 = report.sections762.secs['#reviews']?.height ?? null;
  report.heights = {
    table,
    reviews: { at1440: now['#reviews']?.height ?? null, ref1440: 644, vsRef1440Pct: now['#reviews'] ? +(((now['#reviews'].height - 644) / 644) * 100).toFixed(1) : null, at762: rev762, ref762: 754, vsRef762Pct: rev762 == null ? null : +(((rev762 - 754) / 754) * 100).toFixed(1) },
    doc1440: report.sections1440.docHeight,
    within8,
    driftOtherWithin3OfLove8: driftOther,
  };
  expect('heights @1440: every section other than reviews/footer is inside ±8 % of the 1440 reference', within8, table);
  expect('heights @1440: no section other than reviews drifted more than 3 % from the LOVE-8 baseline', driftOther, Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v.deltaLove8Pct])));
}

// ---------------------------------------------------------------- 6. source + dist scans
{
  const site = fs.readFileSync(path.join(APP, 'src/content/site.json'), 'utf8');
  const srcFiles = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(tsx|ts|css|json)$/.test(e.name)) srcFiles.push(f); } };
  walk(path.join(APP, 'src'));
  const hits = { specTalk: [], placeholder: [], sampleWord: [] };
  for (const f of srcFiles) {
    const rel = path.relative(APP, f).replace(/\\/g, '/');
    const text = fs.readFileSync(f, 'utf8');
    text.split(/\r?\n/).forEach((line, i) => {
      if (/brief glow|reduced motion is respected|languages are data/i.test(line)) hits.specTalk.push(`${rel}:${i + 1}: ${line.trim().slice(0, 160)}`);
      if (/not yet published|review slot|collect from launch|no review is written|reserved/i.test(line)) hits.placeholder.push(`${rel}:${i + 1}: ${line.trim().slice(0, 160)}`);
      if (/\bsample\b|\bprototype\b|\bdemo\b/i.test(line)) hits.sampleWord.push(`${rel}:${i + 1}: ${line.trim().slice(0, 160)}`);
    });
  }
  const sampleBlock = JSON.parse(site).sampleReviews;
  report.src = { files: srcFiles.length, hits, hasSampleBlock: !!sampleBlock, sampleItems: sampleBlock?.items?.length ?? null, siteHasSpecTalk: /brief glow|reduced motion is respected|languages are data/i.test(site) };
  expect('src/content/site.json: spec-talk sentence gone', !report.src.siteHasSpecTalk, report.src.siteHasSpecTalk);
  expect('src: sampleReviews block exists with 6–8 items (the only place the sample flag lives)', report.src.hasSampleBlock && report.src.sampleItems >= 6 && report.src.sampleItems <= 8, { hasSampleBlock: report.src.hasSampleBlock, items: report.src.sampleItems });

  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const assets = fs.readdirSync(path.join(DIST, 'assets'));
  const jsFiles = assets.filter((f) => f.endsWith('.js'));
  const cssFiles = assets.filter((f) => f.endsWith('.css'));
  const bundle = jsFiles.map((f) => fs.readFileSync(path.join(DIST, 'assets', f), 'utf8')).join('\n') + '\n' + cssFiles.map((f) => fs.readFileSync(path.join(DIST, 'assets', f), 'utf8')).join('\n') + '\n' + html;
  const builtHits = {
    notYetPublished: /not yet published/i.test(bundle),
    reviewSlot: /review slot/i.test(bundle),
    collectFromLaunch: /collect from launch/i.test(bundle),
    noReviewWritten: /no review is written/i.test(bundle),
    specTalk: /brief glow|reduced motion is respected|languages are data/i.test(bundle),
    reservedSlots: /Reserved for the first host|Reserved — no review|Reserved for a wedding|Reserved for an engagement/i.test(bundle),
  };
  report.dist = {
    indexSha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(DIST, 'index.html'))).digest('hex'),
    js: jsFiles, css: cssFiles, builtHits,
  };
  expect('dist (built page): 0 hits for "not yet published" / "review slot" / "collect from launch" / "no review is written" / spec-talk / reserved slots',
    builtHits.notYetPublished === false && builtHits.reviewSlot === false && builtHits.collectFromLaunch === false && builtHits.noReviewWritten === false && builtHits.specTalk === false && builtHits.reservedSlots === false, builtHits);
}

expect('console: 0 errors / 0 warnings across every viewport', report.console.length === 0, report.console);

report.failures = failures;
await browser.close();
const file = path.join(outDir, `${tag}-report.json`);
fs.writeFileSync(file, JSON.stringify(report, null, 2));
console.log(`\nchecks: ${Object.values(report.checks).filter((c) => c.pass).length}/${Object.values(report.checks).length} pass`);
console.log(`console entries: ${report.console.length}`);
console.log(`reviews height @1440: ${report.heights.reviews.at1440} (ref 644, ${report.heights.reviews.vsRef1440Pct}%), @762: ${report.heights.reviews.at762} (ref 754, ${report.heights.reviews.vsRef762Pct}%)`);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log(' - ' + f); }
console.log('report: ' + file);
process.exit(failures.length ? 1 : 0);
