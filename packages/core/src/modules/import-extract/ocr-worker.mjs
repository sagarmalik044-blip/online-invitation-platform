// Long-lived OCR worker process: one per pool slot, forked by `ocr-pool.ts` and kept warm.
//
// Tesseract's CLI has no daemon mode, so "warm" means: the worker process is booted ahead
// of the first request and runs one warm-up OCR pass on a tiny generated image, which
// pulls the binary and the configured tessdata language packs into the OS page cache.
// Warm-up failure is fatal for the slot (AUD3-07 #2): the worker answers `ready ok:false`
// with the reason instead of letting a misconfigured deployment boot silently.
// Each job then runs the configured tesseract binary on the image path and returns word
// boxes parsed from its TSV output. No request data is cached here: a job's bytes live
// only in its own stdout for the duration of the call.
//
// Environment (AUD3-07 #1): the worker process itself is forked with only the variables
// listed in `workerConfig.envAllowList` (config `subprocess.envAllowList`) — never the API
// process environment — and the tesseract child it spawns receives the same allow-list
// plus `OMP_THREAD_LIMIT` (from config `ocr.ompThreadLimit`). Configuration is never read
// from the environment.
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

let workerConfig = null;

function tesseractArgs(imagePath) {
  const args = [imagePath, 'stdout'];
  if (workerConfig.tessdataDir) args.push('--tessdata-dir', workerConfig.tessdataDir);
  args.push('-l', workerConfig.languages.join('+'), '--psm', String(workerConfig.psm));
  args.push(...workerConfig.extraArgs, 'tsv');
  return args;
}

function parseTsv(stdout) {
  const items = [];
  const lines = stdout.split(/\r?\n/);
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split('\t');
    if (cols.length < 12) continue;
    if (Number(cols[0]) !== 5) continue; // TSV level 5 = word box
    const text = cols[11].trim();
    if (!text) continue;
    const left = Number(cols[6]);
    const top = Number(cols[7]);
    const width = Number(cols[8]);
    const height = Number(cols[9]);
    if (![left, top, width, height].every(Number.isFinite)) continue;
    const rawConf = cols[10];
    const conf = rawConf === '-1' || rawConf === '' ? 0 : Number(rawConf) / 100;
    items.push({
      text,
      x0: left,
      y0: top,
      x1: left + width,
      y1: top + height,
      conf: Number.isFinite(conf) ? Math.max(0, Math.min(1, conf)) : 0,
    });
  }
  return items;
}

function childEnv() {
  const env = {};
  for (const key of workerConfig.envAllowList ?? []) {
    const value = process.env[key];
    if (typeof value === 'string') env[key] = value;
  }
  if (workerConfig.ompThreadLimit > 0) env.OMP_THREAD_LIMIT = String(workerConfig.ompThreadLimit);
  return env;
}

function runTesseract(imagePath, timeoutMs) {
  const env = childEnv();
  return new Promise((resolve) => {
    const startedAt = performance.now();
    execFile(
      workerConfig.bin,
      tesseractArgs(imagePath),
      { timeout: timeoutMs, maxBuffer: workerConfig.maxStdoutBytes, env, windowsHide: true },
      (error, stdout, stderr) => {
        const wallMs = performance.now() - startedAt;
        if (error === null) {
          resolve({ ok: true, items: parseTsv(String(stdout)), wallMs });
          return;
        }
        const err = error;
        const text = String(stderr ?? '');
        const timedOut =
          err.killed === true || err.code === 'ETIMEDOUT' || err.signal === 'SIGTERM';
        const pattern = new RegExp(workerConfig.inputErrorPattern);
        const kind = !timedOut && pattern.test(text) ? 'invalid_input' : 'engine_error';
        const fallback = typeof err.message === 'string' ? err.message : String(err.code ?? '');
        resolve({
          ok: false,
          wallMs,
          error: {
            kind,
            timedOut,
            exitCode: typeof err.code === 'number' ? err.code : null,
            message: (text || fallback).slice(0, workerConfig.errorMessageMaxChars),
          },
        });
      },
    );
  });
}

async function runWarmup(spec, timeoutMs) {
  const dir = await mkdtemp(path.join(tmpdir(), 'ih-ocr-warm-'));
  try {
    const { width, height } = spec;
    const header = Buffer.from(`P5 ${width} ${height} 255\n`, 'ascii');
    const pixels = Buffer.alloc(width * height, 255);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const inBox =
          y >= height / 4 && y < (height * 3) / 4 && x >= width / 8 && x < (width * 3) / 4;
        if (inBox && (x + y) % 2 === 0) pixels[y * width + x] = 0;
      }
    }
    const imagePath = path.join(dir, 'warmup.pgm');
    await writeFile(imagePath, Buffer.concat([header, pixels]));
    const result = await runTesseract(imagePath, timeoutMs);
    return result.ok
      ? { ok: true, wallMs: result.wallMs }
      : { ok: false, wallMs: null, error: result.error };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function warmupErrorText(error) {
  if (error.timedOut) return 'warm-up OCR pass timed out';
  const parts = [`warm-up OCR pass failed (${error.kind})`];
  if (error.exitCode !== null) parts.push(`exit ${error.exitCode}`);
  if (error.message) parts.push(error.message);
  return parts.join(': ');
}

process.on('message', (message) => {
  if (message === null || typeof message !== 'object') return;
  if (message.type === 'init') {
    workerConfig = message.config;
    const warmup = message.warmup;
    const respond = (payload) => {
      if (typeof process.send === 'function') {
        process.send({
          type: 'ready',
          ok: payload.ok,
          warmupMs: payload.warmupMs ?? null,
          ...(payload.error === undefined ? {} : { error: payload.error }),
        });
      }
    };
    if (warmup && warmup.enabled) {
      runWarmup(warmup, message.timeoutMs)
        .then((outcome) => {
          if (outcome.ok) {
            respond({ ok: true, warmupMs: outcome.wallMs });
          } else {
            respond({
              ok: false,
              warmupMs: outcome.wallMs,
              error: warmupErrorText(outcome.error),
            });
          }
        })
        .catch((error) => {
          respond({
            ok: false,
            warmupMs: null,
            error: `warm-up error: ${error instanceof Error ? error.message : String(error)}`,
          });
        });
    } else {
      respond({ ok: true, warmupMs: null });
    }
    return;
  }
  if (message.type === 'job') {
    const { id, imagePath } = message;
    runTesseract(imagePath, message.timeoutMs).then((result) => {
      if (typeof process.send !== 'function') return;
      if (result.ok) {
        process.send({ type: 'result', id, ok: true, items: result.items, wallMs: result.wallMs });
      } else {
        process.send({ type: 'result', id, ok: false, error: result.error, wallMs: result.wallMs });
      }
    });
    return;
  }
  if (message.type === 'shutdown') {
    process.exit(0);
  }
});
