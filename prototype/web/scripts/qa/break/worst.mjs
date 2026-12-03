// Worst-case content and abuse: long guest names, rapid menu toggling, rapid page changes, very fast wheel and touch
// flicks. Captures in audit-captures/worst/.
//   node worst.mjs [parts=name,menu,routes,wheel,touch]
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, watchErrors, openAndWait, tierOf, log } from './lib.mjs';

const parts = new Set((process.argv[2] || 'name,menu,routes,wheel,touch').split(','));
const dir = capDir('worst');
const LOG = path.join(dir, 'worst.jsonl');
const browser = await launch();
const centre = async (page, sel) => {
  const y = await page.evaluate((s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return r.top + scrollY + Math.max(0, (r.height - innerHeight) / 2); }, sel);
  await page.evaluate((yy) => window.__ihMeasure.goto(yy), Math.round(y));
  await sleep(1500);
};

// ------------------------------------------------------------------ long guest names
if (parts.has('name')) {
  const names = [
    ['long40', 'Aleksandrabhagyashreevenkataramanaswamyy'],
    ['spaces40', 'Maria Fernanda de los Santos Alvarez Ruiz'],
    ['wide', 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW'],
    ['hindi', 'श्रीमती अनन्यालक्ष्मी कृष्णमूर्ति चतुर्वेदी'],
    ['markup', '<b>Zoya</b> & "Kabir" {{name}}'],
  ];
  for (const profile of ['desk-1x', 'touch']) for (const lang of ['en', 'hi']) {
    const { page, context } = await newPage(browser, profile);
    const errors = watchErrors(page);
    await openAndWait(page, `${BASE}${lang === 'hi' ? '/hi/' : '/'}`);
    await sleep(800);
    await centre(page, '#capabilities');
    for (const [tag, name] of names) {
      if (lang === 'hi' && tag !== 'hindi' && tag !== 'long40') continue;
      await page.click('#caps-name', { clickCount: 3 });
      await page.keyboard.press('Control+A');
      await page.keyboard.press('Backspace');
      await page.keyboard.type(name, { delay: 5 });
      await sleep(500);
      const r = await page.evaluate(() => {
        const inp = document.getElementById('caps-name');
        const g = document.querySelector('#capabilities .tpl-greet');
        const scr = g && (g.closest('.ph-screen, .phone-screen, [class*="screen"]') || g.parentElement);
        const gr = g?.getBoundingClientRect(), sr = scr?.getBoundingClientRect();
        // every text box inside the phone's screen must stay inside it
        const outside = [];
        if (scr) for (const e of scr.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && (b.right > sr.right + 1 || b.left < sr.left - 1)) outside.push(String(e.className).split(' ')[0]); }
        return { typedLength: inp.value.length, maxLength: inp.maxLength, greet: g?.textContent, greetBox: gr && [Math.round(gr.left), Math.round(gr.right), Math.round(gr.height)], screen: scr && String(scr.className).split(' ')[0], screenBox: sr && [Math.round(sr.left), Math.round(sr.right)], outside: [...new Set(outside)].slice(0, 6), greetOverflowX: g ? g.scrollWidth > g.clientWidth + 1 : null, html: g ? g.innerHTML.includes('<b>') : null };
      });
      log(LOG, { part: 'name', profile, lang, tag, ...r });
      const phone = await page.$('#capabilities .caps-phone, #capabilities [class*="phone"]');
      if (phone) await phone.screenshot({ path: path.join(dir, `name-${profile}-${lang}-${tag}.png`) }).catch(() => page.screenshot({ path: path.join(dir, `name-${profile}-${lang}-${tag}.png`) }));
      else await page.screenshot({ path: path.join(dir, `name-${profile}-${lang}-${tag}.png`) });
    }
    log(LOG, { part: 'name', profile, lang, errors: errors.slice(0, 5) });
    await context.close();
  }
}

