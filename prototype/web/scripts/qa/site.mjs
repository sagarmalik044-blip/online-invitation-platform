// E03 to E07 check: the site's further pages (About, How it works, Playground, Pricing, FAQ, Contact, Start,
// Partners, the occasions). Run from prototype/web with the preview on 5174:   node scripts/qa/site.mjs <outDir>
// Every page in both languages on a desktop and a phone (title, language, colours from themes.json, no sideways
// overflow, the keep-scrolling link from config), then the interactions, the chunks and the language switch.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/site.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const read = (f) => JSON.parse(fs.readFileSync(path.join(WEB, f), 'utf8'));
const cfg = read('src/config/site.config.json');
const themes = read('src/config/themes.json');
const sections = themes.themes[themes.default].sections;
const W = { en: read('src/content/site/en.json'), hi: read('src/content/site/hi.json') };
const C = { en: read('src/content/en.json'), hi: read('src/content/hi.json') };
const catalogue = read('src/data/catalogue.json');
const BASE = 'http://localhost:5174';

// each result belongs to a row of qa/register.json (written to qa/results/site.json for scripts/scorecard.mjs); a
// result that covers only part of its row is marked partial, so the row cannot pass on it alone
const ROW = [
  [/^(E0\d) /, null],
  [/^playground/, 'E04'],
  [/^(contact|partners|start)/, 'E05'],
  [/^(pricing|faq)/, 'E06'],
  [/^(occasion|a template page)/, 'E07'],
  [/^(menu|footer)/, 'E03'],
  [/^(home:|no script errors)/, 'F03'],
  // E08, F01 and F02: the rest of each row is measured elsewhere (languages-check.mjs; register.mjs f01: every tier, a
  // failed WebGL start, context loss; a11y-check.mjs: axe on every page, the skip link, the canvases, the pause control
  // and the other keyboard sweeps, and it reads this keyboard result again), so these results complete their rows
  // rather than standing alone (2026-12-07)
  [/^language switch/, 'E08'],
  [/^reduced motion/, 'F01'],
  [/^keyboard/, 'F02'],
];
const R = [];
const ok = (name, pass, value) => {
  const hit = ROW.find(([re]) => re.test(name));
  if (!hit) throw new Error(`no register row for the check "${name}"`);
  const id = hit[1] ?? name.match(hit[0])[1];
  R.push({ id, name, pass, value, partial: !!hit?.[2] });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id} ${name}: ${value}`);
};
const browser = await launch();
const errs = [];
async function open(profile, url, opts) {
  const { context, page } = await newPage(browser, profile, opts);
  const requests = [];
  page.on('pageerror', (e) => errs.push(`${url}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errs.push(`${url}: ${m.type()} ${m.text().slice(0, 160)}`);
  });
  page.on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  await page.goto(`${BASE}${url}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await page.waitForSelector('main h1', { timeout: 30000 });
  await sleep(1200);
  return { context, page, requests };
}
const loc = (lang, p) => (lang === cfg.defaultLanguage ? p : `/${lang}${p === '/' ? '' : p}`);
const h1 = (page) => page.$eval('main h1', (e) => e.textContent.trim());

// ---------------------------------------------------------------- every page, both languages, desktop and phone
const PAGES = [
  { row: 'E03', path: cfg.routes.about, route: 'about', title: (l) => W[l].about.title },
  { row: 'E03', path: cfg.routes.how, route: 'how', title: (l) => W[l].how.title },
  { row: 'E04', path: cfg.routes.playground, route: 'playground', title: (l) => W[l].playground.title },
  { row: 'E06', path: cfg.routes.pricing, route: 'pricing', title: (l) => W[l].pricing.title },
  { row: 'E06', path: cfg.routes.faq, route: 'faq', title: (l) => W[l].faq.title },
  { row: 'E05', path: cfg.routes.contact, route: 'contact', title: (l) => W[l].contact.title },
  { row: 'E05', path: cfg.routes.start, route: 'start', title: (l) => W[l].start.title },
  { row: 'E05', path: cfg.routes.partners, route: 'partners', title: (l) => W[l].partners.title },
  { row: 'E07', path: cfg.routes.occasions, route: 'occasions', title: (l) => W[l].occasion.indexTitle },
  { row: 'E07', path: `${cfg.routes.occasions}/wedding`, route: 'occasions', title: (l) => C[l].templates.wedding.name },
];
for (const profile of ['desk-1x', 'touch']) {
  for (const lang of ['en', 'hi']) {
    const fails = {};
    const n = {};
    for (const pg of PAGES) {
      const url = loc(lang, pg.path);
      const { context, page } = await open(profile, url);
      const got = await h1(page);
      const state = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        over: document.scrollingElement.scrollWidth - innerWidth,
        surface: document.querySelector('main section')?.dataset.surface,
        next: document.querySelector('.continue-zone .pill, .continue-static a')?.getAttribute('href') ?? '',
      }));
      const nextKey = cfg.continueChain[pg.route === 'occasions' ? cfg.routes.occasions : pg.path] ?? 'home';
      const want = { title: pg.title(lang), lang, surface: sections[`${pg.route}Page`], next: loc(lang, cfg.routes[nextKey]) };
      const bad = [];
      if (got !== want.title) bad.push(`title "${got}"`);
      if (state.lang !== lang) bad.push(`lang ${state.lang}`);
      if (state.over > 1) bad.push(`overflow ${state.over}px`);
      if (state.surface !== want.surface) bad.push(`surface ${state.surface} (want ${want.surface})`);
      if (state.next !== want.next) bad.push(`next ${state.next} (want ${want.next})`);
      (fails[pg.row] ??= []);
      if (bad.length) fails[pg.row].push(`${url}: ${bad.join(', ')}`);
      n[pg.row] = (n[pg.row] ?? 0) + 1;
      const name = `${profile}-${lang}-${pg.path.replace(/\//g, '_').replace(/^_/, '') || 'home'}`;
      await page.screenshot({ path: path.join(out, `${name}-top.png`) });
      // one capture per body section (reveals have played once a section is passed)
      if (lang === 'en' || profile === 'touch') {
        const tops = await page.$$eval('main section', (l) => l.slice(1, 3).map((e) => e.getBoundingClientRect().top + scrollY));
        for (const [i, y] of tops.entries()) {
          await page.evaluate((v) => window.__ihMeasure.goto(v - 40), y);
          await sleep(1300);
          await page.screenshot({ path: path.join(out, `${name}-s${i + 1}.png`) });
        }
      }
      await context.close();
    }
    for (const row of Object.keys(n)) ok(`${row} ${profile} ${lang}: ${n[row]} page(s) with their title, language, colours, no sideways overflow and the next page`, fails[row].length === 0, fails[row].join(' | ') || `${n[row]} page(s), captures in ${path.basename(out)}`);
  }
}

