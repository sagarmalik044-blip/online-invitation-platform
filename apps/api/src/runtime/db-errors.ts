import { AppError } from '@inv/core';

/**
 * Classify a PostgreSQL failure (API_CONVENTIONS §5: 502/503/504 → `DEPENDENCY_UNAVAILABLE`).
 *
 * A database that is down, restarting or refusing connections is a **dependency** failure the
 * caller may retry, not an internal bug — so it must not surface as `INTERNAL`. Everything
 * else (a wrong column, a constraint violation, a corrupt setting value) stays a real error and
 * is reported as `INTERNAL` by the one error handler.
 *
 * The codes are node-postgres' connection errors plus the PostgreSQL SQLSTATE class 08
 * ("connection exception") and 57P01/57P03 (admin shutdown, cannot connect now).
 */
const CONNECTIVITY_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ECONNABORTED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  '08000',
  '08001',
  '08003',
  '08006',
  '08004',
  '57P01',
  '57P02',
  '57P03',
  '53300',
]);

/** node-postgres sometimes reports a lost socket without a code. */
const CONNECTIVITY_MESSAGES = [
  'connection terminated unexpectedly',
  'terminating connection due to administrator command',
  'connection is closed',
  'client has encountered a connection error',
  'timeout exceeded when trying to connect',
];

export function isConnectivityError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string' && CONNECTIVITY_CODES.has(code)) return true;
  const message = (error as { message?: unknown }).message;
  if (typeof message !== 'string') return false;
  const lowered = message.toLowerCase();
  return CONNECTIVITY_MESSAGES.some((candidate) => lowered.includes(candidate));
}

/** The retryable `DEPENDENCY_UNAVAILABLE` error for a connectivity failure, else `undefined`. */
export function asDependencyError(error: unknown): AppError | undefined {
  if (!isConnectivityError(error)) return undefined;
  return new AppError('DEPENDENCY_UNAVAILABLE', { retryAfterSeconds: 2, cause: error });
}
