import { z } from './openapi.ts';

/**
 * The one error registry (API_CONVENTIONS §5 names this file; KERNEL.md §3 reads it).
 *
 * Every error the API can return has exactly one entry here: a stable `code` string, its
 * HTTP status, whether a retry may succeed, a default English message and the i18n key a
 * frontend uses to translate it. Handlers never invent codes and never construct ad-hoc
 * errors: they raise an `AppError` built from this table (packages/core `kernel/result`).
 *
 * Adding a code is additive; changing a code's string or status is a contract change
 * (API_CONVENTIONS §1) and needs the same review as any other breaking change.
 */

/** [httpStatus, retryable, defaultMessage] per code — source of truth. */
const REGISTRY_ROWS = {
  // 400
  VALIDATION_FAILED: [400, false, 'The request failed validation.'],
  // 401
  UNAUTHENTICATED: [401, false, 'Sign in to continue.'],
  SESSION_EXPIRED: [401, false, 'Your session has expired. Sign in again.'],
  MFA_REQUIRED: [401, false, 'Multi-factor authentication is required.'],
  STEP_UP_REQUIRED: [401, false, 'Re-authenticate to continue.'],
  // 403
  FORBIDDEN: [403, false, 'You do not have permission to do this.'],
  ACCESS_REASON_REQUIRED: [403, false, 'An access reason is required for this action.'],
  ACCOUNT_SUSPENDED: [403, false, 'This account is suspended.'],
  FEATURE_DISABLED: [403, false, 'This feature is not available.'],
  ENTITLEMENT_REQUIRED: [403, false, 'This feature requires a purchase or plan.'],
  HUMAN_CHECK_FAILED: [403, false, 'The human check failed. Try again.'],
  APPROVER_MUST_DIFFER: [403, false, 'A different approver is required.'],
  // 404
  NOT_FOUND: [404, false, 'Not found.'],
  // 409
  CONFLICT: [409, false, 'The resource changed. Reload and try again.'],
  STATE_TRANSITION_INVALID: [409, false, 'That state change is not allowed.'],
  IDEMPOTENCY_KEY_REUSED: [
    409,
    false,
    'This idempotency key was already used for a different request.',
  ],
  IDEMPOTENCY_IN_PROGRESS: [409, true, 'A request with this idempotency key is still in progress.'],
  DUPLICATE: [409, false, 'The resource already exists.'],
  // 410
  LINK_REVOKED: [410, false, 'This link was revoked.'],
  LINK_SUPERSEDED: [410, false, 'This link was replaced by a newer one.'],
  LINK_EXPIRED: [410, false, 'This link has expired.'],
  EVENT_ENDED: [410, false, 'This event has ended.'],
  // 412
  VERSION_MISMATCH: [412, false, 'The resource was modified by someone else.'],
  // 413 / 415
  PAYLOAD_TOO_LARGE: [413, false, 'The request body is too large.'],
  UNSUPPORTED_MEDIA_TYPE: [415, false, 'That file type is not allowed.'],
  // 422 domain rules
  QUOTE_EXPIRED: [422, false, 'This quote has expired. Request a new one.'],
  COUPON_INVALID: [422, false, 'This coupon is not valid.'],
  COUPON_LIMIT_REACHED: [422, false, 'This coupon has reached its usage limit.'],
  COUPON_NOT_APPLICABLE: [422, false, 'This coupon does not apply to this order.'],
  OFFER_SOLD_OUT: [422, false, 'This offer is sold out.'],
  RSVP_DEADLINE_PASSED: [422, false, 'RSVP is closed for this event.'],
  GUEST_CAP_REACHED: [422, false, 'The guest limit for this event has been reached.'],
  IMPORT_NOT_REVIEWABLE: [422, false, 'This import is not ready for review.'],
  TEMPLATE_VERSION_IMMUTABLE: [422, false, 'A published template version cannot be changed.'],
  PUBLISH_VALIDATION_FAILED: [422, false, 'The invitation did not pass publish validation.'],
  LINK_NOT_ALLOWED: [422, false, 'A link cannot be generated for this guest right now.'],
  UPLOAD_REJECTED_CONTENT: [422, false, 'This content cannot be shared.'],
  GIFTING_NOT_ENABLED: [422, false, 'Gifting is not enabled for this event.'],
  PAYEE_COOLING_PERIOD: [422, false, 'This payee is still in its cooling period.'],
  PAYEE_NOT_VERIFIED: [422, false, 'This payee is not verified yet.'],
  VERIFICATION_REQUIRED: [422, false, 'Verification is required before this action.'],
  PAYOUT_BELOW_MINIMUM: [422, false, 'The payout is below the minimum amount.'],
  PAYOUT_ALREADY_OPEN: [422, false, 'An open payout already exists for this payee.'],
  PROVIDER_DISABLED: [422, false, 'This provider is currently switched off.'],
  // 429
  RATE_LIMITED: [429, true, 'Too many requests. Try again shortly.'],
  QUOTA_EXCEEDED: [429, false, 'Your quota for today is used up.'],
  // 5xx
  DEPENDENCY_UNAVAILABLE: [503, true, 'A dependency is unavailable. Try again shortly.'],
  MAINTENANCE: [503, true, 'The service is under maintenance.'],
  INTERNAL: [500, false, 'An unexpected error occurred.'],
} as const satisfies Record<string, readonly [number, boolean, string]>;

