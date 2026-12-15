// HYGIENE-1 evidence — LAUD-10 (MANIFEST.md kept in public/art, excluded from dist, 404 on preview)
// and P-20 (hard-coded component literals moved to site.json with no behaviour change).
// Read-only against the running preview build; no check, tolerance or measuring method is defined here.
// Usage: node scripts/hygiene1-capture.mjs [tag] [url]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright-core';

const tag = process.argv[2] || 'hygiene1';
const base = (process.argv[3] || 'http://localhost:5311').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/hygiene1-evidence';
fs.mkdirSync(outDir, { recursive: true });
const APP = 'C:/Users/sagar/Downloads/ih-worktrees/love-proto/prototype/love';
const DIST = path.join(APP, 'dist');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });

const report = { base, tag, when: new Date().toISOString(), checks: {}, console: [], overflow: [], heights: {}, http: {}, files: {}, p20: {}, dom: {}, shots: [] };
const failures = [];
const expect = (name, cond, detail) => {
  report.checks[name] = { pass: !!cond, detail };
  if (!cond) failures.push(`${name}: ${JSON.stringify(detail).slice(0, 900)}`);
};
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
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

// ---------------------------------------------------------------- 1. HTTP — manifest not served; SPA routes intact
{
  const distHtml = fs.readFileSync(path.join(DIST, 'index.html'));
  const distSha = sha256(distHtml);
  const get = async (p) => {
    const r = await fetch(base + p);
    const body = Buffer.from(await r.arrayBuffer());
    return { status: r.status, type: r.headers.get('content-type') || '', body, sha: sha256(body) };
  };
  const root = await get('/');
  const man = await get('/art/MANIFEST.md');
  const logo = await get('/art/logo.svg');
  const cover = await get('/art/covers/01.jpg');
  const invite = await get('/invite');
  const unknown = await get('/some-unknown-path');
  const entry = /<script[^>]+src="\/(assets\/[^"]+\.js)"/.exec(distHtml.toString('utf8'))?.[1] || '';
  const js = entry ? await get('/' + entry) : { status: 0 };
  report.http = {
    distIndexSha256: distSha,
    root: { status: root.status, type: root.type, sameAsDist: root.sha === distSha },
    manifest: { status: man.status, type: man.type, bytes: man.body.length, bodyStart: man.body.toString('utf8').slice(0, 40), hasManifestMarker: /ART-1B|loveinvite/i.test(man.body.toString('utf8')) },
    logo: { status: logo.status, type: logo.type },
    cover: { status: cover.status, type: cover.type },
    entry: { path: entry, status: js.status },
    invite: { status: invite.status, type: invite.type, samePage: invite.sha === distSha },
    unknown: { status: unknown.status, type: unknown.type, samePage: unknown.sha === distSha },
  };
  expect('preview / is 200 html and byte-equal to dist/index.html', root.status === 200 && root.type.startsWith('text/html') && root.sha === distSha, report.http.root);
  expect('preview /art/MANIFEST.md returns 404 (not served)', man.status === 404 && !report.http.manifest.hasManifestMarker, report.http.manifest);
  expect('preview static art + entry JS still served (logo 200, cover 200, entry 200)', logo.status === 200 && cover.status === 200 && js.status === 200, { logo: logo.status, cover: cover.status, entry: js.status });
  expect('preview SPA fallback intact (/invite and an unknown path render the page, 200 html)', invite.status === 200 && invite.sha === distSha && unknown.status === 200 && unknown.sha === distSha, { invite: invite.status, unknown: unknown.status });
}

