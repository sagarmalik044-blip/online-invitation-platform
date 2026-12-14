import {
  errorBodySchema as namedErrorBodySchema,
  errorEnvelopeSchema as namedErrorEnvelopeSchema,
} from '../errors.ts';
import { z } from '../openapi.ts';

/**
 * Cross-endpoint primitives (API_CONVENTIONS §3-§6; Bible §9). Every shape that more than
 * one endpoint uses lives here once; request and response schemas compose them.
 *
 * The error body itself is defined once, in `../errors.ts` next to the registry (it is the
 * component `ErrorBody`/`ErrorEnvelope` in the generated document); this module re-exports it
 * so call sites import all shared shapes from one place.
 */

/** `X-Request-Id` in and out: a valid UUID or ULID, otherwise the server generates one (§3). */
export const requestIdSchema = z.union([z.uuid(), z.ulid()]).openapi('RequestId');

/**
 * The realms a browser can call from. `guest`, `service` and `webhook` callers exist in the
 * kernel's `Realm` type but are not addressable through this contract.
 */
export const browserRealmSchema = z.enum(['customer', 'staff', 'partner']).openapi('BrowserRealm');

export type BrowserRealm = z.infer<typeof browserRealmSchema>;

/**
 * Money on the wire (§4): integer minor units as a **string**, never a JSON number, plus the
 * ISO-4217 currency. Storage is `bigint` paise; arithmetic happens in `@inv/core` `money`.
 */
export const moneySchema = z
  .strictObject({
    amountMinor: z.string().regex(/^-?\d+$/, 'amountMinor must be an integer string'),
    currency: z.string().regex(/^[A-Z]{3}$/, 'currency must be an ISO-4217 code'),
  })
  .openapi('Money');

/** Cursor page envelope for every collection (§4, §6). Offset pagination is not offered. */
export const pageSchema = z
  .strictObject({
    nextCursor: z.string().nullable(),
    hasMore: z.boolean(),
  })
  .openapi('Page');

/** ISO-8601 UTC instant, e.g. `2026-11-08T10:15:00Z` (§4). */
export const isoDateTimeSchema = z.iso.datetime({ offset: true }).openapi('IsoDateTime');

/** The one error body (Bible §9; API_CONVENTIONS §5). */
export const errorBodySchema = namedErrorBodySchema;

/** The envelope every non-2xx response carries. */
export const errorEnvelopeSchema = namedErrorEnvelopeSchema;

export type ErrorBody = z.infer<typeof errorBodySchema>;
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

/**
 * The error response a route declares, in one place so every operation documents the same
 * body (API_CONVENTIONS §9: each operation carries its error codes).
 */
export const ERROR_RESPONSE = {
  description: 'Error envelope (Bible §9)',
  content: { 'application/json': { schema: errorEnvelopeSchema } },
} as const;
