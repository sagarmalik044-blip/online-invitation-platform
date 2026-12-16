// Worst-case page changes, then a scroll through Home — the audit's own sequence (scripts/qa/break/worst.mjs, part
// "routes": three rounds of menu and logo clicks 250 ms apart, then history back x4 / forward x2) followed by the
// app's own frame sampler from the top of Home to the footer at 3000 px/s. That is the measurement that gave A2-12's
// "one 250 ms frame after rapid page changes" (AUDIT-PHASE-2.md). Frame times only; nothing here is a check, and
// scripts/qa/home-frames.mjs is not changed. Any URL, so a build on another port can be measured.
//   node scripts/qa/diag/routes-frames.mjs <url> [profile=touch] [speed=3000] [query] [shotPath] [routes|plain]
import { launch, newPage, sleep } from '../../harness/lib/browser.mjs';

const [url = 'http://localhost:5186/', profile = 'touch', speedArg = '3000', query = '', shotPath = '', mode = 'routes'] = process.argv.slice(2);
const speed = Number(speedArg);
const browser = await launch();
const { page, context } = await newPage(browser, profile);
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 200)}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 200)}`));
await page.goto(query ? `${url}${query}` : url, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
await sleep(1000);
const state = () => page.evaluate(() => ({
  path: location.pathname,
  h1: document.querySelector('main h1, h1')?.textContent?.trim().slice(0, 40),
  triggers: window.__ihMeasure.triggers(),
  canvases: document.querySelectorAll('canvas').length,
  y: Math.round(scrollY),
  H: document.documentElement.scrollHeight,
}));
const tap = async (sel) => { const el = await page.$(sel); if (!el) return false; await el.tap().catch(() => {}); return true; };
const menuGo = async (route, gap) => { await tap('.menu-btn'); await sleep(gap); await tap(`#site-menu a[href$="${route}"]`); };
const base = await state();
// sequence 1: fast clicks through the menu and logo, 250 ms apart (worst.mjs, routes)
if (mode === 'routes') {
  for (let round = 0; round < 3; round++) {
    await menuGo('/templates', 250);
    await sleep(250);
    await tap('.hd-logo');
    await sleep(250);
    await menuGo('/about', 250);
    await sleep(250);
  }
  await sleep(4000);
}
const afterClicks = await state();
// sequence 2: history back and forward quickly
if (mode === 'routes') {
  for (let i = 0; i < 4; i++) { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await sleep(120); }
  for (let i = 0; i < 2; i++) { await page.goForward({ waitUntil: 'commit' }).catch(() => {}); await sleep(120); }
  await sleep(4000);
}
const afterHistory = await state();
// back home and scroll through with the app's own sampler (home-frames.mjs's measurement, at worst.mjs's speed)
if (mode === 'routes') { await tap('.hd-logo'); await sleep(4000); }
const home = await state();
const span = await page.evaluate(() => {
  const top = (s) => document.querySelector(s).getBoundingClientRect().top + scrollY;
  return { from: 0, to: Math.round(top('.site-footer')) };
});
const long = await page.evaluate(async ({ to, speed }) => {
  const secs = [...document.querySelectorAll('main section, footer')].map((s) => ({ id: s.id || s.className.split(' ')[0], top: s.getBoundingClientRect().top + scrollY }));
  const where = (y) => { let w = '-'; for (const s of secs) if (s.top <= y + innerHeight * 0.5) w = s.id; return w; };
  const rec = [];
  let last = performance.now();
  let on = true;
  const f = (t) => { rec.push([t - last, scrollY]); last = t; if (on) requestAnimationFrame(f); };
  requestAnimationFrame(f);
  const r = await window.__ihMeasure.scroll(0, to, speed);
  on = false;
  return {
    report: { frames: r.frames, seconds: r.seconds, p50: r.p50, p90: r.p90, p99: r.p99, max: r.max, overBudgetPct: r.overBudgetPct, longestDropRun: r.longestDropRun },
    longFrames: rec.filter(([dt]) => dt > 50).map(([dt, y]) => `${Math.round(dt)} ms at y ${Math.round(y)} (${where(y)})`),
  };
}, { to: span.to, speed });
console.log(JSON.stringify({
  url: query ? `${url}${query}` : url, profile, speed,
  base, afterClicks, afterHistory, home,
  homeSpan: span,
  scroll: long.report,
  longFrames: long.longFrames,
  errors: errors.slice(0, 8),
}));
await page.screenshot({ path: shotPath }).catch(() => {});
await context.close();
await browser.close();
