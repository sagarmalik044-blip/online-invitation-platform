// DOM discovery for a site: what is fixed, what is a canvas, how the page scrolls, which elements
// follow the pointer. Output: a JSON per snapshot and screenshots in the out folder (keep reference
// output outside the repository). Usage:
//   node scripts/harness/explore.mjs --url https://example.com --profile desk-1x --out <dir> --times 800,3000,8000
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, outDir, parseArgs, sleep, gpuInfo } from './lib/browser.mjs';

const args = parseArgs();
const url = args.url;
const profile = args.profile || 'desk-1x';
const tag = args.tag || 'site';
const times = (args.times || '800,3000,8000').split(',').map(Number);
const dir = path.join(outDir(args), `explore-${tag}-${profile}`);
fs.mkdirSync(dir, { recursive: true });

const browser = await launch();
const { page } = await newPage(browser, profile);
const t0 = Date.now();
await page.goto(url, { waitUntil: 'commit', timeout: 60000 });
console.log('gpu:', await gpuInfo(page).catch(() => 'n/a'));

function snapshot() {
  const vw = innerWidth, vh = innerHeight;
  const se = document.scrollingElement || document.documentElement;
  const cls = (el) => (typeof el.className === 'string' ? el.className : el.getAttribute('class') || '').trim().replace(/\s+/g, '.').slice(0, 60);
  const id = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls(el) ? '.' + cls(el) : '');
  const box = (b) => [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)];
  const fixed = [], canv = [], vis = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    if (cs.position === 'fixed' || cs.position === 'sticky') {
      if (fixed.length < 60) fixed.push({ el: id(el), pos: cs.position, box: box(b), z: cs.zIndex, pe: cs.pointerEvents, tf: cs.transform === 'none' ? '' : cs.transform.slice(0, 60), op: cs.opacity, kids: el.children.length });
    }
    if (el.tagName === 'CANVAS') canv.push({ el: id(el), box: box(b), w: el.width, h: el.height, pe: cs.pointerEvents });
    const txt = (el.childNodes.length && Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) ? el.textContent.trim() : '';
    if (txt && b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < vh * 1.2 && vis.length < 90) {
      vis.push({ el: id(el), box: box(b), tf: cs.transform === 'none' ? '' : cs.transform.slice(0, 70), op: cs.opacity, len: txt.length, t: txt.slice(0, 18), font: cs.fontFamily.split(',')[0].slice(0, 24), fs: cs.fontSize, fw: cs.fontWeight, col: cs.color });
    }
  }
  // Page map: every element with an id, in document coordinates of its scroll container.
  const ids = [];
  for (const el of document.querySelectorAll('[id]')) {
    if (ids.length > 220) break;
    const b = el.getBoundingClientRect();
    if (b.height < 2) continue;
    ids.push([el.id, el.tagName.toLowerCase(), Math.round(b.top), Math.round(b.height), Math.round(b.left), Math.round(b.width)]);
  }
  return {
    url: location.href, vw, vh, scrollH: se.scrollHeight, scrollY, bodyOverflow: getComputedStyle(document.body).overflow, htmlOverflow: getComputedStyle(document.documentElement).overflow,
    cursorBody: getComputedStyle(document.body).cursor, bodyBg: getComputedStyle(document.body).backgroundColor, htmlBg: getComputedStyle(document.documentElement).backgroundColor,
    nodes: document.querySelectorAll('*').length, fixed, canv, vis, ids,
  };
}

