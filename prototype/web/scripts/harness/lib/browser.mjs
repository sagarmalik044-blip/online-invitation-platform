// Harness browser layer: drives the installed Chrome (or Edge) through the DevTools protocol
// with playwright-core. Same profiles for the reference site and for ours.
import { chromium, devices } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SAMPLER_PATH = path.join(HERE, 'sampler.js');

const CANDIDATES = [
  process.env.HARNESS_CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].filter(Boolean);

export function findChrome() {
  for (const c of CANDIDATES) if (fs.existsSync(c)) return c;
  throw new Error('No Chrome or Edge found; set HARNESS_CHROME to its executable');
}

// Profiles from MASTER_PROMPT_NEXT_SESSION.md section 4.1.
export const PROFILES = {
  'desk-2x': { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  'desk-1x': { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  touch: {
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: devices['Pixel 7'].userAgent,
  },
};

export async function launch({ headless = true } = {}) {
  return chromium.launch({
    executablePath: findChrome(),
    headless,
    args: [
      '--use-angle=d3d11',
      '--enable-gpu-rasterization',
      '--ignore-gpu-blocklist',
      '--mute-audio',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
    ],
  });
}

export async function newPage(browser, profile, { reducedMotion = 'no-preference' } = {}) {
  const p = PROFILES[profile];
  if (!p) throw new Error(`unknown profile ${profile}`);
  const context = await browser.newContext({ ...p, reducedMotion, locale: 'en-GB' });
  await context.addInitScript({ path: SAMPLER_PATH });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  return { context, page, cdp, profile: p };
}

export function outDir(args) {
  const dir = args.out || path.join(os.tmpdir(), 'ih-harness');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function parseArgs(argv = process.argv.slice(2)) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const key = k.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      a[key] = v;
    } else (a._ ||= []).push(k);
  }
  return a;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Record with the in-page sampler for durationMs while `act` runs; returns the recording.
export async function record(page, spec, act) {
  await page.evaluate((s) => window.__H.start(s), spec);
  if (act) await act();
  await page.waitForFunction(() => !window.__H.rec, null, { timeout: spec.durationMs + 15000, polling: 100 });
  return page.evaluate(() => window.__H.take());
}

export async function gpuInfo(page) {
  return page.evaluate(() => {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return 'no webgl';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    } catch (e) {
      return 'error ' + e.message;
    }
  });
}
