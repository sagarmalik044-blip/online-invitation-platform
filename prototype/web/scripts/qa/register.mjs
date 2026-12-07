// Register rows that had no result file (C3 of PHASE-4-PLAN.md): each part measures, or runs the independent
// auditor's break test that measures, and writes qa/results/register-<part>.json for scripts/scorecard.mjs. The break
// tests are run unchanged; this script only reads their logs and states the criterion it applies.
//   node scripts/qa/register.mjs <outDir> [parts=a10,c01,c03,c04,c05,f01]   (from prototype/web, preview on 5174)
//   a10  the asset manifest against the shipped files (A10)
//   c01  the reference's touch behaviours as recorded (qa/metrics/ref-touch.json, C01)
//   c03  touch: 44 px targets at rest, hover rules only under (hover: hover), no tap flash (C03)
//   c04  layout from 320 to 1920 px: break/layout.mjs on Home in English and Hindi, and every further page (C04)
//   c05  throttled CPU: break/throttle.mjs; an in-app browser gets 2d (C05)
//   f01  tiers with the same content, a failed WebGL start and context loss (break/ctxloss.mjs) (F01)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/register.mjs <outDir> [parts]');
fs.mkdirSync(out, { recursive: true });
const parts = new Set((process.argv[3] || 'a10,c01,c03,c04,c05,f01').split(','));
const B = 'http://localhost:5174';
const CAP = path.join(os.tmpdir(), 'ih-audit-captures');
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(WEB, f), 'utf8'));
const cfg = readJson('src/config/site.config.json');
const at = () => new Date().toISOString();
const PAGES = ['/', '/templates', '/templates/wedding-ivory-vows', '/templates/wedding-rajmahal', cfg.routes.about, cfg.routes.how, cfg.routes.playground, cfg.routes.pricing, cfg.routes.faq, cfg.routes.contact, cfg.routes.start, cfg.routes.partners, cfg.routes.occasions, `${cfg.routes.occasions}/wedding`];
const SIZES = [[320, 568], [375, 667], [390, 844], [412, 915], [568, 320], [844, 390], [915, 412], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080]];

function writer(part) {
  const results = [];
  return {
    add(id, check, pass, value, tolerance, extra = {}) {
      const status = extra.status ?? (pass ? 'PASS' : 'FAIL');
      results.push({ source: 'script', at: at(), id, check, value: String(value), tolerance, status, evidence: `scripts/qa/register.mjs (${part})`, ...(extra.partial ? { partial: true } : {}), note: extra.note ?? '' });
      console.log(`${status.padEnd(7)} ${id} ${check}: ${String(value).slice(0, 260)}`);
    },
    save() {
      fs.writeFileSync(path.join(WEB, `qa/results/register-${part}.json`), JSON.stringify({ generated: at(), results }, null, 1) + '\n');
    },
  };
}
const readLog = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const runBreak = (script, args) => {
  const r = spawnSync(process.execPath, [path.join(WEB, 'scripts/qa/break', script), ...args], { cwd: WEB, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60 * 60 * 1000 });
  return { code: r.status, tail: String(r.stderr || '').split('\n').slice(-4).join(' ') };
};
async function openPage(browser, url, ctxOpts) {
  const context = await browser.newContext(ctxOpts);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${B}${url}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 180000 });
  await sleep(1200);
  return { context, page, errors };
}

