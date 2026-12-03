// Menu toggling stress (follow-up to worst.mjs, where 9 clicks 250 ms apart once ended in an inconsistent state):
// 16 rounds on one page; each round clicks the menu button an odd or even number of times with gaps of 150 to 400 ms,
// takes a screenshot right after the last click (as worst.mjs did), waits 2 s and checks that the menu's state agrees
// with its button (open: cards and wash shown; closed: hidden) and that the header and the 3D canvas are intact.
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, watchErrors, openAndWait, log } from './lib.mjs';

const dir = capDir('menu-repro');
const LOG = path.join(dir, 'menu-stress.jsonl');
const browser = await launch();
const { page, context } = await newPage(browser, 'desk-1x');
const errors = watchErrors(page);
await openAndWait(page, `${BASE}/`);
await sleep(800);
const st = () => page.evaluate(() => {
  const b = document.querySelector('.menu-btn');
  const w = document.querySelector('.menu-wash');
  const cards = [...document.querySelectorAll('.menu-card')].map((c) => Number(getComputedStyle(c).opacity));
  const vis = (s) => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.visibility !== 'hidden' && Number(cs.opacity) > 0.5 && r.width > 0; };
  return { expanded: b.getAttribute('aria-expanded'), wash: Number(getComputedStyle(w).opacity), cards, menuBtnVisible: vis('.menu-btn'), ctaVisible: vis('.hd-cta'), canvas: getComputedStyle(document.querySelector('.stage-canvas')).opacity, path: location.pathname, overflow: getComputedStyle(document.documentElement).overflow };
});
let bad = 0;
const seq = [9, 8, 7, 9, 5, 9, 6, 9, 11, 9, 4, 9, 3, 9, 10, 9];
for (let r = 0; r < seq.length; r++) {
  const n = seq[r];
  const gap = 150 + ((r * 53) % 250);
  for (let i = 0; i < n; i++) { await page.click('.menu-btn', { timeout: 2000 }).catch(() => {}); await sleep(gap); }
  await page.screenshot({ path: path.join(dir, `stress-${String(r).padStart(2, '0')}-after.png`) });
  await sleep(2000);
  const s = await st();
  const open = s.expanded === 'true';
  const ok = open ? s.cards.every((c) => c > 0.99) && s.wash > 0.15 && s.menuBtnVisible : s.cards.every((c) => c < 0.01) && s.wash < 0.01;
  if (!ok) { bad++; await page.screenshot({ path: path.join(dir, `stress-${String(r).padStart(2, '0')}-BAD.png`) }); }
  log(LOG, { round: r, clicks: n, gapMs: gap, ok, ...s });
  if (open) { await page.keyboard.press('Escape'); await sleep(1200); }
}
log(LOG, { rounds: seq.length, inconsistent: bad, errors: errors.slice(0, 6) });
await context.close();
await browser.close();
