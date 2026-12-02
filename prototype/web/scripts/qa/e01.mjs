// E01 (P0, VISUAL): Home complete. Objective checklist, by script, against the spec's homepage table
// (INTERACTION_AND_3D_SPEC §2), the wireframe (WIREFRAMES §1) and the master prompt's E01 list: every section is
// there and does what its row says, in English and Hindi, and on the static tier. Writes qa/results/e01.json.
//   pnpm build && pnpm preview   (port 5174), then: node scripts/qa/e01.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, newPage, sleep } from '../harness/lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'http://localhost:5174';
const results = [];
const at = () => new Date().toISOString();
const add = (check, ok, value, tolerance) => results.push({ source: 'script', at: at(), id: 'E01', check, value: String(value), tolerance, status: ok ? 'PASS' : 'FAIL', evidence: 'scripts/qa/e01.mjs', note: '' });

const browser = await launch();
async function open(route, profile = 'desk-1x') {
  const { page, context } = await newPage(browser, profile);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + route, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(800);
  return { page, context, errors };
}
const goto = (page, y) => page.evaluate((yy) => window.__ihMeasure.goto(yy), Math.max(0, Math.round(y)));
const box = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height, vh: innerHeight }; }, sel);
async function centre(page, sel, f = 0.5) {
  const b = await box(page, sel);
  if (!b) return null;
  await goto(page, b.top + Math.max(0, b.h - b.vh) * f);
  await sleep(1500);
  return b;
}