// ---------------------------------------------------------------- Playground (E04)
{
  const { context, page } = await open('desk-1x', cfg.routes.playground);
  const stage = '.pg-stage';
  await page.fill('#pg-name', 'Meera');
  await sleep(400);
  ok('playground: the phone greets the typed name', (await page.$eval(stage, (e) => e.textContent)).includes('Meera'), (await page.$eval(stage, (e) => e.textContent)).slice(0, 80));
  const maroon = cfg.home.customise.swatches.find((s) => s.id === 'maroon');
  await page.check('input[name="pg-colour"][value="maroon"]');
  await sleep(400);
  const pearl = await page.$eval(stage, (e) => e.style.getPropertyValue('--brand-pearl'));
  ok('playground: a colour swatch recolours the card', pearl.toLowerCase() === maroon.bg.toLowerCase(), pearl);
  const before = await page.$eval(stage, (e) => e.textContent);
  await page.check('input[name="pg-occasion"][value="birthday"]');
  await sleep(400);
  const after = await page.$eval(stage, (e) => e.textContent);
  ok('playground: an occasion changes the card words', after !== before && after.includes(C.en.capCards.birthday.nameA), after.slice(0, 90));
  ok('playground: its link leads to that occasion', (await page.$eval('.pg-edit .pill', (e) => e.getAttribute('href'))) === `${cfg.routes.occasions}/birthday`, await page.$eval('.pg-edit .pill', (e) => e.getAttribute('href')));
  await page.screenshot({ path: path.join(out, 'playground-used.png') });
  await context.close();
}

