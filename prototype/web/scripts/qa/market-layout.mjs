// E02 layout: gutters, overflow, clipped words and the desktop preview frame inside its stage, at several sizes.
//   node market-layout.mjs <port> <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const [port, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await launch();
let bad = 0;
const sizes = [[320, 640], [375, 812], [412, 915], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080]];
for (const lang of ['en', 'hi']) {
  for (const [w, h] of sizes) {
    // the drawn preview, and a finished template's live demo (L-38)
    for (const route of ['/templates', '/templates/wedding-royal-court', '/templates/wedding-rajmahal']) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 700, hasTouch: w < 700, locale: 'en-GB' });
      const page = await context.newPage();
      const url = `http://localhost:${port}${lang === 'hi' ? '/hi' : ''}${route}`;
      await page.goto(url, { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
      await sleep(900);
      if (route.includes('wedding') && w >= 700) {
        await page.check('input[name="td-device"][value="desktop"]');
        await sleep(400);
      }
      const r = await page.evaluate(() => {
        const vw = innerWidth;
        const issues = [];
        if (document.documentElement.scrollWidth > vw + 1) issues.push(`overflow ${document.documentElement.scrollWidth}`);
        // words that start at the screen edge (no gutter) or run past it
        for (const el of document.querySelectorAll('main h1, main h2, main p, main label, main .mk-name, main .td-price-v, main button, main select')) {
          const b = el.getBoundingClientRect();
          if (!b.width || !b.height || b.bottom < 0 || b.top > innerHeight * 3) continue;
          if (el.closest('.td-stage, .mk-sheet, .coll-track, .mk-art, .site-footer, .continue-zone')) continue;
          if (b.left < 8 || b.right > vw - 8) issues.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${Math.round(b.left)}..${Math.round(b.right)}`);
        }
        // a card's name inside its foil frame (drawn 10 to 11 px inside the paper; "Garden Promise" crossed it on a
        // phone, 2026-12-06): the words themselves, measured as text
        for (const p of document.querySelectorAll('main .mk-art .pc-paper')) {
          const n = p.querySelector('.pc-name');
          if (!n) continue;
          const a = p.getBoundingClientRect();
          const rg = document.createRange();
          rg.selectNodeContents(n);
          const t = rg.getBoundingClientRect();
          if (t.width && (t.left < a.left + 11 || t.right > a.right - 11)) issues.push(`card name past its frame: ${n.textContent}`);
        }
        // masked title lines cut by their masks
        for (const m of document.querySelectorAll('main .mask.ln')) {
          const i = m.querySelector('.ln-i');
          if (i && i.scrollWidth > m.clientWidth + 1) issues.push(`title clipped ${i.scrollWidth - m.clientWidth}px`);
        }
        const st = document.querySelector('.td-stage');
        const br = document.querySelector('.td-browser');
        if (st && br) {
          const a = st.getBoundingClientRect();
          const c = br.getBoundingClientRect();
          if (c.top < a.top - 1 || c.bottom > a.bottom + 1) issues.push(`desktop frame ${Math.round(c.top - a.top)}..${Math.round(a.bottom - c.bottom)} outside the stage`);
        }
        return issues.slice(0, 6);
      });
      if (r.length) {
        bad++;
        await page.screenshot({ path: path.join(out, `lay-${lang}-${w}x${h}-${route.split('/').pop()}.png`) });
      }
      console.log(`${lang} ${w}x${h} ${route}: ${r.length ? r.join('; ') : 'ok'}`);
      await context.close();
    }
  }
}
console.log(`problems: ${bad}`);
await browser.close();
