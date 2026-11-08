import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
const data = await page.evaluate(() => {
  const width = document.documentElement.clientWidth;
  const clipped = (el) => {
    let node = el.parentElement;
    while (node) {
      const style = getComputedStyle(node);
      if (['hidden', 'clip', 'scroll', 'auto'].includes(style.overflowX)) return true;
      node = node.parentElement;
    }
    return false;
  };
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && (rect.right > width + 0.5 || rect.left < -0.5) && !clipped(el)) {
      out.push({
        tag: el.tagName,
        className: String(el.className).slice(0, 180),
        text: String(el.textContent ?? '').slice(0, 80),
        left: Math.round(rect.left * 10) / 10,
        right: Math.round(rect.right * 10) / 10,
        width: Math.round(rect.width * 10) / 10,
        position: getComputedStyle(el).position
      });
    }
  }
  return { width, scrollWidth: document.documentElement.scrollWidth, out: out.slice(0, 50) };
});
console.log(JSON.stringify(data, null, 2));

// Binary search sections to find scrollWidth contributor.
const sections = await page.evaluate(() =>
  [...document.querySelectorAll('main > *, body > *')].map((el, index) => ({
    index,
    tag: el.tagName,
    className: String(el.className).slice(0, 80),
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth
  }))
);
console.log('Top-level sections:', JSON.stringify(sections, null, 2));

await browser.close();