// ---------------------------------------------------------------- 2. files — manifest in repo, out of dist
{
  const pubMan = path.join(APP, 'public/art/MANIFEST.md');
  const distMan = path.join(DIST, 'art/MANIFEST.md');
  const pubText = fs.existsSync(pubMan) ? fs.readFileSync(pubMan, 'utf8') : '';
  const listFiles = (dir) => {
    const out = [];
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else out.push(path.relative(dir, f).replace(/\\/g, '/')); } };
    if (fs.existsSync(dir)) walk(dir);
    return out.sort();
  };
  const pubArt = listFiles(path.join(APP, 'public/art'));
  const distArt = listFiles(path.join(DIST, 'art'));
  const distFiles = listFiles(DIST);
  const missingInDist = pubArt.filter((f) => f !== 'MANIFEST.md').filter((f) => !distArt.includes(f));
  const sizeMismatch = pubArt.filter((f) => f !== 'MANIFEST.md' && distArt.includes(f)).filter((f) => fs.statSync(path.join(APP, 'public/art', f)).size !== fs.statSync(path.join(DIST, 'art', f)).size);
  const mdInDist = distFiles.filter((f) => /\.md$/i.test(f));
  report.files = {
    publicManifest: { exists: fs.existsSync(pubMan), sha256: fs.existsSync(pubMan) ? sha256(fs.readFileSync(pubMan)) : null, hasMarker: /# ART-1B/.test(pubText), lines: pubText.split('\n').length },
    distManifestExists: fs.existsSync(distMan),
    publicArtFiles: pubArt.length,
    distArtFiles: distArt.length,
    distFiles,
    mdInDist,
    missingInDist,
    sizeMismatch,
  };
  expect('public/art/MANIFEST.md still in the repo (unchanged sha256 62bb130b…37df)', fs.existsSync(pubMan) && report.files.publicManifest.sha256 === '62bb130b9ef070b61e16fd9ab8bd9927f099877cf934d38840dd417a5ade37df' && report.files.publicManifest.hasMarker, report.files.publicManifest);
  expect('dist/art/MANIFEST.md is not in the build', !fs.existsSync(distMan) && mdInDist.length === 0, { distManifestExists: fs.existsSync(distMan), mdInDist });
  expect('dist/art carries the other 52 art files (names + sizes match public/art)', distArt.length === 52 && pubArt.length === 53 && missingInDist.length === 0 && sizeMismatch.length === 0, { pubArt: pubArt.length, distArt: distArt.length, missingInDist, sizeMismatch });
}

