import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual as nodeTimingSafeEqual,
} from 'node:crypto';

/**
 * Capability tokens and the secret box (P6-06; KERNEL.md §13; ADR-002 §1; SC-42).
 *
 * - `generateCapabilityToken()` — 128 bits from the CSPRNG, encoded as **22 base62 characters**
 *   (ADR-002 §1: "128 bits from a CSPRNG, encoded as 22 base62 characters"; never derived from
 *   a name, phone number or ID). 62^22 > 2^128, so every 128-bit value maps to exactly one
 *   22-character string, padded on the left with `0` where needed.
 * - `hashCapabilityToken(token)` — SHA-256 of the token string; this is the only form the
 *   database indexes for lookup (`guest_links.token_hash`, `UNIQUE(token_hash)`).
 * - `createSecretBox(ring)` — AES-256-GCM with a random 96-bit IV, a key id (`kid`) and the
 *   row id as additional authenticated data (AAD = `guest_link_id`, SC-42). The key id is
 *   prefixed into the ciphertext envelope (`v1:<kid>:<iv|tag|ciphertext>`) so a ciphertext
 *   written under an old key still decrypts after rotation (ADR-002 §1: "keys can rotate
 *   without breaking old links"; RUNBOOKS RB-06).
 *
 * Keys come from the secret manager (`TOKEN_ENCRYPTION_KEYS` / `TOKEN_ENCRYPTION_ACTIVE_KID`,
 * packages/config; the process-side form of RUNBOOKS RB-06's `TOKEN_KEY_<kid>` entries).
 * Nothing in this file logs a key, a token or a plaintext, and parse errors name only the key
 * id or field — never key material.
 */

export const CAPABILITY_TOKEN_BITS = 128;
export const CAPABILITY_TOKEN_BYTES = 16;
export const CAPABILITY_TOKEN_LENGTH = 22;
export const CAPABILITY_TOKEN_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const CAPABILITY_TOKEN_RE = /^[0-9A-Za-z]{22}$/;

export type EntropySource = (size: number) => Buffer;

/** 22-char base62 from 128 CSPRNG bits (ADR-002 §1). */
export function generateCapabilityToken(entropy: EntropySource = randomBytes): string {
  const bytes = entropy(CAPABILITY_TOKEN_BYTES);
  if (bytes.length !== CAPABILITY_TOKEN_BYTES) {
    throw new TypeError('entropy source returned the wrong number of bytes');
  }
  let value = 0n;
  for (const byte of bytes) {
    value = (value << 8n) | BigInt(byte);
  }
  let out = '';
  for (let i = 0; i < CAPABILITY_TOKEN_LENGTH; i += 1) {
    out = CAPABILITY_TOKEN_ALPHABET[Number(value % 62n)] + out;
    value /= 62n;
  }
  return out;
}

/** The one token format: 22 characters of base62. Anything else is 404 before any lookup. */
export function isCapabilityToken(value: string): boolean {
  return CAPABILITY_TOKEN_RE.test(value);
}

/** `SHA-256(token)` — the 32-byte lookup key stored in `guest_links.token_hash`. */
export function hashCapabilityToken(token: string): Buffer {
  return createHash('sha256').update(token, 'utf8').digest();
}

/** Constant-time string comparison for secrets (KERNEL.md §13: timingSafeEqual). */
export function secureEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) {
    // Still compare something of equal length so a length mismatch is not a fast path.
    const dummy = Buffer.alloc(left.length);
    nodeTimingSafeEqual(left, dummy);
    return false;
  }
  return nodeTimingSafeEqual(left, right);
}

// ---------------------------------------------------------------------------
// Secret box — AES-256-GCM, key ring by kid, AAD bound to the row id (SC-42)
// ---------------------------------------------------------------------------

export const SECRET_BOX_VERSION = 'v1';
export const TOKEN_KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KID_RE = /^[A-Za-z0-9_-]{1,32}$/;

export interface TokenKeyRing {
  readonly activeKid: string;
  /** Decrypt-only keys stay in the ring until `tokens.reencrypt` reports zero rows on them. */
  readonly keys: ReadonlyMap<string, Buffer>;
}

/**
 * Parse the process-side key ring from `TOKEN_ENCRYPTION_KEYS` (JSON object kid → base64 of
 * 32 random bytes) and `TOKEN_ENCRYPTION_ACTIVE_KID`. Throws a TypeError that names the
 * offending kid or field — never the key value.
 */
