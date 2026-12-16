# `import-extract` — guest-list extraction module

Card EXT-1 (`t_65ba3a22`) · owner `ih-ai` · ADR-004 module boundary · OD-34 (no-AI first,
98 % gate, traceable) · OD-37 (instant host result, no queue UI, no other tenant's data).

Pure product module: typed input (PDF / PNG / JPEG bytes + filename) → deterministic rules
pipeline → typed rows `{name, phoneE164, phoneRaw, persons, confidence, issues, sourceLine,
page, lineIndex, needsReview}` + a summary `{needsReview, documentClass, issues, counts}`.
**No LLM, no network call.** Staging into `import_rows` and the guest commit belong to the
P6-23 wiring (ADR-011 §4: this module never writes anywhere).

## Pipeline

1. **Validate** — extension allow-list, empty/size caps, magic bytes decide the format
   (extension mismatch is rejected).
2. **PDF text layer first** (`pdfjs-dist` legacy build) — a page with ≥ `minCharsPerPage`
   text-layer characters is used directly (no OCR call; sample a = 100 %, 0 OCR pages).
3. **Rasterise + OCR fallback** — `pdftoppm` (poppler) at `dpi` for scanned pages, then
   the pre-warmed Tesseract pool (`tesseract` CLI + `tessdata_best`).
4. **Skew-aware line geometry** — median dy/dx slope from horizontally adjacent word boxes,
   shear y, cluster into lines, join left → right.
5. **Phone regex → `libphonenumber-js` (region `IN`) → E.164** — patterns and lengths are
   config; an invalid phone stays as a row with `phoneE164: null` + `phone_invalid`.
6. **Name / persons rules** — strip serials/bullets/separators, reject digits and header
   words; persons = parenthesised or trailing count in `persons.min..max`.
7. **Dedupe** — by E.164 or raw phone (config `dedupe.enabled`).
8. **Handwritten-class flag** — on the OCR path, when candidate rows ≥ `minCandidateRows`
   and (valid-phone ratio < `minValidPhoneRatio` OR mean word confidence <
   `minMeanWordConfidence`): `documentClass = 'handwritten_suspected'` and **every row**
   gets `handwritten_suspected` + `needsReview: true` — no auto-extract.

## Config (R-1: every threshold/rule is data)

`default-config.json` is validated by `ExtractionConfigSchema` (`config.ts`). The P6-23
wiring passes admin-setting overrides to `createImportExtractService(overrides)` — nothing
in the algorithm is a literal threshold. Sections: `caps` (maxBytes, maxPages, maxRows,
filenameMaxLength, contentTypeMaxLength), `formats` (allowed extensions, extension→kind map,
magic-byte signatures), `timeouts` (requestMs, ocrJobMs, poolAcquireMs, pdfTextLayerMs,
pdfRasterMs, workerStartMs), `pdf` (textLayer, raster), `ocr` (bin, tessdataDir, languages,
psm, ompThreadLimit, extraArgs, maxStdoutBytes, errorMessageMaxChars, inputErrorPattern),
`subprocess` (envAllowList — the only environment variables used for the OCR worker process
and forwarded to the external Tesseract/`pdftoppm` child processes; configuration is never
read from the environment),
`geometry` (skew + line clustering factors), `phone` (country, countryCode, nationalLength,
trunkPrefix, regex, regexFlags, garbledRegex, minGarbledDigits), `name` (maxLength,
stripIterations, headerWords, patterns), `persons` (min, max, regexes), `dedupe`,
`classification` (handwritten + row minConfidence), `pool` (size, maxQueue,
recentSampleCap, warmup, replacement retry backoff, autoscale).

## Instant path (OD-37)

```ts
const service = createImportExtractService(adminOverrides); // once per process (P6-23 wiring)
await service.warmup();                                    // at boot: fork + warm the pool
const result = await service.extractInstant({ buffer, filename }); // one request, all rows
for await (const event of service.extractStream({ buffer, filename })) { ... } // rows as parsed
await service.shutdown();
```

- **Pre-warmed pool** (`ocr-pool.ts` + `ocr-worker.mjs`): `pool.size` long-lived child
  processes forked at `warmup()`, each runs a tiny warm-up OCR pass so the tesseract
  binary and tessdata packs are in the OS page cache before the first host request. The
  Tesseract CLI has no daemon mode; the worker process is the kept-warm unit.
  **Warm-up fails closed**: a missing binary or missing tessdata pack makes the worker
  answer `ready ok:false` and `warmup()` (and an unwarmed first request) rejects with
  retryable `DEPENDENCY_UNAVAILABLE` (`details.reason = 'worker_init_failed'`) — a
  misconfigured deploy cannot boot silently.
- **Narrow environment**: the OCR worker process is forked with only the variables listed
  in `subprocess.envAllowList` (PATH, SystemRoot, TEMP/TMP/TMPDIR, HOME, locale,
  LD_LIBRARY_PATH, XDG_*, fontconfig, TESSDATA_PREFIX); the Tesseract child it spawns gets
  the same allow-list plus `OMP_THREAD_LIMIT` (from `ocr.ompThreadLimit`), and `pdftoppm`
  gets the allow-list — none of them inherits the API's `DATABASE_URL`/`AUTH_SECRET`/
  `VALKEY_URL`. The module reads no environment variable for configuration.
- **Bounded concurrency**: `pool.size` jobs in flight; queue up to `pool.maxQueue`. Queue
  full → immediate `RATE_LIMITED` (429, `retryAfterSeconds`); queued longer than
  `timeouts.poolAcquireMs` → same clean retryable error. Never a hang, never a queue UI.
- **Hard timeouts**: `timeouts.requestMs` covers the whole request (504 retryable);
  `timeouts.ocrJobMs` kills the worker, replaces the slot and fails the job with 504.
  A failed slot replacement is retried with exponential backoff (`pool.replacement`) and
  re-attempted on the next request — pool capacity never shrinks permanently; dead slots
  and replacement failures are visible in `poolSnapshot()` (`deadSlots`,
  `replacementFailures`) and metrics.
- **Streaming**: `extractStream()` yields `{kind:'row', row}` per parsed row and one
  `{kind:'complete', summary}`; `extractInstant()` consumes the same generator.
- **Isolation**: every request has its own temp dir, deadline, dedupe set and row buffer;
  the pool carries only job ids + image paths and keeps nothing after a job settles.
  Concurrent requests cannot see one another's rows (tested).
- **Idempotent**: the same bytes + config give the same rows and summary (tested).

### Auto-scale hook

`service.poolSnapshot()` returns `{size, inFlight, available, deadSlots, queueDepth,
saturation, completed, failed, rejected, pressureEvents, replacementFailures, waitMsP50/P95,
jobMsP50/P95}` and the pool emits metrics (`POOL_METRICS`: `import_extract_pool_saturation`,
`…_queue_depth`, `…_in_flight`, `…_available`, `…_dead_slots`, `…_size`,
`import_extract_pool_wait_ms`, `import_extract_ocr_job_ms`, counters
`…_completed/failed/rejected`, `import_extract_pool_slot_replacement_failures`,
`import_extract_pool_scale_signal`) through the kernel `MetricsSink`.
`evaluateScaleRule(snapshot, policy, nowMs, lastSignalAtMs)` is the documented rule;
`onScaleSignal(signal)` receives `{action: 'add_slot' | 'add_node', reason, snapshot}`:

1. pressure = `saturation >= saturationHighWatermark` OR `queueDepth > 0`;
2. after `pressureSamplesToSignal` pressure samples (cooldown `signalCooldownMs`):
   - `size < maxSlots` → **`add_slot`** (one more warm worker slot on this node);
   - else `queueDepth >= nodeQueueDepthThreshold` → **`add_node`** (another node);
   - else `hold_at_max`.

`describeScaleRule(policy)` prints the same text; the benchmark prints it too.

## Failure modes (all `AppError`, `packages/contracts/src/errors.ts`)

| Situation | Code | Retryable |
|---|---|---|
| Unsupported extension / type | `UNSUPPORTED_MEDIA_TYPE` (415) | no |
| Empty file, bad signature, extension mismatch, corrupt/truncated PDF or image | `VALIDATION_FAILED` (400) | no |
| File over `caps.maxBytes`, pages over `caps.maxPages`, rows over `caps.maxRows` | `PAYLOAD_TOO_LARGE` (413) | no |
| Pool queue full / acquire timeout | `RATE_LIMITED` (429) | **yes** (`retryAfterSeconds`) |
| Request timeout, OCR job timeout, engine/worker failure, engine not installed, warm-up failed | `DEPENDENCY_UNAVAILABLE` (503; **504** for timeouts) | **yes** |

## Folder contract (ADR-004 / DEVELOPMENT_STANDARDS §2)

`index.ts` (only public surface) · `contracts.ts` (zod schemas) · `config.ts` +
`default-config.json` · `errors.ts` · `events.ts` (pure module publishes none; names the
P6-23 events) · `policy.ts` (caller authorizes; owns no resource) · `service.ts` pipeline +
service · `geometry.ts` · `fields.ts` · `pdf.ts` · `env.ts` (narrow subprocess environment) ·
`ocr-pool.ts` + `ocr-worker.mjs` · `test-support.ts` (local tool/golden resolver for tests
and the benchmark) · `bench/benchmark.ts` · `*.test.ts` · this README.

Deviations, recorded: no `repo.ts` (the module owns no table and performs no data access —
it is a pure capability); no `contracts.ts` re-export into `packages/contracts` yet (that
happens with the P6-23 endpoint contract); `service.ts` plays the `service.ts` role of the
folder contract.

## Tests

- `fields.test.ts`, `geometry.test.ts`, `config.test.ts`, `env.test.ts` — rules, geometry
  units and the narrow environment allow-list (child subprocess + forked OCR worker).
- `pool.test.ts` — bounded concurrency, overload fail-fast (429), job timeout (504) +
  worker replacement, failed-replacement retry/backoff + dead-slot re-attempt, auto-scale
  signals, metrics, concurrency isolation.
- `service.test.ts` — request isolation (16 concurrent), idempotency, streaming, timeout,
  validation failures, handwritten flag, warmup fail-closed (missing binary).
- `accuracy.test.ts` — golden set `tests/golden/import-extract/` (6 synthetic samples):
  **OD-34 gate: a–e combined 99.17 % (119/120), name 98.33 %, phone 100 %, persons 100 %**;
  f handwritten → `needsReview` on every row (no auto-extract); warmup fail-closed on a
  missing tessdata directory.
- `crash-safety.test.ts` — truncated PDF/JPEG, corrupt PNG, empty JPEG body; clean
  `AppError`, worker stays healthy, next real request succeeds.

Run: `pnpm --dir packages/core test` or `pnpm --dir packages/core exec vitest run
src/modules/import-extract/accuracy.test.ts`. On a fresh checkout run
`node tooling/ocr-tools/setup.mjs` first: it downloads the pinned `tessdata_best` packs
(SHA-256-verified) into the path `test-support.ts` resolves; Tesseract 5.4.0 and `pdftoppm`
must be installed (CI's `unit` job installs both — AUD3-FIX-A).

## Deployment note

Tesseract and `pdftoppm` are **system binaries**, not npm packages. The deployment image
must install Tesseract 5.4.0 + the pinned `tessdata_best` packs and poppler-utils
(`pdftoppm`), and the service config points at them (`ocr.bin`, `ocr.tessdataDir`,
`pdf.raster.bin`). Install instructions and dependency records: `docs/ai/IMPORT-EXTRACT.md`.
