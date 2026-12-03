// On short phones (320x568, 375x667, and 568x320 landscape) the open menu's lower cards run past the bottom of the
// screen (layout.mjs). Can a touch user reach them (swipe inside the menu), and can a keyboard user see the focused
// item? Captures in audit-captures/menu-repro/.
import path from 'node:path';
import { launch, sleep, BASE, capDir, customPage, openAndWait, log } from './lib.mjs';

const dir = capDir('menu-repro');
const LOG = path.join(dir, 'menu-short.jsonl');
const browser = await launch();
for (const [w, h] of [[320, 568], [375, 667], [568, 320]]) {
  const { page, context, cdp } = await customPage(browser, { width: w, height: h, dpr: 2, mobile: true, touch: true });
  await openAndWait(page, `${BASE}/`);
  await sleep(800);
  await page.tap('.menu-btn');
  await sleep(1500);
  const cards = () => page.evaluate(() => [...document.querySelectorAll('.menu-card')].map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }));
  const before = await cards();
  const scrollable = await page.evaluate(() => { const m = document.querySelector('.menu-cards') || document.getElementById('site-menu'); const cs = getComputedStyle(m); return { overflowY: cs.overflowY, sh: m.scrollHeight, ch: m.clientHeight }; });
  // swipe up inside the menu
  const x = Math.round(w * 0.5), y0 = Math.round(h * 0.8), y1 = Math.round(h * 0.25);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / 10 }] }); await sleep(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(1200);
  const after = await cards();
  const stillOpen = await page.evaluate(() => document.querySelector('.menu-btn').getAttribute('aria-expanded'));
  await page.screenshot({ path: path.join(dir, `short-${w}x${h}-after-swipe.png`) });
  // keyboard: focus the last focusable item in the menu, is it on screen?
  const lastFocus = await page.evaluate(() => { const items = [...document.querySelectorAll('#site-menu a, #site-menu button, #site-menu input')]; const e = items[items.length - 1]; if (!e) return null; e.focus(); const r = e.getBoundingClientRect(); return { el: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24), top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; });
  log(LOG, { size: `${w}x${h}`, cardsBefore: before, menuScroll: scrollable, cardsAfterSwipe: after, stillOpen, lastItemFocused: lastFocus });
  await context.close();
}
await browser.close();
