import { AppError } from './result.ts';

/**
 * Money (KERNEL.md §7; Bible §8, §21).
 *
 * Integer minor units in `bigint` plus a currency. Never a float, never a JS `number`.
 * The API serialises `{ "amountMinor": "199900", "currency": "INR" }` (API_CONVENTIONS §4);
 * inside the kernel `amountMinor` stays a `bigint` so large ledgers cannot silently lose
 * precision.
 *
 * The supported-currency allow-list is configuration, not code (PRD A-01 "currency field kept
 * configurable"; owner rule R-1; audit row G-02). The `money.supported_currencies` setting in
 * `platform_settings` — registered in `packages/contracts/src/config-registry.ts` and seeded
 * by `packages/db/scripts/seed.mjs` — is the only source of allowed codes. Nothing in this
 * module names a currency or a default currency: build the allow-list with
 * `createCurrencyAllowList(configuredCodes)` and parse wire input through it.
 */

/** ISO-4217 alpha-3 currency code, as configured (branded so raw strings do not flow as codes). */
export type CurrencyCode = string & { readonly __currencyBrand: 'CurrencyCode' };

export interface Money {
  readonly amountMinor: bigint;
  readonly currency: CurrencyCode;
}

export type Rounding = 'FLOOR' | 'HALF_UP';

/** ISO-4217 alpha-3 shape; membership is decided by the configured allow-list, not this regex. */
const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;

/**
 * The configured supported-currency allow-list (R-1).
 *
 * `createCurrencyAllowList` validates the configured codes once; `parse` is the trust boundary
 * for a currency string from the wire (or from a stored row). Adding a currency is an admin
 * change to the `money.supported_currencies` setting — no code change, no deploy.
 */
export interface CurrencyAllowList {
  /** The configured codes, in configured order. */
  readonly codes: readonly CurrencyCode[];
  /** True when `currency` is in the configured allow-list. */
  allows(currency: string): boolean;
  /** Validate a currency string against the configured allow-list; throws VALIDATION_FAILED. */
  parse(currency: string): CurrencyCode;
}

export function createCurrencyAllowList(codes: readonly string[]): CurrencyAllowList {
  if (codes.length === 0) {
    throw new TypeError('createCurrencyAllowList: the configured currency allow-list is empty');
  }
  const accepted: CurrencyCode[] = [];
  for (const code of codes) {
    if (!CURRENCY_CODE_PATTERN.test(code)) {
      throw new TypeError(`createCurrencyAllowList: not an ISO-4217 alpha-3 code: ${code}`);
    }
    const branded = code as CurrencyCode;
    if (accepted.includes(branded)) {
      throw new TypeError(`createCurrencyAllowList: duplicate currency code: ${code}`);
    }
    accepted.push(branded);
  }
  return Object.freeze({
    codes: Object.freeze([...accepted]),
    allows(currency: string): boolean {
      return accepted.includes(currency as CurrencyCode);
    },
    parse(currency: string): CurrencyCode {
      if (!accepted.includes(currency as CurrencyCode)) {
        throw new AppError('VALIDATION_FAILED', {
          details: { currency, supported: [...accepted] },
          message: `Unsupported currency: ${currency}`,
        });
      }
      return currency as CurrencyCode;
    },
  });
}

const MINOR_UNITS_STRING = /^-?(?:0|[1-9][0-9]*)$/;

/** Build Money from a bigint (or an integer-shaped string) in minor units. */
export function money(amountMinor: bigint | string, currency: CurrencyCode): Money {
  const value = typeof amountMinor === 'bigint' ? amountMinor : parseMinor(amountMinor);
  return Object.freeze({ amountMinor: value, currency });
}

function parseMinor(amountMinor: string): bigint {
  if (!MINOR_UNITS_STRING.test(amountMinor)) {
    throw new AppError('VALIDATION_FAILED', {
      details: { amountMinor },
      message: 'amountMinor must be an integer string in minor units',
    });
  }
  return BigInt(amountMinor);
}

/** Parse the wire shape (`{ amountMinor: "199900", currency: "INR" }`) against the configured allow-list. */
export function moneyFromJson(
  value: {
    readonly amountMinor: string;
    readonly currency: string;
  },
  allowed: CurrencyAllowList,
): Money {
  const currency = allowed.parse(value.currency);
  return money(parseMinor(value.amountMinor), currency);
}

