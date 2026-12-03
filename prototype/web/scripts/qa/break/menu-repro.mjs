// Reproduce the rapid-menu state seen in worst.mjs (desk-1x: 21 toggles at 60 ms, Escape, 20 at 30 ms, then 9 at
// 250 ms): after the last click, record the menu, wash, header and canvas state every 200 ms for 6 s, with captures.
//   node menu-repro.mjs [fresh=1 to do only the 9 x 250 ms sequence on a fresh page]
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, watchErrors, openAndWait, log } from './lib.mjs';

const freshOnly = process.argv[2] === '1';
const dir = capDir('menu-repro');
const LOG = path.join(dir, 'menu-repro.jsonl');
const browser = await launch();
const { page, context } = await newPage(browser, 'desk-1x');
const errors = watchErrors(page);
await openAndWait(page, `${BASE}/`);
await sleep(800);
const st = () => page.evaluate(() => {
  const m = document.getElementById('site-menu');
  const b = document.querySelector('.menu-btn');
  const w = document.querySelector('.menu-wash');
  const cards = [...document.querySelectorAll('.menu-card')].map((c) => Number(getComputedStyle(c).opacity).toFixed(2)).join('/');
  const bb = b.getBoundingClientRect();
  const hit = document.elementFromPoint(bb.left + bb.width / 2, bb.top + bb.height / 2);
  const hd = document.querySelector('.site-header');
  return { t: Math.round(performance.now()), expanded: b.getAttribute('aria-expanded'), menu: m.className, wash: w && Number(getComputedStyle(w).opacity).toFixed(2), cards, btnOpacity: getComputedStyle(b).opacity, btnVisibility: getComputedStyle(b).visibility, hitAtBtn: hit ? String(hit.className).slice(0, 30) : null, header: hd.className, canvasMode: document.querySelector('.stage-canvas')?.dataset.mode, canvasOpacity: getComputedStyle(document.querySelector('.stage-canvas')).opacity, path: location.pathname, y: Math.round(scrollY), wipe: document.querySelector('.route-wipe')?.className };
});
if (!freshOnly) {
  for (let i = 0; i < 21; i++) { await page.click('.menu-btn').catch((e) => log(LOG, { clickError: String(e).slice(0, 120) })); await sleep(60); }
  await sleep(2000); await page.keyboard.press('Escape'); await sleep(1500);
  for (let i = 0; i < 20; i++) { await page.click('.menu-btn').catch((e) => log(LOG, { clickError: String(e).slice(0, 120) })); await sleep(30); }
  await sleep(2000);
}
log(LOG, { phase: 'before 9 x 250 ms', fresh: freshOnly, ...(await st()) });
for (let i = 0; i < 9; i++) {
  const before = await st();
  await page.click('.menu-btn', { timeout: 1500 }).catch((e) => log(LOG, { click: i, clickError: String(e).slice(0, 160) }));
  log(LOG, { click: i, before: { expanded: before.expanded, hit: before.hitAtBtn, btnOpacity: before.btnOpacity } });
  await sleep(250);
}
for (let k = 0; k < 30; k++) {
  const s = await st();
  log(LOG, { k, ...s });
  if (k % 5 === 0) await page.screenshot({ path: path.join(dir, `${freshOnly ? 'fresh' : 'seq'}-${String(k).padStart(2, '0')}.png`) });
  await sleep(200);
}
log(LOG, { errors: errors.slice(0, 6) });
await context.close();
await browser.close();
