// COPY-1 evidence — claims vs PRD: self-serve studio copy, non-finished templates heading,
// sampleReviews note (code only). Read-only against the running preview build; no check,
// tolerance or measuring method is defined here.
// Usage: node scripts/copy1-capture.mjs [tag] [url]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright-core';

const tag = process.argv[2] || 'copy1';
const base = (process.argv[3] || 'http://localhost:5300').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/copy1-evidence';
fs.mkdirSync(outDir, { recursive: true });
const APP = 'C:/Users/sagar/Downloads/ih-worktrees/love-proto/prototype/love';
const DIST = path.join(APP, 'dist');
const assertMode = tag !== 'before';
const beforeFile = path.join(outDir, 'before-report.json');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });

const report = { base, tag, when: new Date().toISOString(), checks: {}, console: [], overflow: [], heights: {}, shots: [], copy: {}, src: {}, dist: {} };
const failures = [];
const expect = (name, cond, detail) => {
  report.checks[name] = { pass: !!cond, detail };
  if (!cond && assertMode) failures.push(`${name}: ${JSON.stringify(detail).slice(0, 900)}`);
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

const writeReport = (file) => fs.writeFileSync(file, JSON.stringify(report, null, 2));

// ---------------------------------------------------------------- 1. 1440 — captures, copy, heights, overflow, console
{
  const { ctx, page } = await open(1440, 900);
  report.sections1440 = await measureSections(page);

  report.copy = await page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const text = document.body.innerText;
    const html = document.documentElement.outerHTML;
    const q = (sel) => norm(document.querySelector(sel)?.textContent);
    return {
      text,
      html,
      heroSub: q('.hero-sub'),
      heroRule: q('.hero-rule'),
      templatesHeading: q('#templates-title'),
      insideLead: q('#inside .inside-intro p'),
      planSub: q('#plans .plans-head p'),
      planHeading: q('#plans-title'),
      plans: [...document.querySelectorAll('#plans .plan')].map((p) => ({
        id: p.className,
        flag: norm(p.querySelector('.plan-flag')?.textContent),
        name: norm(p.querySelector('.plan-name')?.textContent),
        body: norm(p.querySelector('.plan-body')?.textContent),
        ctas: [...p.querySelectorAll('.plan-cta, .plan-cta2')].map((a) => norm(a.textContent)),
        features: [...p.querySelectorAll('.plan-features li')].map((li) => norm(li.textContent.replace(/^✓\s*/, ''))),
        height: Math.round(p.getBoundingClientRect().height),
        featureLines: [...p.querySelectorAll('.plan-features li')].map((li) => Math.round(li.getBoundingClientRect().height)),
      })),
      storyRight: q('.story-head span:last-child'),
      storySteps: [...document.querySelectorAll('#how-it-works .story-step')].map((s) => ({
        rail: null,
        n: norm(s.querySelector('.step-n')?.textContent),
        headline: norm(s.querySelector('h3')?.textContent),
        body: norm(s.querySelector('.step-body p')?.textContent),
        link: norm(s.querySelector('.step-link')?.textContent),
      })),
      storyRails: [...document.querySelectorAll('.story-rail .rail-row')].map((r) => norm(r.textContent)),
      atelier: {
        eyebrow: q('.atelier-head span:first-child'),
        right: q('.atelier-head span:last-child'),
        heading: q('#atelier-title'),
        lead: q('.atelier-lead'),
        stops: [...document.querySelectorAll('.atelier-stops li')].map((li) => ({ n: norm(li.querySelector('.atelier-n')?.textContent), title: norm(li.querySelector('h3')?.textContent), body: norm(li.querySelector('p')?.textContent) })),
        cta: q('.atelier-cta'),
      },
      footerContact: q('.footer-contact'),
      footerColumns: [...document.querySelectorAll('.footer-col')].map((c) => ({ title: norm(c.querySelector('.footer-title span')?.textContent), links: [...c.querySelectorAll('a')].map((a) => norm(a.textContent)) })),
      noteInDom: /sample reviews for the prototype/i.test(text) || /sample reviews for the prototype/i.test(html),
    };
  });

  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '1440x900', ...ov });
  expect('overflow: home none at 1440', ov.scrollWidth <= 1440 && ov.wide.length === 0, ov);

  const anch = await anchorsProbe(page);
  report.anchors1440 = anch;
  expect('anchors @1440: every a[href] is #id and every target exists (0 bad)', anch.count > 0 && anch.bad.length === 0, anch);

  const text = report.copy.text;
  const html = report.copy.html;

  // no demo / prototype / sample / placeholder words visitor-facing (text or markup)
  const findAny = (re) => {
    const m = text.match(re) || html.match(re);
    return m ? m[0] : null;
  };
  const visitorWords = {
    demo: findAny(/\bdemo\b/i),
    sample: findAny(/\bsample\b/i),
    prototype: findAny(/\bprototype\b/i),
    placeholder: findAny(/\bplaceholder\b|\bcoming soon\b/i),
  };
  expect('visitor copy: no demo / sample / prototype / placeholder word in text or markup', Object.values(visitorWords).every((v) => v === null), visitorWords);
  expect('sampleReviews note is code-only (not on the page)', report.copy.noteInDom === false, report.copy.noteInDom);

  // old designer / concierge / WhatsApp-support / hand-made claims gone from the DOM
  const claimPatterns = {
    designer: /\bdesigners?\b/i,
    concierge: /\bconcierge\b/i,
    whatsappSupport: /whatsapp support/i,
    writtenByHand: /written by hand/i,
    finishedByHand: /finished by hand/i,
    handFinished: /hand-finished/i,
    handcrafted: /handcrafted/i,
    weBuildIt: /we build it/i,
    weDoTheDesigning: /we do the designing/i,
    weMakeYours: /we make yours/i,
    drawnFromScratch: /drawn from scratch/i,
    handIllustrated: /hand-illustrated/i,
    byConsultation: /by consultation/i,
    startBespoke: /start bespoke/i,
    madeByPeople: /made by people/i,
    ourTeam: /\bour team\b/i,
    byHand: /\bby hand\b/i,
    deliveryDate: /delivery date agreed/i,
  };
  const claimHits = {};
  for (const [k, re] of Object.entries(claimPatterns)) {
    if (re.test(text)) claimHits[k] = (text.match(re) || [null])[0];
  }
  expect('claims: no designer / concierge / WhatsApp-support / hand-made / finished-by-hand promise in the DOM', Object.keys(claimHits).length === 0, claimHits);

  // new copy present in the DOM (after build)
  if (assertMode) {
    const need = [
      'An invitation website you make your own',
      'More designs on the way.',
      'You edit each section in the studio',
      'Three steps. You make it yours.',
      'Fill it in, make it yours.',
      'Every plan includes hosting, unlimited guest views and the full studio',
      'Edit every section yourself',
      'Let AI fill in your details from a document or photo',
      'The full studio for a multi-ceremony wedding',
      'Your invitation, edited by you, live.',
      'Questions about a plan or design? Write to us.',
    ];
    report.copy.needHits = Object.fromEntries(need.map((n) => [n, new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(text)]));
    expect('new copy: every reworded line renders on the page', Object.values(report.copy.needHits).every(Boolean), report.copy.needHits);
  }

  // content kept
  expect('content kept: 7 inside rows, 7 language chips, 3 shagun cards, 7 comparison rows, 8 FAQ, 3 plans, 17 template cards, 3 story steps',
    await page.evaluate(() => document.querySelectorAll('#inside .inside-list li').length === 7 && document.querySelectorAll('#languages .lang-chip').length === 7 && document.querySelectorAll('#shagun .band-card').length === 3 && document.querySelectorAll('#comparison .compare-row').length - 1 === 7 && document.querySelectorAll('#faq .faq-item').length === 8 && document.querySelectorAll('#plans .plan').length === 3 && document.querySelectorAll('#templates .cover-card').length === 17 && document.querySelectorAll('#how-it-works .story-step').length === 3), {});

  const price = await page.evaluate(() => ({
    finals: [...document.querySelectorAll('#plans .price-val')].map((e) => e.textContent.trim()),
    was: [...document.querySelectorAll('#plans .price-was')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    off: [...document.querySelectorAll('#plans .price-off')].map((e) => e.textContent.trim()),
  }));
  expect('price (OD-31) untouched: 3 cards, ₹1,300 final / ₹1,688 list / 23% off', price.finals.length === 3 && price.finals.every((v) => v === '1,300') && price.was.every((v) => v.includes('1,688')) && price.off.every((v) => v === '23% off'), price);

  expect('plan feature rows kept: 8 / 7 / 7', report.copy.plans.map((p) => p.features.length).join('/') === '8/7/7', report.copy.plans.map((p) => ({ name: p.name, n: p.features.length })));

  // captures @1440
  await elShot(page, '#templates .templates-head', '1440-templates-head');
  await elShot(page, '.hero-copy', '1440-hero-copy');
  await elShot(page, '#inside .inside-intro', '1440-inside-intro');
  await elShot(page, '#plans', '1440-plans');
  await elShot(page, '#plans .plan-classic', '1440-plan-classic');
  await elShot(page, '#plans .plan-signature', '1440-plan-signature');
  await elShot(page, '#plans .plan-atelier', '1440-plan-atelier');
  await elShot(page, '#atelier', '1440-atelier');
  await elShot(page, '.site-footer', '1440-footer');
  // story text: capture each step at its scroll position (the panels are pinned)
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  for (let i = 0; i < 3; i++) {
    await page.evaluate((idx) => {
      const el = document.querySelectorAll('#how-it-works .story-step')[idx];
      const r = el.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2);
    }, i);
    await page.waitForTimeout(500);
    await shot(page, `1440-story-step${i + 1}`);
    await elShot(page, `#how-it-works .story-step:nth-child(${i + 1})`, `1440-story-step${i + 1}-text`);
  }
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = ''; window.scrollTo(0, 0); });
  await page.waitForTimeout(300);
  await elShot(page, '#how-it-works .story-head', '1440-story-head');
  await shot(page, '1440-home-full', { fullPage: true });
  await ctx.close();
}