/** Serialise to the wire shape; the amount is a string, never a JSON number. */
export function moneyToJson(value: Money): {
  readonly amountMinor: string;
  readonly currency: CurrencyCode;
} {
  return { amountMinor: value.amountMinor.toString(), currency: value.currency };
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new AppError('VALIDATION_FAILED', {
      details: { left: a.currency, right: b.currency },
      message: 'Currency mismatch',
    });
  }
}

export function addMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtractMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

export function negateMoney(value: Money): Money {
  return money(-value.amountMinor, value.currency);
}

export function isZeroMoney(value: Money): boolean {
  return value.amountMinor === 0n;
}

export function isNegativeMoney(value: Money): boolean {
  return value.amountMinor < 0n;
}

/** Sum values of one currency; `currency` is explicit — there is no default currency in code. */
export function sumMoney(values: readonly Money[], currency: CurrencyCode): Money {
  let total = 0n;
  for (const value of values) {
    if (value.currency !== currency) {
      throw new AppError('VALIDATION_FAILED', {
        details: { expected: currency, found: value.currency },
        message: 'Currency mismatch',
      });
    }
    total += value.amountMinor;
  }
  return money(total, currency);
}

function divideRounded(numerator: bigint, denominator: bigint, rounding: Rounding): bigint {
  const quotient = numerator / denominator; // BigInt division truncates toward zero
  const remainder = numerator % denominator;
  if (remainder === 0n) {
    return quotient;
  }
  if (rounding === 'HALF_UP') {
    const twiceRemainder = (remainder < 0n ? -remainder : remainder) * 2n;
    if (twiceRemainder >= denominator) {
      return quotient + (numerator < 0n ? -1n : 1n);
    }
    return quotient;
  }
  // FLOOR: toward negative infinity, as documented for tax lines.
  return numerator < 0n ? quotient - 1n : quotient;
}

/** `floor(amount × bps / 10000)` — KERNEL.md §7. */
export function mulBps(value: Money, bps: bigint): Money {
  return money((value.amountMinor * bps) / 10_000n, value.currency);
}

/** Apply a rate in basis points with an explicit rounding mode. */
export function applyRateBps(value: Money, bps: bigint, rounding: Rounding = 'FLOOR'): Money {
  return money(divideRounded(value.amountMinor * bps, 10_000n, rounding), value.currency);
}

function floorDiv(numerator: bigint, denominator: bigint): bigint {
  const quotient = numerator / denominator; // truncates toward zero
  const remainder = numerator % denominator;
  if (remainder !== 0n && numerator < 0n !== denominator < 0n) {
    return quotient - 1n;
  }
  return quotient;
}

/**
 * Split `total` across `weights` (integers, e.g. basis points or head counts):
 *
 * - every share is `floor(|total| × weight_i / Σweights)`, carrying the total's sign, so a
 *   refund split cannot produce a positive share;
 * - the non-negative remainder (0 ≤ r < number of parts) goes to `remainderTo`, again with
 *   the total's sign,
 *
 * so `Σ shares === total.amountMinor` exactly — no paisa is invented or lost, and every
 * share keeps the total's sign. That is the property the fast-check test proves over
 * 10 000 random cases.
 */
export function allocate(total: Money, weights: readonly bigint[], remainderTo: number): Money[] {
  if (weights.length === 0) {
    throw new AppError('VALIDATION_FAILED', { message: 'allocate needs at least one weight' });
  }
  if (!Number.isInteger(remainderTo) || remainderTo < 0 || remainderTo >= weights.length) {
    throw new AppError('VALIDATION_FAILED', {
      details: { remainderTo, parts: weights.length },
      message: 'remainderTo must index one of the weights',
    });
  }

  let weightSum = 0n;
  for (const weight of weights) {
    if (weight < 0n) {
      throw new AppError('VALIDATION_FAILED', {
        details: { weight: weight.toString() },
        message: 'allocate weights must be non-negative',
      });
    }
    weightSum += weight;
  }
  if (weightSum === 0n) {
    throw new AppError('VALIDATION_FAILED', { message: 'allocate weights must not all be zero' });
  }

  const sign = total.amountMinor < 0n ? -1n : 1n;
  const magnitude = total.amountMinor < 0n ? -total.amountMinor : total.amountMinor;

  const shares: bigint[] = [];
  let distributed = 0n;
  for (const weight of weights) {
    const share = floorDiv(magnitude * weight, weightSum);
    shares.push(share * sign);
    distributed += share;
  }

  const remainder = magnitude - distributed;
  shares[remainderTo] = shares[remainderTo]! + remainder * sign;

  return shares.map((amountMinor) => money(amountMinor, total.currency));
}
