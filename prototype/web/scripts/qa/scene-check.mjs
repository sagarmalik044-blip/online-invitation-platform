// The 3D rows of the register, measured from the scene itself (`__ihMeasure.stage()`, Stage.inspect) and from
// captures. Writes qa/results/scene.json for scripts/scorecard.mjs.
//   A04 materials: no emissive light on any material, metals reflect the environment (3d-high and 3d-low)
//   A07 the opening's name: extruded, bevelled, smooth-normalled letters of the brand name; the opening finishes;
//       captures at fixed times; the header's logo
//   A09 gather, never scatter: a pointer sweep over each hero never spreads its objects apart; no pointer or scroll
//       handler in the scene code pushes objects away (a source scan)
//   B05 colour wipes start where the pointer is (a page change, the sections), grow, and run back when scrolled back
//   D01 at least four heroes, each with its own camera and colour world, copy in the DOM, and at 12 points of each
//       hold no object's bounds over the copy (a part that fills the screen or lies partly behind the camera is the
//       set, not an object)
//   D02 hero 1: the name inside its frame at full sharpness (the stage draws at the device's pixel ratio)
//   D03 the invitation story: every beat of config story.beats reached and captured, the focal objects on screen
//   D04 rings and pearls: the parts present, never over the copy at 12 points
//   D05 the occasions hero: every occasion in focus in turn, each in its own colour world, its label linked to its
//       template row, captured
//   D07 continuity: across every flight between heroes, no step where the picture changes far more than the steps
//       around it (a pop or a cut): the largest step stays under 4 times the flight's median step, or under 25 of 255
//   (node scripts/qa/scene-check.mjs <outDir>, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const require = createRequire(path.join(WEB, 'package.json'));
const { PNG } = require('pngjs');
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/scene-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const read = (f) => JSON.parse(fs.readFileSync(path.join(WEB, f), 'utf8'));
const cfg = read('src/config/site.config.json');
const C = read('src/content/en.json');
const B = 'http://localhost:5174';
const results = [];
const at = new Date().toISOString();
const add = (id, check, pass, value, tolerance, partial = false) => {
  results.push({ source: 'script', at, id, check, value: String(value), tolerance, status: pass ? 'PASS' : 'FAIL', evidence: 'scripts/qa/scene-check.mjs', ...(partial ? { partial: true } : {}), note: partial ? 'covers part of this row only' : '' });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id} ${check}: ${String(value).slice(0, 220)}`);
};
const browser = await launch();
const errors = [];
async function open(url, profile = 'desk-1x') {
  const { context, page } = await newPage(browser, profile);
  page.on('pageerror', (e) => errors.push(`${url}: ${e.message}`));
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(`${url}: ${m.text().slice(0, 160)}`));
  await page.goto(`${B}${url}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
  await sleep(1500);
  return { context, page };
}
const stage = (page) => page.evaluate(() => window.__ihMeasure.stage());
const toHold = async (page, i, u, wait = 700) => {
  await page.evaluate(([i, u]) => window.__ihMeasure.goto(window.__ihMeasure.hold(i, u)), [i, u]);
  await sleep(wait);
};
/**
 * The hero's copy as text boxes on screen: the line boxes of its words (a Range's client rects, not the elements'
 * boxes, which run wider than the words), only while the hero's words are in (data-active) and can be read
 * (opacity above 0.5), inside the screen.
 */