export type ErrorCode = keyof typeof REGISTRY_ROWS;

export interface ErrorDefinition {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  /** Statuses a caller may use instead of `httpStatus` where the table allows a range. */
  readonly alternateHttpStatuses: readonly number[];
  readonly retryable: boolean;
  readonly defaultMessage: string;
  readonly i18nKey: string;
}

function buildDefinition(code: ErrorCode): ErrorDefinition {
  const [httpStatus, retryable, defaultMessage] = REGISTRY_ROWS[code];
  return Object.freeze({
    code,
    httpStatus,
    // API_CONVENTIONS §5 lists `DEPENDENCY_UNAVAILABLE` against 502/503/504; the registry
    // carries 503 as the default and lets a specific adapter pick 502 (bad gateway) or
    // 504 (upstream timeout) explicitly. No other code has a range.
    alternateHttpStatuses: code === 'DEPENDENCY_UNAVAILABLE' ? [502, 504] : [],
    retryable,
    defaultMessage,
    i18nKey: `errors.${code}`,
  });
}

export const ERROR_CODES = Object.freeze(Object.keys(REGISTRY_ROWS) as ErrorCode[]);

export const ERROR_REGISTRY: Readonly<Record<ErrorCode, ErrorDefinition>> = Object.freeze(
  Object.fromEntries(ERROR_CODES.map((code) => [code, buildDefinition(code)])) as Record<
    ErrorCode,
    ErrorDefinition
  >,
);

export function isErrorCode(value: string): value is ErrorCode {
  return Object.hasOwn(REGISTRY_ROWS, value);
}

export function errorDefinition(code: ErrorCode): ErrorDefinition {
  return ERROR_REGISTRY[code];
}

/**
 * The error envelope of Bible §9 / API_CONVENTIONS §5:
 * `{ error: { code, message, details?, requestId } }`.
 *
 * `code` is an enum of the registry's own keys: a body with an unknown code fails to parse,
 * and the generated OpenAPI component lists every code the API can return (P5-06).
 */
export const errorCodeSchema = z.enum(ERROR_CODES as unknown as [ErrorCode, ...ErrorCode[]]);

export const errorBodySchema = z
  .strictObject({
    code: errorCodeSchema,
    message: z.string().min(1),
    details: z.record(z.string(), z.unknown()).optional(),
    requestId: z.string().min(1),
  })
  .openapi('ErrorBody');

export const errorEnvelopeSchema = z
  .strictObject({
    error: errorBodySchema,
  })
  .openapi('ErrorEnvelope');

export type ErrorBody = z.infer<typeof errorBodySchema>;

export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;
