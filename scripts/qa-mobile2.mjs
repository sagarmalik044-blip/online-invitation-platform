import { chromium } from '@playwright/test';

const base = 'http://localhost:3000';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /try the demo studio/i }).click();
await page.getByRole('button', { name: /enter the studio/i }).click();
await page.waitForURL(/\/dashboard/, { timeout: 30000 });
await page.waitForTimeout(800);
await page.goto(`${base}/studio/cmvn2lp4y0002ng7crf25lryn`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);
await page.screenshot({ path: 'qa/studio-390-viewport.png' });
console.log('Studio scrollY:', await page.evaluate(() => window.scrollY));
console.log('Studio header box:', await page.locator('header').boundingBox());
console.log('Studio header text:', await page.locator('header').innerText());
await page.evaluate(() => window.scrollTo(0, 500));
await page.waitForTimeout(400);
await page.screenshot({ path: 'qa/studio-390-scroll.png' });

await page.goto(`${base}/dashboard/events/cmvn2lp4y0002ng7crf25lryn`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.screenshot({ path: 'qa/event-overview-390-viewport.png' });
console.log('Event header text:', await page.locator('header').innerText());

await browser.close();