// ---------------------------------------------------------------- 2. 390 — captures, heights, overflow
{
  const { ctx, page } = await open(390, 844);
  report.sections390 = await measureSections(page);
  const ov = await overflowProbe(page);
  report.overflow.push({ page: 'home', vp: '390x844', ...ov });
  expect('overflow: home none at 390', ov.scrollWidth <= 390 && ov.wide.length === 0, ov);
  await elShot(page, '#plans', '390-plans');
  await elShot(page, '#atelier', '390-atelier');
  await elShot(page, '#templates .templates-head', '390-templates-head');
  await elShot(page, '.hero-copy', '390-hero-copy');
  await elShot(page, '#inside .inside-intro', '390-inside-intro');
  await shot(page, '390-home-full', { fullPage: true });
  await ctx.close();
}

// ---------------------------------------------------------------- 3. heights @1440 vs reference and vs the previous (LOVE-9) build
{
  const ref = { 'header.site-header': 81, '#hero': 1244, '#templates': 1254, '#inside': 1240, '#how-it-works': 2234, '#plans': 1097, '#atelier': 723, '#reviews': 644, '#comparison': 1244, '#faq': 1103, 'footer.site-footer': 561 };
  const prev = fs.existsSync(beforeFile) ? JSON.parse(fs.readFileSync(beforeFile, 'utf8')).sections1440?.secs : null;
  const now = report.sections1440.secs;
  const table = {};
  let within8 = true;
  let prevDeltaOk = true;
  for (const sel of Object.keys(ref)) {
    const cur = now[sel]?.height ?? null;
    const r = ref[sel];
    const row = { ref: r, now: cur, vsRefPct: cur == null ? null : +(((cur - r) / r) * 100).toFixed(1) };
    if (sel === '#reviews') {
      row.note = 'reviews 8-card wall (LOVE-9) — number reported';
    } else if (sel === 'footer.site-footer') {
      row.note = 'footer content delta accepted in SPEC-V2 §1 (copy length)';
    } else {
      row.inside8 = cur != null && Math.abs((cur - r) / r) <= 0.08;
      if (!row.inside8) within8 = false;
    }
    if (prev && prev[sel]) {
      row.prevLove9 = prev[sel].height;
      row.deltaPrevPct = cur == null ? null : +(((cur - prev[sel].height) / prev[sel].height) * 100).toFixed(1);
      if (Math.abs(row.deltaPrevPct) > 3) prevDeltaOk = false;
    }
    table[sel] = row;
  }
  // sections that exist only in our build (languages / shagun)
  for (const sel of ['#languages', '#shagun']) {
    const cur = now[sel]?.height ?? null;
    const row = { now: cur };
    if (prev && prev[sel]) {
      row.prevLove9 = prev[sel].height;
      row.deltaPrevPct = cur == null ? null : +(((cur - prev[sel].height) / prev[sel].height) * 100).toFixed(1);
      if (Math.abs(row.deltaPrevPct) > 3) prevDeltaOk = false;
    }
    table[sel] = row;
  }
  report.heights = { table, doc1440: report.sections1440.docHeight, prevDoc1440: prev ? JSON.parse(fs.readFileSync(beforeFile, 'utf8')).sections1440?.docHeight : null, within8, prevDeltaOk };
  if (assertMode) {
    expect('heights @1440: every reference section outside reviews/footer is inside ±8 % of the 1440 reference', within8, table);
    expect('heights @1440: no section drifted more than 3 % from the LOVE-9 baseline', prevDeltaOk, Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v.deltaPrevPct])));
  }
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

