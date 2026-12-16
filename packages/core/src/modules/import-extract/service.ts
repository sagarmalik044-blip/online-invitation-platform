/**
 * Import-extract service: the request-scoped instant path (OD-37) and the streaming path.
 *
 * `createImportExtractService()` builds one long-lived service per process (P6-23 wires it
 * at API/worker boot), owning the pre-warmed OCR pool. Every call to `extractInstant` /
 * `extractStream` is request-scoped: its own temp directory, its own deadline, its own
 * dedupe set and its own row buffer. Nothing from request A is reachable from request B.
 *
 * Pipeline (OD-34, ADR-011 §2 deterministic first — no LLM, no network call):
 *   validate caps → PDF text layer (pdfjs) → rasterise + Tesseract OCR fallback →
 *   skew-aware line geometry → phone regex + libphonenumber-js (IN → E.164) →
 *   name/persons rules → dedupe → typed rows + needsReview.
 *
 * The hook P6-23 uses:
 *   const svc = createImportExtractService(configOverrides);
 *   await svc.warmup();                          // at boot, before the first host request
 *   const result = await svc.extractInstant({ buffer, filename });   // one request
 *   for await (const ev of svc.extractStream({ buffer, filename })) { ... } // rows as parsed
 *   await svc.shutdown();
 * P6-23 stages `result.rows` into `import_rows` and only the host commit writes guests
 * (ADR-011 §4: staging, never direct writes).
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { MetricsSink } from '../../kernel/metrics.ts';
import { AppError } from '../../kernel/result.ts';
import type { DeepPartial, ExtractionConfig } from './config.ts';
import { resolveExtractionConfig } from './config.ts';
import type {
  DocumentClass,
  DocumentIssueCode,
  ExtractStreamEvent,
  ExtractedRow,
  ExtractionInput,
  ExtractionIssueCode,
  ExtractionResult,
  ExtractionSummary,
} from './contracts.ts';
import { ExtractionResultSchema, extractionInputSchema } from './contracts.ts';
import {
  engineUnavailable,
  payloadTooLarge,
  unsupportedMediaType,
  validationFailed,
} from './errors.ts';
import type { CompiledRules, ParsedFields } from './fields.ts';
import { compileRules, parseLine } from './fields.ts';
import type { TextLine } from './geometry.ts';
import { itemsToLines } from './geometry.ts';
import type {
  OcrExecutionResult,
  OcrPool,
  OcrRunner,
  OcrWordBox,
  PoolSnapshot,
  ScaleSignal,
} from './ocr-pool.ts';
import { createOcrPool, createTesseractWorkerFactory, describeScaleRule } from './ocr-pool.ts';
import { extractTextLayerPage, openPdf, rasterisePdfPage } from './pdf.ts';

export type DetectedKind = 'pdf' | 'png' | 'jpeg';

export interface ImportExtractServiceOptions {
  /** Test/alternate-engine seam. Default: the pre-warmed Tesseract child-process pool. */
  readonly runner?: OcrRunner;
  readonly metrics?: MetricsSink;
  readonly onScaleSignal?: (signal: ScaleSignal) => void;
}

export interface ImportExtractService {
  readonly config: ExtractionConfig;
  /** One request, all rows back synchronously (the host never sees a queue). */
  extractInstant(input: ExtractionInput): Promise<ExtractionResult>;
  /** Rows as they are parsed, then one `complete` summary. */
  extractStream(input: ExtractionInput): AsyncGenerator<ExtractStreamEvent, void, void>;
  /** Start and warm the pool before the first host request (call at boot). */
  warmup(): Promise<void>;
  /** Stop every worker process. */
  shutdown(): Promise<void>;
  /** Pool saturation/queue snapshot for observability (null when a custom runner is used). */
  poolSnapshot(): PoolSnapshot | null;
  /** The documented auto-scale rule text. */
  scaleRuleText(): string;
}

function hexToBytes(hex: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i + 1 < hex.length; i += 2) {
    const byte = Number.parseInt(hex.slice(i, i + 2), 16);
    if (Number.isNaN(byte)) {
      throw new TypeError('Invalid hex signature in import-extract config');
    }
    bytes.push(byte);
  }
  return bytes;
}

function matchesSignature(buffer: Uint8Array, hex: string): boolean {
  const signature = hexToBytes(hex);
  if (signature.length === 0 || buffer.length < signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (buffer[i] !== signature[i]) return false;
  }
  return true;
}

