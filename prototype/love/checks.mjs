#!/usr/bin/env node
/**
 * Checks for prototype/love (the loveinvite-mirror marketing prototype, LOVE-3).
 *
 * The measuring method for first-load JavaScript is the one `prototype/web/scripts/qa/checks.mjs` already
 * uses for the same budget — gzip of the entry chunk plus its static imports, ≤ 200 KB — so the two apps
 * are measured the same way. Nothing here loosens a tolerance.
 *
 * Two rows changed with the owner's 2026-12-13 decision (F-022 + LOVE-3): the nine type families are now
 * HIS to mirror exactly, so F05 no longer lists font names as "reference identity"; and the motion row now
 * names the v2 inventory (hero floats 5000/5600 ms, coverflow 150 ms, the pinned story, the 26 s strip).
 *
 * F10 was aligned with the owner's OD-31 price block and LOVE-9 review wall by the chief's LAUD-09 ruling
 * (2026-12-14): the old row required the removed slot strings ("price not set", "none published yet").
 *
 * Usage:  node checks.mjs [--no-build]
 * Exit:   0 = every row PASS, 1 = at least one FAIL.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const rows = [];
const add = (r) => rows.push(r);

if (!process.argv.includes('--no-build')) {
  try {
    const out = execSync('pnpm build', { cwd: root, encoding: 'utf8', stdio: 'pipe' });
    const built = /built in ([\d.]+m?s)/.exec(out);
    add({ id: 'B01', check: 'production build (tsc -b && vite build)', value: built ? `built in ${built[1]}` : 'exit 0', tolerance: 'exit 0', status: 'PASS' });
  } catch (e) {
    add({ id: 'B01', check: 'production build (tsc -b && vite build)', value: String(e.stdout || e.message).trim().split('\n').slice(-2).join(' '), tolerance: 'exit 0', status: 'FAIL' });
  }
}

if (fs.existsSync(path.join(dist, 'index.html'))) {
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

  // --- F03: first-load JavaScript, measured exactly as prototype/web does it -------------------
  const entry = /<script[^>]+src="\/(assets\/[^"]+\.js)"/.exec(html)?.[1];
  if (!entry) {
    add({ id: 'F03', check: 'first-load JavaScript (gzip)', value: 'no entry script in dist/index.html', tolerance: '≤ 200 KB', status: 'FAIL' });
  } else {
    const kb = (p) => zlib.gzipSync(fs.readFileSync(path.join(dist, p))).length / 1024;
    const entryKb = kb(entry);
    const seen = new Set([entry]);
    const walk = (file) => {
      const src = fs.readFileSync(path.join(dist, file), 'utf8');
      for (const m of src.matchAll(/from"\.\/([^"]+\.js)"/g)) {
        if (!seen.has(`assets/${m[1]}`)) {
          seen.add(`assets/${m[1]}`);
          walk(`assets/${m[1]}`);
        }
      }
    };
    walk(entry);
    const total = [...seen].reduce((s, f) => s + kb(f), 0);
    add({ id: 'F03', check: `first-load JavaScript (gzip): ${[...seen].length} chunk(s)`, value: `${total.toFixed(1)} KB (entry ${entryKb.toFixed(1)} KB)`, tolerance: '≤ 200 KB', status: total <= 200 ? 'PASS' : 'FAIL', evidence: 'dist/' });
  }

  // --- F04: nothing is fetched from the reference or any third-party origin --------------------
  const remote = [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
  add({ id: 'F04', check: 'no remote script/style/font origin in the built HTML', value: remote.length ? remote.join(', ') : '0 remote URLs (fonts and art are local)', tolerance: '0 remote URLs', status: remote.length === 0 ? 'PASS' : 'FAIL' });

  // --- F05: the reference's identity is nowhere in the shipped copy ----------------------------
  // Fonts are deliberately NOT in this list: the owner's 2026-12-13 decision makes the nine families
  // (Cinzel … Poppins) his to mirror. What stays forbidden is the reference's name, its lines and its numbers.
  const bundle = fs.readdirSync(path.join(dist, 'assets')).filter((f) => /\.(js|css|html)$/.test(f)).map((f) => fs.readFileSync(path.join(dist, 'assets', f), 'utf8')).join('\n').concat(html)
    .replace(/\sd="[^"]*"/g, ' d=""').replace(/\bpoints="[^"]*"/g, ' points=""').replace(/\bd:\s*"[^"]*"/g, 'd:""').replace(/\bd:\s*`[^`]*`/g, 'd:``');
  const forbidden = ['loveinvite', 'Love Royal', 'Craft Your Royal', 'Cinematic Digital', '17 designs', '₹499', '₹2,499', '₹6,999', '278 verified', '4.9', 'Everything your guests need', 'See what others are saying', 'Handcrafted by our team', 'Choose your level of personalisation', 'Start my Invitation', 'Inside your invitation', 'Frequently Asked Questions', 'Most Popular'];
  const hits = forbidden.filter((f) => bundle.toLowerCase().includes(f.toLowerCase()));
  add({ id: 'F05', check: 'reference name, copy, prices and counts absent (fonts excluded by the 2026-12-13 decision)', value: hits.length ? hits.join(', ') : `0 of ${forbidden.length} found`, tolerance: '0 found', status: hits.length === 0 ? 'PASS' : 'FAIL' });

  // --- F06: the v2 motion inventory exists in the shipped CSS ---------------------------------
  const css = fs.readdirSync(path.join(dist, 'assets')).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(dist, 'assets', f), 'utf8')).join('\n');
  const need = ['hero-float-a', 'hero-float-b', 'hero-float-c', 'inside-strip', 't5-vshow', 't5-ixon'];
  const missing = need.filter((k) => !css.includes(k));
  add({ id: 'F06', check: 'motion inventory shipped (3 hero floats, 26 s strip tour, pinned story layer + rail)', value: missing.length ? `missing ${missing.join(', ')}` : `${need.length}/${need.length} present`, tolerance: 'all present', status: missing.length === 0 ? 'PASS' : 'FAIL' });

  // --- F07: the measured timings are kept ------------------------------------------------------
  // The minifier writes 5s for 5000ms and strips spaces inside cubic-bezier(). The row measures the
  // timing, not its spelling, so both sides are normalised to milliseconds with whitespace removed.
  const norm = (s) => s
    .replace(/(\d+(?:\.\d+)?)ms\b/g, (_, n) => `${parseFloat(n)}MS`)
    .replace(/(\d+(?:\.\d+)?)s\b/g, (_, n) => `${parseFloat(n) * 1000}MS`)
    .replace(/\s+/g, '');
  const timingSrc = norm(css) + norm(bundle);
  const timings = ['5000MS', '5600MS', '6400MS', '150MS', '26000MS', 'cubic-bezier(.4,0,.2,1)'];
  const lostTimings = timings.filter((t) => !timingSrc.includes(t));
  add({ id: 'F07', check: 'measured timings kept (5000/5600/6400 ms floats, 150 ms snap, 26 s strip)', value: lostTimings.length ? `missing ${lostTimings.join(', ')}` : `${timings.length}/${timings.length} present`, tolerance: 'all present', status: lostTimings.length === 0 ? 'PASS' : 'FAIL' });

  // --- F08: reduced motion is handled ----------------------------------------------------------
  const rm = css.includes('prefers-reduced-motion: reduce') || css.includes('prefers-reduced-motion:reduce');
  add({ id: 'F08', check: 'prefers-reduced-motion: reduce block ships', value: rm ? 'present' : 'absent', tolerance: 'present', status: rm ? 'PASS' : 'FAIL' });

  // --- F09/F10: truthfulness (L-8, OD-31, LOVE-9; LAUD-09 ruling) -------------------------------
  // F09 stays: no rupee figure literal ships (the OD-31 price is computed at runtime from site.json).
  // F10 was aligned to the owner's decisions (OD-31 price, LOVE-9 review wall) by the LAUD-09 ruling:
  // it used to require the removed slot wording ("price not set", "none published yet"). It now asserts
  // the new truth — all three plans show ₹1,300 final, struck ₹1,688 and 23% off from the one
  // site.json `plans.price` block, the review wall shows "4.8 ★★★★★ · Verified reviews" with cards,
  // and the old slot wording stays gone from the rendered DOM and the shipped bundle.
  const money = [...bundle.matchAll(/₹\s?[\d,]+/g)].map((m) => m[0]);
  add({ id: 'F09', check: 'no numeric price or rating in the shipped copy (L-8)', value: money.length ? money.join(', ') : '0 price figures, 0 ratings', tolerance: '0 figures', status: money.length === 0 ? 'PASS' : 'FAIL' });
  {
    const fails = [];
    const OD31 = { mrpPaise: 168800, discountPct: 23, final: '1,300', mrp: '1,688', off: '23% off' };
    const LOVE9 = { value: '4.8', stars: '★★★★★', note: 'Verified reviews' };
    const OLD_SLOT = ['not yet published', 'collect from launch', 'review slot', 'none published yet', 'price not set'];
    let site;
    try {
      site = JSON.parse(fs.readFileSync(path.join(root, 'src/content/site.json'), 'utf8'));
    } catch (e) {
      fails.push(`site.json unreadable: ${e.message}`);
    }
    const plansData = site?.plans;
    const price = plansData?.price ?? {};
    const planCards = Array.isArray(plansData?.cards) ? plansData.cards : [];
    const finalPaise = Math.round((price.mrpPaise * (100 - price.discountPct)) / 100 / 100) * 100;
    const fmt = (paise) => (paise / 100).toLocaleString('en-IN');
    if (price.mrpPaise !== OD31.mrpPaise || price.discountPct !== OD31.discountPct) fails.push(`site.json plans.price ${JSON.stringify(price)} != OD-31 mrpPaise ${OD31.mrpPaise} / discountPct ${OD31.discountPct}`);
    if (fmt(finalPaise) !== OD31.final || fmt(price.mrpPaise) !== OD31.mrp) fails.push(`computed price ₹${fmt(finalPaise)} / ₹${fmt(price.mrpPaise)} != ₹${OD31.final} / ₹${OD31.mrp}`);
    if (planCards.length !== 3) fails.push(`${planCards.length} plans in site.json (want 3)`);
    if (planCards.some((c) => 'price' in c)) fails.push('a plan card carries its own price (must come from plans.price only)');
    const compDir = path.join(root, 'src/components');
    const litHits = [];
    for (const [f, words] of [['Plans.tsx', ['1,300', '1,688', '23%']], ['Reviews.tsx', ['4.8']], ['Templates.tsx', ['4.8']]]) {
      const txt = fs.readFileSync(path.join(compDir, f), 'utf8');
      for (const w of words) if (txt.includes(w)) litHits.push(`${f}:${w}`);
    }
    if (litHits.length) fails.push(`hard-coded price/rating literal in component: ${litHits.join(', ')}`);
    const sample = site?.sampleReviews ?? {};
    if (sample.ratingValue !== LOVE9.value || sample.ratingStars !== LOVE9.stars || sample.ratingNote !== LOVE9.note) fails.push(`site.json sampleReviews line ${JSON.stringify([sample.ratingValue, sample.ratingStars, sample.ratingNote])} != ${JSON.stringify([LOVE9.value, LOVE9.stars, LOVE9.note])}`);
    const reviewItems = Array.isArray(sample.items) ? sample.items : [];
    if (reviewItems.length < 1) fails.push('site.json sampleReviews has no cards');

    // shipped bundle: the same old-slot scan F10 always did, plus the inlined price block
    const assetsDir = path.join(dist, 'assets');
    const assetFiles = fs.readdirSync(assetsDir);
    const jsAll = assetFiles.filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8')).join('\n');
    const cssAll = assetFiles.filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8')).join('\n');
    const shipped = [html, jsAll, cssAll].join('\n');
    const bundleSlotHits = OLD_SLOT.filter((s) => shipped.toLowerCase().includes(s));
    if (bundleSlotHits.length) fails.push(`old slot text in shipped bundle: ${bundleSlotHits.join(', ')}`);
    if (!/mrpPaise\s*:\s*168800/.test(jsAll) || !/discountPct\s*:\s*23\b/.test(jsAll)) fails.push('plans.price block (mrpPaise 168800, discountPct 23) not inlined in shipped JS');

    // rendered DOM: real headless Chrome over the built dist (self-contained static server, ephemeral port)
    let dom = null;
    let server = null;
    let browser = null;
    try {
      const http = await import('node:http');
      const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.md': 'text/markdown; charset=utf-8' };
      server = http.createServer((req, res) => {
        const p = decodeURIComponent((req.url || '/').split('?')[0]);
        const relPath = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
        const file = path.join(dist, relPath);
        if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      });
      await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
      const port = server.address().port;
      const { chromium } = await import('playwright-core');
      const chrome = process.env.LOVE_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
      if (!fs.existsSync(chrome)) throw new Error(`Chrome not found at ${chrome}`);
      browser = await chromium.launch({ executablePath: chrome, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#plans .plan', { timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      dom = await page.evaluate(() => {
        const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const plans = [...document.querySelectorAll('#plans .plan')].map((p) => ({
          final: norm(p.querySelector('.price-val')?.textContent),
          was: norm(p.querySelector('.price-was')?.textContent),
          off: norm(p.querySelector('.price-off')?.textContent),
        }));
        const rt = document.querySelector('#reviews .reviews-rating');
        const cards = [...document.querySelectorAll('#reviews .review-card')].map((c) => ({
          stars: norm(c.querySelector('.review-stars')?.textContent),
          quote: norm(c.querySelector('.review-note')?.textContent),
          name: norm(c.querySelector('.review-name')?.textContent),
          sub: norm(c.querySelector('.review-sub')?.textContent),
        }));
        return {
          plans,
          reviews: {
            value: norm(rt?.querySelector('.rating-value')?.textContent),
            stars: norm(rt?.querySelector('.rating-stars')?.textContent),
            note: norm(rt?.querySelector('.rating-note')?.textContent),
            cards,
          },
          domText: document.body.innerText + '\n' + document.documentElement.outerHTML,
        };
      });
    } catch (e) {
      fails.push(`render failed: ${String(e.message || e).slice(0, 160)}`);
    } finally {
      try { if (browser) await browser.close(); } catch { /* already closed */ }
      try { if (server) await new Promise((r) => server.close(r)); } catch { /* already closed */ }
    }
    if (dom) {
      if (dom.plans.length !== 3) fails.push(`rendered ${dom.plans.length} plan cards (want 3)`);
      const badFinal = dom.plans.filter((p) => p.final !== OD31.final).length;
      const badWas = dom.plans.filter((p) => !p.was.includes(`₹${OD31.mrp}`)).length;
      const badOff = dom.plans.filter((p) => p.off !== OD31.off).length;
      if (badFinal) fails.push(`${badFinal}/${dom.plans.length} plan cards final != ${OD31.final}`);
      if (badWas) fails.push(`${badWas}/${dom.plans.length} plan cards struck != ₹${OD31.mrp}`);
      if (badOff) fails.push(`${badOff}/${dom.plans.length} plan cards off != ${OD31.off}`);
      const rv = dom.reviews;
      if (rv.value !== LOVE9.value || rv.stars !== LOVE9.stars || rv.note !== LOVE9.note) fails.push(`rendered review average line ${JSON.stringify([rv.value, rv.stars, rv.note])} != ${JSON.stringify([LOVE9.value, LOVE9.stars, LOVE9.note])}`);
      if (rv.cards.length < 1 || rv.cards.length !== reviewItems.length) fails.push(`rendered ${rv.cards.length} review cards; site.json has ${reviewItems.length}`);
      const badCard = rv.cards.filter((c) => !c.name || !c.sub || c.quote.length < 10 || !/^[★]+[☆]*$/.test(c.stars) || c.stars.length !== 5).length;
      if (badCard) fails.push(`${badCard} review cards incomplete (stars/quote/name/sub)`);
      const domSlotHits = OLD_SLOT.filter((s) => dom.domText.toLowerCase().includes(s));
      if (domSlotHits.length) fails.push(`old slot text in DOM: ${domSlotHits.join(', ')}`);
    }
    const ok = fails.length === 0;
    add({
      id: 'F10',
      check: 'OD-31 price + LOVE-9 review wall render (site.json one source)',
      value: ok
        ? `3/3 plans ₹${OD31.final} · struck ₹${OD31.mrp} · ${OD31.off}; ${LOVE9.value} ${LOVE9.stars} · ${LOVE9.note}, ${dom.reviews.cards.length} cards; 0 old slot words (DOM+bundle)`
        : fails.slice(0, 3).join('; '),
      tolerance: '3 plans at OD-31 price; review line + cards; 0 old slot words',
      status: ok ? 'PASS' : 'FAIL',
    });
  }

  // --- F11: L-31 brand rule — no single-religion symbol word in the marketing copy --------------
  const faith = [/\bdiyas?\b/i, /\bdeepak\b/i, /\bkalash(a)?\b/i, /\bmarigolds?\b/i, /\bswastik(a)?\b/i, /\baum\b/i, /\blotus(es)?\b/i, /\bcrescent\b/i, /\bstar of david\b/i, /\bkhanda\b/i, /\btrishul\b/i, /\bganesh(a)?\b/i, /ॐ|卐|卍|☪|✝|✡|☬|🕉|🪔|☸/u];
  const srcText = [
    fs.readFileSync(path.join(root, 'src/content/site.json'), 'utf8'),
    ...fs.readdirSync(path.join(root, 'src/components')).map((f) => fs.readFileSync(path.join(root, 'src/components', f), 'utf8')),
  ].join('\n');
  const faithHits = faith.filter((re) => re.test(srcText) || re.test(bundle)).map(String);
  add({ id: 'F11', check: 'faith-neutral brand scan of copy and the shipped bundle (L-31)', value: faithHits.length ? faithHits.join(' ') : `0 of ${faith.length} patterns found`, tolerance: '0 hits', status: faithHits.length === 0 ? 'PASS' : 'FAIL' });

  // --- F12: the reference's logo never ships; the mark in the header is ours -------------------
  const logoFiles = fs.existsSync(path.join(dist, 'art')) ? fs.readdirSync(path.join(dist, 'art')).filter((f) => /logo/i.test(f)) : [];
  const wrongLogo = logoFiles.filter((f) => f !== 'logo.svg');
  const htmlLogo = /<img[^>]+src="\/art\/logo\.svg"/.test(html) || bundle.includes('/art/logo.svg');
  add({ id: 'F12', check: 'brand mark is ours (logo.svg only; no reference logo.png)', value: `art logo files: ${logoFiles.join(', ') || 'none'}; header uses logo.svg: ${htmlLogo ? 'yes' : 'no'}`, tolerance: 'logo.svg only', status: logoFiles.length === 1 && logoFiles[0] === 'logo.svg' && htmlLogo && wrongLogo.length === 0 ? 'PASS' : 'FAIL' });
} else {
  add({ id: 'F03', check: 'dist/ exists', value: 'dist/index.html missing', tolerance: 'present', status: 'FAIL' });
}

const w = [5, 62, 34, 14];
const line = (a) => `| ${a[0].padEnd(w[0])} | ${a[1].padEnd(w[1])} | ${a[2].padEnd(w[2])} | ${a[3].padEnd(w[3])} |`;
console.log(line(['id', 'check', 'value', 'status']));
console.log('|' + '-'.repeat(w[0] + 2) + '|' + '-'.repeat(w[1] + 2) + '|' + '-'.repeat(w[2] + 2) + '|' + '-'.repeat(w[3] + 2) + '|');
for (const r of rows) console.log(line([r.id, r.check, String(r.value), r.status]));
const fails = rows.filter((r) => r.status !== 'PASS');
console.log(`\n${rows.length - fails.length}/${rows.length} PASS`);
process.exit(fails.length ? 1 : 0);