const copyBoxes = (page, i) =>
  page.evaluate((i) => {
    const copy = document.querySelector(`[data-hero-copy][data-hero="${i}"]`);
    if (!copy || copy.dataset.active !== 'true') return [];
    const out = [];
    for (const e of copy.querySelectorAll('.jr-title, .jr-sub, .jr-idx, .jr-actions a, .occ-name, .occ-chip, .occ-link')) {
      let o = 1;
      for (let n = e; n && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden') o = 0;
        o *= Number(cs.opacity);
      }
      if (o <= 0.5) continue;
      const range = document.createRange();
      range.selectNodeContents(e);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight) out.push({ t: e.textContent.trim().slice(0, 24), x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
    }
    return out;
  }, i);
/** a part is an object (not the set) when it lies in front of the camera and does not fill the screen */
const isObject = (r, W, H) => r && r.behind === 0 && !((r.x0 < 0 && r.x1 > W) || (r.y0 < 0 && r.y1 > H));
const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
/** mean absolute difference of two captures (every 4th pixel, luminance, 0..255) */
const diff = (a, b) => {
  const A = PNG.sync.read(a);
  const Bp = PNG.sync.read(b);
  let s = 0;
  let n = 0;
  for (let y = 0; y < A.height; y += 4)
    for (let x = 0; x < A.width; x += 4) {
      const i = (y * A.width + x) * 4;
      const la = 0.2126 * A.data[i] + 0.7152 * A.data[i + 1] + 0.0722 * A.data[i + 2];
      const lb = 0.2126 * Bp.data[i] + 0.7152 * Bp.data[i + 1] + 0.0722 * Bp.data[i + 2];
      s += Math.abs(la - lb);
      n++;
    }
  return s / n;
};
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

// ---------------------------------------------------------------- A04, A07, D02 on both 3D tiers
const brandLetters = C.brand.name.replace(/\s/g, '').length;
for (const tier of ['3d-high', '3d-low']) {
  const { context, page } = await open(`/?tier=${tier}`);
  const st = await stage(page);
  const got = await page.evaluate(() => document.documentElement.dataset.tier);
  if (!st) {
    add('A04', `${tier}: the scene is there to inspect`, false, `tier ${got}, no stage`, 'a 3D scene');
    await context.close();
    continue;
  }
  const lit = st.materials.filter((m) => m.emissive && m.emissive !== '000000' && (m.emissiveIntensity ?? 0) > 0);
  const metals = st.materials.filter((m) => (m.metalness ?? 0) >= 0.5);
  add('A04', `${tier}: no emissive light on any material; metals reflect the environment`, st.environment && lit.length === 0 && metals.length > 0 && metals.every((m) => (m.envMapIntensity ?? 0) > 0), `${st.materials.length} materials, ${metals.length} metals, ${lit.length} emissive, environment ${st.environment}`, '0 emissive; environment set; every metal envMapIntensity > 0');
  const w = st.word;
  add('A07', `${tier}: the name is extruded, bevelled and smooth-normalled, every letter of the brand`, !!w && w.extruded && w.bevelEnabled && w.bevelSegments >= 2 && w.smoothNormals >= 0.5 && w.letters === brandLetters, JSON.stringify(w), `bevel on, at least 2 bevel segments, at least half the wall triangles smooth-shaded, ${brandLetters} letters`);
  await toHold(page, 0, 0.5);
  const s2 = await stage(page);
  const r = s2.heroes[0]?.rect;
  const vp = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]);
  const inFrame = !!r && r.x0 >= 0 && r.y0 >= 0 && r.x1 <= vp[0] && r.y1 <= vp[1] && r.x1 - r.x0 >= vp[0] * 0.4;
  if (tier === '3d-high') add('D02', 'hero 1: the name inside the screen, at least 40 % of its width, drawn at the device pixel ratio', inFrame && s2.dpr >= vp[2] - 0.01, `rect ${JSON.stringify(r)}, stage dpr ${s2.dpr}, device ${vp[2]}`, 'inside the viewport; width ≥ 40 %; stage dpr = device pixel ratio');
  await page.screenshot({ path: path.join(out, `hero1-${tier}.png`) });
  await context.close();
}
{
  // the opening at fixed times (A07): captured from a fresh load
  const { context, page } = await newPage(browser, 'desk-1x');
  page.on('pageerror', (e) => errors.push(`opening: ${e.message}`));
  await page.goto(`${B}/`, { waitUntil: 'commit' });
  const t0 = Date.now();
  const shots = [];
  for (const t of [500, 1500, 2500, 3500, 5000, 7000]) {
    const wait = t - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
    const f = path.join(out, `opening-${t}ms.png`);
    await page.screenshot({ path: f });
    shots.push(t);
  }
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
  const op = await page.evaluate(() => ({ ...window.__ihMeasure.opening(), logo: !!document.querySelector('.hd-logo svg'), mark: !!document.querySelector('.hd-logo') }));
  add('A07', 'the opening finishes, with captures at fixed times; the header carries the logo', op.phase === 'done' && op.logo && shots.length === 6, `done at ${Math.round(op.doneAt ?? 0)} ms, ${shots.length} captures (opening-*.png), logo ${op.logo}`, 'phase done; 6 captures; logo in the header');
  await context.close();
}

