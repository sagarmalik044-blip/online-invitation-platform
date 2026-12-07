// The video format (L-39 design prototype, B9): a short portrait video (9:16, for a WhatsApp status) made from the same
// invitation page: the closed doors, the tap, the doors opening with the 3D layer, then a slow scroll through the
// names and the functions. Recorded by the browser in the prototype; in the product a renderer on the server makes it
// from the template and the event data. Writes <outDir>/invitation-<lang>.webm and checks it is a WebM video.
//   node scripts/formats/video.mjs <outDir> [guest token=k7x2qa] [lang=en]   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const [out, token = 'k7x2qa', lang = 'en'] = process.argv.slice(2);
if (!out) throw new Error('usage: node scripts/formats/video.mjs <outDir> [token] [lang]');
fs.mkdirSync(out, { recursive: true });
const size = { width: 540, height: 960 };
const browser = await launch();
const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: true, hasTouch: true, recordVideo: { dir: out, size } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:5174/invite/?g=${token}&lang=${lang}&fx=3d`, { waitUntil: 'networkidle' });
await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.reply') || k.startsWith('ih.opened')).forEach((k) => localStorage.removeItem(k)));
await sleep(1500);
await page.tap('.ic-open');
await sleep(6500);
// a slow scroll through the names, the letter and the functions
for (let i = 0; i < 40; i++) {
  await page.mouse.wheel(0, 45);
  await sleep(90);
}
await sleep(1200);
const video = page.video();
await context.close();
const raw = await video.path();
const file = path.join(out, `invitation-${lang}.webm`);
fs.renameSync(raw, file);
await browser.close();
const head = fs.readFileSync(file).subarray(0, 4);
const isWebm = head.equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
const bytes = fs.statSync(file).size;
const ok = isWebm && bytes > 50000 && errors.length === 0;
console.log(`${ok ? 'PASS' : 'FAIL'}  video format: ${file} (${Math.round(bytes / 1024)} KB, ${size.width}x${size.height}, WebM header ${isWebm}, script errors ${errors.length})`);
fs.writeFileSync(path.join(out, `video-${lang}.json`), JSON.stringify({ file, bytes, isWebm, size, errors }, null, 1));
process.exit(ok ? 0 : 1);
