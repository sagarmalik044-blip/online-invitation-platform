// A2-21: How it works on the static tier at desktop widths (and the stacked phone layout for comparison).
//   node scripts/qa/static-how.mjs <outDir>   (from prototype/web, preview on 5174)
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
const browser = await launch();
for (const [w, h] of [[1280, 800], [1024, 768], [1920, 1080], [375, 812]]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'en-GB' });
  const page = await context.newPage();
  await page.goto('http://localhost:5174/?tier=static', { waitUntil: 'load' });
  await sleep(2500);
  const r = await page.evaluate(() => {
    const s = document.getElementById('how');
    const top = s.getBoundingClientRect().top + scrollY;
    window.scrollTo(0, top);
    const steps = [...s.querySelectorAll('.how-step')].map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; });
    return { h: Math.round(s.getBoundingClientRect().height), steps, overflow: document.documentElement.scrollWidth > innerWidth };
  });
  await sleep(800);
  await page.screenshot({ path: path.join(out, `static-how-${w}.png`), fullPage: false });
  console.log(`${w}x${h}: section ${r.h}px, steps ${JSON.stringify(r.steps)}, overflow ${r.overflow}`);
  await context.close();
}
await browser.close();
