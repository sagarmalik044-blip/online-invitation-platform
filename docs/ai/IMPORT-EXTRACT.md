# Guest-list extraction (EXT-1) — Tesseract pipeline, instant pool, golden set, load numbers

| | |
|---|---|
| Card | `t_65ba3a22` (EXT-1), owner `ih-ai`, 2026-12-15 · hardened by `t_7813e682` (AUD3-FIX-C2, 2026-12-16 — closes AUD3-07 #1–#4) |
| Decisions | **OD-34** (no-AI first, required-field accuracy, 98 % gate, traceable) · **OD-37** (instant host result, no queue UI, no other tenant's data) · ADR-011 §2/§4 · ADR-004 module boundary |
| Module | `packages/core/src/modules/import-extract/` (public surface `index.ts`; exported from `@inv/core`) |
| Golden set | `tests/golden/import-extract/` (6 synthetic samples + `.gt.json` ground truth) |
| Benchmark | `packages/core/src/modules/import-extract/bench/benchmark.ts` |
| Changed | new module + golden set + this doc + `packages/core/package.json` (2 deps) + `pnpm-lock.yaml` + `@inv/core` index export + `tooling/DOWNLOADS.md` section; **no `apps/api`, no DB schema, no guest module, no commit** |
| Not changed | no LLM, no network call, no owner-decision threshold (OD-34 98 % gate used as-is) |

## 1. What was built

`createImportExtractService()` returns the typed pipeline and the instant path:

```
input {buffer (PDF|PNG|JPEG), filename, contentType?}
  → validate extensions/caps/magic bytes
  → PDF: pdf.js text layer first (page with ≥ minCharsPerPage chars)   (sample a: no OCR)
       else rasterise with pdftoppm → Tesseract OCR fallback            (sample b: OCR)
  → image: write to a per-request temp dir → Tesseract OCR
  → skew-aware line geometry  (estimate dy/dx slope, shear y, cluster lines, join left→right)
  → phone regex (config) → libphonenumber-js (region IN) → E.164 (or null + phone_invalid)
  → name / persons rules (config patterns + header words + bounds)
  → dedupe by E.164 or raw phone
  → classify handwritten-class (OCR path, low valid-phone ratio OR low mean word confidence)
  → typed rows {name, phoneE164, phoneRaw, persons, confidence, issues, sourceLine, page, lineIndex, needsReview}
    + {needsReview, documentClass, issues, counts}
```

- **No LLM, no network call.** Deterministic rules only (ADR-011 §2; OD-34).
- **Every threshold/rule in config** (`default-config.json`, validated by `ExtractionConfigSchema`,
  `resolveExtractionConfig(overrides)` — R-1). The algorithm holds no decision numbers; regex
  sources/flags, caps, timeouts, geometry factors, header words, persons bounds, handwritten
  thresholds, pool size/queue/autoscale policy are all data. `resolveExtractionConfig` deep-merges
  admin-shaped overrides and freezes the result; `compileRules` fails closed on a bad regex.
  **Environment:** configuration is never read from the environment (`pnpm config:check` sees
  0 keyed `process.env` reads in the module). The OCR worker process is forked with only the
  variables allow-listed in `subprocess.envAllowList` (PATH, SystemRoot, TEMP/TMP/TMPDIR,
  HOME, locale, LD_LIBRARY_PATH, XDG_*, fontconfig, TESSDATA_PREFIX); the Tesseract
  subprocess it spawns gets the same allow-list plus `OMP_THREAD_LIMIT` (from
  `ocr.ompThreadLimit`), and `pdftoppm` gets the allow-list — none of the three receives
  the API's `DATABASE_URL`/`AUTH_SECRET`/`VALKEY_URL` (AUD3-07 #1); the P6-23 wiring passes
  the binary/tessdata paths and admin settings as overrides.
- **Pure module boundary (ADR-004):** `index.ts` is the only public surface; `contracts.ts`
  (zod), `events.ts` (publishes none; names `ai.extraction_completed` / `ai.extraction_failed`
  for the later wiring), `policy.ts` (owns no resource; caller authorizes), `errors.ts`
  (registry codes only), `service.ts`, `geometry.ts`, `fields.ts`, `pdf.ts`, `ocr-pool.ts` +
  `ocr-worker.mjs`. No `repo.ts` — the module owns no table and never writes anywhere
  (ADR-011 §4 staging belongs to P6-23).
- **Output validation:** every returned result is parsed through `ExtractionResultSchema`
  before it leaves `extractInstant`.

## 2. Instant interactive path (OD-37)

- **Pre-warmed pool** (`OcrPool` + `ocr-worker.mjs`): `pool.size` persistent child processes
  forked during `warmup()`; each runs one tiny warm-up OCR pass so the Tesseract binary and
  tessdata packs are in the OS page cache before the first host request. (The Tesseract CLI
  has no daemon mode; the kept-warm unit is the worker process that owns the call.)
  **Warm-up fails closed** (AUD3-07 #2): a missing binary or missing tessdata pack makes the
  worker answer `ready ok:false`; `warmup()` — and an unwarmed first request — rejects with
  retryable `DEPENDENCY_UNAVAILABLE` (`details.reason = 'worker_init_failed'`) instead of
  booting a misconfigured deployment silently.
- **Synchronous request-scoped call**: `service.extractInstant(input)` returns all rows in one
  request; the host never sees a queue, a position or another tenant's data.
- **Streaming**: `service.extractStream(input)` is an `AsyncIterable` of
  `{kind:'row', row}` events followed by one `{kind:'complete', summary}` — rows reach the
  review grid as they are parsed. `extractInstant` consumes the same generator.
- **Caps**: `caps.maxBytes` (15 MB default), `caps.maxPages` (20), `caps.maxRows` (5000);
  over-cap → `PAYLOAD_TOO_LARGE` (413).
- **Hard timeout per request**: `timeouts.requestMs` (30 s default) → `DEPENDENCY_UNAVAILABLE`
  with HTTP 504 (retryable). Per OCR job `timeouts.ocrJobMs` (15 s) kills the slot's worker,
  replaces it and fails the job with 504; a failed slot replacement is retried with exponential
  backoff (`pool.replacement`, 250 ms → 5 s default) and re-attempted on the next request, so
  pool capacity never shrinks permanently; `poolSnapshot()` reports `deadSlots` /
  `replacementFailures` and the pool emits `import_extract_pool_dead_slots` /
  `import_extract_pool_slot_replacement_failures` metrics (AUD3-07 #3). Acquire wait
  `timeouts.poolAcquireMs` (5 s) and a full queue (`pool.maxQueue`, 64) fail fast with
  `RATE_LIMITED` (429, retryable, `retryAfterSeconds`) — clean retryable error, never a hang,
  no queue UI in any error path.
- **Idempotent retry**: same bytes + config → identical rows and summary (tested on the OCR
  sample c).
- **Tenant isolation**: every request has its own temp dir (`mkdtemp`), deadline, dedupe set
  and row buffer; workers receive only a job id + image path and keep nothing after the call.
  Tested with 16 concurrent requests whose markers/phones are disjoint — no row of request A
  appears in B, and a later request sees none of the earlier ones.
- **Auto-scale hook**: `poolSnapshot()` (`size, inFlight, available, deadSlots, queueDepth,
  saturation, completed, failed, rejected, pressureEvents, replacementFailures,
  waitMsP50/P95, jobMsP50/P95`), metrics through the kernel `MetricsSink` (`POOL_METRICS`:
  `import_extract_pool_saturation`, `import_extract_pool_queue_depth`,
  `import_extract_pool_in_flight`, `import_extract_pool_available`, `import_extract_pool_size`,
  `import_extract_pool_dead_slots`, `import_extract_pool_wait_ms`, `import_extract_ocr_job_ms`,
  counters `…_completed/failed/rejected`, `import_extract_pool_slot_replacement_failures`,
  `import_extract_pool_scale_signal`), and `onScaleSignal` + `evaluateScaleRule`:

  1. pressure = `saturation >= saturationHighWatermark` (0.8) OR `queueDepth > 0`;
  2. after `pressureSamplesToSignal` (8) pressure samples, outside `signalCooldownMs` (10 s):
     - `size < maxSlots` (16) → **`add_slot`** (one more warm worker slot on this node);
     - else `queueDepth >= nodeQueueDepthThreshold` (8) → **`add_node`** (another node);
     - else `hold_at_max`.

  `describeScaleRule(policy)` prints this text; the benchmark prints it too. The hook emits a
  signal for the operator/orchestrator to add slots/nodes — it does not resize itself.

## 3. OD-34 golden-set gate (test output)

Command: `pnpm --dir packages/core test` (14 files, 111 tests, ~15–20 s) — `accuracy.test.ts` runs
the real pipeline (pdf.js text layer, `pdftoppm`, Tesseract 5.4.0 + `tessdata_best`) over
`tests/golden/import-extract/` (6 synthetic samples, 12 rows each).

```
[import-extract] golden a–e: combined 99.17% (119/120), name 98.33% (59/60), phone 100% (60/60), persons 100% (60/60), extra rows 0
[import-extract] golden f handwritten: flagged=handwritten_suspected, rows=12, measured core 20.83% (expected below the gate — host review, not auto-extract)
```

- **Gate (a–e required fields name + phone): 99.17 % combined ≥ 98 %; name 98.33 % ≥ 98 %;
  phone 100 %; persons 100 %.** Identical to OCR-SPIKE-1 (`OCR-SPIKE-REPORT-2026-12-15.md`).
  Sample a uses the text layer (`ocrPages: 0`), b–e the OCR path; zero extra rows.
- **f handwritten-class**: `documentClass = 'handwritten_suspected'`, result `needsReview =
  true`, every row `needsReview = true` with issue `handwritten_suspected` — no auto-extract;
  its measured accuracy is logged only (below the gate, as expected).
- Crash-safety (`crash-safety.test.ts`): truncated PDF and JPEG → `VALIDATION_FAILED`
  (non-retryable), corrupt PNG and all-zero JPEG body → clean `AppError` (or empty-needsReview
  result), the worker stays healthy and the next real request (sample d) succeeds with 12/12
  valid phones.
- `pool.test.ts` covers bounded concurrency, 429 overload fail-fast, 504 job timeout with
  worker replacement, failed-replacement retry/backoff, dead-slot re-attempt on the next
  request (also while a replacement attempt is in flight), a dead worker counted in
  `deadSlots`, autoscale signals (add_slot / add_node), metrics and isolation;
  `service.test.ts` covers instant isolation/idempotency/streaming/timeout/validation, the
  handwritten flag and warmup fail-closed (missing OCR binary); `accuracy.test.ts` also
  proves warmup fail-closed on a missing tessdata directory; `env.test.ts` proves only
  allow-listed variables reach a child process — including a forked OCR worker process
  (`workerForkOptions`).

## 4. Load / capacity proof (OD-37) — real numbers on this machine

Machine: Windows 11, **16 logical CPUs**, Node **v24.13.1**, sample `c_printed_photo.jpg`
(printed photo, 3.4° skew, 12 rows, full OCR path), Tesseract 5.4.0 + `tessdata_best`
(`eng+hin`), poppler `pdftoppm` 24.04.0. Command:

```bash
node packages/core/src/modules/import-extract/bench/benchmark.ts \
     --pool-size=4 --single-runs=5 --concurrency=8,32
# and a scaled pool of 8:
node packages/core/src/modules/import-extract/bench/benchmark.ts \
     --pool-size=8 --single-runs=5 --concurrency=8,32
```

Benchmark config raises acquire/request timeouts (600 s) so queued requests are measured, not
rejected; production defaults are in `default-config.json`. The machine is shared with other
team workers, so CPU load varied between runs (single-image p50 2.6–3.1 s; job duration under
8-way concurrency 4.4–7.8 s). Measured runs, 0 errors in every request:

| Pool size | (a) 1 image, n=5 warm | (b) 8 concurrent | (b) 32 concurrent | warmup |
|---|---|---|---|---|
| **4** (default) | p50 **3054.93 ms**, p95 **3650.74 ms** (min 2664.68) | 16 req (2 rounds): p50 **4526.51 ms**, p95 **9133.05 ms**, wall 18.07 s, **0.89 req/s** | 32 req: p50 **15783.59 ms**, p95 **33743.76 ms**, wall 33.77 s, **0.95 req/s** | 398.47 ms |
| **8** (scaled) | p50 **2615.30 ms**, p95 **2985.47 ms** (min 2523.70) | 16 req (2 rounds): p50 **7756.69 ms**, p95 **8024.78 ms**, wall 15.78 s, **1.01 req/s** | 32 req: p50 **16728.17 ms**, p95 **33089.55 ms**, wall 33.10 s, **0.97 req/s** | 818.32 ms |

- Single warm request is ~2.6–3.0 s p50 / ~3.0–3.7 s p95 — matches OD-37's "rows stream in
  ~2–3 s" for one upload. Pool size 4 and 8 give the same total throughput (~0.9–1.0 OCR/s):
  on this shared machine the bottleneck is CPU, so more slots on one node do not add capacity
  past ~4 — which is why the rule escalates to **`add_node`** at maxSlots.
- Auto-scale hook fired on real pressure: pool 4 at 8 concurrent → `add_slot` ("saturation 1.00
  with 3 queued and size 4 < maxSlots 16 → add one warm slot", 10 s cooldown); pool 8 at 32
  concurrent → `add_slot` ("saturation 1.00 with 4 queued and size 8 < maxSlots 16"); pool 4 at
  32 concurrent showed 28 pressure events. Pool snapshot after the 32-concurrent run: job
  p50 ~4.4 s p95 ~4.8 s (pool 4), wait p95 **29.7 s** (queue wait, not OCR).
- Auto-scale rule printed by the benchmark (and by `service.scaleRuleText()`):

```
auto-scale rule (config.pool.autoscale):
  1. pressure = saturation >= 0.8 OR queueDepth > 0
  2. after 8 pressure samples (cooldown 10000 ms):
     - size < maxSlots (16) -> add_slot (one warm worker slot)
     - else queueDepth >= nodeQueueDepthThreshold (8) -> add_node (another node)
     - else hold_at_max
```

- Honest reading: with this machine's effective CPU, a single host sustains ~1 OCR job/s
  (~12 rows), so bursts beyond ~4 simultaneous uploads queue. The production answer OD-37
  asks for is the rule above: add slots up to `maxSlots`, then add API/OCR nodes; the
  synchronous request still never hangs (acquire timeout → clean 429), and rows still stream
  per-file at ~2.6–3 s when not saturated.
- Full machine-readable output of each run: `JSON_SUMMARY {...}` line from the benchmark
  (run 2026-12-15; logs kept in the card's evidence scratch outside the repo).

## 5. Dependencies (new this card)

npm (installed with `pnpm --filter @inv/core add --save-exact --offline …`; exact pins in
`packages/core/package.json` and `pnpm-lock.yaml`; Windows Defender `MpCmdRun -ScanType 3`
on each installed package directory → "found no threats"):

| Package | Version | Licence | Integrity (lockfile sha512) | Why |
|---|---|---|---|---|
| `libphonenumber-js` | 1.13.18 | **MIT** (`LICENSE`, "Copyright (c) 2016 @catamphetamine") | `sha512-2Llz3WJHYERXg0S23G9oSK2FX2eVDwjJlNiCaujI7CPedP44tFfChBv6f63hzuHQJnkIXoMOxQZ0M+XmEKjc3Q==` | ADR-011 §2: phone normalisation IN → E.164, never a model; same version the OCR spike measured |
| `pdfjs-dist` | 6.5.438 | **Apache-2.0** (`LICENSE`, "Apache License Version 2.0") | `sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==` | PDF text layer first (deterministic, no OCR) — same version the spike measured; **optional** dependency `@napi-rs/canvas` 1.2.1 (MIT, win32-x64 binary installed, not called by this module) |
| `zod` | 4.6.7 | **MIT** | already in the workspace lockfile (contracts/api/worker) | contracts.ts trust-boundary schemas; now a direct dependency of `@inv/core` (no new package) |

Binary tools — **not npm dependencies**, installed in the deployment image and pointed at by
config (`ocr.bin`, `ocr.tessdataDir`, `pdf.raster.bin`); full manifest rows with SHA-256 and
Defender scans already exist in `tests/spikes/ocr/DOWNLOADS.md` (rows 1–8):

| Tool | Version | Licence | Deployment install |
|---|---|---|---|
| **Tesseract OCR** | **5.4.0** (`tesseract v5.4.0.20240606`, leptonica 1.84.1) | **Apache-2.0** (`evidence/licences/tesseract-5.4.0-LICENSE.txt`, 202 lines) | Windows: UB-Mannheim installer `tesseract-ocr-w64-setup-5.4.0.20240606.exe` (sha256 `c885fff6…60c9`, 237.88 MB installed). Linux image: build/install Tesseract **5.4.0** from the `5.4.0` tag (or a distro package that is ≥ 5.4.0) — `apt-get install -y tesseract-ocr` on Ubuntu 24.04 gives 5.3.x, which is **not** the measured version |
| **tessdata_best** language packs | repo `main` @ 2026-12-15: `eng`, `hin`, `mar`, `guj`, `ben`, `tam`, `tel` (71.92 MB total) | **Apache-2.0** (`tessdata_best` README) | Copy the 7 `.traineddata` files into the image dir (e.g. `/usr/share/tesseract-ocr/tessdata_best`) with the SHA-256 pins in `tests/spikes/ocr/DOWNLOADS.md` rows 2–8; config `ocr.tessdataDir` points there, `ocr.languages` lists the packs (default `["eng","hin"]`; add `mar,guj,ben,tam,tel` as admin setting after accuracy review; only `eng`+`hin` were accuracy-tested) |
| **poppler-utils** (`pdftoppm`) | **24.04.0** (verified `pdftoppm version 24.04.0`; local binary is MiKTeX's poppler build) | **GPL-2.0-or-later** (poppler COPYING; confirm the Ubuntu 24.04 `poppler-utils` copyright file at image build) — separate executable invoked as a subprocess, not linked into product code; **licence review before shipping the image** | `apt-get install -y poppler-utils` (Ubuntu 24.04 ships poppler 24.04) or `pdf_tools`; config `pdf.raster.bin: "pdftoppm"` |

Example deployment steps (documentation only — no infra file was changed on this card):

```dockerfile
# Debian/Ubuntu image, Node 24 runtime
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils ca-certificates curl && rm -rf /var/lib/apt/lists/*
# Tesseract 5.4.0: build from https://github.com/tesseract-ocr/tesseract/archive/refs/tags/5.4.0.tar.gz
#   (or install a pinned 5.4.0 package) into /usr/local/bin/tesseract
# tessdata_best: copy the 7 pinned files into /usr/share/tesseract-ocr/tessdata_best
# service config: ocr.bin=/usr/local/bin/tesseract, ocr.tessdataDir=/usr/share/tesseract-ocr/tessdata_best,
#                 pdf.raster.bin=/usr/bin/pdftoppm, ocr.languages=["eng","hin"]
```

Dependency record rows appended to `tooling/DOWNLOADS.md` (§ "EXT-1 import-extract").

### Test + CI tool setup (AUD3-FIX-A / AUD3-03)

A clean checkout has no OCR binaries and no `tessdata_best`, so `accuracy.test.ts` and
`crash-safety.test.ts` failed on a fresh clone (`tessdata_best directory not found`). The CI
`unit` job now installs the measured tools before the tests and `tooling/ocr-tools/setup.mjs`
provisions the pinned tessdata:

- `node tooling/ocr-tools/setup.mjs` — downloads the 7 `tessdata_best` packs from
  tesseract-ocr/tessdata_best @ `e12c65a915945e4c28e237a9b52bc4a8f39a0cec` into
  `tests/spikes/ocr/tools/tessdata_best` (or `--dest <dir>`), verifies every SHA-256 pin and
  writes `configs/tsv`; idempotent, fail-closed on a hash mismatch; `--check` verifies only.
  Pins are recorded in `tooling/DOWNLOADS.md` § "AUD3-FIX-A — OCR tools for the CI unit job"
  (rows 32–34).
- CI `unit` job: `apt-get install poppler-utils` + Tesseract 5.4.0 built from the pinned source
  tarball into `/usr/local/bin/tesseract`, then `node tooling/ocr-tools/setup.mjs`, then
  `pnpm test:unit` and the turbo test step.
- Local fresh checkout: `node tooling/ocr-tools/setup.mjs`, then `pnpm --dir packages/core test`
  (Tesseract 5.4.0 + `pdftoppm` installed, as for the deployment image).
- `test-support.ts` resolves the tools from fixed paths (no env read): tesseract
  `C:/Program Files/Tesseract-OCR/tesseract.exe` → `/usr/bin/tesseract` →
  `/usr/local/bin/tesseract`; tessdata `tests/spikes/ocr/tools/tessdata_best` →
  `C:/Program Files/Tesseract-OCR/tessdata_best` → `/usr/share/tesseract-ocr/tessdata_best`;
  pdftoppm `C:/Program Files/MiKTeX/miktex/bin/x64/pdftoppm.exe` → `/usr/bin/pdftoppm` →
  `/usr/local/bin/pdftoppm`.

## 6. Hook exposed for P6-23 (guest import wiring)

No `apps/api` route, no DB schema, no guest module was touched (as the card requires). P6-23
calls the module through `@inv/core` (or the module index):

```ts
import { createImportExtractService } from '@inv/core';
const extraction = createImportExtractService(adminSettingOverrides); // once at boot
await extraction.warmup();                                           // before first host request
// POST /v1/events/{eventId}/imports/{batchId}/start (or worker job `imports.parse` / `ai.extract-guests`):
const result = await extraction.extractInstant({ buffer, filename: file.name });
// or stream rows into the review grid:
for await (const event of extraction.extractStream({ buffer, filename })) { /* row | complete */ }
await extraction.shutdown();
```

P6-23's job then stages `result.rows` into `import_rows` (with `result.needsReview`,
`documentClass`, `issues`, `counts`, `sourceLine`/`page`/`lineIndex` as source span; ADR-011
§4 staging only — the host review grid and `commit` remain the only path into `guests`),
publishes `ai.extraction_completed` / `ai.extraction_failed` (names exported as
`IMPORT_EXTRACT_EVENT_NAMES`), enforces its own policy/quota/flags, and passes the admin
settings (caps, timeouts, OCR languages, binary paths, pool policy) as config overrides (R-1).

## 7. Gates (2026-12-15; re-run 2026-12-16 after AUD3-FIX-C2 hardening, round 2)

| Gate | Result |
|---|---|
| `pnpm boundary` | **PASS** — no dependency violations found (226 modules / 752 deps at this run; counts move with other cards in the shared checkout) |
| `pnpm config:check` | **PASS** — env reads declared, registry/seed agree, no literal user-facing string (193 source files, **0 keyed env reads in module**) |
| `python -I tools/xref_check.py` | **PASS — 0 errors** (2026-12-16 round-2 working tree) |
| `pnpm --dir packages/core test` | **PASS** — 14 files, 111 tests, 14.81 s standalone (20.16 s inside turbo; includes real OCR accuracy + crash-safety + warmup fail-closed) |
| `pnpm turbo typecheck lint test --force --concurrency=4 --filter=@inv/core` | **PASS** — 4/4 tasks successful, 0 cached, 25.1 s (2026-12-16 round 2). The unfiltered `pnpm turbo typecheck lint test --force --concurrency=4` aborts at 5/18 tasks on `@inv/contracts#test` alone (`src/events.test.ts:141`, 1 failed / 36 passed — an untracked test vs the uncommitted `templateId` change in `packages/contracts/src/schemas/events.ts`, foreign card P6-04, not this module) |
| `pnpm license:check` | **PASS** — every licence on the allowlist (17 expressions, 648 packages); our packages are MIT / Apache-2.0 |
| `prettier --check` on module + doc | **PASS** — all matched files use Prettier code style |

## 8. Honest limits

- Golden set is the OCR-SPIKE-1 synthetic set (6 samples × 12 rows, one synthetic Devanagari
  font, one scripted handwriting font) — not real scans or real handwriting. OD-34's 98 % gate
  is enforced on this set; widening the set is the `docs/ai/AI_EVALUATION.md` §2 work.
- Only `eng`+`hin` were accuracy-tested; `mar`, `guj`, `ben`, `tam`, `tel` packs are installed
  (SHA-256 recorded in the spike manifest) but not accuracy-tested — add them to
  `ocr.languages` only after a golden run.
- Handwritten-class documents are **flagged for host review**, not solved: no AI fallback is
  built (OQ-08 no-AI default; Q-P5-3 cap undecided — no number invented).
- The auto-scale hook emits `add_slot` / `add_node` signals and metrics; the actual slot
  addition / node launch is the orchestrator's action (not implemented here).
- Benchmark numbers were taken on a shared 16-logical-CPU Windows machine with variable
  background load; single-image latency is stable (~2.6–3.1 s p50) but concurrency figures
  spread. They are pasted as measured, not best-of.
- `pdftoppm` (poppler) is GPL-2.0-or-later invoked as a separate executable; confirm the
  licence position for the deployment image before shipping it (noted in §5).
- `pnpm config:check` matches keyed `process.env` reads only; it cannot see computed or
  spread access. The module's only environment access is the config-driven allow-list in
  `env.ts` / `ocr-worker.mjs` / `ocr-pool.ts` (`subprocess.envAllowList`), reviewed as
  data — not a keyed read. A spread guard in `tooling/config-check` is a separate tooling
  follow-up.
- AUD3-FIX-C2 hardening (AUD3-07): #1 subprocess env narrowed to `subprocess.envAllowList`
  (the forked OCR worker process itself, the Tesseract child plus `OMP_THREAD_LIMIT`, and
  `pdftoppm`); #2 warm-up fails closed (`worker_init_failed`) on a missing binary or
  tessdata dir; #3 failed slot replacement retried with backoff + re-attempted on the next
  request (including while a replacement attempt is in flight), with `deadSlots` /
  `replacementFailures` in the snapshot and metrics; #4 remaining literal caps moved into
  config (`caps.filenameMaxLength`, `caps.contentTypeMaxLength`,
  `pdf.raster.maxBufferBytes`, `ocr.errorMessageMaxChars`, `pool.recentSampleCap`,
  `pool.replacement`).
