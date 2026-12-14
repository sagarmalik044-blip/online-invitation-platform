import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';

/**
 * Password hashing for InvitationHub (P5-08b; SC-11, ADR-014 §5).
 *
 * SC-11 fixes the algorithm and its cost floor: **argon2id**, memory ≥ 19 MiB, t=2, p=1.
 * There is exactly one hasher in the product and no bcrypt path: `emailAndPassword.password`
 * in `auth/options.ts` is wired to these two functions, so a password can only enter the
 * database through `hashPassword` and can only be checked through `verifyPassword`.
 *
 * `@node-rs/argon2` is a native binding: the CPU work happens on the libuv thread pool, so a
 * sign-up does not block the event loop ("hashed off the request thread", SC-11).
 *
 * The parameters are deliberately explicit rather than the library defaults: the default
 * memory cost happens to match SC-11 today, but a control that matters must not depend on an
 * upstream default staying the same.
 */

/** SC-11's cost floor, in the units the native library wants (KiB for memory). */
export const ARGON2ID_OPTIONS = Object.freeze({
  /**
   * The algorithm is argon2id because that is this binding's default (the `.d.ts` documents
   * `Argon2id` as "the default algorithm for normative recommendations"), and the declared
   * `Algorithm` is an ambient `const enum` that `verbatimModuleSyntax` forbids reading.
   * `password.test.ts` asserts the emitted PHC string starts with `$argon2id$` and carries
   * `m=19456,t=2,p=1`, so the proof is the hash, not the option object.
   */
  /** 19 MiB — the floor SC-11 names, expressed in KiB. */
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
});

export function hashPassword(password: string): Promise<string> {
  return argon2Hash(password, ARGON2ID_OPTIONS);
}

/**
 * Verify a password against a stored hash.
 *
 * A malformed or foreign hash (a truncated row, a hash from another algorithm) is a failed
 * login, never an exception: the caller must not be able to tell a corrupt credential row
 * from a wrong password, and an unexpected throw here would surface as a 500.
 */
export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2Verify(hash, password, ARGON2ID_OPTIONS);
  } catch {
    return false;
  }
}
