// Measures the rebuild against LOVEINVITE-SPEC-V2: section heights, the type table, overflow,
// console health, reduced motion, keyboard and the three motion pieces. Captures at 1280 and 390.
// Usage: node scripts/measure.mjs [url]   (default http://localhost:5300/)
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'http://localhost:5300/';
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const outDir = path.join(here, '..', '..', '..', '..', 'love3-evidence', 'love3-captures');
fs.mkdirSync(outDir, { recursive: true });

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
const report = { url, when: new Date().toISOString(), sections: [], type: [], overflow: [], console: [], reduced: {}, keyboard: {}, motion: {} };

async function open(width, height, reduced = 'no-preference') {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: reduced });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') report.console.push({ type: m.type(), text: m.text().slice(0, 300) }); });
  page.on('pageerror', (e) => report.console.push({ type: 'pageerror', text: String(e).slice(0, 300) }));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  return page;
}

// ---- 1440×900: sections and type -------------------------------------------------------------------
const page = await open(1440, 900);
report.sections = await page.evaluate(() => {
  const ids = [['header', 'header.site-header'], ['hero', '#hero'], ['templates', '#templates'], ['inside', '#inside'], ['how-it-works', '#how-it-works'], ['plans', '#plans'], ['atelier', '#atelier'], ['reviews', '#reviews'], ['comparison', '#comparison'], ['faq', '#faq'], ['footer', 'footer.site-footer']];
  return ids.map(([name, sel]) => {
    const el = document.querySelector(sel);
    if (!el) return { name, sel, missing: true };
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      name, sel,
      top: Math.round(r.top + window.scrollY),
      height: Math.round(r.height),
      padTop: s.paddingTop, padBottom: s.paddingBottom,
      bg: s.backgroundColor,
      bgImage: s.backgroundImage.slice(0, 90),
    };
  });
});
report.docHeight = await page.evaluate(() => document.documentElement.scrollHeight);

report.type = await page.evaluate(() => {
  const roles = [
    ['h1 hero (Cinzel caps)', '#hero-title .hero-line'],
    ['h1 hero italic line', '#hero-title .hero-script'],
    ['hero sub', '.hero-sub'],
    ['hero CTA label', '.cta-pill .font-vibes'],
    ['hero gold rule', '.hero-rule'],
    ['eyebrow pill', '.templates .eyebrow-pill'],
    ['templates h2', '#templates-title'],
    ['cover name plate', '.cover-name'],
    ['inside h2', '#inside-title'],
    ['inside h3', '.inside-list h3'],
    ['story headline', '.story-step h3'],
    ['story rail', '.rail-row'],
    ['plans h3', '#plans-title'],
    ['plan name', '.plan-name'],
    ['plan price', '.price-val'],
    ['atelier h2', '#atelier-title'],
    ['reviews h2', '#reviews-title'],
    ['comparison h2', '#comparison-title'],
    ['faq h2', '#faq-title'],
    ['nav link', '.site-nav a'],
    ['body item', '.inside-list p'],
    ['footer link', '.footer-col a'],
  ];
  const norm = (v) => v.replace(/\s+/g, ' ');
  return roles.map(([role, sel]) => {
    const el = document.querySelector(sel);
    if (!el) return { role, sel, missing: true };
    const s = getComputedStyle(el);
    return {
      role, sel,
      family: norm(s.fontFamily.split(',')[0]).replace(/"/g, ''),
      weight: s.fontWeight,
      size: s.fontSize,
      lineHeight: s.lineHeight,
      tracking: s.letterSpacing,
      style: s.fontStyle,
      transform: s.textTransform,
      color: s.color,
    };
  });
});

// ---- overflow at three widths -----------------------------------------------------------------------
for (const w of [1440, 1280, 768, 390]) {
  const p = w === 1440 ? page : await open(w, w === 390 ? 844 : 900);
  const res = await p.evaluate(() => {
    const de = document.documentElement;
    const clipped = (el) => {
      let a = el.parentElement;
      while (a && a !== document.body) {
        const cs = getComputedStyle(a);
        if (/(hidden|clip|auto|scroll)/.test(cs.overflowX)) return true;
        a = a.parentElement;
      }
      return false;
    };
    const wide = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') continue;
        if (clipped(el)) continue;
        wide.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), left: Math.round(r.left), right: Math.round(r.right) });
      }
    }
    return { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, innerWidth: window.innerWidth, wide: wide.slice(0, 8) };
  });
  report.overflow.push({ width: w, ...res });
  if (w === 1280 || w === 390) {
    const shot = path.join(outDir, `full-${w}.png`);
    await p.screenshot({ path: shot, fullPage: true });
    const sections = ['#hero', '#templates', '#inside', '#how-it-works', '#plans', '#atelier', '#reviews', '#comparison', '#faq', 'footer.site-footer'];
    const boxes = await p.evaluate((sels) => sels.map((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { sel: s, x: 0, y: Math.round(r.top + window.scrollY), width: Math.round(window.innerWidth), height: Math.round(r.height) };
    }), sections);
    for (const box of boxes) {
      if (!box) continue;
      const name = box.sel.replace(/^#/, '').replace('site-footer', 'footer');
      await p.screenshot({ path: path.join(outDir, `${w}-${name}.png`), fullPage: true, clip: { x: box.x, y: box.y, width: box.width, height: box.height } }).catch(() => {});
    }
    await p.close();
  }
}