export function parseTokenKeyRing(input: {
  readonly keysJson: string;
  readonly activeKid: string;
}): TokenKeyRing {
  if (!KID_RE.test(input.activeKid)) {
    throw new TypeError('TOKEN_ENCRYPTION_ACTIVE_KID is not a valid key id');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.keysJson);
  } catch {
    throw new TypeError('TOKEN_ENCRYPTION_KEYS is not valid JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new TypeError('TOKEN_ENCRYPTION_KEYS must be a JSON object of kid -> base64 key');
  }
  const keys = new Map<string, Buffer>();
  for (const [kid, raw] of Object.entries(parsed as Record<string, unknown>)) {
    if (!KID_RE.test(kid)) {
      throw new TypeError(`TOKEN_ENCRYPTION_KEYS has an invalid key id: ${JSON.stringify(kid)}`);
    }
    if (typeof raw !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
      throw new TypeError(`TOKEN_ENCRYPTION_KEYS.${kid} is not base64`);
    }
    const key = Buffer.from(raw, 'base64');
    if (key.length !== TOKEN_KEY_BYTES) {
      throw new TypeError(`TOKEN_ENCRYPTION_KEYS.${kid} must decode to 32 bytes`);
    }
    keys.set(kid, key);
  }
  if (keys.size === 0) {
    throw new TypeError('TOKEN_ENCRYPTION_KEYS must hold at least one key');
  }
  if (!keys.has(input.activeKid)) {
    throw new TypeError('TOKEN_ENCRYPTION_ACTIVE_KID is not present in TOKEN_ENCRYPTION_KEYS');
  }
  return { activeKid: input.activeKid, keys };
}

export interface SecretBox {
  readonly activeKid: string;
  readonly keyIds: readonly string[];
  /** Encrypt with the active key (or the named kid). `aad` is the guest_link id. */
  encrypt(plaintext: Buffer, aad: string, kid?: string): { keyId: string; ciphertext: Buffer };
  /**
   * Decrypt a ciphertext envelope. The kid is read from the envelope prefix, so a ciphertext
   * written under an older key still decrypts while that key stays in the ring.
   */
  decrypt(ciphertext: Buffer, aad: string): { keyId: string; plaintext: Buffer };
  /** The kid prefix of a ciphertext envelope, or null when it is not an envelope. */
  keyIdOf(ciphertext: Buffer): string | null;
}

const ENVELOPE_PREFIX_RE = /^v1:([A-Za-z0-9_-]{1,32}):/;

export function createSecretBox(ring: TokenKeyRing): SecretBox {
  const keyFor = (kid: string): Buffer => {
    const key = ring.keys.get(kid);
    if (key === undefined) {
      throw new TypeError(`token key id "${kid}" is not in the key ring`);
    }
    return key;
  };

  return {
    activeKid: ring.activeKid,
    keyIds: [...ring.keys.keys()],

    encrypt(plaintext, aad, kid = ring.activeKid) {
      const key = keyFor(kid);
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(aad, 'utf8'));
      const body = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      const tag = cipher.getAuthTag();
      const prefix = Buffer.from(`${SECRET_BOX_VERSION}:${kid}:`, 'utf8');
      return {
        keyId: kid,
        ciphertext: Buffer.concat([prefix, iv, tag, body]),
      };
    },

    decrypt(ciphertext, aad) {
      const text = ciphertext.toString('latin1');
      const match = ENVELOPE_PREFIX_RE.exec(text);
      if (match === null) {
        throw new TypeError('token ciphertext is not a v1 envelope');
      }
      const kid = match[1] ?? '';
      const prefixLength = Buffer.byteLength(match[0], 'latin1');
      const minimum = prefixLength + IV_BYTES + TAG_BYTES;
      if (ciphertext.length < minimum) {
        throw new TypeError('token ciphertext is truncated');
      }
      const key = keyFor(kid);
      const iv = ciphertext.subarray(prefixLength, prefixLength + IV_BYTES);
      const tag = ciphertext.subarray(prefixLength + IV_BYTES, prefixLength + IV_BYTES + TAG_BYTES);
      const body = ciphertext.subarray(prefixLength + IV_BYTES + TAG_BYTES);
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAAD(Buffer.from(aad, 'utf8'));
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([decipher.update(body), decipher.final()]);
      return { keyId: kid, plaintext };
    },

    keyIdOf(ciphertext) {
      const match = ENVELOPE_PREFIX_RE.exec(ciphertext.toString('latin1'));
      return match === null ? null : (match[1] ?? null);
    },
  };
}
