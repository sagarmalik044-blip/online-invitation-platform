import { randomBytes as nodeRandomBytes } from 'node:crypto';
import type { Clock } from './clock.ts';

/**
 * Identifiers (KERNEL.md §1).
 *
 * Primary keys are UUIDv7 (RFC 9562): a 48-bit millisecond timestamp, a 12-bit sequence
 * and 62 random bits. The generator keeps a per-instance sequence so that ids produced in
 * the same millisecond — or while the clock stands still or moves backwards — still sort
 * strictly in creation order. Random bits come from `node:crypto`; `Math.random()` is
 * never an id source (and lint bans it in this package).
 */

/** Branded id types so an EventId cannot be passed where a TenantId is expected. */
export type IdBrand<Name extends string> = string & { readonly __idBrand: Name };

export type TenantId = IdBrand<'TenantId'>;
export type UserId = IdBrand<'UserId'>;
export type WorkspaceId = IdBrand<'WorkspaceId'>;
export type EventId = IdBrand<'EventId'>;
export type GuestId = IdBrand<'GuestId'>;
export type LinkId = IdBrand<'LinkId'>;
export type InfluencerId = IdBrand<'InfluencerId'>;

/**
 * Mark an existing string as a branded id. This is a trust boundary: only use it for
 * values that came from the database, a validated token or `IdGenerator`, never for raw
 * request input.
 */
export function idOf<Name extends string>(value: string): IdBrand<Name> {
  return value as IdBrand<Name>;
}

/** A source of random bytes; injectable so a test can pin the random part. */
export type RandomSource = (length: number) => Uint8Array;

export interface IdGenerator {
  /** A new UUIDv7. Strictly increasing within one generator instance. */
  uuidv7(): string;
}

const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_SEQUENCE = 0xfff; // 12 bits
const MAX_TIMESTAMP_MS = 0xffffffffffffn; // 48 bits

const HEX = '0123456789abcdef';

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) {
    out += HEX[byte >>> 4] ?? '';
    out += HEX[byte & 0x0f] ?? '';
  }
  return out;
}

/**
 * Create a UUIDv7 generator bound to a clock.
 *
 * - `ms > lastMs` → timestamp takes the new value, sequence resets to 0.
 * - `ms <= lastMs` (same millisecond, frozen test clock, clock skew) → sequence + 1;
 *   on 12-bit overflow the timestamp advances by one millisecond and the sequence resets.
 *
 * That makes the hex string sort lexicographically in creation order.
 */
export function createIdGenerator(
  clock: Clock,
  random: RandomSource = nodeRandomBytes,
): IdGenerator {
  let lastMs = -1;
  let sequence = 0;

  return {
    uuidv7(): string {
      const nowMs = Math.floor(clock.now().getTime());
      if (!Number.isFinite(nowMs) || nowMs < 0) {
        throw new TypeError('createIdGenerator: clock returned an invalid instant');
      }

      if (nowMs > lastMs) {
        lastMs = nowMs;
        sequence = 0;
      } else {
        sequence += 1;
        if (sequence > MAX_SEQUENCE) {
          lastMs += 1;
          sequence = 0;
        }
      }

      const timestamp = BigInt(lastMs);
      if (timestamp > MAX_TIMESTAMP_MS) {
        throw new TypeError('createIdGenerator: timestamp does not fit UUIDv7');
      }

      const bytes = new Uint8Array(16);
      let remaining = timestamp;
      for (let index = 5; index >= 0; index -= 1) {
        bytes[index] = Number(remaining & 0xffn);
        remaining >>= 8n;
      }

      // rand_a carries the sequence so same-millisecond ids stay ordered.
      bytes[6] = 0x70 | ((sequence >> 8) & 0x0f);
      bytes[7] = sequence & 0xff;

      // Variant 0b10 plus 62 random bits.
      const randomTail = random(8);
      if (randomTail.length !== 8) {
        throw new TypeError('createIdGenerator: random source must return 8 bytes');
      }
      bytes[8] = 0x80 | (randomTail[0]! & 0x3f);
      for (let index = 1; index < 8; index += 1) {
        bytes[8 + index] = randomTail[index]!;
      }

      const hex = toHex(bytes);
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    },
  };
}

/** True for any RFC 9562 version-7 UUID in canonical lowercase form. */
export function isUuidV7(value: string): boolean {
  return UUID_V7_PATTERN.test(value);
}

/** The millisecond timestamp encoded in a UUIDv7 (the 48 high bits). */
export function uuidv7Timestamp(value: string): number {
  if (!isUuidV7(value)) {
    throw new TypeError('uuidv7Timestamp: not a UUIDv7');
  }
  let timestamp = 0;
  for (const char of value.slice(0, 8) + value.slice(9, 13)) {
    timestamp = timestamp * 16 + Number.parseInt(char, 16);
  }
  return timestamp;
}