// ---------------------------------------------------------------- 3. P-20 source scan — literals gone from components, in site.json, index.html meta injected
{
  const src = (rel) => fs.readFileSync(path.join(APP, rel), 'utf8');
  const moved = {
    'src/components/Story.tsx': ['A design for every function', 'Your brief', 'Saved automatically', 'Aarav &amp; Meera', '14–16 February 2027', 'Udaipur', '3 photos · one song', 'Your draft is ready.', 'Review it privately before anyone else sees it.', 'Approve', 'Request changes', 'Wedding guests', 'WhatsApp', 'invitationhub · one link', 'Joyfully accepts', 'Your RSVPs', '● Live', 'Regretfully declines', '>Classic<', '>Signature<', '>Atelier<'],
    'src/components/Plans.tsx': ['₹', 'List price', '% off', '1,300', '1,688', '23%'],
    'src/components/Footer.tsx': ['Talk to us'],
    'src/components/Comparison.tsx': ['Feature', 'Printed card compared with'],
    'src/components/Header.tsx': ['"Primary"', 'Open menu', 'Close menu', '"Menu"', ' home`'],
    'src/components/Hero.tsx': ['A lace invitation inside a phone frame', 'Pause the floating artwork', 'Resume the floating artwork'],
    'src/components/Inside.tsx': ['A wedding invitation scrolling inside a phone'],
    'src/components/Templates.tsx': ['invitation cover', 'Template collection.', 'Preview design', 'Rated $'],
    'src/components/Reviews.tsx': ['Rated $'],
    'src/lib/price.ts': ['₹'],
  };
  const hits = {};
  for (const [rel, list] of Object.entries(moved)) {
    const t = src(rel);
    const found = list.filter((s) => t.includes(s));
    if (found.length) hits[rel] = found;
  }
  const site = JSON.parse(src('src/content/site.json'));
  const htmlSrc = src('index.html');
  const htmlDist = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  report.p20 = {
    componentLiteralHits: hits,
    siteKeys: {
      visualLabels: site.story.visualLabels,
      briefFields: site.story.visuals.brief.fields,
      chatRows: site.story.visuals.chat.rsvpRows,
      currencySymbol: site.plans.currencySymbol,
      listPriceLabel: site.plans.listPriceLabel,
      offLabel: site.plans.offLabel,
      contactLabel: site.footer.contactLabel,
      comparisonFeature: site.comparison.featureLabel,
      comparisonTableAria: site.comparison.tableAria,
      headerAria: site.header.aria,
      heroAlt: site.hero.alt,
      heroAria: site.hero.aria,
      insideAlt: site.inside.alt,
      templatesAria: site.templates.aria,
      reviewsAria: site.reviews.aria,
    },
    indexHtml: {
      sourceHasPlaceholders: ['%SITE_TITLE%', '%SITE_DESCRIPTION%', '%SITE_NOSCRIPT%'].every((p) => htmlSrc.includes(p)),
      sourceHasTitleLiteral: htmlSrc.includes('invitations that greet every guest by name'),
      sourceHasDescriptionLiteral: htmlSrc.includes('Pick a design, make it yours'),
      sourceHasNoscriptLiteral: htmlSrc.includes('needs JavaScript to show this page'),
      distResolved: htmlDist.includes(`<title>${site.brand.metaTitle}</title>`) && htmlDist.includes(`content="${site.brand.metaDescription}"`) && htmlDist.includes(`<noscript>${site.brand.noscript}</noscript>`),
      distPlaceholderLeft: /%SITE_(TITLE|DESCRIPTION|NOSCRIPT)%/.test(htmlDist),
    },
  };
  expect('P-20: none of the moved literals remain in the named components / price.ts', Object.keys(hits).length === 0, hits);
  expect('P-20: moved copy lives in site.json (story visuals, plans symbol/labels, footer, comparison, header, hero, inside, templates, reviews aria)', report.p20.siteKeys.briefFields.length === 4 && report.p20.siteKeys.chatRows.length === 3 && report.p20.siteKeys.currencySymbol === '₹' && report.p20.siteKeys.listPriceLabel === 'List price' && report.p20.siteKeys.offLabel === '{discount}% off' && report.p20.siteKeys.contactLabel === 'Talk to us' && report.p20.siteKeys.comparisonFeature === 'Feature', report.p20.siteKeys);
  expect('P-20: index.html source carries placeholders only; dist resolves title/meta/noscript from site.json', report.p20.indexHtml.sourceHasPlaceholders && !report.p20.indexHtml.sourceHasTitleLiteral && !report.p20.indexHtml.sourceHasDescriptionLiteral && !report.p20.indexHtml.sourceHasNoscriptLiteral && report.p20.indexHtml.distResolved && !report.p20.indexHtml.distPlaceholderLeft, report.p20.indexHtml);
}

// ---------------------------------------------------------------- browser helpers
const open = async (w, h, reduced = 'no-preference') => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: reduced });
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
    out[sel] = { top: Math.round(r.top + window.scrollY), height: Math.round(r.height * 100) / 100 };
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

