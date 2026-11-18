// Records behaviour time series for one site and profile with real input events (wheel, mouse,
// keyboard, touch). Raw recordings go to the out folder (outside the repository: reference data is
// third-party). Metrics are computed from them by analyze.mjs. Usage:
//   node scripts/harness/measure.mjs --site ref|ours --profile desk-1x --suite load,scroll,... --out <dir>
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { launch, newPage, outDir, parseArgs, sleep, record, gpuInfo } from './lib/browser.mjs';
import { SITES } from './sites.mjs';

const args = parseArgs();
const key = args.site;
const site = SITES[key];
if (!site) throw new Error('--site ref|ours');
const profile = args.profile || 'desk-1x';
const suites = (args.suite || 'load,scroll,hero,pointer,menu,list,reveal,route').split(',');
const dir = outDir(args);
const url = args.url || site.url;
const rawPath = path.join(dir, `raw-${key}-${profile}.json`);
const raw = fs.existsSync(rawPath) && args.fresh !== 'true' ? JSON.parse(fs.readFileSync(rawPath, 'utf8')) : {};
raw.meta = { ...(raw.meta || {}), site: key, url, profile, date: new Date().toISOString() };
const save = () => fs.writeFileSync(rawPath, JSON.stringify(raw));
const log = (...a) => console.log(`[${key} ${profile}]`, ...a);

const browser = await launch();
const { context, page, cdp } = await newPage(browser, profile);
const vp = page.viewportSize();

const off = () => page.evaluate(site.offset);
async function settle(stableMs = 250, maxWait = 5000) {
  let last = await off();
  let stable = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < maxWait) {
    await sleep(50);
    const o = await off();
    if (Math.abs(o - last) < 0.5) { stable += 50; if (stable >= stableMs) return o; } else stable = 0;
    last = o;
  }
  return last;
}
async function wheelTo(target, { delta = 100, gap = 35 } = {}) {
  let o = await off();
  for (let guard = 0; guard < 400 && Math.abs(target - o) > delta * 0.75; guard++) {
    const dir = Math.sign(target - o);
    const n = Math.max(1, Math.min(25, Math.floor(Math.abs(target - o) / delta)));
    for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dir * delta); await sleep(gap); }
    o = await settle(150, 4000);
  }
  return settle();
}
async function load({ fresh = true } = {}) {
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'commit', timeout: 90000 });
  await page.waitForFunction(site.ready, null, { timeout: 120000, polling: 100 });
  const ms = Date.now() - t0;
  await sleep(Number(args.hold || 3500));
  await page.mouse.move(vp.width * 0.5, vp.height * 0.55);
  await sleep(300);
  return ms;
}
async function pageOffsetOf(sel) {
  const o = await off();
  const top = await page.evaluate((s) => { const el = document.querySelector(s); return el ? el.getBoundingClientRect().top : null; }, sel);
  return top == null ? null : top + o;
}
async function shot(clip) {
  const buf = await page.screenshot({ clip, animations: 'allow' });
  return PNG.sync.read(buf);
}
function diff(a, b) {
  let s = 0, n = 0;
  for (let i = 0; i < a.data.length; i += 16) { s += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); n++; }
  return s / n / 3;
}

