// F02: accessibility. axe-core (4.14.1, MPL-2.0, a dev dependency) on every page of the marketing site in English and
// Hindi on a desktop and a phone, and on the studio, the invitation, the partners' portal, the staff console and the
// printable card (colour contrast on the marketing site judged as seen, see axeOn); the skip link; every
// canvas hidden from assistive technology; the pause control; the keyboard sweeps (keyboard.mjs for Home,
// market-keyboard.mjs for the templates pages, site.mjs for the further pages) are run and read.
// Writes qa/results/a11y.json.   node scripts/qa/a11y-check.mjs <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/a11y-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const cfg = JSON.parse(fs.readFileSync(path.join(WEB, 'src/config/site.config.json'), 'utf8'));
const AXE = path.join(WEB, 'node_modules/axe-core/axe.min.js');
const B = 'http://localhost:5174';
const results = [];
const at = new Date().toISOString();
const add = (check, pass, value, tolerance, partial = false) => {
  results.push({ source: 'script', at, id: 'F02', check, value: String(value), tolerance, status: pass ? 'PASS' : 'FAIL', evidence: 'scripts/qa/a11y-check.mjs', ...(partial ? { partial: true } : {}), note: '' });
  console.log(`${pass ? 'PASS' : 'FAIL'}  F02 ${check}: ${String(value).slice(0, 300)}`);
};
const SITE = ['/', '/templates', '/templates/wedding-ivory-vows', '/templates/wedding-rajmahal', cfg.routes.about, cfg.routes.how, cfg.routes.playground, cfg.routes.pricing, cfg.routes.faq, cfg.routes.contact, cfg.routes.start, cfg.routes.partners, cfg.routes.occasions, `${cfg.routes.occasions}/wedding`];
const browser = await launch();

/**
 * axe on the page as it stands, scrolled through so every section has revealed. Colour contrast is judged as seen
 * (2026-12-07, DEFECT-REGISTER P4-11): the page's colours come from a fixed backdrop that takes a section's colour only
 * when that section is on screen, and a section still waiting for its colour wipe is masked (A2-03), so at the top of
 * the page axe reads every later section's words against the first section's colour. Each colour-contrast node axe
 * flags is therefore brought on screen, as near the middle as possible once its section's wipe has finished (the
 * section's top at 8 % of the screen, plus its data-wipe-lead), and read again by axe alone after 1.2 s at rest; only
 * the nodes that still fail count. The first count is reported with the result.
 */
async function axeOn(page, scroll) {
  if (scroll) {
    const H = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < H; y += 700) {
      await page.evaluate((v) => (window.__ihMeasure ? window.__ihMeasure.goto(v) : window.scrollTo(0, v)), y);
      await sleep(250);
    }
    await page.evaluate(() => (window.__ihMeasure ? window.__ihMeasure.goto(0) : window.scrollTo(0, 0)));
    await sleep(1500);
  }
  await page.addScriptTag({ path: AXE });
  const found = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, target: v.nodes[0]?.target?.join(' ') ?? '', targets: v.nodes.map((x) => x.target[0]) }));
  });
  const cc = found.find((v) => v.id === 'color-contrast');
  let flagged = 0;
  if (scroll && cc) {
    flagged = cc.targets.length;
    const still = [];
    for (const sel of cc.targets) {
      const y = await page.evaluate((s) => {
        const el = document.querySelector(s);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        let yy = r.top + scrollY + r.height / 2 - innerHeight / 2;
        const sec = el.closest('main [data-surface]:not([data-surface-local])');
        if (sec) yy = Math.max(yy, sec.getBoundingClientRect().top + scrollY - innerHeight * (0.08 + Number(sec.dataset.wipeLead ?? 0)));
        return Math.max(0, Math.round(yy));
      }, sel);
      // a node that cannot be found again keeps counting
      if (y === null) {
        still.push(sel);
        continue;
      }
      await page.evaluate((v) => (window.__ihMeasure ? window.__ihMeasure.goto(v) : window.scrollTo(0, v)), y);
      await sleep(1200);
      const fails = await page.evaluate(async (s) => {
        const el = document.querySelector(s);
        const res = await window.axe.run(el, { runOnly: ['color-contrast'], resultTypes: ['violations'] });
        return (res.violations[0]?.nodes?.length ?? 0) > 0;
      }, sel);
      if (fails) still.push(sel);
    }
    if (still.length) {
      cc.n = still.length;
      cc.target = still[0];
    } else found.splice(found.indexOf(cc), 1);
  }
  return { found, flagged };
}