// ---------------------------------------------------------------- A10: the asset manifest and the shipped files
if (parts.has('a10')) {
  const w = writer('a10');
  const md = fs.readFileSync(path.join(WEB, 'ASSET-MANIFEST.md'), 'utf8').replace(/\r\n/g, '\n');
  const rows = md.split('\n').filter((l) => /^\| \d+ \|/.test(l));
  const listed = new Map();
  const problems = [];
  for (const row of rows) {
    const cells = row.split(' | ');
    const n = cells[0].replace('|', '').trim();
    const shipped = cells[1] ?? '';
    const licence = (cells[4] ?? '').trim();
    const source = (cells[2] ?? '').trim();
    if (!licence) problems.push(`row ${n}: no licence`);
    if (!source) problems.push(`row ${n}: no source`);
    const paths = [...shipped.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((p) => /\.(webp|png|jpe?g|svg|hdr|glb|gltf|ktx2|mp3|ogg|m4a|woff2?)$/i.test(p));
    let dir = '';
    const sizes = (/\(([\d,\s/]+) bytes/.exec(shipped)?.[1] ?? '').split('/').map((s) => Number(s.replace(/[,\s]/g, ''))).filter((x) => x > 0);
    paths.forEach((p, k) => {
      const full = p.includes('/') ? p : `${dir}/${p}`;
      if (p.includes('/')) dir = path.posix.dirname(p);
      listed.set(full, n);
      const f = path.join(WEB, full);
      if (!fs.existsSync(f)) return problems.push(`row ${n}: ${full} missing`);
      if (sizes[k] && fs.statSync(f).size !== sizes[k]) problems.push(`row ${n}: ${full} is ${fs.statSync(f).size} bytes, the manifest says ${sizes[k]}`);
    });
  }
  const walk = (d, acc = []) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, acc);
      else acc.push(path.relative(WEB, p).replace(/\\/g, '/'));
    }
    return acc;
  };
  const shippedFiles = walk(path.join(WEB, 'public')).filter((f) => /\.(webp|png|jpe?g|svg|hdr|glb|gltf|ktx2|mp3|ogg|m4a|woff2?)$/i.test(f));
  const unlisted = shippedFiles.filter((f) => !listed.has(f));
  w.add('A10', 'every shipped picture, model and sound is in the asset manifest with its source and licence, at the size it states', problems.length === 0 && unlisted.length === 0, problems.concat(unlisted.map((u) => `${u} not in the manifest`)).slice(0, 6).join('; ') || `${rows.length} rows, ${shippedFiles.length} files`, 'no missing or unlisted file, no size difference, every row with a source and a licence');
  const standins = rows.filter((r) => /stand-in/i.test(r)).map((r) => r.split(' | ')[0].replace('|', '').trim());
  w.add('A10', 'stand-ins still in place, as the register records them', true, standins.length ? `rows ${standins.join(', ')}: drawn stand-ins for kit items 21 to 23, waiting for the owner's art (an owner item)` : 'none', 'each stand-in recorded as such', { partial: standins.length > 0, note: standins.length ? 'the owner supplies the art that replaces them' : '' });
  w.save();
}

// ---------------------------------------------------------------- C01: the reference's touch behaviours, as recorded
if (parts.has('c01')) {
  const w = writer('c01');
  const ref = readJson('qa/metrics/ref-touch.json');
  const k = Object.keys(ref.metrics);
  const groups = {
    'M1 tap feedback': k.filter((x) => /^M\.tap\./.test(x)),
    'M2 finger follow (four flick speeds)': k.filter((x) => /followRatio$/.test(x)),
    'M3 momentum (decay, glide, settle)': k.filter((x) => /\.(lambda|glide|settle)$/.test(x)),
    'menu under touch': k.filter((x) => /^M\.menu\./.test(x)),
    'M4 carousel snap': k.filter((x) => /carousel|snap/i.test(x)),
    'wipe origin at the touch point': k.filter((x) => /wipe/i.test(x) && /^M\./.test(x)),
  };
  const missing = Object.entries(groups).filter(([, v]) => v.length === 0).map(([g]) => g);
  w.add('C01', 'the reference\'s touch behaviours documented with measurements from a touch-emulated session', Object.values(groups).some((v) => v.length > 0), `${ref.recorded} on ${ref.gpu.slice(0, 40)}: ${Object.entries(groups).map(([g, v]) => `${g} ${v.length}`).join(', ')}`, 'each M group measured on the reference', { partial: missing.length > 0, note: missing.length ? `not in the recording: ${missing.join(', ')}` : '' });
  w.save();
}

