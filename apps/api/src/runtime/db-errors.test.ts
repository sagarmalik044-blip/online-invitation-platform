import { describe, expect, it } from 'vitest';
import { asDependencyError, isConnectivityError } from './db-errors.ts';

function pgError(code: string | undefined, message: string): Error {
  const error = new Error(message) as Error & { code?: string };
  if (code !== undefined) error.code = code;
  return error;
}

describe('PostgreSQL connectivity classification (API_CONVENTIONS §5)', () => {
  it('recognises a refused connection and the admin shutdown', () => {
    expect(
      isConnectivityError(pgError('ECONNREFUSED', 'connect ECONNREFUSED 127.0.0.1:5432')),
    ).toBe(true);
    expect(
      isConnectivityError(pgError('57P01', 'terminating connection due to administrator command')),
    ).toBe(true);
    expect(isConnectivityError(pgError(undefined, 'Connection terminated unexpectedly'))).toBe(
      true,
    );
  });

  it('leaves a real query error as an internal failure', () => {
    expect(
      isConnectivityError(pgError('42P01', 'relation "platform_settings" does not exist')),
    ).toBe(false);
    expect(
      isConnectivityError(new TypeError('platform_settings.auth.google_enabled is not a boolean')),
    ).toBe(false);
    expect(isConnectivityError(null)).toBe(false);
    expect(isConnectivityError('ECONNREFUSED')).toBe(false);
  });

  it('turns connectivity into a retryable DEPENDENCY_UNAVAILABLE, and nothing else', () => {
    const dependency = asDependencyError(pgError('ECONNREFUSED', 'connect ECONNREFUSED'));
    expect(dependency?.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(dependency?.httpStatus).toBe(503);
    expect(dependency?.retryAfterSeconds).toBe(2);
    expect(asDependencyError(pgError('23505', 'duplicate key'))).toBeUndefined();
  });
});