// ---------------------------------------------------------------- 4. 1440 — DOM, aria/alt, words, anchors, heights, captures
{
  const { ctx, page } = await open(1440, 900);
  report.sections1440 = await measureSections(page);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1440x900', ...ov });
  expect('overflow: none at 1440', ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);

  report.dom = await page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const q = (sel) => document.querySelector(sel);
    const attr = (sel, a) => q(sel)?.getAttribute(a) ?? null;
    const text = document.body.innerText;
    const html = document.documentElement.outerHTML;
    const wordRe = { demo: /\bdemo\b/gi, prototype: /\bprototype\b/gi, sample: /\bsample\b/gi, placeholder: /\bplaceholder\b|\bcoming soon\b/gi };
    const words = {};
    for (const [k, re] of Object.entries(wordRe)) words[k] = (text.match(re) || []).length + (html.match(re) || []).length;
    return {
      title: document.title,
      metaDescription: attr('meta[name="description"]', 'content'),
      noscript: norm(q('noscript')?.textContent),
      words,
      anchors: (() => {
        const all = [...document.querySelectorAll('a[href]')];
        const bad = all.filter((a) => { const h = a.getAttribute('href'); return !(h && h.startsWith('#') && h.length > 1 && document.getElementById(decodeURIComponent(h.slice(1)))); });
        return { count: all.length, bad: bad.map((a) => a.getAttribute('href')) };
      })(),
      price: {
        finals: [...document.querySelectorAll('#plans .price-val')].map((e) => norm(e.textContent)),
        was: [...document.querySelectorAll('#plans .price-was')].map((e) => norm(e.textContent)),
        off: [...document.querySelectorAll('#plans .price-off')].map((e) => norm(e.textContent)),
        listPriceSr: q('#plans .price-was .sr-only')?.textContent ?? null,
        currencyGlyph: norm(q('#plans .price-cur')?.textContent),
      },
      aria: {
        brand: attr('header .brand', 'aria-label'),
        nav: attr('nav.site-nav', 'aria-label'),
        menuBtn: attr('.menu-btn', 'aria-label'),
        mobileNav: attr('#mobile-menu nav', 'aria-label'),
        heroPhoneAlt: attr('.phone-hero-img', 'alt'),
        pauseChip: attr('.phone-chip-pause', 'aria-label'),
        insideAlt: attr('.inside-tour-img', 'alt'),
        coverflow: attr('.coverflow', 'aria-label'),
        firstCard: attr('.cover-card', 'aria-label'),
        templatesRating: attr('.templates-foot .rating', 'aria-label'),
        reviewsRating: attr('.reviews-rating', 'aria-label'),
        compareTable: attr('.compare-table', 'aria-label'),
        compareFeature: norm(q('.compare-table .compare-head span')?.textContent),
      },
      copy: {
        talkToUs: norm(q('.footer-contact-label')?.textContent),
        deckKicker: norm(q('.story-vis .sv-kicker')?.textContent),
        tiers: [...document.querySelectorAll('.story-vis .sv-tier-row span')].map((e) => norm(e.textContent)),
        briefSaved: norm(q('.story-vis .sv-card-head span')?.textContent),
        briefFields: [...document.querySelectorAll('.story-vis .sv-field')].map((e) => `${norm(e.querySelector('small')?.textContent)}=${norm(e.querySelector('span')?.textContent)}`),
        draftReady: norm(q('.story-vis .sv-draft-copy b')?.textContent),
        draftBody: norm(q('.story-vis .sv-draft-copy p')?.textContent),
        draftBtns: [...document.querySelectorAll('.story-vis .sv-btns span')].map((e) => norm(e.textContent)),
        chatTitle: norm(q('.story-vis .sv-chat-head b')?.textContent),
        chatApp: norm(q('.story-vis .sv-chat-head small')?.textContent),
        chatLink: norm(q('.story-vis .sv-link-card b')?.textContent),
        chatMeta: norm(q('.story-vis .sv-link-card small')?.textContent),
        chatAccept: norm(q('.story-vis .sv-bubble-out')?.textContent),
        rsvpTitle: norm(q('.story-vis .sv-rsv-head b')?.textContent),
        rsvpLive: norm(q('.story-vis .sv-rsv-head span')?.textContent),
        rsvpRows: [...document.querySelectorAll('.story-vis .sv-rsv .sv-row')].map((e) => `${norm(e.querySelector('span')?.textContent)}=${norm(e.querySelector('b')?.textContent)}`),
      },
    };
  });

  const d = report.dom;
  expect('DOM: no demo / prototype / sample / placeholder word in text or markup', Object.values(d.words).every((n) => n === 0), d.words);
  expect('DOM: title, meta description and noscript match the pre-change snapshot', d.title === 'InvitationHub: invitations that greet every guest by name' && d.metaDescription === 'Pick a design, make it yours and send every guest a personal link that greets them by name, in their own language.' && d.noscript === 'InvitationHub needs JavaScript to show this page.', { title: d.title, meta: d.metaDescription, noscript: d.noscript });
  expect('DOM: 41 anchors, every #id target exists (0 bad)', d.anchors.count === 41 && d.anchors.bad.length === 0, d.anchors);
  expect('OD-31 price untouched: 3 cards 1,300 / 1,688 / 23% off; glyph ₹; sr-only "List price "', d.price.finals.length === 3 && d.price.finals.every((v) => v === '1,300') && d.price.was.every((v) => v === 'List price ₹1,688') && d.price.off.every((v) => v === '23% off') && d.price.listPriceSr === 'List price ' && d.price.currencyGlyph === '₹', d.price);
  expect('aria/alt labels render exactly as before (same values, now from site.json)',
    d.aria.brand === 'InvitationHub home' && d.aria.nav === 'Primary' && d.aria.menuBtn === 'Open menu' && d.aria.mobileNav === 'Menu' &&
    d.aria.heroPhoneAlt === 'A lace invitation inside a phone frame' && d.aria.pauseChip === 'Pause the floating artwork' && d.aria.insideAlt === 'A wedding invitation scrolling inside a phone' &&
    d.aria.coverflow === 'Template collection. Use the left and right arrow keys to move through the designs.' && /^Preview design .+ for .+$/.test(d.aria.firstCard || '') &&
    d.aria.templatesRating === 'Rated 4.8 out of 5 from verified reviews' && d.aria.reviewsRating === 'Rated 4.8 out of 5 from verified reviews' &&
    d.aria.compareTable === 'Printed card compared with an InvitationHub link' && d.aria.compareFeature === 'Feature', d.aria);
  expect('story / footer / comparison copy renders exactly as before (now from site.json)',
    d.copy.talkToUs === 'Talk to us' && d.copy.deckKicker === 'A design for every function' && d.copy.tiers.join('/') === 'Classic/Signature/Atelier' &&
    d.copy.briefSaved === '✓ Saved automatically' && d.copy.briefFields.join('|') === 'Names=Aarav & Meera|Date=14–16 February 2027|Venue=Udaipur|Photos & music=3 photos · one song' &&
    d.copy.draftReady === 'Your draft is ready.' && d.copy.draftBody === 'Review it privately before anyone else sees it.' && d.copy.draftBtns.join('/') === 'Approve/Request changes' &&
    d.copy.chatTitle === 'Wedding guests' && d.copy.chatApp === 'WhatsApp' && d.copy.chatLink === 'Aarav & Meera' && d.copy.chatMeta === 'invitationhub · one link' &&
    d.copy.chatAccept === 'Joyfully accepts · 2 guests' && d.copy.rsvpTitle === 'Your RSVPs' && d.copy.rsvpLive === '● Live' &&
    d.copy.rsvpRows.join('|') === 'Joyfully accepts=2 guests|Joyfully accepts · gluten-free=1 guest|Regretfully declines=—', d.copy);

  await shot(page, '1440-home-full', { fullPage: true });
  await elShot(page, '#plans', '1440-plans');
  await elShot(page, '.templates-foot', '1440-templates-foot');
  await elShot(page, '.story-vis', '1440-story-vis');
  await elShot(page, '.site-footer', '1440-footer');
  await elShot(page, '.compare-table', '1440-compare-table');
  // pinned story: capture each step's visible visual (layer 1/2/3) at its scroll position
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  for (let i = 0; i < 3; i++) {
    await page.evaluate((idx) => {
      const el = document.querySelectorAll('#how-it-works .story-step')[idx];
      const r = el.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2);
    }, i);
    await page.waitForTimeout(500);
    await shot(page, `1440-story-step${i + 1}`);
  }
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = ''; window.scrollTo(0, 0); });
  await ctx.close();
}

