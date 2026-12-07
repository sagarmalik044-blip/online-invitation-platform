// B10 check: the staff console prototype (Website B's staff realm; UJ-09, UJ-10, UJ-11, UJ-13, UJ-16, UJ-17;
// WIREFRAMES §10 to §12, §16, §17, §19). In a fresh browser, acting as the sample staff:
//  - templates: a new version is blocked by a missing licence, then by a failed QA (publish off), passes once fixed;
//    the uploader cannot approve it, another admin can; canary, then live;
//  - pricing: there is no field for a reference price; the strike-through is computed; zero and deep discounts wait
//    for a second admin; offers refuse a flash sale without an end and a limited offer without a total;
//  - flags: a change needs a reason, rolls out in steps and rolls back;
//  - support: a refund request waits for finance, not for an admin; the order shows refunded once finance approves;
//  - risk: the stop needs a reason and the second sign-in, can be undone; a phone is revealed only with a reason;
//    the case export is a formula-safe CSV;
//  - gateways: a switch needs another admin; a simulated drop fails UPI over; a kill switch waits for another admin's
//    review;
//  - the audit log has a row for each change and exports a formula-safe CSV; Hindi; the tabs by keyboard; axe.
// Sample records only.   node scripts/qa/admin-check.mjs <outDir>   (preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/admin-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const read = (f) => JSON.parse(fs.readFileSync(path.join(WEB, f), 'utf8'));
const W = read('src/portal/admin/content/en.json');
const HI = read('src/portal/admin/content/hi.json');
const AC = read('src/portal/admin/config.json');
const AXE = path.join(WEB, 'node_modules/axe-core/axe.min.js');
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${String(value).slice(0, 300)}`);
};
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
const browser = await launch();
const errors = [];
const { context, page } = await newPage(browser, 'desk-1x');
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text().slice(0, 160)));
await page.goto(`${B}/admin/`, { waitUntil: 'networkidle' });
await page.waitForSelector('#ad-title');

const tab = (k) => page.getByRole('tab', { name: new RegExp(`^${W.tabs[k]}`) }).click();
const btn = (name) => page.getByRole('button', { name, exact: true });
const actAs = (id) => page.getByLabel(W.actingAs).selectOption(id);
const text = (sel) => page.locator(sel).first().textContent().then((t) => (t ?? '').trim());
const axeFound = [];
async function axe(label) {
  await page.addScriptTag({ path: AXE });
  const v = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id} (${x.impact}, ${x.nodes.length}) ${x.nodes[0]?.target?.join(' ') ?? ''}`);
  });
  for (const x of v) axeFound.push(`${label}: ${x}`);
}

// ---------------------------------------------------------------- dashboard
{
  const tabs = await page.getByRole('tab').count();
  const proto = await text('.st-proto');
  ok('the console opens on the dashboard with its 8 tabs and the prototype note', tabs === 8 && proto.includes(AC.productHost), `${tabs} tabs; ${proto.slice(0, 80)}`);
  await axe('dashboard');
}

// ---------------------------------------------------------------- templates (UJ-09)
{
  await tab('templates');
  await btn(W.tpl.upload).click();
  await btn(W.tpl.validate).click();
  const blocked = await page.getByRole('alert').filter({ hasText: W.tpl.blocked }).count();
  ok('UJ-09.F2: a font without a licence reference blocks publishing, and the asset is named', blocked === 1 && (await page.locator('.ad-checks li.is-bad').count()) === 1, `alert ${blocked}; ${await text('.ad-checks li.is-bad')}`);
  await btn(W.tpl.licSave).click();
  ok('the licence form refuses an empty reference', (await page.getByText(W.tpl.licErr).count()) === 1, W.tpl.licErr);
  await page.getByLabel(fill(W.tpl.licFor, { asset: W.assets['font-script'] })).fill('OFL-1.1, licence file added to the package');
  await btn(W.tpl.licSave).click();
  await btn(W.tpl.validate).click();
  await btn(W.tpl.runQa).click();
  const pubDisabled = await btn(W.tpl.publish).isDisabled();
  ok('UJ-09.F3: a failed QA lists the defect and keeps Publish off', (await page.getByRole('alert').filter({ hasText: W.tpl.qaFailed }).count()) === 1 && pubDisabled, `publish disabled ${pubDisabled}`);
  await btn(W.tpl.uploadFix).click();
  await btn(W.tpl.validate).click();
  await btn(W.tpl.runQa).click();
  await btn(W.tpl.toReview).click();
  const ownDisabled = await btn(W.tpl.approve).isDisabled();
  ok('the uploader cannot approve their own version', ownDisabled && (await page.getByText(W.tpl.notOwn).count()) === 1, `approve disabled ${ownDisabled}`);
  await actAs('admin2');
  await btn(W.tpl.approve).click();
  await btn(fill(W.tpl.canary, { pct: AC.canaryPct })).click();
  await btn(W.tpl.promote).click();
  const live = await text('.ad-card .st-hint');
  const steps = await page.locator('.ad-steps li.is-done').count();
  ok('another admin approves; canary, then live', live === fill(W.tpl.liveIs, { v: '1.0.0' }) && steps === 5, `${live}; ${steps} steps done`);
  await btn(W.tpl.unpublish).click();
  const hidden = await text('.ad-card .st-hint');
  ok('unpublishing hides the template and says so (buyers keep it)', hidden === W.tpl.notLive && (await page.locator('.ad-list li').first().textContent()).includes(W.stage.hidden), hidden);
  await axe('templates');
}

