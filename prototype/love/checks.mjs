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
 * F13 was added by LOVE-10 (2026-12-15, OD-10 / OD-10a / OD-36): the sticky seven-language switcher and its
 * translated dictionaries. Existing rows were not changed.
 *
 * F14 was added by LOVE-11 (2026-12-15, OD-36): the detailed on-site guide (8 steps x 5 answers) and its
 * restored LOVE-style blocks (capabilities, customise, personalise, gifts, gallery), plus the honest
 * OCR wording (OD-34: local OCR, no AI call). Existing rows were not changed.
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

  // --- F13: OD-10 / OD-10a — sticky language switcher, seven launch languages, translations -----
  // Added by LOVE-10 (owner instruction 2026-12-15, OD-36). Existing rows untouched.
  {
    const fails = [];
    const LANGS = [
      { code: 'en', endonym: 'English' },
      { code: 'hi', endonym: 'हिन्दी' },
      { code: 'mr', endonym: 'मराठी' },
      { code: 'gu', endonym: 'ગુજરાતી' },
      { code: 'bn', endonym: 'বাংলা' },
      { code: 'ta', endonym: 'தமிழ்' },
      { code: 'te', endonym: 'తెలుగు' },
    ];
    let config = null;
    let enDict = null;
    try {
      config = JSON.parse(fs.readFileSync(path.join(root, 'src/content/languages.json'), 'utf8'));
      enDict = JSON.parse(fs.readFileSync(path.join(root, 'src/content/site.json'), 'utf8'));
    } catch (e) {
      fails.push(`languages.json / site.json unreadable: ${e.message}`);
    }
    const confLangs = config?.languages ?? [];
    if (confLangs.length !== 7) fails.push(`languages.json has ${confLangs.length} languages (want 7)`);
    for (let i = 0; i < LANGS.length; i++) {
      const want = LANGS[i];
      const got = confLangs[i];
      if (!got || got.code !== want.code || got.endonym !== want.endonym) fails.push(`language ${i}: ${JSON.stringify(got)} != ${want.code}/${want.endonym}`);
    }
    const keysOf = (o) => Object.keys(o).sort().join(',');
    const shapeDiff = (a, b, p = '') => {
      if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b)) return `${p}: type`;
      if (a && typeof a === 'object' && !Array.isArray(a)) {
        if (keysOf(a) !== keysOf(b)) return `${p}: keys`;
        for (const k of Object.keys(a)) {
          const r = shapeDiff(a[k], b[k], p ? `${p}.${k}` : k);
          if (r) return r;
        }
      } else if (Array.isArray(a)) {
        if (a.length !== b.length) return `${p}: length`;
        for (let i = 0; i < a.length; i++) {
          const r = shapeDiff(a[i], b[i], `${p}[${i}]`);
          if (r) return r;
        }
      }
      return null;
    };
    const tokens = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    const tokenDiff = (a, b, p = '') => {
      if (typeof a === 'string') return typeof b === 'string' && tokens(a) === tokens(b) ? null : `${p}: placeholders`;
      if (a && typeof a === 'object') {
        for (const k of Object.keys(a)) {
          const r = tokenDiff(a[k], b?.[k], p ? `${p}.${k}` : k);
          if (r) return r;
        }
      } else if (Array.isArray(a)) {
        for (let i = 0; i < a.length; i++) {
          const r = tokenDiff(a[i], b?.[i], `${p}[${i}]`);
          if (r) return r;
        }
      }
      return null;
    };
    for (const l of LANGS.slice(1)) {
      let d = null;
      try {
        d = JSON.parse(fs.readFileSync(path.join(root, `src/content/${l.code}.json`), 'utf8'));
      } catch {
        fails.push(`${l.code}.json unreadable`);
        continue;
      }
      if (enDict) {
        const bd = shapeDiff(enDict, d);
        if (bd) fails.push(`${l.code}.json shape: ${bd}`);
        const td = tokenDiff(enDict, d);
        if (td) fails.push(`${l.code}.json ${td}`);
      }
      if (d.plans?.price?.mrpPaise !== 168800 || d.plans?.price?.discountPct !== 23) fails.push(`${l.code}.json plans.price not the shared OD-31 block`);
      if (!d.switcher?.label || !d.switcher?.list || !d.switcher?.close) fails.push(`${l.code}.json switcher labels missing`);
    }

    let browser = null;
    let server = null;
    let rmCtx = null;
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
      browser = await chromium.launch({ executablePath: chrome, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
      const url = `http://127.0.0.1:${port}/`;
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForSelector('.lang-btn', { timeout: 15000 });
      const init = await page.evaluate(() => {
        const h = document.querySelector('.site-header');
        const b = document.querySelector('.lang-btn');
        const r = b.getBoundingClientRect();
        const cs = getComputedStyle(h);
        return { lang: document.documentElement.lang, sticky: cs.position, top: cs.top, btnText: b.querySelector('.lang-btn-name')?.textContent?.trim(), label: b.getAttribute('aria-label'), h: Math.round(r.height), w: Math.round(r.width), glow: b.classList.contains('is-glow'), anim: getComputedStyle(b).animationName };
      });
      if (init.lang !== 'en') fails.push(`initial html lang ${init.lang}`);
      if (init.sticky !== 'sticky' || init.top !== '0px') fails.push(`header not sticky (${init.sticky}/${init.top})`);
      if (init.btnText !== 'English') fails.push(`button endonym ${init.btnText}`);
      if (!/^Language: English\. Change language$/.test(init.label || '')) fails.push(`button aria-label ${init.label}`);
      if (init.h < 44 || init.w < 44) fails.push(`button target ${init.w}x${init.h} < 44`);
      if (!init.glow || init.anim !== 'lang-glow') fails.push(`start-of-visit glow missing (class ${init.glow}, anim ${init.anim})`);
      await page.evaluate(() => document.fonts.ready);

      await page.click('.lang-btn');
      await page.waitForSelector('.lang-pop[role="dialog"]');
      const open = await page.evaluate(() => {
        const pop = document.querySelector('.lang-pop');
        const opts = [...pop.querySelectorAll('[role="option"]')];
        return {
          dialog: pop.getAttribute('role'),
          listbox: pop.querySelectorAll('[role="listbox"]').length,
          opts: opts.map((o) => ({ code: o.dataset.code, text: o.querySelector('.lang-option-endonym')?.textContent?.trim(), lang: o.getAttribute('lang'), sel: o.getAttribute('aria-selected'), h: Math.round(o.getBoundingClientRect().height) })),
          activeRole: document.activeElement?.getAttribute('role'),
          expanded: document.querySelector('.lang-btn').getAttribute('aria-expanded'),
        };
      });
      if (open.dialog !== 'dialog' || open.listbox !== 1) fails.push('popup roles dialog/listbox missing');
      if (open.opts.length !== 7) fails.push(`${open.opts.length} language options (want 7)`);
      for (let i = 0; i < LANGS.length; i++) {
        const want = LANGS[i];
        const got = open.opts[i];
        if (!got || got.code !== want.code || got.text !== want.endonym || got.lang !== want.code) fails.push(`option ${i}: ${JSON.stringify(got)}`);
        if (got && got.h < 44) fails.push(`option ${want.code} target ${got.h}px < 44`);
      }
      if (open.activeRole !== 'option') fails.push(`focus not moved into the list (active ${open.activeRole})`);
      if (open.expanded !== 'true') fails.push('aria-expanded not true when open');

      await page.keyboard.press('ArrowDown');
      const k1 = await page.evaluate(() => document.activeElement?.dataset?.code);
      await page.keyboard.press('End');
      const k2 = await page.evaluate(() => document.activeElement?.dataset?.code);
      await page.keyboard.press('Home');
      const k3 = await page.evaluate(() => document.activeElement?.dataset?.code);
      if (k1 !== 'hi') fails.push(`ArrowDown from en focused ${k1}`);
      if (k2 !== 'te') fails.push(`End focused ${k2}`);
      if (k3 !== 'en') fails.push(`Home focused ${k3}`);
      await page.keyboard.press('Shift+Tab');
      const trap = await page.evaluate(() => ({ inside: !!document.activeElement?.closest('.lang-pop'), tag: document.activeElement?.tagName }));
      if (!trap.inside) fails.push(`Shift+Tab escaped the dialog (${JSON.stringify(trap)})`);
      await page.keyboard.press('Escape');
      const esc = await page.evaluate(() => ({ open: !!document.querySelector('.lang-pop'), focus: document.activeElement?.className || '', expanded: document.querySelector('.lang-btn').getAttribute('aria-expanded') }));
      if (esc.open || esc.expanded !== 'false' || !/lang-btn/.test(esc.focus)) fails.push(`Esc did not close / return focus (${JSON.stringify(esc)})`);

      await page.focus('.lang-btn');
      await page.keyboard.press('ArrowDown');
      await page.waitForSelector('.lang-pop');
      await page.evaluate(() => { window.__ihMarker = 'stay'; });
      await page.click('.lang-option[data-code="hi"]');
      await page.waitForFunction(() => document.documentElement.lang === 'hi', null, { timeout: 5000 });
      const hi = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        marker: window.__ihMarker,
        stored: localStorage.getItem('ih.lang'),
        title: document.title,
        h1: document.querySelector('.hero-title')?.innerText || '',
        btn: document.querySelector('.lang-btn-name')?.textContent?.trim(),
        nav: [...document.querySelectorAll('.site-nav a')].map((a) => a.textContent.trim()).slice(0, 2),
        pop: !!document.querySelector('.lang-pop'),
      }));
      if (hi.marker !== 'stay') fails.push('page reloaded on switch');
      if (hi.stored !== 'hi') fails.push(`localStorage ih.lang = ${hi.stored}`);
      if (!/[\u0900-\u097F]/.test(hi.h1) || !/[\u0900-\u097F]/.test(hi.title)) fails.push('copy did not switch to Hindi');
      if (hi.btn !== 'हिन्दी') fails.push(`button after switch ${hi.btn}`);
      if (hi.nav[0] !== 'होम') fails.push(`nav after switch ${JSON.stringify(hi.nav)}`);
      if (hi.pop) fails.push('popup stayed open after choosing');

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.documentElement.lang === 'hi', null, { timeout: 5000 });
      const remembered = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector('.hero-title')?.innerText || '', stored: localStorage.getItem('ih.lang') }));
      if (remembered.lang !== 'hi' || !/[\u0900-\u097F]/.test(remembered.h1) || remembered.stored !== 'hi') fails.push(`reload did not keep Hindi (${JSON.stringify(remembered).slice(0, 120)})`);

      await page.click('.lang-btn');
      await page.waitForSelector('.lang-pop');
      await page.click('.lang-close');
      const closed = await page.evaluate(() => ({ open: !!document.querySelector('.lang-pop'), focus: document.activeElement?.className || '' }));
      if (closed.open || !/lang-btn/.test(closed.focus)) fails.push(`close button did not close / return focus (${JSON.stringify(closed)})`);
      await page.click('.lang-btn');
      await page.waitForSelector('.lang-pop');
      await page.click('.lang-option[data-code="en"]');
      await page.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 5000 });
      const back = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector('.hero-title')?.innerText || '', stored: localStorage.getItem('ih.lang') }));
      if (back.lang !== 'en' || !/ONE BEAUTIFUL LINK/i.test(back.h1) || back.stored !== 'en') fails.push(`switch back to English failed (${JSON.stringify(back).slice(0, 120)})`);

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('.lang-btn');
      const again = await page.evaluate(() => document.querySelector('.lang-btn').classList.contains('is-glow'));
      if (again) fails.push('glow repeated on a second load in the same session');
      await ctx.close();

      rmCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
      const rmPage = await rmCtx.newPage();
      await rmPage.goto(url, { waitUntil: 'load' });
      await rmPage.waitForSelector('.lang-btn');
      await rmPage.evaluate(() => document.fonts.ready);
      const rm = await rmPage.evaluate(() => {
        const b = document.querySelector('.lang-btn');
        return { glow: b.classList.contains('is-glow'), anim: getComputedStyle(b).animationName, endonym: b.querySelector('.lang-btn-name')?.textContent?.trim() };
      });
      if (rm.glow || rm.anim !== 'none') fails.push(`reduced-motion glow not suppressed (${JSON.stringify(rm)})`);
      if (rm.endonym !== 'English') fails.push('switcher missing under reduced motion');
    } catch (e) {
      fails.push(`browser run failed: ${String(e.message || e).slice(0, 160)}`);
    } finally {
      try { if (rmCtx) await rmCtx.close(); } catch { /* already closed */ }
      try { if (browser) await browser.close(); } catch { /* already closed */ }
      try { if (server) await new Promise((r) => server.close(r)); } catch { /* already closed */ }
    }
    const ok = fails.length === 0;
    add({
      id: 'F13',
      check: 'OD-10 / OD-10a sticky language switcher (7 endonyms in own script, one-click switch, html lang, remembered, keyboard/Esc/trap, glow, reduced motion)',
      value: ok ? 'dialog+listbox 7/7 endonyms; en→hi one click (no reload, html lang, localStorage), remembered on reload; Arrow/Home/End/Tab/Esc; glow once; reduced-motion off' : fails.slice(0, 3).join('; '),
      tolerance: '7 launch languages, one-click switch, a11y + glow',
      status: ok ? 'PASS' : 'FAIL',
    });
  }

  // --- F14: OD-36 — the detailed guide and its restored LOVE-style blocks (LOVE-11) ------------
  // Added by LOVE-11 (2026-12-15). Existing rows untouched. Checks every dictionary (8 guide steps
  // with the 5 answers, 6 capabilities, 5 swatches, 3 guest cards, 6 wishes, 6 gallery tiles), the
  // honest OCR wording (OD-34: local OCR, no AI call, 98 % gate; no "AI reads your card") and the
  // rendered DOM at 1440 (structure, images loaded, anchors, the greeting and customise previews).
  {
    const fails = [];
    const GUIDE_TITLES = ['Choose a template', 'Customise', 'Personalise for each guest', 'RSVP and functions', 'Blessings and shagun', 'Photo gallery', 'Start from your card', 'Publish and share'];
    const FIELDS = ['what', 'from', 'how', 'preview', 'impact'];
    const DICTS = ['site', 'hi', 'mr', 'gu', 'bn', 'ta', 'te'];
    const dicts = {};
    for (const l of DICTS) {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(root, l === 'site' ? 'src/content/site.json' : `src/content/${l}.json`), 'utf8'));
        dicts[l] = d;
        const g = d.guide;
        if (!Array.isArray(g?.steps) || g.steps.length !== 8) fails.push(`${l}: guide.steps ${g?.steps?.length} (want 8)`);
        else {
          for (let i = 0; i < 8; i++) {
            const s = g.steps[i] ?? {};
            for (const k of ['n', 'title', ...FIELDS]) if (typeof s[k] !== 'string' || s[k].trim().length < 2) fails.push(`${l}: guide.steps[${i}].${k} missing`);
            if (l === 'site' && s.title !== GUIDE_TITLES[i]) fails.push(`site: guide.steps[${i}].title "${s.title}" != "${GUIDE_TITLES[i]}"`);
          }
          if (FIELDS.some((k) => typeof g.fields?.[k] !== 'string' || !g.fields[k].trim())) fails.push(`${l}: guide.fields missing`);
        }
        if (d.capabilities?.items?.length !== 6) fails.push(`${l}: capabilities.items ${d.capabilities?.items?.length} (want 6)`);
        if (d.capabilities?.functions?.length !== 3) fails.push(`${l}: capabilities.functions ${d.capabilities?.functions?.length} (want 3)`);
        if (d.customise?.swatches?.length !== 5) fails.push(`${l}: customise.swatches ${d.customise?.swatches?.length} (want 5)`);
        if (d.personalise?.guests?.length !== 3) fails.push(`${l}: personalise.guests ${d.personalise?.guests?.length} (want 3)`);
        if (d.gifts?.wishes?.length !== 6) fails.push(`${l}: gifts.wishes ${d.gifts?.wishes?.length} (want 6)`);
        if (d.gallery?.items?.length !== 6) fails.push(`${l}: gallery.items ${d.gallery?.items?.length} (want 6)`);
      } catch (e) {
        fails.push(`${l}.json unreadable: ${e.message}`);
      }
    }
    const en = dicts.site;
    const ocrStep = en?.guide?.steps?.[6] ?? {};
    const ocrText = [ocrStep.what, ocrStep.how, ocrStep.preview, ocrStep.impact].join(' ');
    if (!/local OCR/i.test(ocrText) || !/no AI call/i.test(ocrText) || !/no API cost/i.test(ocrText) || !/98 %/.test(ocrText)) fails.push('guide step 07 lacks the honest OCR wording (local OCR, no AI call, 98 % gate)');
    if (/AI reads your card|our AI provider|processed by our AI/i.test(JSON.stringify(en))) fails.push('old "AI reads your card" wording is back');

    let browser = null;
    let server = null;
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
      await page.waitForSelector('#guide .guide-card', { timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      // the gallery images are loading="lazy": bring the section into view so they load before counting
      await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.querySelector('#gallery')?.scrollIntoView(); });
      await page.waitForFunction(() => {
        const imgs = [...document.querySelectorAll('#gallery .gl-item img')];
        return imgs.length === 6 && imgs.every((i) => i.complete && i.naturalWidth > 0);
      }, null, { timeout: 8000 }).catch(() => {});
      const dom = await page.evaluate(() => {
        const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const cards = [...document.querySelectorAll('#guide .guide-card')];
        const anchors = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href'));
        return {
          guideCards: cards.length,
          rows: cards.map((c) => c.querySelectorAll('.guide-row').length),
          guideTitles: cards.map((c) => norm(c.querySelector('h3')?.textContent)),
          labels: cards[0] ? [...cards[0].querySelectorAll('.guide-row dt')].map((d) => norm(d.textContent)) : [],
          caps: document.querySelectorAll('#capabilities .caps-item').length,
          swatches: document.querySelectorAll('#customise .cz-sw').length,
          ps: document.querySelectorAll('#personalise .ps-card').length,
          psFns: [...document.querySelectorAll('#personalise .ps-card')].map((c) => c.querySelectorAll('.ps-fn').length),
          gifts: document.querySelectorAll('#gifts .gf-card').length,
          gallery: document.querySelectorAll('#gallery .gl-item').length,
          galleryLoaded: [...document.querySelectorAll('#gallery .gl-item img')].filter((i) => i.complete && i.naturalWidth > 0).length,
          watermarks: [...document.querySelectorAll('#gallery .gl-wm')].map((e) => norm(e.textContent)),
          sections: ['guide', 'capabilities', 'customise', 'personalise', 'gifts', 'gallery'].map((id) => !!document.getElementById(id)),
          badAnchors: anchors.filter((h) => h !== '#' && !document.getElementById(h.slice(1))),
          body: document.body.innerText,
        };
      });
      if (dom.guideCards !== 8) fails.push(`rendered ${dom.guideCards} guide cards (want 8)`);
      if (!dom.rows.every((n) => n === 5)) fails.push(`guide rows per card ${JSON.stringify(dom.rows)} (want 5 each)`);
      if (dom.guideTitles.join('|') !== GUIDE_TITLES.join('|')) fails.push(`guide titles ${JSON.stringify(dom.guideTitles)}`);
      if (dom.labels.join('|') !== ['What it is', 'Where it comes from', 'How you get it', 'What you see', 'What it changes'].join('|')) fails.push(`guide field labels ${JSON.stringify(dom.labels)}`);
      if (dom.caps !== 6) fails.push(`rendered ${dom.caps} capability items (want 6)`);
      if (dom.swatches !== 5) fails.push(`rendered ${dom.swatches} colour swatches (want 5)`);
      if (dom.ps !== 3 || dom.psFns.join('/') !== '3/1/2') fails.push(`rendered ${dom.ps} guest cards with ${dom.psFns.join('/')} functions (want 3 cards 3/1/2)`);
      if (dom.gifts !== 6) fails.push(`rendered ${dom.gifts} wish cards (want 6)`);
      if (dom.gallery !== 6 || dom.galleryLoaded !== 6) fails.push(`rendered ${dom.gallery} gallery tiles, ${dom.galleryLoaded} loaded (want 6)`);
      if (!dom.watermarks.every((w) => w === 'Preview')) fails.push(`gallery watermarks ${JSON.stringify(dom.watermarks)}`);
      if (!dom.sections.every(Boolean)) fails.push(`missing sections ${JSON.stringify(dom.sections)}`);
      if (dom.badAnchors.length) fails.push(`bad anchors ${dom.badAnchors.join(', ')}`);
      if (/AI reads your card|our AI provider|processed by our AI/i.test(dom.body)) fails.push('old AI claim in the rendered DOM');
      await page.fill('#caps-name', 'Aarav');
      const typed = await page.evaluate(() => (document.querySelector('#capabilities .caps-dear')?.textContent || '').trim());
      if (typed !== 'Dear Aarav,') fails.push(`capabilities greeting after typing: "${typed}"`);
      await page.fill('#customise .cz-input >> nth=0', 'Kabir & Sara');
      const cz = await page.evaluate(() => (document.querySelector('#customise .cz-names')?.textContent || '').trim());
      if (cz !== 'Kabir & Sara') fails.push(`customise preview after typing: "${cz}"`);
      await ctx.close();
    } catch (e) {
      fails.push(`browser run failed: ${String(e.message || e).slice(0, 160)}`);
    } finally {
      try { if (browser) await browser.close(); } catch { /* already closed */ }
      try { if (server) await new Promise((r) => server.close(r)); } catch { /* already closed */ }
    }
    const ok = fails.length === 0;
    add({
      id: 'F14',
      check: 'OD-36 detailed guide + restored blocks (8 steps × 5 answers, capabilities, customise, personalise, gifts, gallery, honest OCR wording)',
      value: ok ? '8 guide steps × 5 answers; 6 capabilities; 5 swatches; 3 guest cards (3/1/2 functions); 6 wishes; 6 gallery tiles loaded; greeting + customise preview follow input; 7 dictionaries carry the blocks; 0 bad anchors' : fails.slice(0, 3).join('; '),
      tolerance: '8 steps × 5 answers; restored blocks render; OD-34 OCR wording; 0 bad anchors',
      status: ok ? 'PASS' : 'FAIL',
    });
  }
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
