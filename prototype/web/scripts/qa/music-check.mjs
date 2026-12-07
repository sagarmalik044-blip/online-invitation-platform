// B8 check: the recorded music library (L-5, FR-MED-10; CC0 recordings downloaded under L-40, ASSET-MANIFEST.md).
//  - the file is served as audio/mpeg at the size the manifest states;
//  - the studio's music picker offers the recorded track after the template's own, with its licence shown, and plays
//    it on request;
//  - the invitation with the recorded track: nothing of it is fetched before the tap; after the tap it plays (streamed),
//    the music button pauses it and plays it again;
//  - the template's own (generated) music is unchanged.
// Test values only.   node scripts/qa/music-check.mjs <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const { buyTemplate } = await import(pathToFileURL(path.join(WEB, 'scripts/qa/lib/host.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/music-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const read = (f) => JSON.parse(fs.readFileSync(path.join(WEB, f), 'utf8'));
const LIB = read('src/invite/music-library.json').tracks;
const T = LIB[0];
const SW = read('src/studio/content/en.json');
const IW = read('src/invite/content/en.json');
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${String(value).slice(0, 260)}`);
};
const manifest = fs.readFileSync(path.join(WEB, 'ASSET-MANIFEST.md'), 'utf8');
const row = manifest.split('\n').find((l) => l.includes(T.src.replace(/^\//, 'public/')));
const bytes = Number((/\(([\d,]+) bytes/.exec(row ?? '')?.[1] ?? '0').replace(/,/g, ''));

const browser = await launch();
const errors = [];
const { context, page } = await newPage(browser, 'desk-1x');
page.on('pageerror', (e) => errors.push(e.message));
// every media element that is asked to play, and its state, kept for the check
await context.addInitScript(() => {
  window.__plays = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) {
    window.__plays.push(this);
    return play.apply(this, a);
  };
});
const requests = [];
page.on('request', (r) => r.url().includes('/music/') && requests.push({ url: r.url(), at: Date.now() }));

// the file as served
{
  const res = await page.request.get(`${B}${T.src}`);
  const len = Number(res.headers()['content-length'] ?? (await res.body()).length);
  ok('the recording is served as audio at the size the manifest states', res.status() === 200 && /audio\/mpeg/.test(res.headers()['content-type'] ?? '') && len === bytes && bytes > 0, `${res.status()} ${res.headers()['content-type']} ${len} bytes; manifest ${bytes}`);
}

// the studio's picker
await buyTemplate(page, B);
const rows = await page.locator('.st-music-row').allTextContents();
const recIdx = rows.findIndex((t) => t.includes(T.name.en));
ok('the studio offers the recorded track after the template\'s own, with its licence', recIdx >= 2 && rows[recIdx].includes('CC0'), rows.map((r) => r.replace(/\s+/g, ' ').slice(0, 50)).join(' | '));
const playBtn = page.locator('.st-music-row').nth(recIdx).getByRole('button');
await playBtn.click();
await sleep(1500);
const studioPlays = await page.evaluate((src) => window.__plays.filter((a) => a.src.endsWith(src)).map((a) => ({ paused: a.paused, t: a.currentTime })), T.src);
const pressed = await playBtn.getAttribute('aria-pressed');
await playBtn.click();
ok('the studio plays it on request', studioPlays.length === 1 && pressed === 'true', `${JSON.stringify(studioPlays)}; pressed ${pressed}`);
await page.getByLabel(T.name.en, { exact: false }).check();
await sleep(900);
const chosen = await page.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.draft') ?? '{}').music);
ok('the host chooses it for the invitation', chosen === T.id, chosen);

// the invitation (the studio's preview of this draft, as a guest sees it)
requests.length = 0;
await page.goto(`${B}/invite/?preview=1`, { waitUntil: 'networkidle' });
await sleep(800);
const before = requests.length;
await page.click('.ic-open');
await sleep(4000);
const after = await page.evaluate((src) => window.__plays.filter((a) => a.src.endsWith(src)).map((a) => ({ paused: a.paused, t: Math.round(a.currentTime * 10) / 10, preload: a.preload, loop: a.loop })), T.src);
ok('the invitation: nothing of the recording before the tap; after it, it plays, streamed and looping', before === 0 && requests.length > 0 && after.length === 1 && !after[0].paused && after[0].t > 0.5 && after[0].preload === 'none' && after[0].loop, `${before} requests before, ${requests.length} after; ${JSON.stringify(after)}`);
await page.click('.ic-mute');
await sleep(800);
const muted = await page.evaluate((src) => window.__plays.filter((a) => a.src.endsWith(src))[0]?.paused, T.src);
const label1 = await page.getAttribute('.ic-mute', 'aria-label');
await page.click('.ic-mute');
await sleep(800);
const playing = await page.evaluate((src) => !window.__plays.filter((a) => a.src.endsWith(src)).at(-1)?.paused, T.src);
ok('the music button pauses it and plays it again', muted === true && label1 === IW.musicOn && playing, `paused ${muted} (${label1}); playing again ${playing}`);

// the template's own music: still made in the browser, no file
await page.goto(`${B}/studio/`, { waitUntil: 'networkidle' });
await page.getByLabel(SW.musicDefault, { exact: false }).first().check().catch(() => {});
await page.locator('.st-music-row input[type="radio"]').first().check();
await sleep(900);
requests.length = 0;
await page.goto(`${B}/invite/?preview=1`, { waitUntil: 'networkidle' });
await page.click('.ic-open');
await sleep(2500);
const mute = await page.getAttribute('.ic-mute', 'aria-label');
ok('the template\'s own music is unchanged: made in the browser, no file fetched', requests.length === 0 && mute === IW.musicOff, `${requests.length} music requests; ${mute}`);

ok('no script errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 0);
await context.close();
await browser.close();
fs.writeFileSync(path.join(out, 'music-check.json'), JSON.stringify({ R, errors }, null, 1));
console.log(`passed ${R.filter((r) => r.pass).length} of ${R.length}`);
