// A2-08 re-check on the landscape and short sizes: after one and after two swipes on the open menu's card stack,
// where is the last card?   node scripts/qa/menu-sizes.mjs <outDir>   (from prototype/web, preview on 5174)
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const lib = await import(pathToFileURL(path.join(process.cwd(), 'scripts/qa/break/lib.mjs')).href);
const { launch, sleep, BASE, customPage, openAndWait } = lib;
const out = process.argv[2];
const browser = await launch();
for (const [w, h] of [[568, 320], [844, 390], [915, 412], [320, 568], [375, 667]]) {
  const { page, context, cdp } = await customPage(browser, { width: w, height: h, dpr: 2, mobile: true, touch: true });
  await openAndWait(page, `${BASE}/`);
  await sleep(800);
  await page.tap('.menu-btn');
  await sleep(1500);
  const last = () => page.evaluate(() => { const c = [...document.querySelectorAll('.menu-card')].pop(); const r = c.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; });
  const res = { size: `${w}x${h}`, before: await last() };
  // swipe on the card stack itself (on wide landscape phones the cards are 320 px wide at the right)
  const cx = await page.evaluate(() => { const r = document.querySelector('.menu-cards').getBoundingClientRect(); return Math.round(r.left + r.width / 2); });
  res.stackX = cx;
  const swipe = async () => {
    const x = cx, y0 = Math.round(h * 0.8), y1 = Math.round(h * 0.25);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / 10 }] }); await sleep(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(1200);
  };
  await swipe();
  res.afterOne = await last();
  await swipe();
  res.afterTwo = await last();
  res.open = await page.evaluate(() => document.querySelector('.menu-btn').getAttribute('aria-expanded'));
  res.pageY = await page.evaluate(() => Math.round(scrollY));
  res.inView = res.afterTwo[1] <= h && res.afterTwo[0] >= 0;
  await page.screenshot({ path: path.join(out, `menu-${w}x${h}.png`) });
  console.log(JSON.stringify(res));
  await context.close();
}
await browser.close();