// ---------------------------------------------------------------- forms (E05): checked, nothing sent
for (const f of [{ route: 'contact', required: ['name', 'email', 'message'], fill: { name: 'Test Host', message: 'Hello' } }]) {
  const { context, page, requests } = await open('desk-1x', cfg.routes[f.route]);
  const loaded = requests.length;
  await page.click('.sp-form button[type="submit"]');
  await sleep(300);
  const errsShown = await page.$$eval('.sp-err', (l) => l.length);
  const focus = await page.evaluate(() => document.activeElement?.getAttribute('name'));
  const invalid = await page.$$eval('[aria-invalid="true"]', (l) => l.map((e) => e.getAttribute('name')));
  ok(`${f.route}: empty required fields are flagged and focus goes to the first`, errsShown === f.required.length && focus === f.required[0] && invalid.join() === f.required.join(), `${errsShown} messages, focus ${focus}, invalid ${invalid.join()}`);
  for (const [k, v] of Object.entries(f.fill)) await page.fill(`.sp-form [name="${k}"]`, v);
  await page.fill('.sp-form [name="email"]', 'not-an-email');
  await page.click('.sp-form button[type="submit"]');
  await sleep(300);
  const msg = await page.$$eval('.sp-err', (l) => l.map((e) => e.textContent.trim()));
  ok(`${f.route}: a malformed email is flagged`, msg.length === 1 && msg[0] === W.en.common.emailBad, msg.join(' | '));
  await page.fill('.sp-form [name="email"]', 'host@example.com');
  await page.click('.sp-form button[type="submit"]');
  await sleep(500);
  const sent = await page.$eval('.sp-sent', (e) => e.textContent.trim());
  const posts = requests.slice(loaded).filter((r) => r.method !== 'GET' || !r.url.startsWith(BASE));
  ok(`${f.route}: a valid form says nothing was sent, and nothing was`, sent === W.en.common.sent && posts.length === 0, `${sent.slice(0, 50)} | ${posts.length} requests`);
  await page.screenshot({ path: path.join(out, `${f.route}-sent.png`) });
  await context.close();
}

// ---------------------------------------------------------------- Partners (E05; OD-11, L-12, L-14): to the portal
{
  const { context, page } = await open('desk-1x', cfg.routes.partners);
  const st = await page.evaluate(() => ({
    form: !!document.querySelector('main form'),
    signup: document.querySelector('.sp-join-cta')?.getAttribute('href'),
    login: document.querySelector('.sp-join-login')?.getAttribute('href'),
    text: document.querySelector('#join')?.textContent ?? '',
    footer: [...document.querySelectorAll('.site-footer a')].find((a) => a.textContent.trim() === 'Partners login')?.getAttribute('href') ?? '',
  }));
  const P = cfg.partnersPortal;
  ok('partners: sign-up and login lead to the partners\' portal, no enquiry form, the portal\'s address shown', !st.form && st.signup === P.signupUrl && st.login === P.loginUrl && st.text.includes(P.productHost) && st.footer === P.loginUrl, JSON.stringify({ ...st, text: st.text.length }));
  await context.close();
}