// ---------------------------------------------------------------- 5. heights @1440 vs reference
{
  const ref = { 'header.site-header': 81, '#hero': 1244, '#templates': 1254, '#inside': 1240, '#how-it-works': 2234, '#plans': 1097, '#atelier': 723, '#reviews': 644, '#comparison': 1244, '#faq': 1103, 'footer.site-footer': 561 };
  const now = report.sections1440.secs;
  const table = {};
  let within8 = true;
  for (const sel of Object.keys(ref)) {
    const cur = now[sel]?.height ?? null;
    const r = ref[sel];
    const row = { ref: r, now: cur, vsRefPct: cur == null ? null : +(((cur - r) / r) * 100).toFixed(1) };
    if (sel === '#reviews') row.note = 'reviews 8-card wall (LOVE-9) — reported';
    else if (sel === 'footer.site-footer') row.note = 'footer content delta accepted in the audit (copy length) — reported';
    else { row.inside8 = cur != null && Math.abs((cur - r) / r) <= 0.08; if (!row.inside8) within8 = false; }
    table[sel] = row;
  }
  for (const sel of ['#languages', '#shagun']) table[sel] = { now: now[sel]?.height ?? null };
  report.heights = { table, doc1440: report.sections1440.docHeight, within8, prevLove9Doc1440: 12472 };
  expect('heights @1440: every reference section except reviews/footer is inside ±8 % of the reference', within8, table);
  expect('heights @1440: doc height unchanged vs LOVE-9 (12,472)', report.sections1440.docHeight === 12472, report.sections1440.docHeight);
}