// Frame strips through the DevTools screencast (for canvas-drawn behaviour: loader mark, page
// transition iris, bending cards). Frames are saved as PNG in the out folder with their time.
async function screencast(name, fn, { maxWidth = 480, maxHeight = 300 } = {}) {
  const frames = [];
  const onFrame = (ev) => {
    frames.push({ ts: ev.metadata.timestamp * 1000, data: ev.data });
    cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
  };
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', { format: 'png', maxWidth, maxHeight, everyNthFrame: 1 });
  const wall0 = Date.now();
  let ret;
  try { ret = await fn(); } finally {
    await cdp.send('Page.stopScreencast').catch(() => {});
    cdp.off('Page.screencastFrame', onFrame);
  }
  const fdir = path.join(dir, `frames-${key}-${profile}`, name);
  fs.rmSync(fdir, { recursive: true, force: true });
  fs.mkdirSync(fdir, { recursive: true });
  const stats = [];
  for (const f of frames) {
    const ms = Math.round(f.ts - wall0);
    const buf = Buffer.from(f.data, 'base64');
    fs.writeFileSync(path.join(fdir, `f-${String(ms).padStart(6, '0')}.png`), buf);
    const png = PNG.sync.read(buf);
    let sum = 0, dark = 0, bright = 0, n = 0;
    for (let i = 0; i < png.data.length; i += 16) {
      const l = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
      sum += l; n++; if (l < 30) dark++; if (l > 225) bright++;
    }
    stats.push([ms, Math.round((sum / n) * 10) / 10, Math.round((dark / n) * 1000) / 1000, Math.round((bright / n) * 1000) / 1000]);
  }
  return { name, n: frames.length, wall0, stats, ret };
}

// ---------------------------------------------------------------- suites
const S = {};

S.frames = async () => {
  const out = {};
  await load();
  // opening on a warm cache: from navigation until the page has been revealed for 2.5 s
  out.opening = await screencast('opening', async () => {
    await page.goto(url, { waitUntil: 'commit', timeout: 90000 });
    await page.waitForFunction(site.ready, null, { timeout: 120000, polling: 100 });
    const at = Date.now();
    await sleep(2500);
    return { readyWall: at };
  });
  await sleep(1000);
  // menu, then a route change
  const m = site.probes.menu, R = site.probes.route;
  const box = await page.locator(m.button).first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await sleep(1300);
  const lb = await page.locator(R.link).nth(R.linkIndex).boundingBox();
  out.route = await screencast('route', async () => {
    await sleep(100);
    const at = Date.now();
    await page.mouse.click(lb.x + lb.width / 2, lb.y + lb.height / 2);
    await sleep(7000);
    return { clickWall: at, to: await page.evaluate(() => location.pathname) };
  });
  // back home, fast scroll pass for velocity-driven shapes
  await load();
  out.fast = await screencast('fast', async () => {
    const at = Date.now();
    for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 100); await sleep(16); }
    await sleep(1400);
    return { startWall: at };
  });
  for (const k of ['opening', 'route', 'fast']) log(`frames ${k}: ${out[k].n} frames`);
  return out;
};

S.load = async () => {
  // cold: a fresh context has an empty cache; the recording starts at document start
  const spec = { probes: site.probes.load, durationMs: 45000, untilGone: site.gone, afterMs: 3500 };
  const lctx = await newPage(browser, profile);
  await lctx.context.addInitScript(({ s }) => { const go = () => (window.__H ? window.__H.start(s) : setTimeout(go, 0)); go(); }, { s: spec });
  const out = {};
  for (const phase of ['cold', 'warm']) {
    await lctx.page.goto(url, { waitUntil: 'commit', timeout: 90000 });
    await lctx.page.waitForFunction(() => window.__H && window.__H.last, null, { timeout: 90000, polling: 200 });
    out[phase] = await lctx.page.evaluate(() => window.__H.take());
    out[phase].htmlClass = await lctx.page.evaluate(() => document.documentElement.className);
    log(`load ${phase}: cover gone at ${Math.round(out[phase].goneAt || -1)} ms, frames ${out[phase].t.length}`);
  }
  out.gpu = await gpuInfo(lctx.page);
  await lctx.context.close();
  return out;
};

S.scroll = async () => {
  await load();
  const probes = site.probes.scroll;
  const out = { s1: [], s1b: {}, s3: {} };
  for (let i = 0; i < 3; i++) {
    out.s1.push(await record(page, { probes, durationMs: 1700 }, async () => { await sleep(150); await page.mouse.wheel(0, 100); }));
    await sleep(250);
  }
  for (const d of [40, 240, 600]) {
    out.s1b[d] = await record(page, { probes, durationMs: 1900 }, async () => { await sleep(150); await page.mouse.wheel(0, d); });
    await sleep(250);
  }
  out.s2 = await record(page, { probes, durationMs: 3600 }, async () => { await sleep(150); for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, 100); await sleep(50); } });
  await sleep(300);
  out.s1up = await record(page, { probes, durationMs: 1700 }, async () => { await sleep(150); await page.mouse.wheel(0, -100); });
  for (const k of ['ArrowDown', 'PageDown', 'Space', 'ArrowUp']) {
    out.s3[k] = await record(page, { probes, durationMs: 1900 }, async () => { await sleep(150); await page.keyboard.press(k); });
    await sleep(250);
  }
  log('scroll done');
  return out;
};