for (const t of times) {
  const wait = t - (Date.now() - t0);
  if (wait > 0) await sleep(wait);
  const snap = await page.evaluate(snapshot);
  snap.atMs = Date.now() - t0;
  fs.writeFileSync(path.join(dir, `snap-${t}.json`), JSON.stringify(snap, null, 1));
  await page.screenshot({ path: path.join(dir, `snap-${t}.png`) });
  console.log(`\n=== t=${snap.atMs}ms scrollH=${snap.scrollH} vh=${snap.vh} bodyOv=${snap.bodyOverflow} htmlOv=${snap.htmlOverflow} cursor=${snap.cursorBody} bg=${snap.bodyBg}/${snap.htmlBg} nodes=${snap.nodes}`);
  if (args.brief === 'true' && t !== times[times.length - 1]) continue;
  console.log('fixed:', snap.fixed.slice(0, 25).map((f) => `${f.el} ${f.pos} [${f.box}] z${f.z} pe:${f.pe} op${f.op}${f.tf ? ' tf' : ''} k${f.kids}`).join('\n  '));
  console.log('canvas:', JSON.stringify(snap.canv));
  console.log('visible text:', snap.vis.slice(0, Number(args.nvis || 45)).map((v) => `${v.el} [${v.box}] op${v.op}${v.tf ? ' tf:' + v.tf : ''} len${v.len} "${v.t}" ${v.font} ${v.fs}/${v.fw}`).join('\n  '));
  if (args.ids === 'true') console.log('ids:', snap.ids.map((d) => `${d[0]}(${d[1]}) top${d[2]} h${d[3]} x${d[4]} w${d[5]}`).join('\n  '));
}

// Inspect sections: wheel down to each requested offset and list the descendants of a container.
// --inspect "3100:#home-featured,6650:#home-goal"
if (args.inspect) {
  const vp = page.viewportSize();
  await page.mouse.move(vp.width / 2, vp.height / 2);
  let at = 0;
  for (const item of args.inspect.split(',')) {
    const [y, sel] = item.split(':');
    const target = Number(y);
    while (at < target) { await page.mouse.wheel(0, 100); at += Number(args.notch || 100); await sleep(35); }
    await sleep(1600);
    const list = await page.evaluate((s) => {
      const root = document.querySelector(s);
      if (!root) return ['missing ' + s];
      const out = [];
      for (const el of root.querySelectorAll('*')) {
        const b = el.getBoundingClientRect();
        if (b.width < 1 || b.height < 1 || b.bottom < -200 || b.top > innerHeight + 200) continue;
        const cs = getComputedStyle(el);
        const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
        out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.getAttribute('class') || '').trim().replace(/\s+/g, '.').slice(0, 50)} [${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.width)},${Math.round(b.height)}] op${cs.opacity}${cs.transform !== 'none' ? ' tf' + cs.transform.replace('matrix', '').slice(0, 44) : ''}${own ? ' "' + el.textContent.trim().slice(0, 14) + '"' : ''} k${el.children.length}`);
        if (out.length >= Number(150)) break;
      }
      return out;
    }, sel);
    console.log(`\n--- inspect ${sel} at ~${target}px (${list.length})\n  ` + list.slice(0, Number(args.nins || 60)).join('\n  '));
  }
}

if (args.hover !== 'false') {
  // Pointer followers: fixed elements whose box moves when the pointer moves.
  const vp = page.viewportSize();
  await page.mouse.move(vp.width * 0.3, vp.height * 0.3);
  await sleep(700);
  const before = await page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter((el) => ['fixed', 'absolute'].includes(getComputedStyle(el).position)).map((el, i) => { const b = el.getBoundingClientRect(); return [i, el.tagName + '.' + String(el.className).slice(0, 40), Math.round(b.left), Math.round(b.top)]; }));
  await page.mouse.move(vp.width * 0.7, vp.height * 0.6, { steps: 8 });
  await sleep(900);
  const after = await page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter((el) => ['fixed', 'absolute'].includes(getComputedStyle(el).position)).map((el, i) => { const b = el.getBoundingClientRect(); return [i, el.tagName + '.' + String(el.className).slice(0, 40), Math.round(b.left), Math.round(b.top)]; }));
  const movers = [];
  for (let i = 0; i < Math.min(before.length, after.length); i++) {
    if (before[i][1] === after[i][1] && (Math.abs(after[i][2] - before[i][2]) > 50 || Math.abs(after[i][3] - before[i][3]) > 50)) movers.push(`${after[i][1]} dx${after[i][2] - before[i][2]} dy${after[i][3] - before[i][3]}`);
  }
  const cursorUnder = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return el ? `${el.tagName}.${String(el.className).slice(0, 40)} cursor=${getComputedStyle(el).cursor}` : 'none'; }, [vp.width * 0.7, vp.height * 0.6]);
  console.log('\npointer followers (moved >50px with the pointer):', movers.length ? movers.join(' | ') : 'none');
  console.log('element under pointer:', cursorUnder);
}
await browser.close();