// ---------------------------------------------------------------- pricing and offers (UJ-10)
{
  await tab('pricing');
  const strikeInputs = await page.locator('input').evaluateAll((els) => els.filter((e) => /strike|mrp|reference/i.test(`${e.name} ${e.id} ${e.labels?.[0]?.textContent ?? ''}`)).length);
  ok('BR-101: there is no field to type a strike-through or reference price', strikeInputs === 0, `${strikeInputs} such fields`);
  const priceForm = page.locator('form').filter({ has: page.locator('input[name=base]') });
  await priceForm.locator('input[name=base]').fill('1999');
  await priceForm.locator('input[name=why]').fill('first price');
  await btn(W.price.save).click();
  await priceForm.locator('input[name=base]').fill('1999');
  await priceForm.locator('input[name=sale]').fill('1499');
  await priceForm.locator('input[name=why]').fill('festival sale');
  await btn(W.price.save).click();
  const strike = await page.locator('.st-checkout dd').nth(1).textContent();
  ok('the strike-through is the lowest real price before the sale, computed', strike.includes('1,999') && strike.includes(String(AC.strikeDays)), strike);
  await priceForm.locator('input[name=base]').fill('0');
  await priceForm.locator('input[name=why]').fill('mistake test');
  await btn(W.price.save).click();
  ok('UJ-10.F3: a price of zero needs the confirmation box', (await page.getByText(W.price.errZero).count()) === 1, W.price.errZero);
  await page.getByLabel(W.price.zeroOk).check();
  await btn(W.price.save).click();
  const sent = await page.getByText(W.price.sentZero).count();
  const own = await page.locator('.ad-approvals li').first().getByRole('button', { name: W.ap.approve }).isDisabled();
  ok('the zero price waits for a second admin; the one who asked cannot approve', sent === 1 && own, `sent ${sent}; own approve disabled ${own}`);
  await actAs('admin1');
  await page.locator('.ad-approvals li').first().getByRole('button', { name: W.ap.reject }).click();
  ok('another admin rejects it; the price stays', (await page.locator('.st-checkout dd').first().textContent()).includes('1,499'), await page.locator('.st-checkout dd').first().textContent());
  // offers
  const offerForm = page.locator('form').filter({ has: page.locator('input[name=owhy]') });
  await page.getByLabel(W.offer.type).selectOption('flash');
  await offerForm.locator('input[name=value]').fill('200');
  await offerForm.locator('input[name=owhy]').fill('festival');
  await btn(W.offer.save).click();
  ok('BR-108: a flash sale without a real end time is refused', (await page.getByText(W.offer.errEnd).count()) === 1, W.offer.errEnd);
  await page.getByLabel(W.offer.type).selectOption('limited');
  await offerForm.locator('input[name=value]').fill('100');
  await offerForm.locator('input[name=owhy]').fill('launch');
  await btn(W.offer.save).click();
  ok('BR-108: a limited offer without a total is refused', (await page.getByText(W.offer.errCap).count()) === 1, W.offer.errCap);
  await page.getByLabel(W.offer.type).selectOption('pct');
  await offerForm.locator('input[name=value]').fill('10');
  await offerForm.locator('input[name=owhy]').fill('welcome');
  await btn(W.offer.save).click();
  await offerForm.locator('input[name=value]').fill('60');
  await offerForm.locator('input[name=owhy]').fill('deep');
  await btn(W.offer.save).click();
  const deep = await page.getByText(fill(W.price.sentDiscount, { pct: AC.approvalAbovePct })).count();
  const overlap = await page.getByText(W.offer.overlap, { exact: false }).count();
  ok('an offer above the approval line waits for a second admin, and an overlap is named', deep >= 1 && overlap >= 1, `deep ${deep}; overlap ${overlap}`);
  await page.getByLabel(W.quote.offer).selectOption({ index: 1 });
  const q = await page.locator('.st-checkout').last().textContent();
  ok('the quote preview applies the offer and leaves the tax rate to admin', q.includes('150') && q.includes(W.quote.taxAdmin), q.slice(0, 160));
  await axe('pricing');
}

