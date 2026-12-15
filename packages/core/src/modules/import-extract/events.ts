/**
 * Events (ADR-004 module folder contract).
 *
 * This module is pure: it performs no I/O of its own beyond the OCR/raster child
 * processes, owns no tables, and publishes NO domain events. The later wiring (P6-23,
 * guest import) publishes the module-spec events below through the outbox after it stages
 * the returned rows in `import_rows` (ADR-011 §4: staging, never direct writes).
 *
 * The names come from docs/backend/MODULE_SPECS.md §17 (`ai` module) and are repeated
 * here only so the wiring does not invent its own vocabulary.
 */
export const IMPORT_EXTRACT_EVENT_NAMES = Object.freeze({
  completed: 'ai.extraction_completed',
  failed: 'ai.extraction_failed',
} as const);

/** Events this module consumes: none. */
export const IMPORT_EXTRACT_CONSUMED_EVENTS: readonly string[] = Object.freeze([]);