// ---------------------------------------------------------------- Start (E05; FRONTEND_ARCHITECTURE §2.1, ADR-018 §5)
{
  const { context, page } = await open('desk-1x', cfg.routes.start);
  await page.click('.sp-start button[type="submit"]');
  await sleep(300);
  const e1 = await page.$eval('.sp-err', (e) => e.textContent.trim());
  ok('start: step 1 asks for a design', e1 === W.en.common.choose, e1);
  // a design without a live studio: the last step says its checkout comes with the marketplace
  const other = catalogue.items.find((i) => !i.demo);
  await page.check(`input[name="sp-design"][value="${other.slug}"]`);
  await page.click('.sp-start button[type="submit"]');
  await sleep(500);
  await page.fill('#sp-a', 'Aditi');
  // a wedding's invitation carries two names (config start.twoNameOccasions)
  if (cfg.start.twoNameOccasions.includes(other.occasion)) await page.fill('#sp-b', 'Rohan');
  await page.click('.sp-start button[type="submit"]');
  await sleep(500);
  const notLive = await page.evaluate(() => ({ note: document.querySelector('.sp-note')?.textContent.trim() ?? '', pay: !!document.querySelector('.sp-pay') }));
  ok('start: a design without a live studio says its checkout comes with the marketplace', notLive.note === W.en.start.notLive && !notLive.pay, JSON.stringify(notLive));
  await context.close();
}
{
  // from the promo page: the design chosen and the event carried to checkout (ADR-018 §5)
  const { context, page } = await open('desk-1x', `${cfg.routes.start}?template=wedding-rajmahal&ref=sample`);
  const head = await page.$eval('.sp-step-head', (e) => e.textContent.trim());
  await page.click('.sp-start button[type="submit"]');
  await sleep(300);
  const errs2 = await page.$$eval('.sp-err', (l) => l.length);
  ok('start: a link with a design opens at step 2, which asks for both names of a wedding', head === W.en.start.steps[1] && errs2 === 2, `${head}; ${errs2} messages`);
  await page.fill('#sp-a', 'Aditi');
  await page.fill('#sp-b', 'Rohan');
  await page.fill('#sp-date', '2027-11-20');
  await page.click('.sp-start button[type="submit"]');
  await sleep(500);
  const sum = await page.evaluate(() => ({ dl: document.querySelector('.sp-dl')?.textContent ?? '', from: !!document.querySelector('.sp-from'), pay: document.querySelector('.sp-pay')?.getAttribute('href') ?? '', focus: document.activeElement?.className ?? '' }));
  ok('start: the order shows the design, names, date and the admin price line; the invitation it came from is noted', sum.dl.includes('Rajmahal') && sum.dl.includes('Aditi & Rohan') && sum.dl.includes('20 November 2027') && sum.dl.includes(W.en.start.priceValue) && sum.from && sum.focus.includes('sp-step-head'), JSON.stringify({ ...sum, dl: sum.dl.slice(0, 120) }));
  ok('start: checkout opens in the studio with the names, the date and the event', sum.pay === '/studio/?buy=wedding-rajmahal&a=Aditi&b=Rohan&date=2027-11-20&ref=sample', sum.pay);
  await context.close();
}

// ---------------------------------------------------------------- Pricing and FAQ (E06)
{
  const { context, page } = await open('desk-1x', cfg.routes.pricing);
  const cells = await page.$$eval('.sp-price', (l) => l.map((e) => e.textContent.trim()));
  const table = await page.$eval('.sp-table', (e) => e.textContent);
  ok('pricing: every price cell says it comes from admin, no number anywhere in the table', cells.length === W.en.pricing.rows.length && cells.every((c) => c === W.en.pricing.priceValue) && !/\d/.test(table), `${cells.length} rows: ${cells[0]}`);
  await context.close();
}
{
  const { context, page } = await open('touch', cfg.routes.pricing);
  const stacked = await page.$eval('.sp-table tr', (e) => getComputedStyle(e).display);
  ok('pricing on a phone: the rows stack', stacked === 'block', stacked);
  await context.close();
}
{
  const { context, page } = await open('desk-1x', cfg.routes.faq);
  const total = W.en.faq.groups.reduce((s, g) => s + g.items.length, 0);
  const items = await page.$$eval('.faq-item', (l) => l.length);
  const first = page.locator('.faq-q button').first();
  await first.click();
  await sleep(700);
  const open1 = await first.getAttribute('aria-expanded');
  const ans = await page.$eval('.faq-item.is-open .faq-a', (e) => e.getBoundingClientRect().height);
  const ld = await page.$eval('main script[type="application/ld+json"]', (e) => JSON.parse(e.textContent).mainEntity.length).catch(() => -1);
  ok('faq: every question, an answer opens, FAQPage data for all', items === total && open1 === 'true' && ans > 20 && (!cfg.home.faq.jsonLd || ld === total), `${items}/${total} items, open ${open1}, answer ${Math.round(ans)} px, data ${ld}`);
  await context.close();
}