// ------------------------------------------------------------------ rapid menu open and close
if (parts.has('menu')) for (const profile of ['desk-1x', 'touch']) {
  const { page, context } = await newPage(browser, profile);
  const errors = watchErrors(page);
  await openAndWait(page, `${BASE}/`);
  await sleep(800);
  const menuState = () => page.evaluate(() => {
    const m = document.getElementById('site-menu');
    const b = document.querySelector('.menu-btn');
    const w = document.querySelector('.menu-wash');
    const cards = [...document.querySelectorAll('.menu-card')].map((c) => Number(getComputedStyle(c).opacity).toFixed(2) + '@' + Math.round(c.getBoundingClientRect().top));
    return { expanded: b.getAttribute('aria-expanded'), menuClass: m.className, inert: m.inert, washOpacity: w && Number(getComputedStyle(w).opacity).toFixed(2), cards, htmlOverflow: getComputedStyle(document.documentElement).overflow, focus: document.activeElement?.className?.toString().slice(0, 40) };
  });
  const click = async () => { if (profile === 'touch') await page.tap('.menu-btn'); else await page.click('.menu-btn'); };
  for (const [n, gap] of [[21, 60], [20, 30], [9, 250]]) {
    for (let i = 0; i < n; i++) { await click().catch(() => {}); await sleep(gap); }
    await sleep(2000);
    const s = await menuState();
    log(LOG, { part: 'menu', profile, clicks: n, gapMs: gap, expectOpen: n % 2 === 1, ...s });
    await page.screenshot({ path: path.join(dir, `menu-${profile}-${n}x${gap}.png`) });
    if (n % 2 === 1) {
      await page.keyboard.press('Escape');
      await sleep(1500);
      const e = await menuState();
      log(LOG, { part: 'menu', profile, after: 'Escape', ...e });
    }
  }
  // scroll still works after all that
  const y0 = await page.evaluate(() => scrollY);
  if (profile === 'touch') {
    await page.evaluate(() => window.__ihMeasure.goto(1200));
  } else { for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 100); await sleep(40); } }
  await sleep(1500);
  const y1 = await page.evaluate(() => scrollY);
  log(LOG, { part: 'menu', profile, scrollAfter: { y0, y1, moved: y1 - y0 }, errors: errors.slice(0, 5) });
  await context.close();
}

// ------------------------------------------------------------------ rapid page changes
if (parts.has('routes')) for (const profile of ['desk-1x', 'touch']) {
  const { page, context } = await newPage(browser, profile);
  const errors = watchErrors(page);
  await openAndWait(page, `${BASE}/`);
  await sleep(1000);
  const base = await page.evaluate(() => ({ triggers: window.__ihMeasure.triggers(), canvases: document.querySelectorAll('canvas').length }));
  const state = () => page.evaluate(() => {
    const cover = document.querySelector('.rt-cover');
    const cs = cover && getComputedStyle(cover);
    return { path: location.pathname, h1: document.querySelector('main h1, h1')?.textContent?.trim().slice(0, 40), triggers: window.__ihMeasure.triggers(), canvases: document.querySelectorAll('canvas').length, coverVisible: cs ? cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05 && cover.getBoundingClientRect().height > 0 : null, wipeClass: document.querySelector('.route-wipe')?.className, y: Math.round(scrollY), H: document.documentElement.scrollHeight };
  });
  const tap = async (sel) => { const el = await page.$(sel); if (!el) return false; if (profile === 'touch') await el.tap().catch(() => {}); else await el.click({ timeout: 2000 }).catch(() => {}); return true; };
  const menuGo = async (route, gap) => {
    await tap('.menu-btn');
    await sleep(gap);
    await tap(`#site-menu a[href$="${route}"]`);
  };
  // sequence 1: fast clicks through the menu and logo, 250 ms apart
  for (let round = 0; round < 3; round++) {
    await menuGo('/templates', 250);
    await sleep(250);
    await tap('.hd-logo');
    await sleep(250);
    await menuGo('/about', 250);
    await sleep(250);
  }
  await sleep(4000);
  log(LOG, { part: 'routes', profile, base, after: 'menu/logo clicks x3', ...(await state()) });
  await page.screenshot({ path: path.join(dir, `routes-${profile}-1-clicks.png`) });
  // sequence 2: history back and forward quickly
  for (let i = 0; i < 4; i++) { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await sleep(120); }
  for (let i = 0; i < 2; i++) { await page.goForward({ waitUntil: 'commit' }).catch(() => {}); await sleep(120); }
  await sleep(4000);
  log(LOG, { part: 'routes', profile, after: 'back x4, forward x2', ...(await state()) });
  await page.screenshot({ path: path.join(dir, `routes-${profile}-2-history.png`) });
  // back home and scroll through: does Home work after all that?
  await tap('.hd-logo');
  await sleep(4000);
  const home = await state();
  const r = await page.evaluate(() => { const to = Math.round(document.querySelector('.site-footer').getBoundingClientRect().top + scrollY); return window.__ihMeasure.scroll(0, to, 3000); }).catch((e) => ({ error: String(e) }));
  log(LOG, { part: 'routes', profile, after: 'logo home, scroll through', home, frames: { p90: r.p90, max: r.max, overBudgetPct: r.overBudgetPct, error: r.error } });
  await page.evaluate(() => window.__ihMeasure.goto(window.__ihMeasure.hero(1)));
  await sleep(2500);
  await page.screenshot({ path: path.join(dir, `routes-${profile}-3-home-hero2.png`) });
  log(LOG, { part: 'routes', profile, errors: errors.slice(0, 8) });
  await context.close();
}

