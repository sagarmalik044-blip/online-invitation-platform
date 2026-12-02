// Frame times through the Home sections below the journey (B15 for the part of Home the harness does not cover;
// P2-20, 2026-12-02): a scripted scroll at 1500 px/s from the featured section to the footer with the app's own frame
// sampler (__ihMeasure.scroll), first visit and a second pass; then, with --map, every frame longer than 45 ms of the
// first pass with its scroll position and section.
//   pnpm build && pnpm preview   (port 5174), then from prototype/web:
//   node scripts/qa/home-frames.mjs [profile=desk-1x|touch] [query, e.g. ?tier=2d] [--map]
// Target: longest first-pass frame under 100 ms on every tier, p90 within one 60 Hz frame (16.8 ms).
import { launch, newPage, sleep } from '../harness/lib/browser.mjs';

const args = process.argv.slice(2);
const map = args.includes('--map');
const [profile = 'desk-1x', query = ''] = args.filter((a) => a !== '--map');
const browser = await launch();
const { page, context } = await newPage(browser, profile);
await page.goto(`http://localhost:5174/${query}`, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
await sleep(1500);
if (map) {
  const long = await page.evaluate(async () => {
    const secs = [...document.querySelectorAll('main section, footer')].map((s) => ({ id: s.id || s.className.split(' ')[0], top: s.getBoundingClientRect().top + scrollY }));
    const where = (y) => { let w = '-'; for (const s of secs) if (s.top <= y + innerHeight * 0.5) w = s.id; return w; };
    const rec = [];
    let last = performance.now();
    let on = true;
    const f = (t) => { rec.push([t - last, scrollY]); last = t; if (on) requestAnimationFrame(f); };
    requestAnimationFrame(f);
    const top = (s) => document.querySelector(s).getBoundingClientRect().top + scrollY;
    await window.__ihMeasure.scroll(top('#featured'), top('.site-footer'), 1500);
    on = false;
    return rec.filter(([dt]) => dt > 45).map(([dt, y]) => `${Math.round(dt)} ms at y ${Math.round(y)} (${where(y)})`);
  });
  console.log(long.join('\n') || 'no frame over 45 ms');
} else {
  const span = await page.evaluate(() => {
    const top = (s) => document.querySelector(s).getBoundingClientRect().top + scrollY;
    return { from: Math.round(top('#featured')), to: Math.round(top('.site-footer')) };
  });
  for (const pass of ['first', 'second']) {
    const r = await page.evaluate(({ from, to }) => window.__ihMeasure.scroll(from, to, 1500), span);
    console.log(pass, JSON.stringify({ frames: r.frames, p50: r.p50, p90: r.p90, p99: r.p99, max: r.max, overBudgetPct: r.overBudgetPct, longestDropRun: r.longestDropRun }));
    await sleep(800);
  }
}
await context.close();
await browser.close();