// ------------------------------------------------------------------ English, 3d-high desktop
{
  const { page, context, errors } = await open('/');
  const order = await page.evaluate(() => [...document.querySelectorAll('main > section, main > * > section, main section')].map((s) => s.id || s.className.split(' ')[0]));
  const need = ['journey', 'approach', 'featured', 'capabilities', 'collections', 'how', 'customise', 'assistant', 'personalise', 'gifts', 'gallery', 'families', 'faq', 'celebrate', 'start'];
  const missing = need.filter((n) => !order.includes(n));
  add('every section of the spec homepage table, the wireframe and the E01 list is on Home', !missing.length, missing.length ? `missing: ${missing.join(', ')}` : `${need.length} sections present`, 'none missing');

  // row 2: the showcase phone greets the typed name; occasion tabs change the card
  await centre(page, '#capabilities');
  await page.fill('#caps-name', 'Zoya');
  await sleep(300);
  const greet = await page.evaluate(() => document.querySelector('#capabilities .tpl-greet')?.textContent || '');
  add('row 2: the showcase phone greets the name typed in', greet.includes('Zoya'), greet, 'contains the typed name');
  await page.click('#capabilities .caps-occ-opt:nth-child(2) input');
  await sleep(300);
  const names = await page.evaluate(() => [...document.querySelectorAll('#capabilities .tpl-name')].map((n) => n.textContent).join(' '));
  add('row 2: an occasion tab changes the card on the phone', !names.includes('Kabir'), names, 'not the wedding card');

  // row 3: categories (the featured occasions)
  const rows = await page.evaluate(() => document.querySelectorAll('#featured .feat-row').length);
  add('row 3: the occasions are listed', rows >= 7, `${rows} occasions`, 'at least 7');

  // row 4: collections scroll sideways with snapping
  await centre(page, '#collections');
  const coll = await page.evaluate(() => { const t = document.querySelector('#collections .coll-track'); return { over: t.scrollWidth > t.clientWidth, snap: getComputedStyle(t).scrollSnapType }; });
  const before = await page.evaluate(() => document.querySelector('#collections .coll-track').scrollLeft);
  await page.click('#collections .coll-btn:not(.coll-btn--prev)');
  await sleep(900);
  const after = await page.evaluate(() => document.querySelector('#collections .coll-track').scrollLeft);
  add('row 4: the collections row scrolls sideways and snaps', coll.over && coll.snap.includes('x') && after > before, `snap "${coll.snap}", arrow moved ${Math.round(after - before)} px`, 'snap x, arrow moves the row');

  // row 5: how it works, one step lit at a time, tied to the scroll
  const how = await box(page, '#how');
  const lit = [];
  for (const f of [0.05, 0.5, 0.95]) {
    await goto(page, how.top + (how.h - how.vh) * f);
    await sleep(900);
    lit.push(await page.evaluate(() => [...document.querySelectorAll('#how .how-step')].findIndex((s) => s.classList.contains('is-on'))));
  }
  add('row 5: how it works lights one step at a time with the scroll', lit[0] === 0 && lit[1] === 2 && lit[2] === 4, `lit steps ${lit.join(', ')}`, '0, 2, 4');

  // row 6: customisation, a swatch tweens the card's colours
  await centre(page, '#customise');
  const bg0 = await page.evaluate(() => getComputedStyle(document.querySelector('#customise .cz-paper')).backgroundColor);
  await page.click('#customise .cz-sw:nth-child(1) input');
  await sleep(110);
  const bgMid = await page.evaluate(() => getComputedStyle(document.querySelector('#customise .cz-paper')).backgroundColor);
  await sleep(500);
  const bg1 = await page.evaluate(() => getComputedStyle(document.querySelector('#customise .cz-paper')).backgroundColor);
  add('row 6: a colour swatch tweens the card (between colours 110 ms after the click, settled after 600 ms)', bg1 !== bg0 && bgMid !== bg0 && bgMid !== bg1, `${bg0} → ${bgMid} → ${bg1}`, 'three different colours');

  // row 7: start from your card, steps appear once, in sequence
  await centre(page, '#assistant');
  await sleep(2600);
  const ai = await page.evaluate(() => ({ done: document.querySelector('#assistant .ai-panel').classList.contains('is-done'), fields: [...document.querySelectorAll('#assistant .ai-f')].filter((f) => getComputedStyle(f).opacity === '1').length }));
  add('row 7: the card-photo example plays its steps in sequence to the details found', ai.done && ai.fields >= 4, `done ${ai.done}, ${ai.fields} details shown`, 'done, 4 details');

  // row 8: three phones fan out (rotateY) at p 0.3 to 0.7
  const pv = await box(page, '#personalise');
  const rot = async (p) => {
    await goto(page, pv.top - pv.vh + p * (pv.h + pv.vh));
    await sleep(1400);
    return page.evaluate(() => [...document.querySelectorAll('#personalise .pv-phone')].map((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.round((Math.atan2(m.m13, m.m11) * 180) / Math.PI); }));
  };
  const r0 = await rot(0.25);
  const r1 = await rot(0.75);
  add('row 8: three phones fan out with the scroll (rotateY of the outer two, start and end)', Math.abs(r0[0]) < 2 && Math.abs(Math.abs(r1[0]) - 12) <= 1 && Math.abs(Math.abs(r1[2]) - 12) <= 1, `start ${r0.join('/')} deg, end ${r1.join('/')} deg`, 'outer phones 0 then ±12 deg');

  // row 9: gifts, blessing cards and the shagun card; the golden bloom is drawn by the canvas on 3d-high
  await centre(page, '#gifts');
  const gf = await page.evaluate(() => ({ cards: document.querySelectorAll('#gifts .gf-card').length, shagun: !!document.querySelector('#gifts .gf-card--shagun'), mode: document.querySelector('.stage-canvas')?.dataset.mode, css: !!document.querySelector('#gifts .gf-glow') }));
  add('row 9: blessing wall and shagun card; the golden bloom is a shader in the canvas on 3d-high', gf.cards >= 7 && gf.shagun && gf.mode === 'ribbon' && !gf.css, `${gf.cards} cards, shagun ${gf.shagun}, canvas ${gf.mode}, css glow ${gf.css}`, 'cards, shagun, canvas draws the bloom');

  // row 10: gallery, images with alt text, sizes reserved, lazy
  const gl = await page.evaluate(() => [...document.querySelectorAll('#gallery img')].map((i) => ({ alt: !!i.alt, w: i.getAttribute('width'), h: i.getAttribute('height'), lazy: i.loading === 'lazy' })));
  add('row 10: gallery images with alt text, reserved sizes and lazy loading', gl.length >= 6 && gl.every((i) => i.alt && i.w && i.h && i.lazy), `${gl.length} images`, 'at least 6, all with alt, size, lazy');

  // row 11: words from families, real ones only, otherwise a marked slot
  const tm = await page.evaluate(() => ({ slot: !!document.querySelector('#families .tm-slot'), items: document.querySelectorAll('#families .tm-item').length }));
  add('row 11: words from families are real ones only; none exist, so a clearly marked slot', tm.slot && tm.items === 0, `slot ${tm.slot}, items ${tm.items}`, 'slot shown, no invented ones');

  // row 12: FAQ accordion and FAQPage data
  await centre(page, '#faq');
  await page.click('#faq-q-1');
  await sleep(700);
  const faq = await page.evaluate(() => {
    const b = document.getElementById('faq-q-1');
    const ld = document.querySelector('#faq script[type="application/ld+json"]');
    let n = 0;
    try { n = JSON.parse(ld.textContent).mainEntity.length; } catch { n = -1; }
    return { expanded: b.getAttribute('aria-expanded'), visible: getComputedStyle(document.querySelector('#faq-a-1 .faq-ai')).visibility, n };
  });
  add('row 12: FAQ answers open from their buttons; FAQPage data lists every question', faq.expanded === 'true' && faq.visible === 'visible' && faq.n === 6, `expanded ${faq.expanded}, ${faq.visible}, FAQPage ${faq.n}`, 'expanded, visible, 6');

  // E01: step into the celebration, doors open and the words arrive with the scroll
  const ce = await box(page, '#celebrate');
  const door = async (f) => {
    await goto(page, ce.top + (ce.h - ce.vh) * f);
    await sleep(1300);
    return page.evaluate(() => ({ door: document.querySelector('#celebrate .ce-door--l').getBoundingClientRect().width, words: Number(getComputedStyle(document.querySelector('#celebrate .ce-words-in')).opacity) }));
  };
  // the doors are measured where their opening ends (config stepInto.doorsTo), before the view's travel magnifies the
  // wall; the words at the end of the track
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/config/site.config.json'), 'utf8'));
  const c0 = await door(0);
  const cOpen = await door(cfg.home.stepInto.doorsTo + 0.02);
  const c1 = await door(1);
  add('E01: step into the celebration, the doors open and the words arrive with the scroll', cOpen.door < c0.door * 0.3 && c0.words < 0.05 && c1.words > 0.95, `door ${Math.round(c0.door)} → ${Math.round(cOpen.door)} px when open, words ${c0.words.toFixed(2)} → ${c1.words.toFixed(2)}`, 'doors open (under 30 % of their closed width), words in');

  // row 13: the closing call to action leads to the templates
  const cta = await page.evaluate(() => document.querySelector('#start a.pill')?.getAttribute('href') || '');
  add('row 13: the closing call to action leads to the templates', /templates/.test(cta), cta, 'a link to the templates');

  // footer: the wireframe's company column
  const ft = await page.evaluate(() => document.querySelectorAll('.site-footer .ft-cols > div').length);
  add('footer: support, legal, company and follow columns', ft >= 4, `${ft} columns`, '4');

  add('no script errors in English on 3d-high', !errors.length, errors.slice(0, 2).join(' | ') || 'none', 'none');
  await context.close();
}