// ---------------------------------------------------------------- 6. 390 + 1280 + reduced motion
{
  const { ctx, page } = await open(390, 844);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '390x844', ...ov });
  expect('overflow: none at 390', ov.scrollWidth <= 390 && ov.wide.length === 0, ov);
  await shot(page, '390-home-full', { fullPage: true });
  await ctx.close();
}
{
  const { ctx, page } = await open(1280, 900);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1280x900', ...ov });
  expect('overflow: none at 1280', ov.scrollWidth <= 1280 && ov.wide.length === 0, ov);
  await ctx.close();
}
{
  const { ctx, page } = await open(1440, 900, 'reduce');
  const rm = await page.evaluate(() => ({
    stickerAnim: getComputedStyle(document.querySelector('.sticker')).animationName,
    storyVis: getComputedStyle(document.querySelector('.story-vis')).display,
    stepsOpen: [...document.querySelectorAll('.story-step')].map((d) => d.open),
  }));
  expect('reduced motion: sticker static, story-vis hidden, 3 steps open', rm.stickerAnim === 'none' && rm.storyVis === 'none' && rm.stepsOpen.every(Boolean), rm);
  await ctx.close();
}

expect('console: 0 errors / 0 warnings across every viewport', report.console.length === 0, report.console);

report.failures = failures;
await browser.close();
const file = path.join(outDir, `${tag}-report.json`);
fs.writeFileSync(file, JSON.stringify(report, null, 2));
console.log(`\nchecks: ${Object.values(report.checks).filter((c) => c.pass).length}/${Object.values(report.checks).length} pass`);
console.log(`console entries: ${report.console.length}`);
for (const [k, v] of Object.entries(report.heights.table)) console.log(`  ${k.padEnd(22)} now ${String(v.now).padStart(7)}  ref ${String(v.ref ?? '-').padStart(5)}  ${v.vsRefPct != null ? (v.vsRefPct >= 0 ? '+' : '') + v.vsRefPct + '%' : ''}`);
console.log(`http manifest: ${report.http.manifest.status} ${report.http.manifest.type} (${report.http.manifest.bytes} B: ${JSON.stringify(report.http.manifest.bodyStart)})`);
console.log(`dist md files: ${JSON.stringify(report.files.mdInDist)}; dist art files: ${report.files.distArtFiles}`);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log(' - ' + f); }
console.log('report: ' + file);
process.exit(failures.length ? 1 : 0);
