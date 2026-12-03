// P1-05 follow-up: is any hero title line clipped by its mask (wider than the mask) at widths 320 to 1920, en and hi?
// node <this> [outDir]   (from prototype/web, preview on 5174)
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
const browser = await launch();
const widths = [320, 375, 412, 480, 560, 640, 641, 700, 768, 820, 900, 901, 960, 1024, 1100, 1280, 1440, 1920];
let bad = 0;
for (const lang of ['en', 'hi']) {
  for (const w of widths) {
    const context = await browser.newContext({ viewport: { width: w, height: w < 700 ? 812 : 860 }, deviceScaleFactor: 1, locale: 'en-GB' });
    const page = await context.newPage();
    await page.goto(`http://localhost:5174${lang === 'hi' ? '/hi/' : '/'}`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
    await sleep(900);
    const rows = [];
    for (let i = 0; i < 4; i++) {
      if (i > 0) {
        await page.evaluate((ii) => window.__ihMeasure.goto(window.__ihMeasure.hold(ii, 0.3)), i);
        await sleep(1300);
      }
      const r = await page.evaluate((ii) => {
        const b = document.querySelector(`.jr-copy[data-hero="${ii}"]`);
        if (!b) return null;
        const t = b.querySelector('.jr-title');
        const clipped = [...t.querySelectorAll('.ln')].map((m) => { const inner = m.querySelector('.ln-i'); return Math.round(inner.scrollWidth - m.clientWidth); }).filter((d) => d > 1);
        const tr = t.getBoundingClientRect();
        const side = b.querySelector('.jr-side')?.getBoundingClientRect();
        const overlapSide = side && side.width > 0 && side.left < tr.right - 1 && side.top < tr.bottom && side.bottom > tr.top && side.left > tr.left;
        return { clipped, offRight: Math.round(tr.right - innerWidth), overlapSide: !!overlapSide };
      }, i);
      if (r && (r.clipped.length || r.offRight > 0 || r.overlapSide)) { bad++; rows.push(`hero${i + 1}: clipped ${r.clipped.join('/') || 0} px, off right ${r.offRight}, overlaps side ${r.overlapSide}`); }
    }
    if (out && rows.length) await page.screenshot({ path: path.join(out, `clip-${lang}-w${w}.png`) });
    console.log(`${lang} w${w}: ${rows.length ? rows.join('; ') : 'ok'}`);
    await context.close();
  }
}
console.log(`problems: ${bad}`);
await browser.close();