S.hero = async () => {
  await load();
  const probes = site.probes.hero;
  const out = {};
  // slow, even scroll: 25 px wheel steps every 40 ms for about 3 s (target about 625 px/s)
  out.slow = await record(page, { probes, durationMs: 5200 }, async () => { await sleep(150); for (let i = 0; i < 72; i++) { await page.mouse.wheel(0, 25); await sleep(40); } });
  // fast pass for velocity-driven shape changes
  out.fast = await record(page, { probes, durationMs: 3600 }, async () => { await sleep(150); for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 100); await sleep(16); } await sleep(1200); for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, -100); await sleep(16); } });
  log('hero done');
  return out;
};

S.pointer = async () => {
  await load();
  const pt = site.probes.pointer;
  const out = {};
  out.info = await page.evaluate((p) => {
    const t = document.querySelector(p.target);
    return {
      bodyCursor: getComputedStyle(document.body).cursor,
      htmlCursor: getComputedStyle(document.documentElement).cursor,
      targetCursor: t ? getComputedStyle(t).cursor : null,
      follower: p.follower ? p.follower.map((s) => !!document.querySelector(s)) : null,
    };
  }, pt);
  const box = await page.locator(pt.target).first().boundingBox();
  if (box) {
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy + 140); await sleep(700);
    out.hoverIn = await record(page, { probes: pt.probes, durationMs: 1400 }, async () => { await sleep(120); await page.mouse.move(cx, cy); });
    out.hoverOut = await record(page, { probes: pt.probes, durationMs: 1300 }, async () => { await sleep(120); await page.mouse.move(cx, cy + 140); });
    await sleep(500);
    out.magnet = await record(page, { probes: pt.probes, durationMs: 1700 }, async () => {
      await page.mouse.move(box.x - 90, cy); await sleep(300);
      for (let i = 1; i <= 12; i++) { await page.mouse.move(box.x - 90 + (box.width / 2 + 90) * (i / 12), cy); await sleep(40); }
    });
    await page.mouse.move(cx, cy + 160); await sleep(600);
  }
  out.follow = await record(page, { probes: pt.probes, durationMs: 1500 }, async () => {
    await page.mouse.move(vp.width * 0.3, vp.height * 0.55); await sleep(500);
    await page.mouse.move(vp.width * 0.7, vp.height * 0.65);
  });
  // pointer response of the 3D scene, from pixels (screenshots of the canvas area)
  const clip = { x: Math.round(vp.width * 0.1), y: Math.round(vp.height * 0.3), width: Math.round(vp.width * 0.8), height: Math.round(vp.height * 0.55) };
  await page.mouse.move(vp.width * 0.25, vp.height * 0.6); await sleep(2200);
  const base = await shot(clip);
  const base2 = await shot(clip);
  const noise = diff(base, base2);
  const t0 = Date.now();
  await page.mouse.move(vp.width * 0.75, vp.height * 0.6);
  const series = [];
  while (Date.now() - t0 < 2600) { const img = await shot(clip); series.push([Date.now() - t0, diff(base, img)]); }
  out.scene = { noise, series };
  log('pointer done', JSON.stringify(out.info));
  return out;
};

S.menu = async () => {
  await load();
  const m = site.probes.menu;
  const box = await page.locator(m.button).first().boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const out = {};
  out.open = await record(page, { probes: m.probes, durationMs: 1900 }, async () => { await sleep(120); await page.mouse.click(cx, cy); });
  await sleep(500);
  out.close = await record(page, { probes: m.probes, durationMs: 1700 }, async () => { await sleep(120); await page.mouse.click(cx, cy); });
  log('menu done');
  return out;
};

