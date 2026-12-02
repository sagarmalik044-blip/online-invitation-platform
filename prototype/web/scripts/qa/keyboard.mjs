// Keyboard sweep of Home (E01, 2026-12-02): presses Tab through the page and records what takes focus, whether it
// ends up on screen (the journey scrolls its hero into view, so each stop waits 1.6 s), whether it is inside hidden
// content, and how many stops each section has.
//   pnpm build && pnpm preview   (port 5174), then from prototype/web: node scripts/qa/keyboard.mjs [stops=90]
import { launch, newPage, sleep } from '../harness/lib/browser.mjs';

const n = Number(process.argv[2] || 90);
const browser = await launch();
const { page, context } = await newPage(browser, 'desk-1x');
await page.goto('http://localhost:5174/', { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
await sleep(1200);
const seen = [];
const problems = [];
for (let i = 0; i < n; i++) {
  await page.keyboard.press('Tab');
  await sleep(1600);
  const f = await page.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return null;
    const r = e.getBoundingClientRect();
    const sec = e.closest('section, footer, header, nav, [role="dialog"]');
    return {
      tag: e.tagName.toLowerCase() + (e.type ? `[${e.type}]` : ''),
      text: (e.getAttribute('aria-label') || e.textContent || e.value || '').trim().slice(0, 28),
      where: sec ? sec.id || sec.className.split(' ')[0] : '-',
      onScreen: r.bottom > 0 && r.top < innerHeight && r.width > 0,
      hidden: !!e.closest('[aria-hidden="true"], [inert]'),
    };
  });
  if (!f) continue;
  seen.push(`${f.where}:${f.tag}:${f.text}`);
  if (!f.onScreen) problems.push(`off screen: ${f.where} ${f.tag} "${f.text}"`);
  if (f.hidden) problems.push(`inside hidden content: ${f.where} ${f.tag} "${f.text}"`);
}
const per = {};
seen.forEach((s) => { const w = s.split(':')[0]; per[w] = (per[w] || 0) + 1; });
console.log(JSON.stringify({ stops: seen.length, perSection: per, problems }, null, 1));
await context.close();
await browser.close();
