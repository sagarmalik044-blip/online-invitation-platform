import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
await page.evaluate(async () => {
  const step = 500;
  for (let y = 0; y < document.body.scrollHeight; y += step) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 120));
  }
  await new Promise((r) => setTimeout(r, 1000));
});
const ai = page.locator('#ai');
console.log('AI section box:', await ai.boundingBox());
console.log('AI section HTML start:', (await ai.innerHTML()).slice(0, 300));
const reveal = ai.locator('.reveal');
console.log('Reveal class:', await reveal.getAttribute('class'));
console.log('Reveal opacity:', await reveal.evaluate((el) => getComputedStyle(el).opacity));
console.log('Reveal transform:', await reveal.evaluate((el) => getComputedStyle(el).transform));
console.log('Reveal height:', await reveal.evaluate((el) => el.getBoundingClientRect().height));
console.log('H2 text:', await ai.locator('h2').innerText());
console.log('H2 visible:', await ai.locator('h2').isVisible());
console.log('H2 box:', await ai.locator('h2').boundingBox());
await page.screenshot({ path: 'qa/ai-section-1440.png', fullPage: false });

// Mobile overflow check.
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobile.goto('http://localhost:3000', { waitUntil: 'networkidle' });
const overflow = await mobile.evaluate(() => {
  const width = document.documentElement.clientWidth;
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && (rect.right > width + 0.5 || rect.left < -0.5)) {
      out.push({
        tag: el.tagName,
        className: String(el.className).slice(0, 120),
        left: Math.round(rect.left * 10) / 10,
        right: Math.round(rect.right * 10) / 10,
        width: Math.round(rect.width * 10) / 10
      });
    }
  }
  return { width, scrollWidth: document.documentElement.scrollWidth, out: out.slice(0, 30) };
});
console.log('Mobile overflow:', JSON.stringify(overflow, null, 2));

await browser.close();
