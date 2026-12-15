#!/usr/bin/env node
/**
 * Bundle-size gate for the guest client entry (`@inv/template-runtime/client`) — P6-03;
 * NFR-PF-05; ADR-015 §5: the guest invitation (2D tier) ships ≤ 150 KB gzip JavaScript.
 *
 * The guest bundle is whatever `src/client.ts` pulls in: React (createElement) + the
 * renderer + per-guest composition + the tier rule + the section registry. It carries no
 * `react-dom/server` (lives in `src/server.ts`) and no zod: the date helper is the
 * zod-free `src/time.ts`, and `guestContextSchema` / `templateTierSchema` live in
 * `src/guest-schema.ts` (package index only). The gate asserts that too — the built chunk
 * must contain no `ZodError` and no `extendZodWithOpenApi` (TPL1-01) — so the "no zod"
 * claim is checked by a command, not a comment.
 *
 * Builds with the package's pinned Vite, gzips each emitted JS chunk at level 9 and fails
 * (exit 1) when the total exceeds the budget or the chunk contains zod. Nothing about the
 * budget is tunable from the template: a template may declare a stricter
 * `perfBudget.guestJsGzipKb` (contract.ts caps it at 150), never a looser one.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, '..');

/** NFR-PF-05 / ADR-015 §5 — guest invitation (2D tier) JS ≤ 150 KB gz. */
const BUDGET_KB = 150;

const outDir = mkdtempSync(path.join(tmpdir(), 'ih-template-runtime-bundle-'));
let exitCode = 1;

try {
  await build({
    configFile: false,
    logLevel: 'warn',
    root: pkgRoot,
    build: {
      outDir,
      emptyOutDir: true,
      lib: {
        entry: path.join(pkgRoot, 'src', 'client.ts'),
        formats: ['es'],
        fileName: () => 'guest-client.js',
      },
      rollupOptions: { external: [] },
    },
  });

  const jsFiles = readdirSync(outDir).filter((file) => file.endsWith('.js'));
  if (jsFiles.length === 0) {
    console.error('bundle:check FAIL — vite produced no JS output');
    process.exitCode = 1;
  } else {
    let rawBytes = 0;
    let gzipBytes = 0;
    let zodMarkers = 0;
    let networkMarkers = 0;
    const forbidden = ['ZodError', 'extendZodWithOpenApi'];
    // TPL-ENGINE-4: the guest client entry makes no network/LLM call — transliteration
    // names are pre-computed by the host and passed in; the runtime only selects them.
    const forbiddenNetwork = [
      'fetch(',
      'XMLHttpRequest',
      'sendBeacon',
      'WebSocket',
      'openai',
      'anthropic',
      'generativelanguage',
    ];
    for (const file of jsFiles) {
      const content = readFileSync(path.join(outDir, file));
      const text = content.toString('utf8');
      for (const marker of forbidden) {
        zodMarkers += text.split(marker).length - 1;
      }
      for (const marker of forbiddenNetwork) {
        networkMarkers += text.split(marker).length - 1;
      }
      const gzip = gzipSync(content, { level: 9 });
      rawBytes += content.length;
      gzipBytes += gzip.length;
    }
    const gzipKb = gzipBytes / 1024;
    const zodFree = zodMarkers === 0;
    const networkFree = networkMarkers === 0;
    const ok = gzipKb <= BUDGET_KB && zodFree && networkFree;
    console.log(
      `bundle:check ${ok ? 'PASS' : 'FAIL'} — guest client entry: ` +
        `${jsFiles.length} JS file(s) ${jsFiles.join(', ')}; ` +
        `raw ${rawBytes} B; gzip ${gzipBytes} B = ${gzipKb.toFixed(2)} KB / ${BUDGET_KB} KB budget ` +
        `(NFR-PF-05, ADR-015 §5); zod-free: ${zodFree ? 'PASS' : 'FAIL'} ` +
        `(${zodMarkers} × ${forbidden.join('/')}); network-free: ` +
        `${networkFree ? 'PASS' : 'FAIL'} (${networkMarkers} × ${forbiddenNetwork.join('/')})`,
    );
    if (!zodFree) {
      console.error('bundle:check FAIL — the guest client entry pulled zod into the bundle');
    }
    if (!networkFree) {
      console.error(
        'bundle:check FAIL — the guest client entry contains a network/LLM call marker',
      );
    }
    exitCode = ok ? 0 : 1;
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}

process.exitCode = exitCode;