/** Validate extension, caps and magic bytes; the magic bytes decide the format. */
export function detectFormat(
  buffer: Uint8Array,
  filename: string,
  config: ExtractionConfig,
): DetectedKind {
  const ext = path.extname(filename).toLowerCase();
  if (!config.formats.allowedExtensions.includes(ext)) {
    throw unsupportedMediaType('That file type is not allowed.', {
      extension: ext.length > 0 ? ext : '(none)',
    });
  }
  const expected = config.formats.extensionKinds[ext];
  if (expected === undefined) {
    throw unsupportedMediaType('That file type is not allowed.', { extension: ext });
  }
  if (buffer.byteLength === 0) {
    throw validationFailed('The file is empty.', { reason: 'empty_file' });
  }
  if (buffer.byteLength > config.caps.maxBytes) {
    throw payloadTooLarge('The file is larger than the allowed size.', {
      maxBytes: config.caps.maxBytes,
      bytes: buffer.byteLength,
    });
  }
  const order: readonly DetectedKind[] = ['pdf', 'png', 'jpeg'];
  let detected: DetectedKind | null = null;
  for (const kind of order) {
    if (matchesSignature(buffer, config.formats.signaturesHex[kind])) {
      detected = kind;
      break;
    }
  }
  if (detected === null) {
    throw validationFailed('The file content does not match a supported format.', {
      reason: 'unrecognised_file_signature',
    });
  }
  if (detected !== expected) {
    throw validationFailed('The file extension does not match its content.', {
      reason: 'extension_mismatch',
    });
  }
  return detected;
}

function requestTimeoutError(): AppError {
  return engineUnavailable('Extraction timed out. Please try again.', {
    timedOut: true,
    details: { reason: 'request_timeout' },
  });
}

function withDeadline<T>(operation: Promise<T>, deadlineAt: number): Promise<T> {
  const remainingMs = deadlineAt - performance.now();
  if (remainingMs <= 0) return Promise.reject(requestTimeoutError());
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(requestTimeoutError());
    }, remainingMs);
    operation.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function recogniseImage(
  runner: OcrRunner,
  imagePath: string,
  deadlineAt: number,
): Promise<OcrExecutionResult> {
  try {
    return await withDeadline(runner.recognize(imagePath), deadlineAt);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw engineUnavailable('The OCR engine failed.', {
      details: { reason: 'ocr_runner_error' },
      cause: error,
    });
  }
}

interface PipelineDeps {
  readonly config: ExtractionConfig;
  readonly rules: CompiledRules;
  readonly runner: OcrRunner;
}

interface ParsedCandidate {
  readonly page: number;
  readonly lineIndex: number;
  readonly lineConf: number;
  readonly fields: ParsedFields;
}

