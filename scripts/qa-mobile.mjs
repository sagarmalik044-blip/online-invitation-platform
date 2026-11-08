import { chromium } from '@playwright/test';

const base = 'http://localhost:3000';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /try the demo studio/i }).click();
await page.getByRole('button', { name: /enter the studio/i }).click();
await page.waitForURL(/\/dashboard/, { timeout: 30000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: 'qa/dashboard-390-viewport.png' });
console.log('Dashboard header text:', await page.locator('header').innerText());
await page.locator('header').getByRole('button', { name: /open navigation/i }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: 'qa/dashboard-390-menu.png' });
console.log('Menu visible:', await page.getByRole('dialog', { name: /navigation/i }).isVisible());
await page.getByRole('button', { name: /close navigation/i }).first().click();

await page.goto(`${base}/studio/cmvn2lp4y0002ng7crf25lryn`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);
await page.screenshot({ path: 'qa/studio-390-viewport.png' });
console.log('Studio header text:', await page.locator('header').innerText());
console.log('Studio scrollY:', await page.evaluate(() => window.scrollY));

await page.goto(`${base}/dashboard/events/cmvn2lp4y0002ng7crf25lryn`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.screenshot({ path: 'qa/event-overview-390-viewport.png' });

await browser.close();
