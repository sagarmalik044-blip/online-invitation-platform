/**
 * Public surface of the import-extract module (ADR-004: other modules import only this
 * index). Pure guest-list extraction for PDF / PNG / JPEG uploads: deterministic rules,
 * no LLM, no network call (OD-34); instant request-scoped extraction over a pre-warmed
 * OCR pool with streaming rows (OD-37).
 */
export * from './contracts.ts';
export { createImportExtractService, detectFormat } from './service.ts';
export type { ImportExtractService, ImportExtractServiceOptions } from './service.ts';
export {
  DEFAULT_EXTRACTION_CONFIG,
  ExtractionConfigSchema,
  resolveExtractionConfig,
} from './config.ts';
export type { DeepPartial, ExtractionConfig } from './config.ts';
export {
  describeScaleRule,
  evaluateScaleRule,
  POOL_METRICS,
} from './ocr-pool.ts';
export type {
  AutoscalePolicy,
  OcrExecutionResult,
  OcrPoolOptions,
  OcrRunner,
  OcrWorkerFactory,
  OcrWorkerHandle,
  PoolSnapshot,
  ScaleAction,
  ScaleEvaluation,
  ScaleSignal,
} from './ocr-pool.ts';
export { IMPORT_EXTRACT_EVENT_NAMES, IMPORT_EXTRACT_CONSUMED_EVENTS } from './events.ts';
export { IMPORT_EXTRACT_POLICY } from './policy.ts';
