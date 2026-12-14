import { ERROR_REGISTRY } from '@inv/contracts';
import type { ErrorCode, ErrorEnvelope } from '@inv/contracts';

/**
 * Result and AppError (KERNEL.md §3; Bible §9).
 *
 * Every failure a handler can report is an `AppError` whose code exists in the one
 * registry (packages/contracts/src/errors.ts). The registry supplies the HTTP status,
 * the retry flag and the default message; a call site may override the message, add
 * `details` and (only where the registry allows it) pick an alternate status.
 */

export interface AppErrorOptions {
  /** Override the registry's default English message. Never include secrets or PII. */
  readonly message?: string;
  /** Structured, client-safe detail (field paths, ids, deadlines — no stack traces). */
  readonly details?: Record<string, unknown>;
  /** Override the status — only an `alternateHttpStatuses` entry of the registry. */
  readonly httpStatus?: number;
  /** For 429/409-in-progress responses: seconds the client should wait. */
  readonly retryAfterSeconds?: number;
  /** Internal cause; kept for logs, never serialised into the response. */
  readonly cause?: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  readonly retryable: boolean;
  readonly details: Record<string, unknown> | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    const definition = ERROR_REGISTRY[code];
    const message = options.message ?? definition.defaultMessage;
    if (options.cause === undefined) {
      super(message);
    } else {
      super(message, { cause: options.cause });
    }

    const httpStatus = options.httpStatus ?? definition.httpStatus;
    if (
      httpStatus !== definition.httpStatus &&
      !definition.alternateHttpStatuses.includes(httpStatus)
    ) {
      throw new TypeError(
        `AppError: ${code} does not allow HTTP ${httpStatus} (allowed: ${[definition.httpStatus, ...definition.alternateHttpStatuses].join(', ')})`,
      );
    }

    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.retryable = definition.retryable;
    this.details = options.details;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }

  /**
   * The response body of Bible §9: `{ error: { code, message, details?, requestId } }`.
   * `INTERNAL` never carries details or the cause — it reports the fixed safe message.
   */
  toEnvelope(requestId: string): ErrorEnvelope {
    if (this.code === 'INTERNAL') {
      return {
        error: {
          code: this.code,
          message: ERROR_REGISTRY.INTERNAL.defaultMessage,
          requestId,
        },
      };
    }

    const envelope: ErrorEnvelope = {
      error: {
        code: this.code,
        message: this.message,
        requestId,
      },
    };
    if (this.details !== undefined) {
      envelope.error.details = this.details;
    }
    return envelope;
  }
}

export function appError(code: ErrorCode, options: AppErrorOptions = {}): AppError {
  return new AppError(code, options);
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/**
 * Normalise anything thrown inside the service layer into an AppError. Unknown errors
 * become `INTERNAL` with the original kept as `cause` for the logger only.
 */
export function toAppError(value: unknown, fallback: ErrorCode = 'INTERNAL'): AppError {
  if (value instanceof AppError) {
    return value;
  }
  return new AppError(fallback, {
    cause: value,
    ...(value instanceof Error ? { message: value.message } : {}),
  });
}

export type Result<T, E = AppError> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err(code: ErrorCode, options: AppErrorOptions = {}): Result<never, AppError> {
  return { ok: false, error: new AppError(code, options) };
}

export function andThen<T, U, E = AppError>(
  result: Result<T, E>,
  next: (value: T) => Result<U, E>,
): Result<U, E> {
  return result.ok ? next(result.value) : result;
}

export function mapErr<T, E, F>(result: Result<T, E>, map: (error: E) => F): Result<T, F> {
  return result.ok ? result : { ok: false, error: map(result.error) };
}

/** Unwrap for adapters and tests: rethrows the AppError (or the original error). */
export function unwrapOrThrow<T, E>(result: Result<T, E>): T {
  if (result.ok) {
    return result.value;
  }
  throw result.error;
}

/** Wrap a promise-returning operation so an unexpected throw becomes `INTERNAL`. */
export async function runAsResult<T>(operation: () => Promise<T>): Promise<Result<T, AppError>> {
  try {
    return ok(await operation());
  } catch (error) {
    return { ok: false, error: toAppError(error) };
  }
}