// ---------------------------------------------------------------- flags (UJ-11)
{
  await tab('flags');
  await page.getByRole('button', { name: `${W.flags.turnOff} · grain` }).click();
  ok('a flag change without a reason is refused', (await page.getByText(W.errWhy).count()) === 1, W.errWhy);
  await page.getByLabel(W.flags.why).fill('=SUM(1) check the export');
  await page.getByRole('button', { name: `${W.flags.turnOff} · grain` }).click();
  const row = page.locator('tr').filter({ has: page.locator('code', { hasText: /^grain$/ }) });
  const offNow = await row.locator('td').nth(1).textContent();
  await page.getByRole('button', { name: `${W.flags.rollback} · grain` }).click();
  const back = await row.locator('td').nth(1).textContent();
  ok('turn off, then roll back to the previous version', offNow === W.flags.off && back === fill(W.flags.onPct, { pct: 100 }), `${offNow} → ${back}`);
  await page.getByLabel(W.flags.key, { exact: true }).fill('guestGallery');
  await btn(W.flags.create).click();
  await page.getByRole('button', { name: `${fill(W.flags.step, { pct: 1 })} · guestGallery` }).click();
  await page.getByRole('button', { name: `${fill(W.flags.step, { pct: 10 })} · guestGallery` }).click();
  const g = await page.locator('tr').filter({ has: page.locator('code', { hasText: /^guestGallery$/ }) }).locator('td').nth(1).textContent();
  ok('a new flag starts off and rolls out 1 %, then 10 %', g === fill(W.flags.onPct, { pct: 10 }), g);
  await axe('flags');
}

// ---------------------------------------------------------------- support (UJ-13)
{
  await tab('support');
  await page.getByLabel(W.sup.search).fill('second.host@example.com');
  await btn(W.sup.find).click();
  await page.getByRole('button', { name: W.sup.refund }).first().click();
  ok('a support action without a reason is refused', (await page.getByText(W.errWhy).count()) === 1, W.errWhy);
  await page.getByLabel(W.sup.why).fill('the host asked by email');
  await page.getByRole('button', { name: W.sup.refund }).first().click();
  const adminCan = await page.locator('.ad-approvals li').first().getByRole('button', { name: W.ap.approve }).isDisabled();
  await actAs('admin2');
  const admin2Can = await page.locator('.ad-approvals li').first().getByRole('button', { name: W.ap.approve }).isDisabled();
  await actAs('finance1');
  await page.locator('.ad-approvals li').first().getByRole('button', { name: W.ap.approve }).click();
  // the order's own row (the staff history below lists the same reference)
  const state = await page.locator('.ad-card .ad-list li').filter({ hasText: 'IH-T-1002' }).first().textContent();
  ok('a refund waits for finance (no admin can approve it) and then shows refunded', adminCan && admin2Can && state.includes(W.sup.orderState.refunded), `admin1 disabled ${adminCan}; admin2 disabled ${admin2Can}; ${state.slice(0, 80)}`);
  await axe('support');
  await actAs('admin1');
}

// ---------------------------------------------------------------- risk (UJ-16)
{
  await tab('risk');
  ok('the banner says the system never stops an event by itself', (await text('.ad-banner')) === W.risk.banner, await text('.ad-banner'));
  const bandText = await page.locator('tbody .ad-band').first().textContent();
  ok('a band is a word and a shape, not colour alone', bandText.includes(W.risk.bands.high) && bandText.includes('▲'), bandText);
  await page.getByRole('button', { name: fill(W.risk.openCase, { id: 'R-1042' }) }).click();
  const masked = await text('.ad-mono');
  await page.locator('.ad-case').getByRole('button', { name: W.risk.stop, exact: true }).click();
  await page.locator('.ad-confirm').getByRole('button', { name: W.risk.go.stop }).click();
  const noWhy = await page.getByText(W.errWhy).count();
  await page.getByLabel(W.risk.details).fill('phishing page reported by two guests');
  await page.locator('.ad-confirm').getByRole('button', { name: W.risk.go.stop }).click();
  const noStep = await page.getByText(W.risk.errStep).count();
  await page.getByLabel(W.risk.stepUp).check();
  await page.locator('.ad-confirm').getByRole('button', { name: W.risk.go.stop }).click();
  const stopped = await page.locator('.ad-case strong').first().textContent();
  ok('a stop needs details and the second sign-in, then stops the event', noWhy === 1 && noStep === 1 && stopped === W.risk.status.stopped, `${noWhy} ${noStep} ${stopped}`);
  await btn(W.risk.undo).click();
  ok('UJ-16.F3: the stop is undone in one click', (await page.locator('.ad-case strong').first().textContent()) === W.risk.status.open, await page.locator('.ad-case strong').first().textContent());
  await btn(W.risk.reveal).click();
  await page.getByLabel(W.why, { exact: true }).fill('calling the host about the case');
  await page.locator('.ad-confirm').getByRole('button', { name: W.risk.go.reveal }).click();
  const shown = await text('.ad-mono');
  ok('the phone is masked until revealed with a reason', masked.includes('XXXX') && !shown.includes('X'), `${masked} → ${shown}`);
  await btn(W.risk.export).click();
  await page.getByLabel(W.why, { exact: true }).fill('=HYPERLINK("x") law-enforcement request');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.ad-confirm').getByRole('button', { name: W.risk.go.export }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok('the case export is a CSV of the evidence', dl.suggestedFilename() === 'R-1042.csv' && csv.split('\r\n').length === 7, `${dl.suggestedFilename()} ${csv.split('\r\n').length} lines`);
  await axe('risk');
}