// ------------------------------------------------------------------ very fast wheel
if (parts.has('wheel')) {
  const { page, context } = await newPage(browser, 'desk-1x');
  const errors = watchErrors(page);
  await openAndWait(page, `${BASE}/`);
  await sleep(1000);
  await page.mouse.move(640, 420);
  const s = () => page.evaluate(() => ({ y: Math.round(scrollY), H: document.documentElement.scrollHeight - innerHeight, path: location.pathname, nan: Number.isNaN(scrollY) }));
  const samples = [];
  // 80 events of 600 px, 4 ms apart (a free-spinning wheel), then reverse
  for (let i = 0; i < 80; i++) { await page.mouse.wheel(0, 600); await sleep(4); }
  await sleep(300); samples.push(['down burst +300ms', await s()]);
  await page.screenshot({ path: path.join(dir, 'wheel-1-down-burst.png') });
  await sleep(2500); samples.push(['down burst settled', await s()]);
  for (let i = 0; i < 80; i++) { await page.mouse.wheel(0, -600); await sleep(4); }
  await sleep(300); samples.push(['up burst +300ms', await s()]);
  await sleep(2500); samples.push(['up burst settled', await s()]);
  await page.screenshot({ path: path.join(dir, 'wheel-2-up-settled.png') });
  // alternate direction every event
  for (let i = 0; i < 60; i++) { await page.mouse.wheel(0, i % 2 ? -400 : 400); await sleep(8); }
  await sleep(2500); samples.push(['alternating settled', await s()]);
  // to the end and keep flinging: keep-scrolling should take over once, not twice
  await page.evaluate(() => window.__ihMeasure.goto(document.documentElement.scrollHeight));
  await sleep(1500);
  for (let i = 0; i < 120; i++) { await page.mouse.wheel(0, 600); await sleep(4); }
  await sleep(5000); samples.push(['end burst settled', await s()]);
  await page.screenshot({ path: path.join(dir, 'wheel-3-end-burst.png') });
  // frame times during a burst through the journey
  await page.evaluate(() => window.__ihMeasure.goto(0));
  await sleep(1500);
  const fr = await page.evaluate(async () => {
    const t = []; let last = performance.now(); let on = true;
    const f = (x) => { t.push(x - last); last = x; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f);
    window.__fr = () => { on = false; const a = t.slice(1).sort((p, q) => p - q); return { n: a.length, p90: a[Math.floor(a.length * 0.9)], max: a[a.length - 1] }; };
    return true;
  });
  for (let i = 0; i < 60; i++) { await page.mouse.wheel(0, 300); await sleep(16); }
  await sleep(2000);
  samples.push(['burst frames', await page.evaluate(() => window.__fr())]);
  log(LOG, { part: 'wheel', samples, errors: errors.slice(0, 6) });
  await context.close();
}

// ------------------------------------------------------------------ very fast touch flicks
if (parts.has('touch')) {
  const { page, context, cdp } = await newPage(browser, 'touch');
  const errors = watchErrors(page);
  await openAndWait(page, `${BASE}/`);
  await sleep(1000);
  const flick = async (dy, ms, x = 190) => {
    const y0 = dy > 0 ? 700 : 120, y1 = y0 - dy;
    const steps = Math.max(2, Math.round(ms / 8));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / steps }] }); await sleep(ms / steps); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const s = () => page.evaluate(() => ({ y: Math.round(scrollY), H: document.documentElement.scrollHeight - innerHeight, path: location.pathname }));
  const samples = [];
  for (let i = 0; i < 25; i++) { await flick(580, 40); await sleep(30); }
  await sleep(300); samples.push(['25 fast flicks down +300ms', await s()]);
  await page.screenshot({ path: path.join(dir, 'touch-1-down.png') });
  await sleep(3000); samples.push(['settled', await s()]);
  for (let i = 0; i < 25; i++) { await flick(-580, 40); await sleep(30); }
  await sleep(3000); samples.push(['25 fast flicks up settled', await s()]);
  await page.screenshot({ path: path.join(dir, 'touch-2-up.png') });
  // flick then tap to stop the glide
  await flick(500, 60); await sleep(120);
  const yBefore = (await s()).y;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: 400 }] });
  await sleep(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(800);
  const yAfter = (await s()).y;
  samples.push(['flick then tap-to-stop', { yAtTap: yBefore, y800msLater: yAfter, drift: yAfter - yBefore }]);
  // sideways swipe on the collections row must not scroll the page
  const c = await page.evaluate(() => { const t = document.querySelector('#collections .coll-track'); const r = t.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height }; });
  await page.evaluate((y) => window.__ihMeasure.goto(y - 200), Math.round(c.top));
  await sleep(1500);
  const before = await page.evaluate(() => ({ y: Math.round(scrollY), sl: document.querySelector('#collections .coll-track').scrollLeft }));
  const ty = await page.evaluate(() => document.querySelector('#collections .coll-track').getBoundingClientRect().top + 60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y: ty }] });
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 320 - i * 25, y: ty + i }] }); await sleep(12); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(1500);
  const after = await page.evaluate(() => ({ y: Math.round(scrollY), sl: document.querySelector('#collections .coll-track').scrollLeft }));
  samples.push(['sideways swipe on collections', { before, after }]);
  await page.screenshot({ path: path.join(dir, 'touch-3-collections-swipe.png') });
  log(LOG, { part: 'touch', samples, errors: errors.slice(0, 6) });
  await context.close();
}
await browser.close();
