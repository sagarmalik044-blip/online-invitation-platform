// Invitation website (L-38) captures on a phone: the closed gateway, mid-opening, then every section; console errors.
//   node scripts/qa/invite-shots.mjs <outDir> [query, default "?g=k7x2qa"] [WxH, default 390x844]
//   (from prototype/web, preview on 5174; in Git Bash prefix MSYS_NO_PATHCONV=1)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
const query = process.argv[3] ?? '?g=k7x2qa';
const [w, h] = (process.argv[4] ?? '390x844').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const browser = await launch();
const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 700, hasTouch: w < 700, locale: 'en-GB' });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 200)}`));
await page.goto(`http://localhost:5174/invite/${query}`, { waitUntil: 'networkidle' });
await sleep(800);
const tag = query.replace(/[^a-z0-9]+/gi, '-');
await page.screenshot({ path: path.join(out, `inv${tag}-0-cover.png`) });
await page.click('.ic-open');
await sleep(900);
await page.screenshot({ path: path.join(out, `inv${tag}-1-opening.png`) });
await sleep(2600);
await page.screenshot({ path: path.join(out, `inv${tag}-2-hero.png`) });
// one slow pass first, so every reveal and unrolling scroll has played and the sections have their final heights
for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 400) {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await sleep(220);
}
await sleep(1500);
const secs = await page.$$eval('main > section', (l) => l.map((s) => ({ cls: (s.className.split(' ').find((c) => c !== 'ic-sec') ?? s.className).slice(0, 24), top: Math.round(s.getBoundingClientRect().top + scrollY), h: Math.round(s.getBoundingClientRect().height) })));
let k = 3;
for (const s of secs.slice(1)) {
  await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, s.top - 10));
  await sleep(1500);
  await page.screenshot({ path: path.join(out, `inv${tag}-${k++}-${s.cls}.png`) });
}
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
console.log(JSON.stringify({ query, size: `${w}x${h}`, sections: secs, overflow, errors }, null, 1));
await browser.close();