// ---------------------------------------------------------------- occasions (E07)
{
  const { context, page } = await open('desk-1x', cfg.routes.occasions);
  const tiles = await page.$$eval('.sp-occ', (l) => l.map((e) => [e.getAttribute('href'), e.querySelector('.sp-occ-count').textContent.trim()]));
  const counts = {};
  for (const i of catalogue.items) counts[i.occasion] = (counts[i.occasion] ?? 0) + 1;
  const wrong = tiles.filter(([h, t]) => {
    const o = h.split('/').pop();
    return t !== (counts[o] === 1 ? W.en.occasion.countOne : W.en.occasion.count.replace('{n}', counts[o]));
  });
  ok('occasions: one tile per occasion with designs, each with its count', tiles.length === Object.keys(counts).length && wrong.length === 0, `${tiles.length} tiles; wrong ${wrong.map((w) => w[0]).join(', ') || 'none'}`);
  await context.close();
}
{
  const { context, page } = await open('desk-1x', `${cfg.routes.occasions}/wedding`);
  const slugs = await page.$$eval('.mk-grid > li', (l) => l.map((e) => e.dataset.slug));
  const all = await page.$eval('.sp-all a', (e) => e.getAttribute('href'));
  const want = catalogue.items.filter((i) => i.occasion === 'wedding').map((i) => i.slug);
  ok('occasion page: its designs and the link to the filtered list', slugs.join() === want.join() && all === `${cfg.routes.templates}?occasion=wedding`, `${slugs.join(', ')} | ${all}`);
  await context.close();
}
{
  const { context, page } = await open('desk-1x', `${cfg.routes.occasions}/no-such-occasion`);
  ok('occasion page: an unknown occasion says so', (await h1(page)) === W.en.occasion.missingTitle, await h1(page));
  await context.close();
}
{
  const { context, page } = await open('desk-1x', `${cfg.routes.templates}/wedding-rajmahal`);
  const crumb = await page.$eval('.td-crumb', (e) => e.getAttribute('href'));
  ok('a template page: its occasion crumb opens the occasion page', crumb === `${cfg.routes.occasions}/wedding`, crumb);
  await context.close();
}

// ---------------------------------------------------------------- menu, footer, chunks, language switch
{
  const { context, page, requests } = await open('desk-1x', '/');
  const early = requests.map((r) => r.url).filter((u) => /\/assets\/(site|hi)-[\w-]+\.js$/.test(u));
  ok('home: neither the further pages nor Hindi load with the homepage', early.length === 0, early.join(', ') || 'none');
  await page.click('.menu-btn');
  await sleep(1400);
  const more = await page.$$eval('.menu-more a', (l) => l.map((e) => e.getAttribute('href')));
  const want = cfg.menuMore.map((k) => cfg.routes[k]);
  ok('menu: the second list of pages from config', more.join() === want.join(), more.join(', '));
  await page.screenshot({ path: path.join(out, 'menu-open.png') });
  const n0 = requests.length;
  await page.hover(`.menu-more a[href="${cfg.routes.pricing}"]`);
  await sleep(600);
  const warm = requests.slice(n0).map((r) => r.url).filter((u) => /\/assets\/site-[\w-]+\.js$/.test(u));
  ok('menu: pointing at a page fetches its chunk', warm.length === 1, warm.join(', ') || 'none');
  await page.click(`.menu-more a[href="${cfg.routes.pricing}"]`);
  await page.waitForFunction((t) => document.querySelector('main h1')?.textContent.trim() === t, W.en.pricing.title, { timeout: 15000 });
  await sleep(1500);
  ok('menu: a page change opens Pricing', (await h1(page)) === W.en.pricing.title, await h1(page));
  const foot = await page.$$eval('.site-footer a', (l) => l.map((e) => e.getAttribute('href')));
  const company = cfg.company.filter((l) => l.route).map((l) => cfg.routes[l.route]);
  ok('footer: the company links reach the pages', company.every((h) => foot.includes(h)), company.filter((h) => !foot.includes(h)).join(', ') || company.join(', '));
  // language switch: Hindi arrives under the cover
  const n1 = requests.length;
  await page.evaluate(() => window.__ihMeasure.goto(0));
  await sleep(500);
  await page.click('.lang-btn');
  await sleep(500);
  await page.click('.lang-item[lang="hi"]');
  await page.waitForFunction((t) => document.querySelector('main h1')?.textContent.trim() === t, W.hi.pricing.title, { timeout: 15000 }).catch(() => {});
  await sleep(1200);
  const hiReq = requests.slice(n1).map((r) => r.url).filter((u) => /\/assets\/hi-[\w-]+\.js$/.test(u));
  const st = await page.evaluate(() => ({ path: location.pathname, lang: document.documentElement.lang, nav: document.querySelector('.menu-btn')?.textContent.trim() }));
  ok('language switch: the Hindi words load once and the page is in Hindi', hiReq.length === 1 && (await h1(page)) === W.hi.pricing.title && st.lang === 'hi' && st.path === `/hi${cfg.routes.pricing}`, `${hiReq.length} chunk, ${st.path}, ${await h1(page)}`);
  await page.screenshot({ path: path.join(out, 'pricing-after-switch-hi.png') });
  await context.close();
}