S.list = async () => {
  await load();
  const L = site.probes.list;
  let target = L.at;
  if (target == null) { const y = await pageOffsetOf(L.anchorSel); target = y - vp.height * 0.3; }
  await page.mouse.move(vp.width - 20, vp.height * 0.5);
  await wheelTo(target);
  await sleep(800);
  const box = await page.locator(L.item).first().boundingBox();
  const out = { at: await off(), box };
  if (box) {
    const cx = box.x + box.width * 0.5, cy = box.y + box.height * 0.5;
    await page.mouse.move(Math.max(4, box.x - 40), cy); await sleep(700);
    out.enter = await record(page, { probes: L.probes, durationMs: 1500 }, async () => { await sleep(120); await page.mouse.move(cx, cy); });
    out.leave = await record(page, { probes: L.probes, durationMs: 1300 }, async () => { await sleep(120); await page.mouse.move(Math.max(4, box.x - 40), cy); });
  }
  log('list done', JSON.stringify(out.box));
  return out;
};

S.reveal = async () => {
  await load();
  const out = {};
  const items = [];
  for (const r of site.probes.reveal) {
    let at = r.at;
    if (at == null) { const y = await pageOffsetOf(r.anchorSel); at = y == null ? null : y - vp.height - 60; }
    if (at != null) items.push({ ...r, at });
  }
  items.sort((a, b) => a.at - b.at);
  await page.mouse.move(vp.width - 20, vp.height * 0.5);
  const done = new Set();
  for (const r of items) {
    const probes = items.filter((x) => Math.abs(x.at - r.at) < 5).map((x) => ({ id: x.key, sel: x.sel, all: true, live: true, max: 60, what: ['r', 'o', 'm'] }));
    if (done.has(r.at)) continue;
    done.add(r.at);
    await wheelTo(r.at);
    await sleep(600);
    out[r.at] = await record(page, { probes, durationMs: 3400 }, async () => { await sleep(150); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 100); await sleep(60); } });
    out[r.at].names = items.filter((x) => Math.abs(x.at - r.at) < 5).map((x) => [x.key, x.name]);
  }
  log('reveal done', items.map((r) => `${r.key}@${Math.round(r.at)}`).join(' '));
  return out;
};

S.route = async () => {
  await load();
  const R = site.probes.route;
  const m = site.probes.menu;
  const box = await page.locator(m.button).first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await sleep(1300);
  const link = page.locator(R.link).nth(R.linkIndex);
  const lb = await link.boundingBox();
  const probes = [
    { id: 'overlay', sel: R.overlay, live: true, what: ['r', 'o', 'clip'] },
    { id: 'canvas', sel: R.canvas, live: true, what: ['r', 'o'] },
    { id: 'url', sel: 'html', live: true, what: ['u'] },
    { id: 'title', sel: R.title, all: true, live: true, max: 30, what: ['r', 'o', 'm'] },
  ];
  const out = { from: url };
  out.rec = await record(page, { probes, durationMs: 7500 }, async () => { await sleep(150); await page.mouse.click(lb.x + lb.width / 2, lb.y + lb.height / 2); });
  out.to = await page.evaluate(() => location.pathname);
  log('route done ->', out.to);
  return out;
};

