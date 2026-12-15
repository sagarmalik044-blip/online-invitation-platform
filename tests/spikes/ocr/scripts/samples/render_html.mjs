// Render the synthetic HTML samples (c, d, e, f) to PNG with headless Chromium.
// Run from tests/spikes/ocr:  node scripts/samples/render_html.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPIKE = path.resolve(HERE, '..', '..');
const HTML_DIR = path.join(HERE, 'html');
const RAW_DIR = path.join(SPIKE, 'samples', '_raw');
fs.mkdirSync(RAW_DIR, { recursive: true });

const jobs = [
  { key: 'c_printed_photo', w: 1100, h: 1420, dsf: 1.4 },
  { key: 'd_whatsapp', w: 760, h: 1400, dsf: 1.5 },
  { key: 'e_hinglish_devanagari', w: 1100, h: 1400, dsf: 1.4 },
  { key: 'f_handwritten', w: 1100, h: 1450, dsf: 1.4 },
];

// Use the Chromium build already cached on this machine (Playwright 1.65.2 looks for rev 1255;
// the cache holds rev 1248 from the repo's own Playwright runs). Same browser engine.
const LOCAL_CHROME = 'C:/Users/sagar/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe';
const browser = await chromium.launch({ headless: true, executablePath: fs.existsSync(LOCAL_CHROME) ? LOCAL_CHROME : undefined });
for (const job of jobs) {
  const ctx = await browser.newContext({
    viewport: { width: job.w, height: job.h },
    deviceScaleFactor: job.dsf,
  });
  const page = await ctx.newPage();
  const url = pathToFileURL(path.join(HTML_DIR, job.key + '.html')).href;
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const out = path.join(RAW_DIR, job.key + '.png');
  await page.screenshot({ path: out, fullPage: false });
  console.log('rendered', out);
  await ctx.close();
}
await browser.close();