// ------------------------------------------------------------------ Hindi: every section's heading in Devanagari
{
  const { page, context, errors } = await open('/hi/');
  const heads = await page.evaluate(() => ['caps-title', 'coll-title', 'how-title', 'cz-title', 'ai-title', 'pv-title', 'gf-title', 'gl-title', 'tm-title', 'faq-title', 'ce-title', 'close-title'].map((id) => [id, document.getElementById(id)?.textContent || '']));
  const notHi = heads.filter(([, t]) => !/[ऀ-ॿ]/.test(t)).map(([id]) => id);
  add('Hindi: every new section speaks Hindi (Devanagari headings)', !notHi.length, notHi.length ? `not Hindi: ${notHi.join(', ')}` : `${heads.length} headings`, 'all Devanagari');
  add('no script errors in Hindi', !errors.length, errors.slice(0, 2).join(' | ') || 'none', 'none');
  await context.close();
}

// ------------------------------------------------------------------ static tier: every section composed and visible
{
  const { page, context, errors } = await open('/?tier=static');
  const vis = await page.evaluate(() => ['capabilities', 'collections', 'how', 'customise', 'assistant', 'personalise', 'gifts', 'gallery', 'families', 'faq', 'celebrate', 'start'].map((id) => {
    const s = document.getElementById(id);
    if (!s) return [id, 'missing'];
    // a closed accordion answer is hidden on purpose; everything else must show
    const hidden = [...s.querySelectorAll('h2, p, li, img, .ce-words-in')].filter((e) => !e.closest('.faq-ai') && (Number(getComputedStyle(e).opacity) < 0.5 || getComputedStyle(e).visibility === 'hidden'));
    return [id, hidden.length ? `${hidden.length} hidden` : 'ok'];
  }));
  const bad = vis.filter(([, v]) => v !== 'ok');
  add('static tier: every new section is composed and visible without motion', !bad.length, bad.length ? bad.map((b) => b.join(' ')).join(', ') : `${vis.length} sections`, 'all visible');
  add('no script errors on the static tier', !errors.length, errors.slice(0, 2).join(' | ') || 'none', 'none');
  await context.close();
}

await browser.close();
const out = path.join(ROOT, 'qa/results/e01.json');
fs.writeFileSync(out, JSON.stringify({ generated: at(), results }, null, 1) + '\n');
for (const r of results) console.log(`${r.status}  ${r.check}: ${r.value}`);