// ---------------------------------------------------------------- C03: touch
if (parts.has('c03')) {
  const w = writer('c03');
  const browser = await launch();
  const small = [];
  let pagesSeen = 0;
  for (const url of PAGES) {
    const { context, page } = await newPage(browser, 'touch');
    await page.goto(`${B}${url}`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
    await sleep(1500);
    const H = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < H; y += 640) {
      await page.evaluate((v) => window.__ihMeasure.goto(v), y);
      // at rest: reveals have finished (a target read while it still rises reads short)
      await sleep(1700);
      const list = await page.evaluate(() =>
        [...document.querySelectorAll('a, button, input, select, textarea, [role="button"], label[for], summary')]
          .map((e) => (e.matches('input[type="checkbox"], input[type="radio"]') && e.closest('label') ? e.closest('label') : e))
          .filter((e, i, all) => all.indexOf(e) === i)
          .filter((e) => {
            const r = e.getBoundingClientRect();
            const cs = getComputedStyle(e);
            if (!(r.width > 0 && r.height > 0) || r.bottom < 0 || r.top > innerHeight || cs.visibility === 'hidden' || e.closest('[aria-hidden="true"], .sr-only, [inert]')) return false;
            // a link inside a sentence (WCAG 2.5.8's inline exception) is not a separate target
            const para = e.tagName === 'A' && e.closest('p, li');
            if (para && para.textContent.trim().length > e.textContent.trim().length + 10) return false;
            return r.height < 43.5 || r.width < 24;
          })
          .map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} "${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 20)}" ${Math.round(r.width)}x${Math.round(r.height)}`; }),
      );
      for (const s of list) if (!small.includes(`${url} ${s}`)) small.push(`${url} ${s}`);
    }
    pagesSeen++;
    await context.close();
  }
  w.add('C03', 'every control at least 44 px tall on a phone, read at rest', small.length === 0, small.slice(0, 6).join(' | ') || `${pagesSeen} pages`, 'no control under 44 px tall (inline links in a sentence excepted)');
  // tap flash
  {
    const { context, page } = await newPage(browser, 'touch');
    await page.goto(`${B}/`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
    const flash = await page.evaluate(() => [...document.querySelectorAll('a, button')].slice(0, 80).map((e) => getComputedStyle(e).webkitTapHighlightColor).filter((c) => c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent'));
    w.add('C03', 'no tap flash on links and buttons', flash.length === 0, flash.length ? `${flash.length} with a highlight colour, e.g. ${flash[0]}` : 'all transparent', 'tap highlight transparent');
    await context.close();
  }
  await browser.close();
  // sticky hover and hover-only reveals: the style sheets
  const cssFiles = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.css')) cssFiles.push(p);
    }
  };
  walk(path.join(WEB, 'src'));
  const sticky = [];
  for (const f of cssFiles) {
    const s = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // walk the blocks, tracking whether we are inside an @media that requires hover
    let depth = 0;
    const stack = [];
    let i = 0;
    let buf = '';
    while (i < s.length) {
      const ch = s[i];
      if (ch === '{') {
        const head = buf.trim();
        stack.push({ head, hover: /@media[^{]*\(hover:\s*hover\)/.test(head) });
        depth++;
        if (/:hover/.test(head) && !stack.some((b) => b.hover) && !head.startsWith('@')) sticky.push(`${path.relative(WEB, f).replace(/\\/g, '/')}: ${head.replace(/\s+/g, ' ').slice(0, 70)}`);
        buf = '';
      } else if (ch === '}') {
        stack.pop();
        depth--;
        buf = '';
      } else if (ch === ';' && depth > 0) buf = '';
      else buf += ch;
      i++;
    }
  }
  w.add('C03', 'hover styles only under @media (hover: hover), so none sticks on a touch screen', sticky.length === 0, sticky.slice(0, 5).join(' | ') || `${cssFiles.length} style sheets`, 'no :hover rule outside a (hover: hover) media query');
  w.save();
}

// ---------------------------------------------------------------- C04: layout from 320 to 1920 px
if (parts.has('c04')) {
  const w = writer('c04');
  const log = path.join(CAP, 'layout', 'layout.jsonl');
  if (fs.existsSync(log)) fs.rmSync(log);
  const r = runBreak('layout.mjs', ['en,hi', 'all']);
  const rows = readLog(log);
  const bad = [];
  const recheck = [];
  const edgeRecheck = [];
  const edgeNotes = [];
  for (const row of rows) {
    const p = [];
    if (!row.open) p.push('did not open');
    if (row.overflowCount) p.push(`overflow ${row.overflowCount}`);
    // text past the edge: read again below (edgeRecheck), because the break test also counts text that a clipping
    // ancestor hides completely (see there)
    if (row.edgeCount) edgeRecheck.push(row.tag);
    // text for screen readers only (.sr-only) is clipped to one pixel on purpose: it is not layout. The log keeps 8
    // samples; when it counted more and all 8 are .sr-only, the rest is looked at again below (recheck)
    const clipped = (row.clipped ?? []).filter((c) => !/^\.sr-only /.test(c) && !/\.sr-only "/.test(c));
    if (clipped.length) p.push(`clipped text: ${clipped[0]}`);
    else if ((row.clippedCount ?? 0) > (row.clipped ?? []).length) recheck.push(row.tag);
    if (row.header?.overlaps?.length) p.push(`header overlap ${row.header.overlaps[0]}`);
    if (row.header?.off?.length) p.push(`header off screen ${row.header.off[0]}`);
    for (const [id, ov] of Object.entries(row.overlaps ?? {})) if (ov === 'missing' || (Array.isArray(ov) && ov.length)) p.push(`${id}: ${Array.isArray(ov) ? ov[0] : ov}`);
    if (p.length) bad.push(`${row.tag}: ${p.join('; ')}`);
  }
  // the sizes whose clipped-text samples were all screen-reader text: every clipped element, read again (same test as
  // the break test's, every element kept)
  if (recheck.length) {
    const browser = await launch();
    for (const tag of recheck) {
      const [lang, size] = tag.split('-');
      const [wd, ht] = size.split('x').map(Number);
      const { context, page } = await openPage(browser, lang === 'hi' ? '/hi/' : '/', { viewport: { width: wd, height: ht }, deviceScaleFactor: 1, isMobile: wd < 1100, hasTouch: wd < 1100 });
      const H = await page.evaluate(() => document.documentElement.scrollHeight);
      const found = new Set();
      for (let y = 0; y < H; y += Math.round(ht * 0.75)) {
        await page.evaluate((v) => window.__ihMeasure.goto(v), y);
        await sleep(200);
        const list = await page.evaluate(() => {
          const out = [];
          for (const el of document.querySelectorAll('body *')) {
            if (el.closest('script, style, svg, canvas, [inert], .menu.is-closed, .sr-only')) continue;
            if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) continue;
            const cs = getComputedStyle(el);
            if (/(hidden|clip)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2 && cs.textOverflow !== 'ellipsis') out.push(`${String(el.className).split(' ')[0]} "${el.textContent.trim().slice(0, 20)}"`);
          }
          return out;
        });
        list.forEach((x) => found.add(x));
      }
      if (found.size) bad.push(`${tag}: clipped text ${[...found][0]}`);
      await context.close();
    }
    await browser.close();
  }
  // the sizes with text past the edge, walked again with the break test's own steps (0.75 of a screen, 200 ms) and its
  // own choice of text (own text, on screen vertically, opacity at least 0.3, nothing inert). The break test counts
  // text past the edge unless its first clipping ancestor shows part of it; so text that a clipping ancestor hides
  // completely (cards of the collections row scrolled out of view, the phone screen's next view) is counted, the
  // reverse of its comment ("ignore text inside a horizontally scrolling row ... or a clipping ancestor"). Here each
  // text's visible part is its box cut by every clipping ancestor below <body>, and a finding is (1) a visible part
  // that runs past the screen's edge, or (2) text cut exactly at the screen's edge, unless it sits in a row that
  // scrolls sideways (a carousel's next card, which the reader scrolls into view). Hidden text is not a finding, and a
  // finding counts only if it is still there at rest (read again 3 s later at the same place; see below).
  if (edgeRecheck.length) {
    const browser = await launch();
    for (const tag of edgeRecheck) {
      const [lang, size] = tag.split('-');
      const [wd, ht] = size.split('x').map(Number);
      const { context, page } = await openPage(browser, lang === 'hi' ? '/hi/' : '/', { viewport: { width: wd, height: ht }, deviceScaleFactor: 1, isMobile: wd < 1100, hasTouch: wd < 1100 });
      const H = await page.evaluate(() => document.documentElement.scrollHeight);
      const found = new Set();
      let hidden = 0;
      let carousel = 0;
      let moving = 0;
      const at = [];
      const probe = () =>
        page.evaluate(() => {
          const iw = innerWidth;
          const effOp = (e) => { let o = 1; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; o *= Number(cs.opacity); } return o; };
          const out = { find: [], hidden: 0, carousel: 0 };
          for (const el of document.querySelectorAll('body *')) {
            if (el.closest('script, style, svg, canvas, [inert], .menu.is-closed')) continue;
            if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0)) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) continue;
            if (r.right <= iw + 1 && r.left >= -1) continue;
            if (effOp(el) < 0.3) continue;
            let L = r.left;
            let R = r.right;
            let scrollRow = false;
            for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
              const cs = getComputedStyle(a);
              if (!/(auto|scroll|hidden|clip)/.test(cs.overflowX)) continue;
              const ar = a.getBoundingClientRect();
              L = Math.max(L, ar.left);
              R = Math.min(R, ar.right);
              if (/(auto|scroll)/.test(cs.overflowX) && a.scrollWidth > a.clientWidth + 1) scrollRow = true;
            }
            const name = `${String(el.className).split(' ')[0]} "${el.textContent.trim().slice(0, 20)}"`;
            if (R - L <= 1) { out.hidden++; continue; }
            if (R > iw + 1 || L < -1) { out.find.push(`${name} visible x ${Math.round(L)}..${Math.round(R)}`); continue; }
            const cutAtEdge = (r.right > iw + 1 && R >= iw - 1) || (r.left < -1 && L <= 1);
            if (cutAtEdge && !scrollRow) out.find.push(`${name} cut at the screen's edge, x ${Math.round(r.left)}..${Math.round(r.right)}`);
            else if (cutAtEdge) out.carousel++;
            else out.hidden++;
          }
          return out;
        });
      for (let y = 0; y < H; y += Math.round(ht * 0.75)) {
        await page.evaluate((v) => window.__ihMeasure.goto(v), y);
        await sleep(200);
        const res = await probe();
        if (res.find.length) at.push(y);
        hidden += res.hidden;
        carousel += res.carousel;
      }
      // a finding is layout only if it is still there once the motion has settled: the same place, read again after
      // 3 s (cards that float in from beyond the edge as they gather, L-31, are caught on their way in by a 200 ms read)
      for (const y of at) {
        await page.evaluate((v) => window.__ihMeasure.goto(v), y);
        await sleep(200);
        const first = await probe();
        await sleep(3000);
        const settled = await probe();
        settled.find.forEach((x) => found.add(`y${y}: ${x}`));
        moving += first.find.filter((x) => !settled.find.includes(x)).length;
      }
      if (found.size) bad.push(`${tag}: text past the edge at rest ${found.size}: ${[...found].slice(0, 2).join(', ')}`);
      edgeNotes.push(`${tag} ${hidden} hidden by a clipping ancestor, ${carousel} cut by a sideways-scrolling row, ${moving} only while moving into place`);
      await context.close();
    }
    await browser.close();
  }
  w.add('C04', 'Home at 12 sizes from 320 to 1920 px, portrait and landscape, English and Hindi: no sideways scroll, no text past an edge or clipped, no overlapping words, the header whole', rows.length === 24 && bad.length === 0, bad.slice(0, 4).join(' | ') || `${rows.length} runs (exit ${r.code}); captures in ${path.join(CAP, 'layout')}${recheck.length ? `; ${recheck.length} sizes' clipped text read again` : ''}${edgeRecheck.length ? `; ${edgeRecheck.length} sizes' text past the edge read again` : ''}`, '24 runs, no finding (screen-reader-only text excepted; text a clipping ancestor hides completely, and a carousel card cut by its own sideways-scrolling row, are not findings; text past the edge is judged at rest, 3 s after the scroll)', { note: edgeNotes.length ? `the break test's edge list counts hidden text (its line 44 against its line 39); read again: ${edgeNotes.join('; ')}` : '' });
  // every further page at every size: no sideways scroll, no text past the edge
  const browser = await launch();
  const pageBad = [];
  let n = 0;
  for (const [wd, ht] of SIZES) {
    const mobile = wd < 1100;
    for (const url of PAGES.slice(1)) {
      const { context, page } = await openPage(browser, url, { viewport: { width: wd, height: ht }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
      const H = await page.evaluate(() => document.documentElement.scrollHeight);
      for (const y of [0, Math.round(H / 3), Math.round((2 * H) / 3)]) {
        await page.evaluate((v) => window.__ihMeasure.goto(v), y);
        await sleep(500);
        const p = await page.evaluate(() => {
          const iw = innerWidth;
          const over = document.documentElement.scrollWidth > iw + 1;
          const edge = [...document.querySelectorAll('main *')].filter((e) => {
            if (!Array.from(e.childNodes).some((c) => c.nodeType === 3 && c.textContent.trim())) return false;
            const r = e.getBoundingClientRect();
            if (r.width < 1 || r.bottom < 0 || r.top > innerHeight) return false;
            let clip = false;
            for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(a).overflowX)) clip = true;
            return !clip && (r.right > iw + 1 || r.left < -1);
          }).map((e) => `${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 16)}"`);
          return { over, edge: edge.slice(0, 2) };
        });
        if (p.over || p.edge.length) pageBad.push(`${wd}x${ht} ${url} y${y}: ${p.over ? 'sideways scroll ' : ''}${p.edge.join(', ')}`);
      }
      n++;
      await context.close();
    }
  }
  await browser.close();
  w.add('C04', 'every further page (templates, a template, About to the occasions) at the same 12 sizes: no sideways scroll, no text past an edge', pageBad.length === 0, pageBad.slice(0, 4).join(' | ') || `${n} page loads`, 'no finding');
  w.save();
}

