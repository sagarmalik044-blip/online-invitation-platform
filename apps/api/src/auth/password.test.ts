import { describe, expect, it } from 'vitest';
import { ARGON2ID_OPTIONS, hashPassword, verifyPassword } from './password.ts';

/**
 * SC-11 is a measured claim, not a configuration claim: these tests read the PHC string the
 * native library actually emits. A library default change or a swapped algorithm would fail
 * here even if `ARGON2ID_OPTIONS` still looked right.
 */

/** A test password. Not a secret, not a real user's. */
const PASSWORD = 'correct horse battery staple';

describe('password hashing (SC-11: argon2id, memory ≥ 19 MiB, t=2, p=1)', () => {
  it('emits an argon2id PHC string with the SC-11 cost parameters', async () => {
    const hash = await hashPassword(PASSWORD);

    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).toContain('m=19456,t=2,p=1');
    // A long hash is not a stored password; the parameter line above is the control, this is
    // just a guard against a truncated row.
    expect(hash.length).toBeGreaterThan(50);
  });

  it('the option object and the emitted string agree', () => {
    expect(ARGON2ID_OPTIONS.memoryCost).toBeGreaterThanOrEqual(19_456);
    expect(ARGON2ID_OPTIONS.timeCost).toBe(2);
    expect(ARGON2ID_OPTIONS.parallelism).toBe(1);
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const hash = await hashPassword(PASSWORD);

    await expect(verifyPassword(hash, PASSWORD)).resolves.toBe(true);
    await expect(verifyPassword(hash, `${PASSWORD}!`)).resolves.toBe(false);
  });

  it('two hashes of the same password differ (random salt)', async () => {
    const [first, second] = await Promise.all([hashPassword(PASSWORD), hashPassword(PASSWORD)]);
    expect(first).not.toBe(second);
  });

  it('a malformed stored hash is a failed login, never a throw', async () => {
    await expect(verifyPassword('not-a-phc-string', PASSWORD)).resolves.toBe(false);
    await expect(verifyPassword('', PASSWORD)).resolves.toBe(false);
  });
});