// ---- keyboard: coverflow + focus stops ---------------------------------------------------------------
await page.evaluate(() => window.scrollTo(0, 0));
const cf = await page.$('.coverflow');
await cf.focus();
const before = await page.evaluate(() => document.querySelector('.coverflow .cover-card').style.transform);
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(260);
const after = await page.evaluate(() => document.querySelector('.coverflow .cover-card').style.transform);
report.keyboard.coverflow = { focused: await page.evaluate(() => document.activeElement?.className), changed: before !== after, before, after };
report.keyboard.tabStops = await page.evaluate(() => {
  const f = [...document.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"]),summary')];
  return { count: f.length, invisible: f.filter((e) => e.offsetParent === null).length };
});
report.keyboard.details = await page.evaluate(() => {
  const s = document.querySelector('.story-step summary');
  s?.click();
  return { storySteps: [...document.querySelectorAll('.story-step')].map((d) => d.open) };
});

// ---- motion checks ------------------------------------------------------------------------------------
report.motion.stickers = await page.evaluate(() => [...document.querySelectorAll('.sticker')].map((s) => {
  const cs = getComputedStyle(s);
  return { cls: s.className.split(' ')[1], anim: cs.animationName, dur: cs.animationDuration, timing: cs.animationTimingFunction };
}));
report.motion.coverflow = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('.cover-card')];
  return cards.slice(0, 4).map((c) => ({ name: c.querySelector('.cover-name')?.textContent, transform: c.style.transform, opacity: c.style.opacity, transition: c.style.transition }));
});
report.motion.story = await page.evaluate(() => {
  const grid = document.querySelector('.story-grid');
  const rail = document.querySelector('.story-rail');
  const vis = document.querySelector('.story-vis');
  const layer = document.querySelector('.story-layer.layer-1');
  const step = document.querySelector('.story-step');
  const s = (el) => el ? getComputedStyle(el) : null;
  return {
    gridColumns: grid ? s(grid).gridTemplateColumns : null,
    railPosition: rail ? s(rail).position : null,
    visPosition: vis ? s(vis).position : null,
    stepMinHeight: step ? s(step).minHeight : null,
    layerTimeline: layer ? s(layer).animationTimeline : null,
    layerRange: layer ? s(layer).animationRange : null,
    layerName: layer ? s(layer).animationName : null,
    stepTimeline: step ? s(step).viewTimelineName : null,
  };
});
// scroll through the story and sample the active rail colour + visible layer
const storyY = await page.evaluate(() => {
  const el = document.querySelector('#how-it-works');
  return el ? el.getBoundingClientRect().top + window.scrollY : 0;
});
await page.evaluate((y) => window.scrollTo(0, y + 700), storyY);
await page.waitForTimeout(400);
report.motion.storySample1 = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.rail-row')].map((r) => getComputedStyle(r).color);
  const layers = [...document.querySelectorAll('.story-layer')].map((l) => getComputedStyle(l).opacity);
  return { rows, layers, scrollY: window.scrollY };
});
await page.evaluate((y) => window.scrollTo(0, y + 1500), storyY);
await page.waitForTimeout(400);
report.motion.storySample2 = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.rail-row')].map((r) => getComputedStyle(r).color);
  const layers = [...document.querySelectorAll('.story-layer')].map((l) => getComputedStyle(l).opacity);
  return { rows, layers, scrollY: window.scrollY };
});
await page.evaluate(() => window.scrollTo(0, 0));

// ---- reduced motion ------------------------------------------------------------------------------------
const rm = await open(1440, 900, 'reduce');
report.reduced = await rm.evaluate(() => {
  const sticker = document.querySelector('.sticker');
  const strip = document.querySelector('.demo-strip-img');
  const step = document.querySelector('.story-step');
  const vis = document.querySelector('.story-vis');
  return {
    stickerAnim: getComputedStyle(sticker).animationName,
    stripAnim: getComputedStyle(strip).animationName,
    storyVisDisplay: getComputedStyle(vis).display,
    stepMinHeight: getComputedStyle(step).minHeight,
    stepBodyDisplay: getComputedStyle(step.querySelector('.step-body')).display,
    allStepsOpen: [...document.querySelectorAll('.story-step')].map((d) => getComputedStyle(d.querySelector('.step-body')).display),
  };
});
await rm.screenshot({ path: path.join(outDir, 'reduced-motion-full.png'), fullPage: true });
await rm.close();
await page.close();
await browser.close();

fs.writeFileSync(path.join(outDir, 'measure.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
