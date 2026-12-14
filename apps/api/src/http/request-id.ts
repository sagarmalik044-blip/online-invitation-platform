import { requestIdSchema } from '@inv/contracts';
import { createIdGenerator, SystemClock } from '@inv/core';

/**
 * `X-Request-Id` (API_CONVENTIONS §3, Bible §9): honoured when it is a valid UUID or ULID,
 * generated otherwise, echoed on every response and carried into every log line and error
 * body for the request.
 *
 * Ids come from the kernel's UUIDv7 generator (`@inv/core`), not from `Math.random()` or a
 * hand-rolled counter: they are time-ordered and lint forbids the alternatives.
 */

const generator = createIdGenerator(new SystemClock());

export function nextRequestId(): string {
  return generator.uuidv7();
}

export interface ResolvedRequestId {
  readonly requestId: string;
  /** `header` when the caller supplied a valid id; `generated` otherwise. */
  readonly source: 'header' | 'generated';
}

export function resolveRequestId(headerValue: string | undefined): ResolvedRequestId {
  const candidate = headerValue?.trim();
  if (
    candidate !== undefined &&
    candidate.length > 0 &&
    requestIdSchema.safeParse(candidate).success
  ) {
    return { requestId: candidate, source: 'header' };
  }
  return { requestId: nextRequestId(), source: 'generated' };
}

const TOKEN_SHAPED = /^[0-9A-Za-z]{22}$/; // ADR-002 link token: 22-char base62
const UUID_SHAPED = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const ULID_SHAPED = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/**
 * A path that is safe to log. Guest links carry a capability token in the path and tokens are
 * never logged (Bible §21; ADR-002), so token-shaped, UUID-shaped and ULID-shaped segments are
 * replaced before the line is written. The query string is never logged at all.
 */
export function redactPath(path: string): string {
  return path
    .split('/')
    .map((segment) => {
      if (TOKEN_SHAPED.test(segment) || UUID_SHAPED.test(segment) || ULID_SHAPED.test(segment)) {
        return ':id';
      }
      return segment;
    })
    .join('/');
}
