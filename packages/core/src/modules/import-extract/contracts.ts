/**
 * Public contracts of the import-extract module: typed input, typed rows, typed result.
 * The schemas are the trust boundary (DEVELOPMENT_STANDARDS §4): every row that leaves
 * this module is validated; nothing a parser produces is written anywhere by this module
 * (ADR-011 §4 staging happens in the importing module, never here).
 */
import { z } from 'zod';
import { DEFAULT_EXTRACTION_CONFIG } from './config.ts';

export interface ExtractionInputLimits {
  readonly filenameMaxLength: number;
  readonly contentTypeMaxLength: number;
}

/**
 * Input schema parameterised by caps (R-1: the length bounds live in
 * `caps.filenameMaxLength` / `caps.contentTypeMaxLength`, not as literals here).
 */
export function extractionInputSchema(
  limits: ExtractionInputLimits = DEFAULT_EXTRACTION_CONFIG.caps,
): z.ZodObject<{
  buffer: z.ZodCustom<Uint8Array, Uint8Array>;
  filename: z.ZodString;
  contentType: z.ZodOptional<z.ZodString>;
}> {
  return z.object({
    /** Raw bytes of a PDF, PNG or JPEG file (max size is a config cap). */
    buffer: z.custom<Uint8Array>(
      (value) => value instanceof Uint8Array,
      'buffer must be a Uint8Array',
    ),
    /** Original file name; only the extension is used (never used as a filesystem path). */
    filename: z.string().min(1).max(limits.filenameMaxLength),
    /** Optional declared MIME type; the magic bytes decide, not this hint. */
    contentType: z.string().min(1).max(limits.contentTypeMaxLength).optional(),
  });
}

export const ExtractionInputSchema = extractionInputSchema();

export type ExtractionInput = z.infer<typeof ExtractionInputSchema>;

export const ExtractionIssueCodeSchema = z.enum([
  'name_missing',
  'phone_invalid',
  'low_confidence',
  'handwritten_suspected',
]);

export type ExtractionIssueCode = z.infer<typeof ExtractionIssueCodeSchema>;

export const DocumentIssueCodeSchema = z.enum(['handwritten_suspected', 'no_rows_found']);

export type DocumentIssueCode = z.infer<typeof DocumentIssueCodeSchema>;

export const DocumentClassSchema = z.enum(['text_layer_pdf', 'ocr', 'handwritten_suspected']);

export type DocumentClass = z.infer<typeof DocumentClassSchema>;

export const ExtractedRowSchema = z.object({
  /** Parsed name, or null when the line had no usable name text. */
  name: z.string().nullable(),
  /** E.164 phone number validated by libphonenumber-js, or null. */
  phoneE164: z.string().nullable(),
  /** The phone text as found on the line (staging keeps it for the review grid). */
  phoneRaw: z.string().nullable(),
  /** Match count printed after the phone (1–99), or null when absent. */
  persons: z.number().int().nullable(),
  /** Row confidence 0–1 (mean word confidence of the source line; 1 for a text layer). */
  confidence: z.number().min(0).max(1),
  /** Reasons the host must look at this row. Empty means high confidence, still reviewed. */
  issues: z.array(ExtractionIssueCodeSchema),
  /** The complete line the row was parsed from (source span, tracing). */
  sourceLine: z.string(),
  /** 1-based page number. */
  page: z.number().int().min(1),
  /** 0-based line index on that page. */
  lineIndex: z.number().int().min(0),
  /** True when the row (or its document) must be checked by the host before commit. */
  needsReview: z.boolean(),
});

export type ExtractedRow = z.infer<typeof ExtractedRowSchema>;

export const ExtractionCountsSchema = z.object({
  pages: z.number().int().min(1),
  textLayerPages: z.number().int().min(0),
  ocrPages: z.number().int().min(0),
  /** Guest-row candidates found before dedupe. */
  candidateRows: z.number().int().min(0),
  /** Candidates whose phone parsed to a valid E.164 number (before dedupe). */
  validPhones: z.number().int().min(0),
  /** Rows returned after dedupe. */
  rows: z.number().int().min(0),
  duplicatesRemoved: z.number().int().min(0),
});

export type ExtractionCounts = z.infer<typeof ExtractionCountsSchema>;

export const ExtractionSummarySchema = z.object({
  /** True when any row needs review, the document is handwritten-class, or no row was found. */
  needsReview: z.boolean(),
  documentClass: DocumentClassSchema,
  /** Document-level issues (e.g. handwritten_suspected, no_rows_found). */
  issues: z.array(DocumentIssueCodeSchema),
  counts: ExtractionCountsSchema,
});

export type ExtractionSummary = z.infer<typeof ExtractionSummarySchema>;

export const ExtractionResultSchema = ExtractionSummarySchema.extend({
  rows: z.array(ExtractedRowSchema),
});

export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;

/** Events yielded by `extractStream`: each row as parsed, then one complete summary. */
export type ExtractStreamEvent =
  | { readonly kind: 'row'; readonly row: ExtractedRow }
  | { readonly kind: 'complete'; readonly summary: ExtractionSummary };

export const ExtractStreamEventSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('row'), row: ExtractedRowSchema }),
  z.object({ kind: z.literal('complete'), summary: ExtractionSummarySchema }),
]);
