import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
await page.locator('#ai').scrollIntoViewIfNeeded();
await page.waitForTimeout(1400);
console.log('AI reveal opacity:', await page.locator('#ai .reveal').evaluate((el) => getComputedStyle(el).opacity));
console.log('AI visible:', await page.locator('#ai h2').isVisible());
await page.screenshot({ path: 'qa/ai-viewport-1440.png' });

// take element screenshot
await page.locator('#ai').screenshot({ path: 'qa/ai-element-1440.png' });

await page.locator('#how').scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await page.screenshot({ path: 'qa/how-viewport-1440.png' });

await browser.close();
