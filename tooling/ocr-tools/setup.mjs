#!/usr/bin/env node
/**
 * Pinned `tessdata_best` setup for the EXT-1 import-extract tests (AUD3-FIX-A / AUD3-03).
 *
 * The OCR accuracy and crash-safety tests (`packages/core/src/modules/import-extract/
 * accuracy.test.ts`, `crash-safety.test.ts`) run the real pipeline and resolve their tools
 * in `test-support.ts`:
 *   - Tesseract 5.4.0 binary       (system install / deployment image)
 *   - poppler `pdftoppm`           (system install / deployment image)
 *   - `tests/spikes/ocr/tools/tessdata_best`  <- this script fills it
 *
 * This script downloads the 7 language packs the OCR-SPIKE-1 numbers were measured with
 * from a PINNED commit of tesseract-ocr/tessdata_best, verifies each file's SHA-256
 * against the pins recorded in `tooling/DOWNLOADS.md`, and writes the Tesseract TSV output
 * config (`configs/tsv`) that `--tessdata-dir` requires. Idempotent: a file already on
 * disk with the pinned hash is kept; a hash mismatch is a hard failure (exit 1), never a
 * silent overwrite.
 *
 * Usage:
 *   node tooling/ocr-tools/setup.mjs [--dest <dir>] [--check]
 *
 *   --dest   target directory (default: tests/spikes/ocr/tools/tessdata_best, the path
 *            test-support.ts looks at first; git-ignored — same as the OCR-SPIKE-1 tree)
 *   --check  verify only: exit 0 when every pinned file is present and matches, else 1
 *
 * Source: https://github.com/tesseract-ocr/tessdata_best @ e12c65a915945e4c28e237a9b52bc4a8f39a0cec
 * Licence: Apache-2.0 (tessdata_best README; see tests/spikes/ocr/DOWNLOADS.md rows 2–9)
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');

export const TESSDATA_BEST_COMMIT = 'e12c65a915945e4c28e237a9b52bc4a8f39a0cec';
const SOURCE_BASE = `https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/${TESSDATA_BEST_COMMIT}`;

/** Pinned packs: name -> { bytes, sha256 }. Rows 2–8 of tests/spikes/ocr/DOWNLOADS.md. */
export const TESSDATA_PACKS = Object.freeze([
  {
    name: 'eng.traineddata',
    bytes: 15400601,
    sha256: '8280aed0782fe27257a68ea10fe7ef324ca0f8d85bd2fd145d1c2b560bcb66ba',
  },
  {
    name: 'hin.traineddata',
    bytes: 11895564,
    sha256: 'bd2e65a2184af08a167b0be2439e91fa5edbc4394399ca2f692b843ae26e78d6',
  },
  {
    name: 'mar.traineddata',
    bytes: 13437670,
    sha256: '799405456528ffd688bc8173ea9179c0646120436ac35099dccb175c4c70f652',
  },
  {
    name: 'guj.traineddata',
    bytes: 8515761,
    sha256: '8cbb1d139b63434b9e1154a3b51930a74ec1c9a6251b95d86d74d7f1cd706ed6',
  },
  {
    name: 'ben.traineddata',
    bytes: 11045427,
    sha256: '1cd0129288d1f74f6661c35e638e487bd146a66bb732ecd9e011e48dcb0df623',
  },
  {
    name: 'tam.traineddata',
    bytes: 6023201,
    sha256: '4b9ce85987f629dd31eaf87443a1646452a43cdf91fcf05e017382ad595dcb9e',
  },
  {
    name: 'tel.traineddata',
    bytes: 9098795,
    sha256: '81b0a1cfaf8bbf0f87da72b8c348264c6f24130766f5c4ade733fc20c05aaccc',
  },
]);

/** Tesseract `configs/tsv` — a one-line config (22 bytes, trailing LF) the TSV output parser needs. */
const TSV_CONFIG = { name: 'configs/tsv', content: 'tessedit_create_tsv 1\n' };
const TSV_SHA256 = '59d079bb75d8b3d7c839a3564580cb559e362c93a9d70f234e421c0c3e767e04';

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function parseArgs(argv) {
  let dest = path.join(REPO_ROOT, 'tests', 'spikes', 'ocr', 'tools', 'tessdata_best');
  let check = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dest') {
      const value = argv[i + 1];
      if (value === undefined) throw new TypeError('--dest needs a directory argument');
      dest = path.resolve(value);
      i += 1;
    } else if (arg === '--check') {
      check = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node tooling/ocr-tools/setup.mjs [--dest <dir>] [--check]');
      process.exit(0);
    } else {
      throw new TypeError(`unknown argument: ${arg}`);
    }
  }
  return { dest, check };
}