S.end = async () => {
  await load();
  const E = site.probes.end;
  await page.mouse.move(vp.width - 20, vp.height * 0.5);
  const max = await page.evaluate(([offExpr]) => {
    const se = document.scrollingElement;
    const ui = document.querySelector('#page-container');
    return ui ? ui.getBoundingClientRect().height - innerHeight : se.scrollHeight - innerHeight;
  }, [site.offset]);
  await wheelTo(max - 20, { delta: 100, gap: 30 });
  await sleep(1200);
  const probes = [
    { id: 'bar', sel: E.bar, live: true, what: ['r', 'm', 'o'] },
    { id: 'url', sel: 'html', live: true, what: ['u'] },
    { id: 'anchor', auto: 'anchors', n: 5, what: ['r'] },
    { id: 'overlay', sel: site.probes.route.overlay, live: true, what: ['r', 'o', 'clip'] },
  ];
  const out = { max, at: await off() };
  out.rec = await record(page, { probes, durationMs: 11000 }, async () => {
    await sleep(150);
    for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, 100); await sleep(50); }
    await sleep(1800);
    const t0 = Date.now();
    const startPath = await page.evaluate(() => location.pathname);
    while (Date.now() - t0 < 6000) {
      await page.mouse.wheel(0, 100); await sleep(50);
      if (await page.evaluate((p) => location.pathname !== p, startPath)) break;
    }
  });
  out.to = await page.evaluate(() => location.pathname);
  log('end done ->', out.to);
  return out;
};

S.touch = async () => {
  // touch profile only: native or virtual scroll, finger follow, momentum, tap feedback, menu
  await load();
  const out = {};
  out.info = await page.evaluate(() => ({
    bodyOverflow: getComputedStyle(document.body).overflow,
    scrollH: document.scrollingElement.scrollHeight,
    vh: innerHeight,
    pointerCoarse: matchMedia('(pointer: coarse)').matches,
    hoverNone: matchMedia('(hover: none)').matches,
    htmlClass: document.documentElement.className,
  }));
  out.info.off = await off();
  const probes = [{ id: 'anchor', auto: 'anchors', n: 7, what: ['r'] }, ...site.probes.scroll.filter((p) => p.id === 'off')];
  // real touch events (touchstart, touchmove about every 16 ms, touchend), the way a finger sends
  // them; moves are scheduled on a clock and not awaited one by one, so DevTools round trips do not
  // slow the finger down
  const swipe = async (dy, ms) => {
    const x = Math.round(vp.width / 2), y0 = Math.round(dy < 0 ? vp.height * 0.75 : vp.height * 0.3);
    const steps = Math.max(2, Math.round(ms / 16));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0, id: 1 }] });
    const t0 = Date.now();
    const sent = [];
    for (let i = 1; i <= steps; i++) {
      const wait = t0 + i * 16 - Date.now();
      if (wait > 0) await sleep(wait);
      sent.push(cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(y0 + (dy * i) / steps), id: 1 }] }));
    }
    await Promise.all(sent);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  out.slow = await record(page, { probes, durationMs: 3500 }, async () => { await sleep(150); await swipe(-300, 500); });
  await sleep(400);
  out.flick = await record(page, { probes, durationMs: 4000 }, async () => { await sleep(150); await swipe(-300, 120); });
  await sleep(400);
  out.flickUp = await record(page, { probes, durationMs: 4000 }, async () => { await sleep(150); await swipe(300, 120); });
  await sleep(400);
  // very fast flick, far above any glide cap on either site, so the maximum glide is compared
  out.fast = await record(page, { probes, durationMs: 4500 }, async () => { await sleep(150); await swipe(-400, 48); });
  await sleep(400);
  // tap feedback on the menu button, then the menu under touch
  const m = site.probes.menu;
  const btn = page.locator(m.button).first();
  const box = await btn.boundingBox();
  if (box) {
    const tprobes = [{ id: 'btn', sel: m.button, what: ['r', 'm', 'bg', 'o'] }, ...m.probes];
    out.tapMenu = await record(page, { probes: tprobes, durationMs: 2200 }, async () => {
      await sleep(150);
      await page.touchscreen.tap(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2));
    });
  }
  log('touch done', JSON.stringify(out.info));
  return out;
};

for (const s of suites) {
  if (!S[s]) { log('unknown suite', s); continue; }
  const t0 = Date.now();
  try {
    raw[s] = await S[s]();
    raw[s].elapsedMs = Date.now() - t0;
  } catch (e) {
    log(`suite ${s} failed:`, e.message.split('\n')[0]);
    raw[s] = { error: e.message.split('\n')[0] };
  }
  save();
}
raw.meta.gpu = await gpuInfo(page).catch(() => 'n/a');
save();
await browser.close();
log('saved', rawPath);
