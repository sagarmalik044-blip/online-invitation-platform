// Reduced motion (prefers-reduced-motion: reduce): tier, content complete and readable, nothing moving at rest,
// native scrolling. Captures in audit-captures/reduced-motion/.
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, watchErrors, openAndWait, tierOf, log, PNG } from './lib.mjs';

const dir = capDir('reduced-motion');
const LOG = path.join(dir, 'rm.jsonl');
const browser = await launch();
const diff = (a, b) => { let n = 0; for (let i = 0; i < a.data.length; i += 4) { if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 24) n++; } return n / (a.data.length / 4); };

for (const [profile, lang] of [['desk-1x', 'en'], ['desk-1x', 'hi'], ['touch', 'en']]) {
  const { page, context } = await newPage(browser, profile, { reducedMotion: 'reduce' });
  const errors = watchErrors(page);
  const open = await openAndWait(page, `${BASE}${lang === 'hi' ? '/hi/' : '/'}`);
  const row = { profile, lang, open, tier: (await tierOf(page)).cls };
  await sleep(1000);
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  const vh = await page.evaluate(() => innerHeight);
  row.pageHeight = H;
  // content hidden while the reader is looking at it (text with low effective opacity inside the viewport)
  const hidden = new Set();
  for (let y = 0; y < H; y += Math.round(vh * 0.75)) {
    await page.evaluate((yy) => window.__ihMeasure.goto(yy), y);
    await sleep(250);
    const h = await page.evaluate(() => {
      const out = [];
      const effOp = (e) => { let o = 1; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none') return -1; if (cs.visibility === 'hidden') return 0; o *= Number(cs.opacity); } return o; };
      for (const el of document.querySelectorAll('main *')) {
        if (el.closest('.faq-ai, [aria-hidden="true"], script, style')) continue;
        if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom < 40 || r.top > innerHeight - 40 || r.width < 1) continue;
        const o = effOp(el);
        if (o >= 0 && o < 0.6) out.push(`${String(el.className).split(' ')[0]} "${el.textContent.trim().slice(0, 22)}" op ${o.toFixed(2)}`);
      }
      return out;
    });
    h.forEach((x) => hidden.add(x));
  }
  row.lowOpacityText = [...hidden].slice(0, 12);
  row.lowOpacityCount = hidden.size;
  // anything moving at rest: two captures 1.5 s apart at several places, plus running CSS animations
  const spots = await page.evaluate(() => {
    const t = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; };
    return { top: 0, journeyMid: Math.round(document.documentElement.scrollHeight * 0.15), capabilities: t('#capabilities'), gifts: t('#gifts'), celebrate: t('#celebrate'), footer: t('.site-footer') };
  });
  row.motion = {};
  for (const [name, y] of Object.entries(spots)) {
    if (y == null) continue;
    await page.evaluate((yy) => window.__ihMeasure.goto(yy), y);
    await sleep(1500);
    const a = PNG.sync.read(await page.screenshot({ path: path.join(dir, `${profile}-${lang}-${name}.png`) }));
    await sleep(1500);
    const b = PNG.sync.read(await page.screenshot());
    const anims = await page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running').map((x) => `${x.animationName || x.constructor.name}:${(x.effect?.target?.className || '').toString().split(' ')[0]}${x.effect?.getTiming?.().iterations === Infinity ? ':inf' : ''}`).slice(0, 8));
    row.motion[name] = { changedPixels: +(diff(a, b) * 100).toFixed(3) + '%', runningAnimations: anims };
  }
  // canvas and scroll smoothing
  row.canvas = await page.evaluate(() => { const c = document.querySelector('.stage-canvas'); if (!c) return 'none'; const cs = getComputedStyle(c); return { display: cs.display, visibility: cs.visibility, opacity: cs.opacity, w: c.width }; });
  row.errors = errors.slice(0, 5);
  log(LOG, row);
  await context.close();
}
// one wheel notch under reduced motion: native (instant) or smoothed?
{
  const { page, context } = await newPage(browser, 'desk-1x', { reducedMotion: 'reduce' });
  await openAndWait(page, `${BASE}/`);
  await sleep(800);
  await page.evaluate(() => window.__ihMeasure.goto(2000));
  await sleep(800);
  await page.mouse.move(640, 400);
  await page.evaluate(() => { window.__ys = []; const t0 = performance.now(); const y0 = scrollY; const f = () => { window.__ys.push([Math.round(performance.now() - t0), Math.round(scrollY - y0)]); if (performance.now() - t0 < 900) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.mouse.wheel(0, 100);
  await sleep(1100);
  const ys = await page.evaluate(() => window.__ys);
  const first = ys.find(([, d]) => d !== 0);
  const final = ys[ys.length - 1][1];
  const t90 = ys.find(([, d]) => Math.abs(d) >= Math.abs(final) * 0.9);
  log(LOG, { part: 'one notch under reduced motion', firstMoveMs: first?.[0], finalPx: final, t90ms: t90?.[0], samples: ys.filter((_, i) => i % 4 === 0).slice(0, 12) });
  await context.close();
}
await browser.close();