async function verifyFile(filePath, expectedSha256, expectedBytes) {
  if (!existsSync(filePath)) return { state: 'missing' };
  const buffer = await readFile(filePath);
  const actual = sha256Hex(buffer);
  if (actual !== expectedSha256) {
    return { state: 'mismatch', actual, bytes: buffer.length };
  }
  if (expectedBytes !== undefined && buffer.length !== expectedBytes) {
    return { state: 'mismatch', actual, bytes: buffer.length };
  }
  return { state: 'ok', bytes: buffer.length };
}

async function download(url, expectedSha256, expectedBytes) {
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) {
    throw new TypeError(`download failed: HTTP ${response.status} for ${url}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const actual = sha256Hex(buffer);
  if (actual !== expectedSha256) {
    throw new TypeError(
      `sha256 mismatch for ${url}: expected ${expectedSha256}, got ${actual} (${buffer.length} bytes)`,
    );
  }
  if (expectedBytes !== undefined && buffer.length !== expectedBytes) {
    throw new TypeError(
      `size mismatch for ${url}: expected ${expectedBytes} bytes, got ${buffer.length}`,
    );
  }
  return buffer;
}

async function main() {
  const { dest, check } = parseArgs(process.argv.slice(2));
  const failures = [];
  let downloaded = 0;
  let kept = 0;

  await mkdir(path.join(dest, 'configs'), { recursive: true });

  for (const pack of TESSDATA_PACKS) {
    const target = path.join(dest, pack.name);
    const current = await verifyFile(target, pack.sha256, pack.bytes);
    if (current.state === 'ok') {
      kept += 1;
      console.log(`ok   ${pack.name} (kept, ${pack.bytes} B, sha256 ${pack.sha256.slice(0, 12)}…)`);
      continue;
    }
    if (current.state === 'mismatch') {
      failures.push(
        `${pack.name}: on-disk sha256 ${current.actual} does not match pin ${pack.sha256}`,
      );
      continue;
    }
    if (check) {
      failures.push(`${pack.name}: missing at ${target}`);
      continue;
    }
    const url = `${SOURCE_BASE}/${pack.name}`;
    const buffer = await download(url, pack.sha256, pack.bytes);
    const temp = `${target}.download-${process.pid}`;
    await writeFile(temp, buffer);
    await rename(temp, target);
    downloaded += 1;
    console.log(
      `fetch ${pack.name} (${buffer.length} B, sha256 ${pack.sha256.slice(0, 12)}… verified)`,
    );
  }

  const tsvPath = path.join(dest, TSV_CONFIG.name);
  const tsvCurrent = await verifyFile(tsvPath, TSV_SHA256);
  if (tsvCurrent.state === 'ok') {
    console.log(`ok   ${TSV_CONFIG.name} (kept, sha256 ${TSV_SHA256.slice(0, 12)}…)`);
  } else if (tsvCurrent.state === 'mismatch') {
    failures.push(`${TSV_CONFIG.name}: on-disk sha256 ${tsvCurrent.actual} does not match pin`);
  } else if (check) {
    failures.push(`${TSV_CONFIG.name}: missing at ${tsvPath}`);
  } else {
    const buffer = Buffer.from(TSV_CONFIG.content, 'utf8');
    if (sha256Hex(buffer) !== TSV_SHA256) {
      throw new TypeError('internal error: TSV config content does not match its pin');
    }
    const temp = `${tsvPath}.download-${process.pid}`;
    await writeFile(temp, buffer);
    await rename(temp, tsvPath);
    console.log(
      `write ${TSV_CONFIG.name} (${buffer.length} B, sha256 ${TSV_SHA256.slice(0, 12)}… verified)`,
    );
  }

  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL ${failure}`);
    process.exit(1);
  }

  const totalBytes = TESSDATA_PACKS.reduce((sum, pack) => sum + pack.bytes, 0);
  console.log(
    check
      ? `PASS: ${TESSDATA_PACKS.length} packs + ${TSV_CONFIG.name} present and pinned at ${dest} (${totalBytes} B)`
      : `READY: ${TESSDATA_PACKS.length} packs + ${TSV_CONFIG.name} at ${dest} (${totalBytes} B; fetched ${downloaded}, kept ${kept})`,
  );
}

main().catch((error) => {
  console.error(`FAIL: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
