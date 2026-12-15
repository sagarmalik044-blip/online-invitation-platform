import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--headless=new'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const failed = [];
p.on('requestfailed', (r) => failed.push({ url: r.url(), err: r.failure()?.errorText }));
p.on('response', (r) => { if (r.status() >= 400) failed.push({ url: r.url(), status: r.status() }); });
await p.goto('http://localhost:5300/', { waitUntil: 'networkidle' });
const info = await p.evaluate(() => {
  const imgs = [...document.querySelectorAll('.cover-card img')];
  return {
    count: imgs.length,
    sample: imgs.slice(0, 3).map((i) => {
      const r = i.getBoundingClientRect();
      return { src: i.getAttribute('src'), complete: i.complete, nw: i.naturalWidth, nh: i.naturalHeight, w: Math.round(r.width), h: Math.round(r.height), style: i.getAttribute('style') };
    }),
    frame: (() => { const f = document.querySelector('.cover-frame'); const r = f.getBoundingClientRect(); const cs = getComputedStyle(f); return { w: Math.round(r.width), h: Math.round(r.height), display: cs.display, ar: cs.aspectRatio }; })(),
    imgCss: (() => { const i = document.querySelector('.cover-card img'); const cs = getComputedStyle(i); return { w: cs.width, h: cs.height, fit: cs.objectFit, maxW: cs.maxWidth, pos: cs.position }; })(),
    sheet: document.styleSheets.length,
  };
});
console.log(JSON.stringify({ info, failed }, null, 2));
await p.screenshot({ path: 'C:/Users/sagar/Downloads/ih-worktrees/love3-evidence/love3-captures/probe-templates-1440.png', clip: { x: 0, y: 1271, width: 1440, height: 600 } });
await b.close();
