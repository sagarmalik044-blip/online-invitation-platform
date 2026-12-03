// Hero one's name inside its frame on short and landscape screens (A2-02 follow-up, P2-23). Captures the screen.
//   node scripts/qa/hero-frame-sizes.mjs <outDir> [sizes, e.g. 915x412m,1280x800; m = phone] [path, e.g. /hi/ or "/?tier=2d"]
//   (from prototype/web, preview on 5174; in Git Bash prefix MSYS_NO_PATHCONV=1 when the path starts with /)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const sizes = (process.argv[3] ?? '915x412m,844x390m,568x320m,1024x600,1280x600,1366x768').split(',');
const browser = await launch();
for (const s of sizes) {
  const mob = s.endsWith('m');
  const [w, h] = s.replace('m', '').split('x').map(Number);
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: mob, hasTouch: mob, locale: 'en-GB' });
  const page = await context.newPage();
  await page.goto('http://localhost:5174' + (process.argv[4] ?? '/'), { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1800);
  const fr = await page.evaluate(() => { const r = document.querySelector('.hero-frame').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await page.screenshot({ path: path.join(out, `hero-${w}x${h}${(process.argv[4] ?? '').replace(/[^a-z0-9]+/gi, '-')}.png`) });
  console.log(`${w}x${h}${mob ? ' phone' : ''}: frame ${Math.round(fr.w)}x${Math.round(fr.h)} at ${Math.round(fr.x)},${Math.round(fr.y)}`);
  await context.close();
}
await browser.close();
