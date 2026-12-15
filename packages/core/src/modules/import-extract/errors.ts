/**
 * Failure constructors of the import-extract module.
 *
 * Every failure is an `AppError` whose code exists in the one registry
 * (packages/contracts/src/errors.ts, KERNEL.md §3). Two of them are the clean retryable
 * paths OD-37 requires: `RATE_LIMITED` when the pre-warmed pool is saturated and
 * `DEPENDENCY_UNAVAILABLE` (503, or 504 for a timeout) when the engine cannot finish.
 * There is no queue UI anywhere: an overloaded pool fails fast with a retryable code.
 */
import { AppError } from '../../kernel/result.ts';

export function validationFailed(
  message: string,
  details?: Record<string, unknown>,
  cause?: unknown,
): AppError {
  return new AppError('VALIDATION_FAILED', {
    message,
    ...(details === undefined ? {} : { details }),
    ...(cause === undefined ? {} : { cause }),
  });
}

export function payloadTooLarge(message: string, details?: Record<string, unknown>): AppError {
  return new AppError('PAYLOAD_TOO_LARGE', {
    message,
    ...(details === undefined ? {} : { details }),
  });
}

export function unsupportedMediaType(
  message: string,
  details?: Record<string, unknown>,
): AppError {
  return new AppError('UNSUPPORTED_MEDIA_TYPE', {
    message,
    ...(details === undefined ? {} : { details }),
  });
}

/** Clean retryable overload error: the host retries in a moment instead of waiting. */
export function poolBusy(retryAfterSeconds: number, details?: Record<string, unknown>): AppError {
  return new AppError('RATE_LIMITED', {
    message: 'The extraction service is busy. Please try again in a moment.',
    retryAfterSeconds,
    ...(details === undefined ? {} : { details }),
  });
}

/** Engine unavailable, crashed, or a request/job deadline hit (504 for a timeout). */
export function engineUnavailable(
  message: string,
  options: { timedOut?: boolean; details?: Record<string, unknown>; cause?: unknown } = {},
): AppError {
  return new AppError('DEPENDENCY_UNAVAILABLE', {
    message,
    ...(options.timedOut === true ? { httpStatus: 504 } : {}),
    ...(options.details === undefined ? {} : { details: options.details }),
    ...(options.cause === undefined ? {} : { cause: options.cause }),
  });
}