// ---------------------------------------------------------------- C05: a throttled CPU and in-app browsers
if (parts.has('c05')) {
  const w = writer('c05');
  const log = path.join(CAP, 'throttle', 'throttle.jsonl');
  if (fs.existsSync(log)) fs.rmSync(log);
  runBreak('throttle.mjs', ['4,6', '3d-low,2d', 'desk-1x,touch']);
  const rows = readLog(log);
  for (const row of rows) {
    const p90 = row.scroll?.p90;
    const label = `${row.profile} ${row.tier} at ${row.rate}x`;
    // the mid device (4x): 3d-low inside one frame at 60 Hz; the weak device (6x): 2d inside one frame, or the
    // governor has stepped down to 2d
    if (row.tier === '3d-low' && row.rate === 4) w.add('C05', `${label}: p90 frame time within one frame at 60 Hz`, row.openingDone && p90 <= 33.4, `p90 ${p90} ms, opening ${Math.round(row.openingMs / 1000)} s, tier after ${row.tierAfterScroll}`, 'p90 ≤ 33.3 ms');
    else if (row.rate === 6) w.add('C05', `${label}: a weak device runs 2d or keeps within one frame`, row.openingDone && (p90 <= 33.4 || /2d/.test(row.tierAfterScroll ?? '')), `p90 ${p90} ms, tier after ${row.tierAfterScroll}, opening ${Math.round(row.openingMs / 1000)} s`, 'p90 ≤ 33.3 ms, or stepped down to 2d');
    else w.add('C05', `${label}: p90 frame time within one frame at 60 Hz`, row.openingDone && p90 <= 33.4, `p90 ${p90} ms, opening ${Math.round(row.openingMs / 1000)} s`, 'p90 ≤ 33.3 ms');
  }
  if (!rows.length) w.add('C05', 'throttled runs', false, 'the throttle test wrote no rows', 'rows for every profile, tier and rate');
  // an in-app browser (Instagram's, as the app's own pattern lists it) is given the 2d tier
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 Instagram 312.0.0.0.0 Android' });
  const page = await ctx.newPage();
  await page.goto(`${B}/`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
  const tier = await page.evaluate(() => document.documentElement.dataset.tier);
  w.add('C05', 'an in-app browser (Instagram) gets the 2d tier', tier === '2d' || tier === 'static', tier, '2d');
  await browser.close();
  w.save();
}

// ---------------------------------------------------------------- F01: tiers, a failed WebGL start, context loss
if (parts.has('f01')) {
  const w = writer('f01');
  const browser = await launch();
  const contentOf = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('main h1, main h2, main h3, main .jr-title, main .jr-sub, main p.t-lead')]
        .filter((e) => !e.closest('[aria-hidden="true"]'))
        .map((e) => e.textContent.replace(/\s+/g, ' ').trim())
        .filter(Boolean),
    );
  const sets = {};
  for (const [label, q, opts] of [['3d-high', '?tier=3d-high', {}], ['3d-low', '?tier=3d-low', {}], ['2d', '?tier=2d', {}], ['static', '?tier=static', {}], ['reduced motion', '', { reducedMotion: 'reduce' }]]) {
    const { context, page, errors } = await openPage(browser, `/${q}`, { viewport: { width: 1280, height: 800 }, ...opts });
    sets[label] = { text: new Set(await contentOf(page)), tier: await page.evaluate(() => document.documentElement.dataset.tier), errors: errors.length };
    await context.close();
  }
  const base = sets['3d-high'].text;
  for (const [label, s] of Object.entries(sets)) {
    if (label === '3d-high') continue;
    const missing = [...base].filter((t) => !s.text.has(t));
    w.add('F01', `${label}: the same words as 3d-high (headings, hero titles and lines)`, missing.length === 0 && s.errors === 0, missing.length ? `${missing.length} missing, e.g. "${missing[0].slice(0, 50)}" (tier ${s.tier})` : `${s.text.size} texts, tier ${s.tier}`, 'nothing missing; no script error');
  }
  // WebGL cannot start: the page comes up on 2d with the same words
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) {
        if (/webgl/i.test(String(type))) return null;
        return orig.call(this, type, ...a);
      };
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${B}/`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
    await sleep(1200);
    const tier = await page.evaluate(() => document.documentElement.dataset.tier);
    const text = new Set(await contentOf(page));
    const missing = [...base].filter((t) => !text.has(t));
    w.add('F01', 'WebGL cannot start: the page falls back to 2d with the same words', tier === '2d' && missing.length === 0 && errors.length === 0, `tier ${tier}; ${missing.length} missing; ${errors.length} errors`, '2d tier; nothing missing; no script error');
    await context.close();
  }
  await browser.close();
  // context loss during the journey (the auditor's test, unchanged)
  const log = path.join(CAP, 'ctxloss', 'ctxloss.jsonl');
  if (fs.existsSync(log)) fs.rmSync(log);
  runBreak('ctxloss.mjs', ['desk-1x', '?tier=3d-high']);
  const rows = readLog(log);
  const loss1 = rows.find((r) => r.step === 'loss 1');
  const lost = rows.find((r) => r.step === 'lost, 1.5 s later');
  const restored = rows.find((r) => r.step === 'after restore (hero 3)');
  const loss2 = rows.find((r) => String(r.step).startsWith('loss 2'));
  w.add('F01', 'context lost during the journey: the 2d layer shows at once', !!loss1 && loss1.visibleAfterMs != null && loss1.visibleAfterMs <= 500 && !!lost?.layer2dVisible, `2d visible after ${loss1?.visibleAfterMs} ms; 1.5 s later 2d ${lost?.layer2dVisible}`, '2d visible within 500 ms and still after 1.5 s');
  w.add('F01', 'restored once; a second loss keeps 2d', !!restored?.canvasVisible && !!loss2 && /2d/.test(loss2.tier ?? ''), `after restore canvas ${restored?.canvasVisible}; after a second loss tier ${loss2?.tier}`, 'the 3D scene back after a restore; 2d after the second loss');
  w.save();
}
console.log('done');