// the marketing site
for (const profile of ['desk-1x', 'touch']) {
  for (const lang of ['en', 'hi']) {
    const found = [];
    let flagged = 0;
    for (const url of SITE) {
      const { context, page } = await newPage(browser, profile);
      const full = lang === 'en' ? url : `/hi${url === '/' ? '' : url}`;
      await page.goto(`${B}${full}`, { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
      await sleep(1500);
      const r = await axeOn(page, true);
      flagged += r.flagged;
      for (const x of r.found) found.push(`${full} ${x.id} (${x.impact}, ${x.n}) ${x.target.slice(0, 60)}`);
      await context.close();
    }
    add(
      `axe on the marketing site, ${profile}, ${lang}: no serious or critical violation`,
      found.length === 0,
      `${found.slice(0, 5).join(' | ') || `${SITE.length} pages`}; colour contrast: ${flagged} nodes flagged at the top of their pages, read again on screen after their section's colour wipe`,
      '0 serious or critical (colour contrast as seen: each flagged node read again on screen, at rest, once its section has its colour; P4-11)',
    );
  }
}
// the studio, the invitation, the partners' portal
{
  const found = [];
  for (const [url, wait] of [['/studio/?buy=wedding-rajmahal', 'form'], ['/invite/?preview=1&demo=1&open=1', '.ic'], ['/portal/?signup=1', 'form'], ['/admin/', '#ad-title'], ['/invite/?g=k7x2qa&format=card', '.ic-card-qr-code[data-qr="ready"]']]) {
    const { context, page } = await newPage(browser, 'desk-1x');
    await page.goto(`${B}${url}`, { waitUntil: 'networkidle' });
    await page.waitForSelector(wait, { timeout: 30000 });
    await sleep(1500);
    const { found: v } = await axeOn(page, false);
    for (const x of v) found.push(`${url} ${x.id} (${x.impact}, ${x.n}) ${x.target.slice(0, 60)}`);
    await context.close();
  }
  add('axe on the studio, the invitation, the staff console, the printable card and the partners\' portal: no serious or critical violation', found.length === 0, found.slice(0, 5).join(' | ') || '5 pages', '0 serious or critical');
}
// the skip link, the canvases, the pause control
{
  const { context, page } = await newPage(browser, 'desk-1x');
  await page.goto(`${B}/`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
  await sleep(1200);
  await page.keyboard.press('Tab');
  const first = await page.evaluate(() => ({ cls: document.activeElement?.className ?? '', href: document.activeElement?.getAttribute('href') }));
  await page.keyboard.press('Enter');
  await sleep(500);
  const after = await page.evaluate(() => document.activeElement?.id ?? '');
  add('the skip link is the first stop and moves focus to the main content', /skip-link/.test(first.cls) && first.href === '#main' && after === 'main', `${first.cls} → ${first.href}; focus then on #${after}`, 'first Tab on the skip link; Enter puts focus on #main');
  const cv = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.getAttribute('aria-hidden') === 'true' || !!c.closest('[aria-hidden="true"]') || c.getAttribute('role') === 'presentation'));
  add('every canvas is hidden from assistive technology', cv.length > 0 && cv.every(Boolean), `${cv.filter(Boolean).length} of ${cv.length} canvases`, 'all');
  const pause = await page.$('button[aria-label*="ause"], button[aria-pressed]');
  let pressed = null;
  if (pause) {
    const before = await pause.getAttribute('aria-pressed');
    await pause.click();
    await sleep(300);
    pressed = { before, after: await pause.getAttribute('aria-pressed'), label: await pause.getAttribute('aria-label') };
    await pause.click();
  }
  add('a pause control for the background motion, with its state announced', !!pressed && pressed.before !== pressed.after, JSON.stringify(pressed), 'a button whose pressed state changes');
  await context.close();
}
await browser.close();
// the keyboard sweeps, run and read
{
  const run = (script, args = []) => spawnSync(process.execPath, [path.join(WEB, 'scripts/qa', script), ...args], { cwd: WEB, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 30 * 60 * 1000 });
  const k = run('keyboard.mjs');
  const kj = /"problems":\s*\[([\s\S]*?)\]/.exec(k.stdout ?? '');
  const kProblems = kj ? kj[1].trim() : 'no report';
  add('keyboard on Home: every stop visible, in view and ringed', !!kj && kProblems === '', kProblems || `${/"stops":\s*(\d+)/.exec(k.stdout)?.[1]} stops, no problem`, 'no problem reported by keyboard.mjs');
  const m = run('market-keyboard.mjs');
  const mp = /problems: (\d+)/.exec(m.stdout ?? '');
  add('keyboard on the templates pages: every stop visible, in view and ringed; the filter sheet keeps focus', !!mp && mp[1] === '0', mp ? `${mp[1]} problems` : 'no report', 'problems: 0 from market-keyboard.mjs');
  const site = fs.existsSync(path.join(WEB, 'qa/results/site.json')) ? JSON.parse(fs.readFileSync(path.join(WEB, 'qa/results/site.json'), 'utf8')).results.find((r) => r.id === 'F02') : null;
  add('keyboard on the further pages (site.mjs)', site?.status === 'PASS', site ? site.value : 'site.mjs not run', 'PASS in qa/results/site.json');
}
fs.writeFileSync(path.join(WEB, 'qa/results/a11y.json'), JSON.stringify({ generated: at, results }, null, 1) + '\n');
console.log(`passed ${results.filter((r) => r.status === 'PASS').length} of ${results.length}`);
