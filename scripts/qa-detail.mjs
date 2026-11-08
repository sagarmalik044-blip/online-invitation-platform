import { chromium } from '@playwright/test';
import fs from 'node:fs';

const base = 'http://localhost:3000';
const out = 'qa';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
await page.evaluate(async () => { await document.fonts.ready; });

await page.locator('#ai').scrollIntoViewIfNeeded();
await page.waitForTimeout(800);
const aiStyle = await page.locator('#ai .reveal').evaluate((el) => {
  const style = getComputedStyle(el);
  return { opacity: style.opacity, transform: style.transform, className: el.className, height: el.getBoundingClientRect().height };
});
console.log('AI reveal:', aiStyle);
await page.locator('#ai').screenshot({ path: `${out}/detail-ai.png` });

await page.goto(`${base}/i/aarav-weds-meher-demo`, { waitUntil: 'domcontentloaded' });
await page.evaluate(async () => { await document.fonts.ready; });
await page.locator('#invitation').scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await page.locator('#invitation').screenshot({ path: `${out}/detail-invitation.png` });

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await mobile.goto(`${base}/i/aarav-weds-meher-demo`, { waitUntil: 'domcontentloaded' });
await mobile.evaluate(async () => { await document.fonts.ready; });
await mobile.locator('#invitation').scrollIntoViewIfNeeded();
await mobile.waitForTimeout(500);
await mobile.locator('#invitation').screenshot({ path: `${out}/detail-invitation-390.png` });

await browser.close();