// ---------------------------------------------------------------- 5. source + dist scans
{
  const site = fs.readFileSync(path.join(APP, 'src/content/site.json'), 'utf8');
  const siteJson = JSON.parse(site);
  const srcFiles = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(tsx|ts|css|json)$/.test(e.name)) srcFiles.push(f); } };
  walk(path.join(APP, 'src'));
  const hits = { claims: [], sampleWord: [] };
  const claimRe = /\bdesigners?\b|\bconcierge\b|whatsapp support|written by hand|finished by hand|hand-finished|handcrafted|we build it|we do the designing|we make yours|drawn from scratch|hand-illustrated|by consultation|start bespoke|made by people|delivery date agreed/i;
  for (const f of srcFiles) {
    const rel = path.relative(APP, f).replace(/\\/g, '/');
    const text = fs.readFileSync(f, 'utf8');
    text.split(/\r?\n/).forEach((line, i) => {
      if (claimRe.test(line)) hits.claims.push(`${rel}:${i + 1}: ${line.trim().slice(0, 160)}`);
      if (/\bsample\b|\bprototype\b|\bdemo\b/i.test(line)) hits.sampleWord.push(`${rel}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  const sampleBlock = siteJson.sampleReviews;
  report.src = {
    files: srcFiles.length,
    hits,
    sampleItems: sampleBlock?.items?.length ?? null,
    sampleNote: typeof sampleBlock?.note === 'string' ? sampleBlock.note : null,
    sampleRating: [sampleBlock?.ratingValue, sampleBlock?.ratingStars, sampleBlock?.ratingNote],
  };
  if (assertMode) {
    expect('src: 0 designer / concierge / WhatsApp-support / hand-made claims in src/', hits.claims.length === 0, hits.claims);
    expect('src/content/site.json: sampleReviews has a code-only note (sample reviews, replaced by real verified reviews before launch)',
      typeof report.src.sampleNote === 'string' && /sample review/i.test(report.src.sampleNote) && /verified reviews/i.test(report.src.sampleNote) && /before launch/i.test(report.src.sampleNote), report.src.sampleNote);
    expect('src/content/site.json: sampleReviews numbers/cards unchanged (4.8, ★★★★★, Verified reviews, 8 cards)',
      report.src.sampleRating.join('|') === '4.8|★★★★★|Verified reviews' && report.src.sampleItems === 8, report.src.sampleRating);
  }

  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const assets = fs.readdirSync(path.join(DIST, 'assets'));
  const jsFiles = assets.filter((f) => f.endsWith('.js'));
  const cssFiles = assets.filter((f) => f.endsWith('.css'));
  const bundle = jsFiles.map((f) => fs.readFileSync(path.join(DIST, 'assets', f), 'utf8')).join('\n') + '\n' + cssFiles.map((f) => fs.readFileSync(path.join(DIST, 'assets', f), 'utf8')).join('\n') + '\n' + html;
  const oldPhrases = ['written by hand', 'Your designer writes', 'WhatsApp support from our team', 'Changes made by our team', 'One-to-one concierge', 'Designers, not a form', 'Made by people, not a template engine', 'Each one finished by hand', 'Handcrafted for every function', 'We build it for you', 'We do the designing', 'drawn from scratch', 'Hand-illustrated venue', 'By consultation', 'Start bespoke', 'Hand-finished'];
  const builtHits = Object.fromEntries(oldPhrases.map((p) => [p, bundle.toLowerCase().includes(p.toLowerCase())]));
  report.dist = {
    indexSha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(DIST, 'index.html'))).digest('hex'),
    js: jsFiles, css: cssFiles, builtHits,
  };
  if (assertMode) {
    expect('dist (shipped bundle): 0 hits for the old designer / concierge / WhatsApp-support / finished-by-hand phrases', Object.values(builtHits).every((v) => v === false), builtHits);
  }
}

expect('console: 0 errors / 0 warnings across every viewport', report.console.length === 0, report.console);

report.failures = failures;
await browser.close();
const file = path.join(outDir, `${tag}-report.json`);
writeReport(file);
console.log(`\nchecks: ${Object.values(report.checks).filter((c) => c.pass).length}/${Object.values(report.checks).length} pass`);
console.log(`console entries: ${report.console.length}`);
if (report.heights?.table) {
  for (const [k, v] of Object.entries(report.heights.table)) console.log(`  ${k.padEnd(22)} now ${String(v.now).padStart(5)}  ref ${String(v.ref ?? '-').padStart(5)}  ${v.vsRefPct != null ? (v.vsRefPct >= 0 ? '+' : '') + v.vsRefPct + '%' : ''}  prev ${String(v.prevLove9 ?? '-').padStart(5)}  ${v.deltaPrevPct != null ? (v.deltaPrevPct >= 0 ? '+' : '') + v.deltaPrevPct + '%' : ''}`);
}
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log(' - ' + f); }
console.log('report: ' + file);
process.exit(failures.length ? 1 : 0);
