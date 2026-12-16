/**
 * Import-extract configuration (R-1: every threshold and rule is a setting, never a
 * literal in the algorithm).
 *
 * On this card the setting store is this module's default config file plus the
 * `overrides` a caller (P6-23, the import wiring) passes in from admin settings later.
 * The algorithm never reads the wall clock, never reads configuration from the
 * environment and never mutates a config object: `resolveExtractionConfig()` returns a
 * fresh, validated copy. (The only environment use is the narrow allow-list in
 * `subprocess.envAllowList`, used for the OCR worker process and forwarded to the external
 * OCR/PDF subprocesses — see `env.ts`.)
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';

const CsvStringList = z.array(z.string().min(1)).min(1);

const SkewSchema = z.object({
  minPairs: z.number().int().min(1),
  minPairHorizontalGapFactor: z.number().nonnegative(),
  overlapSlackPx: z.number().nonnegative(),
  dySlackDxFactor: z.number().nonnegative(),
  dySlackHeightFactor: z.number().nonnegative(),
  maxAbsSlope: z.number().positive(),
  deadbandSlope: z.number().nonnegative(),
});

const NamePatternsSchema = z.object({
  leadingBullets: z.string().min(1),
  leadingSerial: z.string().min(1),
  leadingSerialSpace: z.string().min(1),
  trailingSeparators: z.string().min(1),
  edgeQuotes: z.string().min(1),
});

export const ExtractionConfigSchema = z.object({
  version: z.literal(1),
  caps: z.object({
    maxBytes: z.number().int().positive(),
    maxPages: z.number().int().positive(),
    maxRows: z.number().int().positive(),
    filenameMaxLength: z.number().int().positive(),
    contentTypeMaxLength: z.number().int().positive(),
  }),
  formats: z.object({
    allowedExtensions: CsvStringList,
    extensionKinds: z.record(z.string().min(1), z.enum(['pdf', 'png', 'jpeg'])),
    signaturesHex: z.object({
      pdf: z.string().min(2),
      png: z.string().min(2),
      jpeg: z.string().min(2),
    }),
  }),
  timeouts: z.object({
    requestMs: z.number().int().positive(),
    ocrJobMs: z.number().int().positive(),
    poolAcquireMs: z.number().int().nonnegative(),
    pdfTextLayerMs: z.number().int().positive(),
    pdfRasterMs: z.number().int().positive(),
    workerStartMs: z.number().int().positive(),
  }),
  pdf: z.object({
    textLayer: z.object({
      minCharsPerPage: z.number().int().nonnegative(),
      fallbackFontHeightPx: z.number().positive(),
      widthFallbackFactor: z.number().positive(),
    }),
    raster: z.object({
      bin: z.string().min(1),
      dpi: z.number().int().positive(),
      format: z.literal('png'),
      maxBufferBytes: z.number().int().positive(),
    }),
  }),
  ocr: z.object({
    bin: z.string().min(1),
    tessdataDir: z.string(),
    languages: CsvStringList,
    psm: z.number().int().min(0).max(13),
    ompThreadLimit: z.number().int().min(0),
    extraArgs: z.array(z.string()),
    maxStdoutBytes: z.number().int().positive(),
    errorMessageMaxChars: z.number().int().positive(),
    inputErrorPattern: z.string().min(1),
  }),
  subprocess: z.object({
    /** Environment variables used for the OCR worker process and its OCR/rasteriser children. */
    envAllowList: z.array(z.string().min(1)),
  }),
  geometry: z.object({
    defaultLineHeightPx: z.number().positive(),
    skew: SkewSchema,
    clustering: z.object({
      lineToleranceHeightFactor: z.number().positive(),
      clusterLinkFactor: z.number().positive(),
    }),
  }),
  phone: z.object({
    country: z.string().length(2),
    countryCode: z.string().min(1),
    nationalLength: z.number().int().positive(),
    trunkPrefix: z.string().min(1),
    regex: z.string().min(1),
    regexFlags: z.string().min(1),
    garbledRegex: z.string().min(1),
    minGarbledDigits: z.number().int().positive(),
  }),
  name: z.object({
    maxLength: z.number().int().positive(),
    stripIterations: z.number().int().positive(),
    headerWords: CsvStringList,
    patterns: NamePatternsSchema,
  }),
  persons: z.object({
    min: z.number().int().positive(),
    max: z.number().int().positive(),
    parenthesisedRegex: z.string().min(1),
    trailingRegex: z.string().min(1),
  }),
  dedupe: z.object({
    enabled: z.boolean(),
  }),
  classification: z.object({
    handwritten: z.object({
      minCandidateRows: z.number().int().positive(),
      minValidPhoneRatio: z.number().min(0).max(1),
      minMeanWordConfidence: z.number().min(0).max(1),
    }),
    row: z.object({
      minConfidence: z.number().min(0).max(1),
    }),
  }),
  pool: z.object({
    size: z.number().int().positive(),
    maxQueue: z.number().int().nonnegative(),
    recentSampleCap: z.number().int().positive(),
    warmup: z.object({
      enabled: z.boolean(),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    }),
    replacement: z.object({
      initialRetryMs: z.number().int().positive(),
      maxRetryMs: z.number().int().positive(),
    }),
    autoscale: z.object({
      saturationHighWatermark: z.number().min(0).max(1),
      pressureSamplesToSignal: z.number().int().positive(),
      signalCooldownMs: z.number().int().nonnegative(),
      maxSlots: z.number().int().positive(),
      nodeQueueDepthThreshold: z.number().int().nonnegative(),
    }),
  }),
});

export type ExtractionConfig = z.infer<typeof ExtractionConfigSchema>;

/** Recursive partial for caller overrides (arrays are replaced, never merged). */
export type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { readonly [K in keyof T]?: DeepPartial<T[K]> }
    : T;

function loadDefaultConfig(): ExtractionConfig {
  const raw: unknown = JSON.parse(
    readFileSync(new URL('./default-config.json', import.meta.url), 'utf8'),
  );
  return ExtractionConfigSchema.parse(raw);
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

/** The shipped defaults, validated once and frozen. Never mutate. */
export const DEFAULT_EXTRACTION_CONFIG: ExtractionConfig = deepFreeze(loadDefaultConfig());

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function deepMerge(base: unknown, override: unknown): unknown {
  if (override === undefined) return base;
  if (!isPlainObject(base) || !isPlainObject(override)) return override;
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined) continue;
    merged[key] = deepMerge(base[key], value);
  }
  return merged;
}

/**
 * Validate and freeze one request-independent config object. Every call returns a new
 * object, so two services (or two tests) never share mutable config state.
 */
export function resolveExtractionConfig(
  overrides: DeepPartial<ExtractionConfig> = {},
): ExtractionConfig {
  const merged = deepMerge(DEFAULT_EXTRACTION_CONFIG, overrides);
  const parsed = ExtractionConfigSchema.safeParse(merged);
  if (!parsed.success) {
    throw new TypeError(`Invalid import-extract configuration: ${parsed.error.message}`);
  }
  return deepFreeze(parsed.data);
}

/** Deep clone helper for a resolved config (used by tests that mutate a copy). */
export function cloneExtractionConfig(config: ExtractionConfig): ExtractionConfig {
  return JSON.parse(JSON.stringify(config)) as ExtractionConfig;
}
