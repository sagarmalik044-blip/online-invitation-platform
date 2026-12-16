import type { ErrorEnvelope } from '@inv/contracts';
import { AppError, toAppError } from '@inv/core';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ZodError } from 'zod';
import { asDependencyError } from '../runtime/db-errors.ts';
import type { Logger } from './logger.ts';
import type { ApiEnv } from './types.ts';

/**
 * The one place an error becomes an HTTP response (Bible §9; API_CONVENTIONS §5).
 *
 * Every failure — a thrown `AppError`, a validation failure, an unexpected exception in a
 * handler or an unknown route — leaves through `errorResponse`, so the body is always
 * `{ error: { code, message, details?, requestId } }` and nothing else. A 5xx reports the
 * registry's fixed message: no stack, no cause, no driver text ever reaches the caller.
 */

export interface ErrorHandlingDeps {
  readonly logger: Logger;
  readonly newRequestId: () => string;
}

/** Shape zod issues the way API_CONVENTIONS §5 documents them: `details.fields[].path/issue`. */
export function validationAppError(error: ZodError): AppError {
  return new AppError('VALIDATION_FAILED', {
    details: {
      fields: error.issues.map((issue) => ({
        path: issue.path.map((part) => String(part)).join('.'),
        issue: issue.message,
        code: issue.code,
      })),
    },
  });
}

/**
 * Hono reports request-body parse failures as `HTTPException`s, not `AppError`s:
 * `@hono/zod-validator` throws `HTTPException(400)` when `c.req.json()` cannot parse the
 * body, and `@hono/zod-openapi`'s media-type gate throws `HTTPException(415)` when the body
 * carries no `application/json` content type (or no content type at all). Left unmapped they
 * fell through `toAppError` to `500 INTERNAL` — a client mistake reported as a server fault
 * (P6-01R §D4). Map the three request-shape statuses onto the registry codes they are; any
 * other `HTTPException` stays `INTERNAL` rather than guessing a code.
 */
function asRequestShapeError(error: unknown): AppError | undefined {
  if (!(error instanceof HTTPException)) return undefined;
  switch (error.status) {
    case 400:
      return new AppError('VALIDATION_FAILED', { cause: error });
    case 413:
      return new AppError('PAYLOAD_TOO_LARGE', { cause: error });
    case 415:
      return new AppError('UNSUPPORTED_MEDIA_TYPE', { cause: error });
    default:
      return undefined;
  }
}

function describeCause(cause: unknown): Record<string, unknown> | undefined {
  if (cause === undefined || cause === null) return undefined;
  if (cause instanceof Error) {
    return { name: cause.name, message: cause.message, stack: cause.stack };
  }
  return { value: String(cause) };
}

export function errorResponse(
  error: unknown,
  c: Context<ApiEnv>,
  deps: ErrorHandlingDeps,
): Response {
  const requestId = c.get('requestId') ?? deps.newRequestId();
  // A dependency that is down (refused connection, admin shutdown, lost socket) is a 503 the
  // caller may retry, never an INTERNAL — API_CONVENTIONS §5. The classification is central so
  // every route and every future module gets it without repeating the rule.
  const appError = asDependencyError(error) ?? asRequestShapeError(error) ?? toAppError(error);
  const status = appError.httpStatus as ContentfulStatusCode;

  c.header('X-Request-Id', requestId);
  if (appError.retryAfterSeconds !== undefined) {
    c.header('Retry-After', String(appError.retryAfterSeconds));
  }

  const envelope: ErrorEnvelope = appError.toEnvelope(requestId);

  if (status >= 500) {
    deps.logger.error('request.failed', {
      requestId,
      code: appError.code,
      status,
      cause: JSON.stringify(describeCause(appError.cause)),
    });
  } else {
    deps.logger.warn('request.rejected', { requestId, code: appError.code, status });
  }

  return c.json(envelope, status);
}

/** Register the terminal handlers: unknown route → 404 envelope, thrown error → §9 body. */
export function registerErrorHandling(
  app: {
    notFound: (handler: (c: Context<ApiEnv>) => Response) => unknown;
    onError: (handler: (err: Error, c: Context<ApiEnv>) => Response) => unknown;
  },
  deps: ErrorHandlingDeps,
): void {
  app.notFound((c) => errorResponse(new AppError('NOT_FOUND'), c, deps));
  app.onError((err, c) => errorResponse(err, c, deps));
}
