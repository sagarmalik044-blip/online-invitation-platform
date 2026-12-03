// F01 / spec §6: WebGL context loss on 3d-high during the journey. The 2d layer must show at once, one restore is
// attempted on webglcontextrestored, and a second loss keeps 2d.
//   node ctxloss.mjs [profile=desk-1x] [query=?tier=3d-high]
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, watchErrors, openAndWait, tierOf, log } from './lib.mjs';

const [profile = 'desk-1x', query = '?tier=3d-high'] = process.argv.slice(2);
const dir = capDir('ctxloss');
const LOG = path.join(dir, 'ctxloss.jsonl');
const browser = await launch();
const { page, context } = await newPage(browser, profile);
const errors = watchErrors(page);
const open = await openAndWait(page, `${BASE}/${query}`);
log(LOG, { profile, query, open, tier: await tierOf(page) });
await sleep(1000);

const state = () => page.evaluate(() => {
  const cv = document.querySelector('.stage-canvas');
  const j2 = document.querySelector('.j2');
  const vis = (e) => { if (!e) return null; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 0 && r.height > 0; };
  return {
    tier: document.documentElement.dataset.tier,
    canvases: document.querySelectorAll('canvas').length,
    canvasVisible: vis(cv),
    canvasMode: cv?.dataset.mode,
    layer2d: j2 ? j2.className.slice(0, 60) : null,
    layer2dVisible: vis(j2),
    y: Math.round(scrollY),
  };
});

// the story hero (hero two) in the middle of its hold
await page.evaluate(() => window.__ihMeasure.story(0.45));
await sleep(2500);
log(LOG, { step: 'before loss (story hero)', ...(await state()) });
await page.screenshot({ path: path.join(dir, `${profile}-1-before.png`) });

// lose the context and time how long until the 2d layer is visible
const lossT = await page.evaluate(() => new Promise((resolve) => {
  const cv = document.querySelector('.stage-canvas');
  const gl = cv.getContext('webgl2');
  window.__ext = gl && gl.getExtension('WEBGL_lose_context');
  if (!window.__ext) return resolve({ error: 'no WEBGL_lose_context (context is ' + (gl ? 'webgl2' : 'not webgl2') + ')' });
  let lostEv = false;
  cv.addEventListener('webglcontextlost', (e) => { lostEv = { defaultPrevented: e.defaultPrevented }; }, { once: true });
  const t0 = performance.now();
  window.__ext.loseContext();
  let frames = 0;
  const vis = () => { const e = document.querySelector('.j2'); if (!e) return false; const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.5; };
  const f = () => {
    frames++;
    if (vis()) return resolve({ visibleAfterMs: Math.round(performance.now() - t0), frames, lostEv });
    if (performance.now() - t0 > 3000) return resolve({ visibleAfterMs: null, frames, lostEv, note: '2d layer not visible within 3 s' });
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}));
log(LOG, { step: 'loss 1', ...lossT });
await sleep(60);
await page.screenshot({ path: path.join(dir, `${profile}-2-lost-60ms.png`) });
await sleep(1500);
log(LOG, { step: 'lost, 1.5 s later', ...(await state()) });
await page.screenshot({ path: path.join(dir, `${profile}-3-lost-1500ms.png`) });
// scroll on while lost: the 2d journey must follow
await page.evaluate(() => window.__ihMeasure.goto(window.__ihMeasure.hero(2)));
await sleep(2000);
log(LOG, { step: 'lost, hero 3', ...(await state()) });
await page.screenshot({ path: path.join(dir, `${profile}-4-lost-hero3.png`) });

// restore
await page.evaluate(() => window.__ext.restoreContext());
await sleep(2500);
log(LOG, { step: 'after restore (hero 3)', ...(await state()) });
await page.screenshot({ path: path.join(dir, `${profile}-5-restored-hero3.png`) });
await page.evaluate(() => window.__ihMeasure.story(0.45));
await sleep(2500);
log(LOG, { step: 'after restore (story)', ...(await state()) });
await page.screenshot({ path: path.join(dir, `${profile}-6-restored-story.png`) });

// second loss: must keep 2d
const loss2 = await page.evaluate(() => { try { window.__ext.loseContext(); return 'lost again'; } catch (e) { return String(e); } });
await sleep(1500);
log(LOG, { step: 'loss 2 (' + loss2 + ')', ...(await state()) });
await page.screenshot({ path: path.join(dir, `${profile}-7-lost2.png`) });
await page.evaluate(() => { try { window.__ext.restoreContext(); } catch { /* */ } });
await sleep(2500);
log(LOG, { step: 'after second restore attempt', ...(await state()) });
await page.screenshot({ path: path.join(dir, `${profile}-8-after-lost2-restore.png`) });
// the rest of Home still reachable
await page.evaluate(() => window.__ihMeasure.goto(document.querySelector('#gifts').getBoundingClientRect().top + scrollY));
await sleep(2000);
log(LOG, { step: 'gifts after loss 2', ...(await state()) });
await page.screenshot({ path: path.join(dir, `${profile}-9-gifts.png`) });
log(LOG, { errors: errors.slice(0, 10) });
await context.close();
await browser.close();