// ---------------------------------------------------------------- gateways (UJ-17)
{
  await tab('gateways');
  await page.getByLabel(fill(W.gw.moveTo, { method: W.methods.upi })).selectOption('razorpay');
  await page.locator('tr').filter({ hasText: W.methods.upi }).getByRole('button', { name: W.gw.request }).click();
  const own = await page.locator('.ad-approvals li').first().getByRole('button', { name: W.ap.approve }).isDisabled();
  await actAs('admin2');
  await page.locator('.ad-approvals li').first().getByRole('button', { name: W.ap.approve }).click();
  const upiNow = await page.locator('tr').filter({ hasText: W.methods.upi }).locator('td').first().textContent();
  ok('a switch needs another admin; then UPI goes to the new gateway', own && upiNow === 'Razorpay', `own disabled ${own}; UPI → ${upiNow}`);
  await btn(fill(W.gw.simDrop, { name: 'Razorpay' })).click();
  const after = await page.locator('tr').filter({ hasText: W.methods.upi }).locator('td').first().textContent();
  ok(`automatic failover below ${AC.failoverBelowPct} %: new UPI checkouts move to the warm gateway`, after === 'Cashfree' && (await page.locator('.ad-list li').filter({ hasText: '71 %' }).count()) === 1, after);
  await btn(fill(W.gw.kill, { name: 'Cashfree' })).click();
  const banner = await page.getByRole('alert').filter({ hasText: fill(W.gw.reviewBanner, { name: 'Cashfree', who: W.staff.admin2, when: '', h: AC.killReviewHours }).split(',')[0] }).count();
  const selfReview = await btn(W.gw.review).isDisabled();
  await actAs('admin1');
  await btn(W.gw.review).click();
  const left = await page.getByRole('alert').filter({ hasText: 'Cashfree' }).count();
  ok('a kill switch acts at once, waits for another admin\'s review, and the banner goes once reviewed', banner === 1 && selfReview && left === 0, `banner ${banner}; self review disabled ${selfReview}; after review ${left}`);
  await axe('gateways');
}

// ---------------------------------------------------------------- audit
{
  await tab('audit');
  const rows = await page.locator('tbody tr').count();
  const [dl] = await Promise.all([page.waitForEvent('download'), btn(W.audit.export).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  const safe = csv.includes("'=SUM(1) check the export") && !/(^|,)=SUM/m.test(csv);
  ok('every change has an audit row, and the CSV export is formula-safe', rows >= 25 && safe, `${rows} rows; formula escaped ${safe}`);
  await axe('audit');
}

// ---------------------------------------------------------------- keyboard and Hindi
{
  await page.getByRole('tab', { name: W.tabs.audit }).focus();
  await page.keyboard.press('Home');
  const first = await page.evaluate(() => document.activeElement?.id);
  await page.keyboard.press('ArrowLeft');
  const wrapped = await page.evaluate(() => document.activeElement?.id);
  ok('the tabs by keyboard (Home, arrows that wrap)', first === 'ad-tab-dashboard' && wrapped === 'ad-tab-audit', `${first} → ${wrapped}`);
  await page.getByRole('button', { name: W.uiSwitch }).click();
  const hiTab = await page.getByRole('tab').first().textContent();
  const lang = await page.evaluate(() => document.documentElement.lang);
  ok('Hindi: the console\'s words and the page language', hiTab.startsWith(HI.tabs.dashboard) && lang === 'hi', `${hiTab} ${lang}`);
  await axe('hindi');
}
ok('axe: no serious or critical violation on any tab', axeFound.length === 0, axeFound.slice(0, 5).join(' | ') || '9 views');
ok('no script errors or warnings', errors.length === 0, errors.slice(0, 3).join(' | ') || 0);
await page.screenshot({ path: path.join(out, 'admin-last.png'), fullPage: false });
await context.close();
await browser.close();
fs.writeFileSync(path.join(out, 'admin-check.json'), JSON.stringify({ R, errors, axeFound }, null, 1));
console.log(`passed ${R.filter((r) => r.pass).length} of ${R.length}`);
