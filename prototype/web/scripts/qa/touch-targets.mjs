// Touch targets on the phone profile: every visible control on Home (and the templates pages) under 44 px tall.
// (C03, the audit's A2-09; 2026-12-03.) Checkboxes and radios inside a label are measured by their label.
//   node scripts/qa/touch-targets.mjs [path ...]   (from prototype/web, preview on 5174; default: Home and the
//   templates pages; set MSYS_NO_PATHCONV=1 in Git Bash so the paths stay paths)
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, newPage, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const browser = await launch();
const { context, page } = await newPage(browser, 'touch');
const list = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('a, button, input, select, textarea, [role="button"], label[for], summary')]
      // a checkbox or radio inside a label is tapped through its label: measure the label (or the option's pill)
      .map((e) => (e.matches('input[type="checkbox"], input[type="radio"]') && e.closest('label') ? e.closest('label') : e))
      .filter((e, i, all) => all.indexOf(e) === i)
      .filter((e) => {
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        if (!(r.width > 0 && r.height > 0) || cs.visibility === 'hidden' || e.closest('[aria-hidden="true"], .sr-only, [inert]')) return false;
        return r.height < 44;
      })
      .map((e) => {
        const r = e.getBoundingClientRect();
        const inText = e.tagName === 'A' && e.closest('p, li') && e.closest('p, li').textContent.trim().length > e.textContent.trim().length + 10;
        return `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}${e.getAttribute('name') ? `[name=${e.getAttribute('name')}]` : ''} "${(e.textContent || e.getAttribute('aria-label') || e.getAttribute('placeholder') || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}${inText ? ' (inline in text)' : ''}`;
      }),
  );
const seen = new Set();
const urls = process.argv.length > 2 ? process.argv.slice(2) : ['/', '/templates', '/templates/wedding-ivory-vows'];
for (const url of urls) {
  await page.goto(`http://localhost:5174${url}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1500);
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 700) {
    await page.evaluate((v) => window.__ihMeasure.goto(v), y);
    await sleep(500);
    for (const s of await list()) {
      const k = `${url} ${s}`;
      if (!seen.has(k)) {
        seen.add(k);
        console.log(k);
      }
    }
  }
  if (url === '/templates') {
    // the phone's filter sheet, and a chip (an active filter)
    await page.evaluate(() => window.__ihMeasure.goto(0));
    await sleep(600);
    await page.tap('.mk-filter-btn');
    await sleep(900);
    for (const s of await list()) console.log(`${url} [sheet] ${s}`);
    await page.keyboard.press('Escape');
    await sleep(500);
    await page.goto('http://localhost:5174/templates?occasion=wedding', { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
    await sleep(1500);
    for (const s of await list()) console.log(`${url}?occasion=wedding ${s}`);
  }
}
await context.close();
await browser.close();
