/**
 * Policy (ADR-004 module folder contract).
 *
 * This module owns no resource and makes no authorization decision: it is a pure
 * capability called by a route/job adapter (P6-23, guest import) that has already checked
 * the caller's policy action on the event and the batch. Keeping authorization outside
 * means a caller cannot get rows for an event it was not allowed to read — the check is
 * upstream, on the resource, before any byte reaches this module.
 */
export const IMPORT_EXTRACT_POLICY = Object.freeze({
  module: 'import-extract',
  ownsResources: Object.freeze([] as string[]),
  authorizationBoundary: 'caller',
  note: 'The route/job adapter enforces policy on the event and import batch before calling this module.',
} as const);