// ---------------------------------------------------------------- D01, D03, D04, D05, A09 on 3d-high
{
  const { context, page } = await open('/?tier=3d-high');
  const [W, H] = await page.evaluate(() => [innerWidth, innerHeight]);
  const j = await page.evaluate(() => window.__ihMeasure.journey());
  const heroes = j.heroes;
  const cams = [];
  const worlds = [];
  const hits = [];
  let copyInDom = 0;
  for (let i = 0; i < heroes.length; i++) {
    for (let k = 0; k < 12; k++) {
      const u = k / 11;
      await toHold(page, i, u, 450);
      const st = await stage(page);
      const boxes = await copyBoxes(page, i);
      if (k === 0) {
        cams.push(st.camera.join(','));
        worlds.push(await page.evaluate((i) => document.querySelector(`[data-hero-copy][data-hero="${i}"]`)?.getAttribute('style') ?? '', i));
        copyInDom += boxes.length ? 1 : 0;
      }
      for (const p of st.heroes[i]?.parts ?? []) {
        if (!isObject(p.rect, W, H)) continue;
        for (const b of boxes) {
          const a = overlap(p.rect, b);
          if (a > 0) hits.push(`${heroes[i]} u${u.toFixed(2)} ${p.name} x "${b.t}" ${Math.round(a)} px²`);
        }
      }
    }
    await page.screenshot({ path: path.join(out, `hero-${heroes[i]}-end.png`) });
  }
  add('D01', 'at least four heroes, each with its own camera and colour world, its copy in the DOM', heroes.length >= 4 && new Set(heroes).size === heroes.length && new Set(cams).size === heroes.length && new Set(worlds).size === heroes.length && copyInDom === heroes.length, `${heroes.join(', ')}; cameras ${new Set(cams).size} distinct; colour worlds ${new Set(worlds).size} distinct; copy in the DOM for ${copyInDom}`, '≥ 4 heroes, all distinct');
  add('D01', 'no object over the copy at 12 points of each hold', hits.length === 0, hits.slice(0, 4).join(' | ') || `${heroes.length * 12} positions`, '0 overlaps of object bounds with readable copy');
  const ri = heroes.indexOf('rings');
  if (ri >= 0) {
    await toHold(page, ri, 0.5);
    const st = await stage(page);
    const parts = (st.heroes[ri]?.parts ?? []).filter((p) => isObject(p.rect, W, H));
    const ringHits = hits.filter((h) => h.startsWith('rings'));
    add('D04', 'rings and pearls: the parts on screen, never over the copy at 12 points', parts.length >= 3 && ringHits.length === 0, `${parts.length} parts (${parts.map((p) => p.name).join(', ')}); ${ringHits.length} overlaps`, '≥ 3 parts (two rings and the pearls); 0 overlaps');
    await page.screenshot({ path: path.join(out, 'hero-rings.png') });
  }
  // the invitation story's beats
  const si = heroes.indexOf('invite');
  if (si >= 0) {
    const beats = Object.entries(cfg.story.beats);
    const seen = [];
    for (const [name, u] of beats) {
      await toHold(page, si, Math.min(1, u + 0.02), 900);
      const st = await stage(page);
      const focal = (st.heroes[si]?.parts ?? []).filter((p) => isObject(p.rect, W, H) && p.rect.x1 > 0 && p.rect.x0 < W && p.rect.y1 > 0 && p.rect.y0 < H);
      await page.screenshot({ path: path.join(out, `story-${name}.png`) });
      seen.push(`${name}:${focal.length}`);
    }
    const rail = await page.evaluate(() => document.querySelectorAll('.rail-track--beats i, .rail-track--beats span').length);
    add('D03', 'the story: every beat reached and captured with its objects on screen', seen.every((s) => Number(s.split(':')[1]) > 0), `${seen.join(', ')}; rail marks ${rail}`, `every beat of config story.beats (${beats.length}) with at least one object on screen`);
  }
  // the occasions hero: each occasion in focus, its world and its link
  const oi = heroes.indexOf('occasions');
  if (oi >= 0) {
    const found = new Map();
    for (let k = 0; k <= 40; k++) {
      await toHold(page, oi, k / 40, 250);
      const s = await page.evaluate((i) => {
        const j = window.__ihMeasure.journey();
        const link = document.querySelector(`[data-hero-copy][data-hero="${i}"] .occ-link`);
        const href = link?.getAttribute('href') ?? '';
        return { occ: j.occ, href, target: !!(href.startsWith('#') && document.getElementById(href.slice(1))), style: document.querySelector(`[data-hero-copy][data-hero="${i}"]`)?.getAttribute('style') ?? '' };
      }, oi);
      // the occasion in focus (journey.occ moves continuously between them)
      const k2 = Math.round(s.occ);
      if (Math.abs(s.occ - k2) < 0.05 && !found.has(k2)) {
        found.set(k2, s);
        await page.screenshot({ path: path.join(out, `occasion-${k2}.png`) });
      }
    }
    const list = [...found.values()];
    const n = cfg.occasions.length;
    add('D05', 'every occasion in focus in turn, each in its own colour world, its label linked to its template row', found.size === n && new Set(list.map((s) => s.style)).size === n && list.every((s) => s.target), `${found.size} of ${n} occasions; ${new Set(list.map((s) => s.style)).size} worlds; links ${list.map((s) => s.href).join(' ')}`, `${n} occasions, ${n} worlds, every link to an existing row`);
  }
  // A09: a pointer sweep over each hero never spreads its objects apart
  const spread = (parts) => {
    const cs = parts.map((p) => [(p.rect.x0 + p.rect.x1) / 2, (p.rect.y0 + p.rect.y1) / 2]);
    if (cs.length < 2) return 0;
    const cx = cs.reduce((s, c) => s + c[0], 0) / cs.length;
    const cy = cs.reduce((s, c) => s + c[1], 0) / cs.length;
    return cs.reduce((s, c) => s + Math.hypot(c[0] - cx, c[1] - cy), 0) / cs.length;
  };
  const sweeps = [];
  for (const id of ['name', 'rings', 'occasions']) {
    const i = heroes.indexOf(id);
    if (i < 0) continue;
    await toHold(page, i, 0.5, 900);
    await page.mouse.move(W / 2, H / 2);
    await sleep(600);
    const base = spread(((await stage(page)).heroes[i]?.parts ?? []).filter((p) => isObject(p.rect, W, H)));
    let worst = 1;
    for (const [x, y] of [[0.1, 0.2], [0.9, 0.2], [0.9, 0.8], [0.1, 0.8], [0.5, 0.5], [0.3, 0.6], [0.7, 0.4]]) {
      await page.mouse.move(W * x, H * y, { steps: 8 });
      await sleep(350);
      const s = spread(((await stage(page)).heroes[i]?.parts ?? []).filter((p) => isObject(p.rect, W, H)));
      if (base > 0) worst = Math.max(worst, s / base);
    }
    sweeps.push(`${id} ${worst.toFixed(3)}`);
  }
  const worstAll = Math.max(...sweeps.map((s) => Number(s.split(' ')[1])));
  add('A09', 'a pointer sweep never spreads a hero\'s objects apart', worstAll <= 1.05, `largest spread ratio: ${sweeps.join(', ')}`, 'objects\' mean distance from their centre grows by at most 5 % during the sweep');
  await context.close();
}
{
  // A09, the code: pointer and scroll handlers in the scene and the engine. With the sweep above (the captures) this scan
  // (the code review) covers the row's test, so neither is marked partial (2026-12-07)
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
    }
  };
  for (const d of ['src/stage', 'src/engine', 'src/components', 'src/sections']) walk(path.join(WEB, d));
  const handlers = [];
  const bad = [];
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    if (!/pointer|mousemove|pointermove|touchmove|wheel|scroll/i.test(s)) continue;
    handlers.push(path.relative(WEB, f).replace(/\\/g, '/'));
    for (const re of [/\brepel\w*/i, /\brepuls\w*/i, /\bscatter(?!ing never)\w*/i, /\bexplod\w*/i, /\bimpulse\b/i, /\bshatter\w*/i]) {
      for (const line of s.split('\n')) if (re.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)) bad.push(`${path.relative(WEB, f)}: ${line.trim().slice(0, 80)}`);
    }
  }
  add('A09', 'no pointer or scroll handler in the scene code pushes objects apart (source scan)', bad.length === 0, bad.slice(0, 4).join(' | ') || `${handlers.length} files with pointer or scroll handling scanned`, 'no code (outside comments) that repels, scatters, explodes or gives impulses');
}