// ---------------------------------------------------------------- keyboard: every stop visible, in view, ringed
// (as scripts/qa/market-keyboard.mjs does for the templates pages; option pills draw the ring on the span after
// their hidden input)
{
  const probs = [];
  let stops = 0;
  for (const pg of PAGES) {
    const { context, page } = await open('desk-1x', pg.path);
    let footer = false;
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      await sleep(170);
      const s = await page.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return { body: true };
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
        const sib = e.nextElementSibling ? getComputedStyle(e.nextElementSibling) : null;
        const sibRing = !!sib && sib.outlineStyle !== 'none' && parseFloat(sib.outlineWidth) > 0;
        return {
          tag: `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}`,
          name: (e.getAttribute('aria-label') || e.textContent || e.getAttribute('name') || '').trim().replace(/\s+/g, ' ').slice(0, 30),
          inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
          size: r.width > 0 && r.height > 0,
          ring: ring || sibRing,
          footer: !!e.closest('.site-footer'),
        };
      });
      if (s.body) break;
      stops++;
      footer ||= s.footer;
      if (!s.size) probs.push(`${pg.path} stop ${i + 1}: ${s.tag} "${s.name}" has no size`);
      else if (!s.inView) probs.push(`${pg.path} stop ${i + 1}: ${s.tag} "${s.name}" focused out of view`);
      if (!s.ring) probs.push(`${pg.path} stop ${i + 1}: ${s.tag} "${s.name}" shows no focus ring`);
    }
    if (!footer) probs.push(`${pg.path}: the Tab cycle never reached the footer`);
    await context.close();
  }
  ok('keyboard: every stop on the further pages is visible, in view and ringed, and the cycle reaches the footer', probs.length === 0, probs.slice(0, 6).join(' | ') || `${stops} stops on ${PAGES.length} pages`);
}

// ---------------------------------------------------------------- reduced motion: everything readable at once
{
  const { context, page } = await open('desk-1x', cfg.routes.about, { reducedMotion: 'reduce' });
  const vis = await page.$$eval('[data-sp-fade], .sp-title .ln-i', (l) => l.every((e) => getComputedStyle(e).opacity === '1'));
  ok('reduced motion: the page is composed without waiting for motion', vis, vis);
  await context.close();
}

console.log('errors', JSON.stringify(errs.slice(0, 10)));
ok('no script errors or warnings', errs.length === 0, errs.length);
fs.writeFileSync(path.join(out, 'site-check.json'), JSON.stringify({ R, errs }, null, 1));
const at = new Date().toISOString();
const results = R.map((r) => ({
  source: 'script',
  at,
  id: r.id,
  check: r.name,
  value: String(r.value),
  tolerance: 'as the check states',
  status: r.pass ? 'PASS' : 'FAIL',
  evidence: 'scripts/qa/site.mjs',
  ...(r.partial ? { partial: true } : {}),
  note: r.partial ? 'covers part of this row only' : '',
}));
fs.writeFileSync(path.join(WEB, 'qa/results/site.json'), JSON.stringify({ generated: at, results }, null, 1) + '\n');
console.log(`passed ${R.filter((r) => r.pass).length} of ${R.length}`);
await browser.close();
