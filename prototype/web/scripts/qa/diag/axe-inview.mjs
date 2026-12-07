// Colour contrast as seen: axe as a11y-check.mjs runs it (scrolled through, back to the top), then every
// color-contrast node is brought to the middle of the screen, read again by axe alone after 2 s at rest (the section's
// colour wipe has finished), and kept only if it still fails. Prints the totals and every node that still fails.
//   node scripts/qa/diag/axe-inview.mjs <profile> <url> [url...]  (cwd: prototype/web, preview on 5174; MSYS_NO_PATHCONV=1 in Git Bash)
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const AXE = path.join(WEB, 'node_modules/axe-core/axe.min.js');
const [profile, ...urls] = process.argv.slice(2);
const browser = await launch();
for (const url of urls) {
  const { context, page } = await newPage(browser, profile);
  await page.goto(`http://localhost:5174${url}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
  await sleep(1500);
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 700) {
    await page.evaluate((v) => window.__ihMeasure.goto(v), y);
    await sleep(250);
  }
  await page.evaluate(() => window.__ihMeasure.goto(0));
  await sleep(1500);
  await page.addScriptTag({ path: AXE });
  const first = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ['color-contrast'], resultTypes: ['violations'] });
    return (r.violations[0]?.nodes ?? []).map((n) => n.target[0]);
  });
  const still = [];
  for (const sel of first) {
    // as near the middle of the screen as possible, but far enough that its section's colour wipe has finished (the
    // backdrop finishes it when the section's top reaches 10 % of the screen, plus the section's data-wipe-lead)
    const y = await page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      let yy = r.top + scrollY + r.height / 2 - innerHeight / 2;
      const sec = el.closest('main [data-surface]:not([data-surface-local])');
      if (sec) {
        const lead = Number(sec.dataset.wipeLead ?? 0);
        yy = Math.max(yy, sec.getBoundingClientRect().top + scrollY - innerHeight * (0.08 + lead));
      }
      return Math.max(0, Math.round(yy));
    }, sel);
    if (y === null) continue;
    await page.evaluate((v) => window.__ihMeasure.goto(v), y);
    await sleep(2000);
    const r = await page.evaluate(async (s) => {
      const el = document.querySelector(s);
      const res = await window.axe.run(el, { runOnly: ['color-contrast'], resultTypes: ['violations'] });
      const n = res.violations[0]?.nodes?.find((x) => x.target[0] === s) ?? res.violations[0]?.nodes?.[0];
      return n ? (n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 220) : null;
    }, sel);
    if (r) still.push(`${sel.slice(0, 80)} :: ${r}`);
  }
  console.log(`=== ${profile} ${url}: at the top ${first.length} colour-contrast nodes; in view at rest ${still.length} still fail`);
  for (const s of still) console.log(`    ${s}`);
  await context.close();
}
await browser.close();