async function* runDocument(
  input: ExtractionInput,
  deps: PipelineDeps,
  tempDir: string,
  deadlineAt: number,
): AsyncGenerator<ExtractStreamEvent, void, void> {
  const { config, rules, runner } = deps;
  const format = detectFormat(input.buffer, input.filename, config);

  interface PageLines {
    readonly page: number;
    readonly source: 'text_layer' | 'ocr';
    readonly lines: readonly TextLine[];
  }
  const pages: PageLines[] = [];
  const docIssues = new Set<DocumentIssueCode>();
  let pageCount = 1;
  let textLayerPages = 0;
  let ocrPages = 0;
  let wordConfSum = 0;
  let wordConfCount = 0;

  const addWords = (items: readonly OcrWordBox[]): void => {
    for (const item of items) {
      wordConfSum += item.conf;
      wordConfCount += 1;
    }
  };

  if (format === 'pdf') {
    const opened = await withDeadline(openPdf(input.buffer), deadlineAt);
    try {
      pageCount = opened.doc.numPages;
      if (!Number.isInteger(pageCount) || pageCount < 1) {
        throw validationFailed('The PDF has no readable pages.', { reason: 'empty_pdf' });
      }
      if (pageCount > config.caps.maxPages) {
        throw payloadTooLarge('The PDF has too many pages.', {
          maxPages: config.caps.maxPages,
          pages: pageCount,
        });
      }
      let pdfPath: string | null = null;
      try {
        for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
          const textDeadline = Math.min(
            deadlineAt,
            performance.now() + config.timeouts.pdfTextLayerMs,
          );
          const page = await withDeadline(opened.doc.getPage(pageNumber), textDeadline);
          const textPage = await withDeadline(extractTextLayerPage(page, config), textDeadline);
          if (textPage.chars >= config.pdf.textLayer.minCharsPerPage) {
            textLayerPages += 1;
            pages.push({
              page: pageNumber,
              source: 'text_layer',
              lines: itemsToLines(textPage.items, { source: 'text_layer' }, config),
            });
            continue;
          }
          if (pdfPath === null) {
            pdfPath = path.join(tempDir, 'input.pdf');
            await writeFile(pdfPath, input.buffer);
          }
          const pngPath = await withDeadline(
            rasterisePdfPage(pdfPath, pageNumber, path.join(tempDir, `page-${pageNumber}`), config),
            deadlineAt,
          );
          const ocr = await recogniseImage(runner, pngPath, deadlineAt);
          ocrPages += 1;
          addWords(ocr.items);
          pages.push({
            page: pageNumber,
            source: 'ocr',
            lines: itemsToLines(ocr.items, { source: 'image' }, config),
          });
        }
      } catch (error) {
        if (error instanceof AppError) throw error;
        throw validationFailed('The PDF file could not be read.', { reason: 'invalid_pdf' }, error);
      }
    } finally {
      try {
        await opened.destroy();
      } catch {
        // pdf.js cleanup failure must not mask the request outcome
      }
    }
  } else {
    const extension = format === 'png' ? 'png' : 'jpg';
    const imagePath = path.join(tempDir, `input.${extension}`);
    await writeFile(imagePath, input.buffer);
    const ocr = await recogniseImage(runner, imagePath, deadlineAt);
    ocrPages = 1;
    addWords(ocr.items);
    pages.push({
      page: 1,
      source: 'ocr',
      lines: itemsToLines(ocr.items, { source: 'image' }, config),
    });
  }

  const candidates: ParsedCandidate[] = [];
  let candidateRows = 0;
  let validPhones = 0;
  let ocrCandidateRows = 0;
  let ocrValidPhones = 0;
  for (const pageLines of pages) {
    let lineIndex = 0;
    for (const line of pageLines.lines) {
      const currentIndex = lineIndex;
      lineIndex += 1;
      const fields = parseLine(line.text, config, rules);
      if (fields === null) continue;
      candidates.push({
        page: pageLines.page,
        lineIndex: currentIndex,
        lineConf: line.conf,
        fields,
      });
      candidateRows += 1;
      if (fields.phoneE164 !== null) validPhones += 1;
      if (pageLines.source === 'ocr') {
        ocrCandidateRows += 1;
        if (fields.phoneE164 !== null) ocrValidPhones += 1;
      }
    }
  }
  if (candidateRows > config.caps.maxRows) {
    throw payloadTooLarge('The file has too many rows.', {
      maxRows: config.caps.maxRows,
      candidateRows,
    });
  }

  const meanWordConfidence = wordConfCount === 0 ? 1 : wordConfSum / wordConfCount;
  const validPhoneRatio = ocrCandidateRows === 0 ? 0 : ocrValidPhones / ocrCandidateRows;
  const handwrittenRule = config.classification.handwritten;
  const handwritten =
    ocrPages > 0 &&
    ocrCandidateRows >= handwrittenRule.minCandidateRows &&
    (validPhoneRatio < handwrittenRule.minValidPhoneRatio ||
      meanWordConfidence < handwrittenRule.minMeanWordConfidence);
  if (handwritten) docIssues.add('handwritten_suspected');

  const seen = new Set<string>();
  let duplicatesRemoved = 0;
  const rows: ExtractedRow[] = [];
  for (const candidate of candidates) {
    const key = candidate.fields.phoneE164 ?? candidate.fields.phoneRaw;
    if (config.dedupe.enabled && key.length > 0) {
      if (seen.has(key)) {
        duplicatesRemoved += 1;
        continue;
      }
      seen.add(key);
    }
    const issues: ExtractionIssueCode[] = [];
    if (candidate.fields.name === null) issues.push('name_missing');
    if (candidate.fields.phoneE164 === null) issues.push('phone_invalid');
    if (handwritten) {
      issues.push('handwritten_suspected');
    } else if (candidate.lineConf < config.classification.row.minConfidence) {
      issues.push('low_confidence');
    }
    const confidence = Math.min(1, Math.max(0, candidate.lineConf));
    const row: ExtractedRow = {
      name: candidate.fields.name,
      phoneE164: candidate.fields.phoneE164,
      phoneRaw: candidate.fields.phoneRaw,
      persons: candidate.fields.persons,
      confidence,
      issues,
      sourceLine: candidate.fields.rawLine,
      page: candidate.page,
      lineIndex: candidate.lineIndex,
      needsReview: issues.length > 0 || handwritten,
    };
    rows.push(row);
    yield { kind: 'row', row };
  }

  if (rows.length === 0) docIssues.add('no_rows_found');
  const documentClass: DocumentClass = handwritten
    ? 'handwritten_suspected'
    : textLayerPages > 0 && ocrPages === 0
      ? 'text_layer_pdf'
      : 'ocr';
  const summary: ExtractionSummary = {
    needsReview: handwritten || rows.length === 0 || rows.some((row) => row.needsReview),
    documentClass,
    issues: [...docIssues],
    counts: {
      pages: pageCount,
      textLayerPages,
      ocrPages,
      candidateRows,
      validPhones,
      rows: rows.length,
      duplicatesRemoved,
    },
  };
  yield { kind: 'complete', summary };
}