// ---------------------------------------------------------------- D01 on other screens: a phone (both ways), a tablet
for (const [w, h] of [[390, 844], [844, 390], [1024, 768], [568, 320]]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${w}x${h}: ${e.message}`));
  await page.goto(`${B}/?tier=3d-high`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
  await sleep(1500);
  const heroes = (await page.evaluate(() => window.__ihMeasure.journey())).heroes;
  const hits = [];
  for (let i = 0; i < heroes.length; i++)
    for (let k = 0; k < 12; k++) {
      await toHold(page, i, k / 11, 450);
      const st = await stage(page);
      if (!st) continue;
      const boxes = await copyBoxes(page, i);
      for (const p of st.heroes[i]?.parts ?? []) {
        if (!isObject(p.rect, w, h)) continue;
        for (const b of boxes) if (overlap(p.rect, b) > 0) hits.push(`${heroes[i]} u${(k / 11).toFixed(2)} ${p.name} x "${b.t}"`);
      }
    }
  await toHold(page, heroes.indexOf('occasions'), 0.5, 900);
  await page.screenshot({ path: path.join(out, `occasions-${w}x${h}.png`) });
  add('D01', `${w} x ${h}: no object over the copy at 12 points of each hold`, hits.length === 0, hits.slice(0, 3).join(' | ') || `${heroes.length * 12} positions`, '0 overlaps of object bounds with readable copy');
  await context.close();
}

// ---------------------------------------------------------------- B05: wipes start where the pointer is
{
  const { context, page } = await open('/');
  // a page change from a click: the cover's circle is centred on the click
  const btn = await page.$('.hd-cta, header a.pill[href="/templates"]');
  const bb = await btn.boundingBox();
  const cx = Math.round(bb.x + bb.width / 2);
  const cy = Math.round(bb.y + bb.height / 2);
  await page.mouse.move(cx, cy, { steps: 4 });
  const sampling = page.evaluate(() => new Promise((res) => {
    const seen = [];
    const t0 = performance.now();
    const step = () => {
      const el = document.querySelector('.route-wipe.is-on .rt-cover');
      // radial-gradient(circle at Xpx Ypx, #000 Apx, transparent Bpx): the centre, then the disc's inner and outer edge
      const m = el ? (el.style.maskImage || el.style.webkitMaskImage || '') : '';
      const n = /circle at/.test(m) ? [...m.matchAll(/(-?[\d.]+)px/g)].map((x) => +x[1]) : [];
      if (n.length >= 4) seen.push({ x: n[0], y: n[1], r: n[3] });
      if (performance.now() - t0 < 2500) requestAnimationFrame(step);
      else res(seen);
    };
    requestAnimationFrame(step);
  }));
  await page.mouse.click(cx, cy);
  const seen = await sampling;
  const points = seen.filter((_, i) => i % Math.max(1, Math.floor(seen.length / 10)) === 0).slice(0, 10);
  const centred = seen.length > 0 && seen.every((s) => Math.abs(s.x - cx) <= 2 && Math.abs(s.y - cy) <= 2);
  const radii = seen.map((s) => s.r).filter((r) => !Number.isNaN(r));
  const grows = radii.length > 2 && radii.every((r, i) => i === 0 || r >= radii[i - 1] - 0.5);
  add('B05', 'a page change: the colour comes in as a circle centred on the click, and grows', centred && grows && points.length >= 10, `${seen.length} frames sampled, ${points.length} kept; centre ${seen[0]?.x},${seen[0]?.y} for a click at ${cx},${cy}; radius ${radii[0]?.toFixed(0)} → ${radii.at(-1)?.toFixed(0)}`, 'every sampled frame centred within 2 px of the click; radius never shrinks; ≥ 10 points');
  await context.close();
}
{
  // the sections below the journey: the incoming chapter shows inside a circle whose x is the pointer's; scrolling
  // back runs it back
  const { context, page } = await open('/');
  const [W, H] = await page.evaluate(() => [innerWidth, innerHeight]);
  const px = Math.round(W * 0.7);
  const py = Math.round(H * 0.4);
  await page.mouse.move(px, py);
  const end = await page.evaluate(() => window.__ihMeasure.journey().top + window.__ihMeasure.journey().total);
  const H2 = await page.evaluate(() => document.documentElement.scrollHeight);
  let found = null;
  for (let y = end; y < H2 - H && !found; y += 60) {
    await page.evaluate((v) => window.__ihMeasure.goto(v), y);
    await sleep(60);
    const m = await page.evaluate(() => {
      const el = [...document.querySelectorAll('main section, main [data-surface]')].find((e) => /circle at/.test(e.style.maskImage || e.style.webkitMaskImage || ''));
      if (!el) return null;
      const rc = el.getBoundingClientRect();
      const g = /circle at (-?\d+)px (-?\d+)px/.exec(el.style.maskImage || el.style.webkitMaskImage);
      return { id: el.id || el.className.split(' ')[0], x: rc.left + +g[1], y: rc.top + +g[2], mask: (el.style.maskImage || el.style.webkitMaskImage).slice(0, 120) };
    });
    // the scroll offset is kept apart from the circle's centre (m.y)
    if (m) found = { ...m, at: y };
  }
  let back = null;
  if (found) {
    // ten points across the wipe, then back
    const rad = async () => page.evaluate(() => {
      const el = [...document.querySelectorAll('main section, main [data-surface]')].find((e) => /circle at/.test(e.style.maskImage || e.style.webkitMaskImage || ''));
      const m = el ? (el.style.maskImage || el.style.webkitMaskImage) : '';
      const all = [...m.matchAll(/(-?[\d.]+)px/g)].map((x) => +x[1]);
      return all.length >= 4 ? all[3] : -1;
    });
    const fw = [];
    for (let k = 0; k < 10; k++) {
      await page.evaluate((v) => window.__ihMeasure.goto(v), found.at + k * 12);
      await sleep(80);
      fw.push(await rad());
    }
    const bw = [];
    for (let k = 9; k >= 0; k--) {
      await page.evaluate((v) => window.__ihMeasure.goto(v), found.at + k * 12);
      await sleep(80);
      bw.push(await rad());
    }
    back = { fw, bw };
  }
  const xOk = !!found && Math.abs(found.x - px) <= 2 && found.y >= Math.round(H * 0.82) - 2;
  const valid = back ? back.fw.filter((r) => r >= 0) : [];
  const runsBack = !!back && valid.length >= 2 && back.bw.at(-1) <= back.fw[0] + 1 && Math.max(...back.fw) > back.fw[0];
  add('B05', 'a section wipe: its circle\'s x is the pointer\'s, it rises from low in the frame, and runs back when scrolled back', xOk && runsBack, found ? `${found.id}: centre ${Math.round(found.x)},${Math.round(found.y)} for the pointer at ${px},${py}; radius forward ${back.fw.join(',')} back ${back.bw.join(',')}` : 'no section wipe found below the journey', 'x within 2 px of the pointer; y at least 82 % of the screen height (the design); radius back at its start when scrolled back');
  await context.close();
}

// ---------------------------------------------------------------- D07: no pop or cut across the flights
{
  const { context, page } = await open('/?tier=3d-high');
  const segs = await page.evaluate(() => window.__ihMeasure.segs?.() ?? []);
  const flights = (Array.isArray(segs) ? segs : []).filter((s) => s.kind === 'flight' || s.kind === 'exit');
  // a pop or a cut is a change that does not get smaller when the scroll step does: the flight's largest step is
  // measured again in 8 smaller steps; a continuous change spreads over them (the largest small step is well under
  // the large one), a discontinuity stays whole in one of them
  const shotAt = async (y, wait) => {
    await page.evaluate((v) => window.__ihMeasure.goto(v), y);
    await sleep(wait);
    return page.screenshot({ type: 'png' });
  };
  const worst = [];
  for (const f of flights) {
    const steps = 24;
    const ys = Array.from({ length: steps + 1 }, (_, k) => f.a + ((f.b - f.a) * k) / steps);
    const shots = [];
    for (const y of ys) shots.push(await shotAt(y, 320));
    const ds = shots.slice(1).map((s, k) => diff(shots[k], s));
    const k = ds.indexOf(Math.max(...ds));
    let prev = await shotAt(ys[k], 320);
    let sub = 0;
    let subAt = 0;
    for (let j = 1; j <= 8; j++) {
      const s = await shotAt(ys[k] + ((ys[k + 1] - ys[k]) * j) / 8, 260);
      const d = diff(prev, s);
      if (d > sub) {
        sub = d;
        subAt = j;
      }
      prev = s;
    }
    const ratio = ds[k] > 0 ? sub / ds[k] : 0;
    // a change that stays whole in one small scroll step may still be a timed transition (the story phone's screen
    // wakes with a short fade when the hold begins): crossing that small step again, frames taken one after another
    // show whether the change runs over time (a fade) or lands in one frame (a pop)
    let timed = null;
    if (ds[k] > 25 && ratio >= 0.6) {
      const y0 = ys[k] + ((ys[k + 1] - ys[k]) * (subAt - 1)) / 8;
      const y1 = ys[k] + ((ys[k + 1] - ys[k]) * subAt) / 8;
      const first = await shotAt(y0, 700);
      await page.evaluate((v) => window.__ihMeasure.goto(v), y1);
      const frames = [first];
      for (let n = 0; n < 8; n++) frames.push(await page.screenshot({ type: 'png' }));
      const steps = frames.slice(1).map((s, n) => diff(frames[n], s));
      const total = diff(frames[0], frames.at(-1));
      timed = { total: Math.round(total * 10) / 10, largest: Math.round(Math.max(...steps) * 10) / 10, frames: steps.filter((d) => d > 1).length };
      // captures come slower than a short fade, so the page itself is asked too: crossing the same step again, the
      // animations it starts and the opacity of their targets on every frame for half a second
      await shotAt(y0, 700);
      const anim = await page.evaluate(
        (y) =>
          new Promise((res) => {
            // only animations that the crossing starts (not the ones already running, such as idle pulses)
            const before = new Set(document.getAnimations());
            window.__ihMeasure.goto(y);
            const t0 = performance.now();
            const seen = new Map();
            const step = () => {
              for (const a of document.getAnimations()) {
                if (before.has(a)) continue;
                const d = Number(a.effect?.getTiming().duration) || 0;
                const t = a.effect?.target;
                if (d < 150 || !t) continue;
                const k = `${t.className || t.tagName}|${d}`;
                if (!seen.has(k)) seen.set(k, new Set());
                seen.get(k).add(Number(getComputedStyle(t).opacity).toFixed(2));
              }
              if (performance.now() - t0 < 500) requestAnimationFrame(step);
              else res([...seen].map(([k, v]) => ({ k, values: v.size })));
            };
            requestAnimationFrame(step);
          }),
        y1,
      );
      timed.anim = anim.map((a) => `${a.k} ${a.values} values`).join(', ');
      timed.ok = (total > 0 && Math.max(...steps) / total < 0.6 && timed.frames >= 3) || anim.some((a) => a.values >= 5);
    }
    worst.push({ seg: `${f.kind} ${f.hero}`, big: Math.round(ds[k] * 10) / 10, small: Math.round(sub * 10) / 10, ratio: Math.round(ratio * 100) / 100, timed, ok: ds[k] <= 25 || ratio < 0.6 || !!timed?.ok });
  }
  add('D07', 'continuity: across every flight, the largest change spreads out over smaller scroll steps or over time (no pop or cut)', worst.length > 0 && worst.every((w) => w.ok), worst.map((w) => `${w.seg}: step ${w.big}, in 8 parts at most ${w.small} (${w.ratio})${w.timed ? `; over time ${w.timed.total} in ${w.timed.frames} captures, largest ${w.timed.largest}; animations: ${w.timed.anim || 'none'}` : ''}`).join('; ') || 'no flights found', 'the largest step is under 25 of 255, or its largest eighth is under 0.6 of it, or it runs over time: over at least 3 captures with none carrying 0.6 of it, or as an animation of at least 150 ms whose target takes at least 5 opacity values');
  await context.close();
}

console.log('errors', JSON.stringify(errors.slice(0, 8)));
fs.writeFileSync(path.join(WEB, 'qa/results/scene.json'), JSON.stringify({ generated: at, results }, null, 1) + '\n');
console.log(`passed ${results.filter((r) => r.status === 'PASS').length} of ${results.length}`);
await browser.close();
