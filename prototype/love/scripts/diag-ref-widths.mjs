// Diagnostic: live reference at 1280x800 and 747x428 (762 minus a 15 px classic scrollbar), plus ours.
import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1'] });
const sel = { plans: '#plans', comparison: '#comparison', reviews: '#reviews', footer: 'footer' };
async function run(url) {
  const out = {};
  for (const [w, h] of [[1280, 800], [762, 428], [747, 428]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.waitForTimeout(500);
    out[`${w}x${h}`] = await page.evaluate((sel) => {
      const r = { clientW: document.documentElement.clientWidth, docH: document.documentElement.scrollHeight };
      for (const [k, s] of Object.entries(sel)) { const el = document.querySelector(s); r[k] = el ? Math.round(el.getBoundingClientRect().height) : null; }
      return r;
    }, sel);
    await page.close();
  }
  return out;
}
console.log(JSON.stringify({ ref: await run('https://loveinvite.in/'), ours: await run('http://localhost:5300/') }, null, 1));
await browser.close();
