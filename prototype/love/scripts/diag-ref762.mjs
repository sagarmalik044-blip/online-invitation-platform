// Diagnostic: measure the live reference at 762x428 with default scrollbars (no --hide-scrollbars).
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--headless=new'] });
const page = await browser.newPage({ viewport: { width: 762, height: 428 }, deviceScaleFactor: 1 });
await page.goto('https://loveinvite.in/', { waitUntil: 'networkidle', timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
const r = await page.evaluate(() => {
  const ids = { plans: '#plans', comparison: '#comparison', reviews: '#reviews', footer: 'footer' };
  const out = { innerWidth: window.innerWidth, clientWidth: document.documentElement.clientWidth, scrollW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight };
  for (const [k, s] of Object.entries(ids)) {
    const el = document.querySelector(s);
    out[k] = el ? Math.round(el.getBoundingClientRect().height) : null;
  }
  // also our build at 762 without hide-scrollbars for symmetry
  return out;
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