/**
 * Create one extraction service. `overrides` are admin-settings-shaped partial config
 * values (R-1); the defaults live in `default-config.json`.
 */
export function createImportExtractService(
  overrides: DeepPartial<ExtractionConfig> = {},
  options: ImportExtractServiceOptions = {},
): ImportExtractService {
  const config = resolveExtractionConfig(overrides);
  const rules = compileRules(config);
  const inputSchema = extractionInputSchema(config.caps);

  let pool: OcrPool | null = null;
  let runner: OcrRunner;
  if (options.runner !== undefined) {
    runner = options.runner;
  } else {
    const factory = createTesseractWorkerFactory({
      ocr: config.ocr,
      warmup: config.pool.warmup,
      ocrJobMs: config.timeouts.ocrJobMs,
      workerStartMs: config.timeouts.workerStartMs,
      envAllowList: config.subprocess.envAllowList,
      errorMessageMaxChars: config.ocr.errorMessageMaxChars,
    });
    pool = createOcrPool({
      size: config.pool.size,
      maxQueue: config.pool.maxQueue,
      acquireTimeoutMs: config.timeouts.poolAcquireMs,
      jobTimeoutMs: config.timeouts.ocrJobMs,
      recentSampleCap: config.pool.recentSampleCap,
      replacementRetry: config.pool.replacement,
      autoscale: config.pool.autoscale,
      factory,
      ...(options.metrics === undefined ? {} : { metrics: options.metrics }),
      ...(options.onScaleSignal === undefined ? {} : { onScaleSignal: options.onScaleSignal }),
    });
    runner = pool;
  }

  let startPromise: Promise<void> | null = null;

  const ensureStarted = (): Promise<void> => {
    if (startPromise === null) {
      startPromise =
        pool === null
          ? Promise.resolve()
          : pool.start().catch((error: unknown) => {
              startPromise = null;
              throw error;
            });
    }
    return startPromise;
  };

  const deps: PipelineDeps = { config, rules, runner };

  async function* extractStream(
    input: ExtractionInput,
  ): AsyncGenerator<ExtractStreamEvent, void, void> {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      throw validationFailed('The extraction input is invalid.', {
        fields: parsed.error.issues.map((issue) => issue.path.join('.')),
      });
    }
    const validInput = parsed.data;
    detectFormat(validInput.buffer, validInput.filename, config);
    await ensureStarted();
    const deadlineAt = performance.now() + config.timeouts.requestMs;
    const tempDir = await mkdtemp(path.join(tmpdir(), 'ih-extract-'));
    try {
      yield* runDocument(validInput, deps, tempDir, deadlineAt);
    } finally {
      try {
        await rm(tempDir, { recursive: true, force: true });
      } catch {
        // temp cleanup failure is not a request failure
      }
    }
  }

  async function extractInstant(input: ExtractionInput): Promise<ExtractionResult> {
    const rows: ExtractedRow[] = [];
    let summary: ExtractionSummary | null = null;
    for await (const event of extractStream(input)) {
      if (event.kind === 'row') rows.push(event.row);
      else summary = event.summary;
    }
    if (summary === null) {
      throw engineUnavailable('The extraction produced no result.', {
        details: { reason: 'missing_summary' },
      });
    }
    return ExtractionResultSchema.parse({ ...summary, rows });
  }

  return {
    config,
    extractInstant,
    extractStream,
    warmup: async () => {
      await ensureStarted();
    },
    shutdown: async () => {
      startPromise = null;
      if (pool !== null) await pool.dispose();
      else await runner.dispose();
    },
    poolSnapshot: () => (pool === null ? null : pool.snapshot()),
    scaleRuleText: () => describeScaleRule(config.pool.autoscale),
  };
}

/** Re-exported here so a caller can type its own OCR seam without an extra import path. */
export type { OcrExecutionResult, OcrRunner, PoolSnapshot, ScaleSignal };
