// The independent auditor's helpers for the break tests (Phase 2 audit, 2026-12-03; copied into the repository for
// re-checks). Run every break script from prototype/web with the production preview on port 5174, for example
//   node scripts/qa/break/contrast.mjs desk-1x en
// Captures and logs go to the system temp folder (ih-audit-captures), never into the repository.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const AUDIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const CAP = path.join(os.tmpdir(), 'ih-audit-captures');
export const BASE = 'http://localhost:5174';
const req = createRequire(path.join(AUDIT, 'package.json'));
export const { PNG } = req('pngjs');
const B = await import(pathToFileURL(path.join(AUDIT, 'scripts/harness/lib/browser.mjs')).href);
export const { launch, newPage, sleep, PROFILES, SAMPLER_PATH } = B;

export function capDir(sub) {
  const d = path.join(CAP, sub);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** a context with any viewport (the harness profiles only have three sizes) */
export async function customPage(browser, { width, height, dpr = 1, mobile = false, touch = false, reducedMotion = 'no-preference', ua } = {}) {
  const o = { viewport: { width, height }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: touch, reducedMotion, locale: 'en-GB' };
  if (ua) o.userAgent = ua;
  else if (mobile) o.userAgent = PROFILES.touch.userAgent;
  const context = await browser.newContext(o);
  await context.addInitScript({ path: SAMPLER_PATH });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  return { context, page, cdp };
}

export function watchErrors(page) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 200)}`));
  return errors;
}

export async function openAndWait(page, url, timeout = 90000) {
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'commit', timeout: 90000 });
  try {
    await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout, polling: 100 });
    return { ok: true, ms: Date.now() - t0 };
  } catch (e) {
    const ph = await page.evaluate(() => (window.__ihMeasure ? window.__ihMeasure.opening() : null)).catch(() => null);
    return { ok: false, ms: Date.now() - t0, phase: ph };
  }
}

export const tierOf = (page) => page.evaluate(() => ({ cls: document.documentElement.dataset.tier + ' | ' + document.documentElement.className, lang: document.documentElement.lang }));

export function log(file, obj) {
  fs.appendFileSync(file, (typeof obj === 'string' ? obj : JSON.stringify(obj)) + '\n');
  console.log(typeof obj === 'string' ? obj : JSON.stringify(obj));
}
