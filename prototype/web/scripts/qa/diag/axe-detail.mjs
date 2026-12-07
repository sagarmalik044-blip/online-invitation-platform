// axe in detail on a few pages, as a11y-check.mjs runs it (scrolled through, back to the top, 1.5 s), printing every
// serious or critical node: the rule, the element, its text and axe's own summary (for colour contrast: colours and
// ratio), so each finding can be judged. By default only the nodes in or near the first screen are listed (with a
// count and the backgrounds axe used for the rest); ALL=1 lists every node.
//   node scripts/qa/diag/axe-detail.mjs <profile> <url> [url...]  (cwd: prototype/web, preview on 5174; in Git Bash
//   prefix MSYS_NO_PATHCONV=1, or a url that starts with "/" becomes a Windows path)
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
  const v = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations
      .filter((x) => x.impact === 'serious' || x.impact === 'critical')
      .map((x) => ({
        id: x.id,
        nodes: x.nodes.map((n) => {
          const el = document.querySelector(n.target[0]);
          const rect = el ? el.getBoundingClientRect() : null;
          return {
            target: n.target.join(' '),
            text: (el?.textContent || '').trim().slice(0, 50),
            top: rect ? Math.round(rect.top) : null,
            opacity: el ? getComputedStyle(el).opacity : null,
            summary: (n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 260),
          };
        }),
      }));
  });
  console.log(`=== ${profile} ${url}`);
  for (const x of v) {
    console.log(`  ${x.id}: ${x.nodes.length}`);
    const inView = x.nodes.filter((n) => n.top !== null && n.top > -40 && n.top < 900);
    console.log(`    in or near the first screen: ${inView.length}; backgrounds: ${[...new Set(x.nodes.map((n) => (/background color: (#[0-9a-f]+)/.exec(n.summary) || [])[1]))].join(", ")}`);
    for (const n of (process.env.ALL ? x.nodes : inView).slice(0, 60)) console.log(`    [top ${n.top}, op ${n.opacity}] ${n.target.slice(0, 90)} "${n.text}" :: ${n.summary}`);
  }
  await context.close();
}
await browser.close();
