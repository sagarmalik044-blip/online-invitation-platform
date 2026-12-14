import { AppError } from './result.ts';

/**
 * Money (KERNEL.md §7; Bible §8, §21).
 *
 * Integer minor units in `bigint` plus a currency. Never a float, never a JS `number`.
 * The API serialises `{ "amountMinor": "199900", "currency": "INR" }` (API_CONVENTIONS §4);
 * inside the kernel `amountMinor` stays a `bigint` so large ledgers cannot silently lose
 * precision.
 *
 * R1 has one currency: INR (OD-10). A new currency is configuration, not code (R-1).
 */

export const SUPPORTED_CURRENCIES = Object.freeze(['INR'] as const);

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export interface Money {
  readonly amountMinor: bigint;
  readonly currency: CurrencyCode;
}

export type Rounding = 'FLOOR' | 'HALF_UP';

const MINOR_UNITS_STRING = /^-?(?:0|[1-9][0-9]*)$/;

function assertCurrency(currency: string): asserts currency is CurrencyCode {
  if (!(SUPPORTED_CURRENCIES as readonly string[]).includes(currency)) {
    throw new AppError('VALIDATION_FAILED', {
      details: { currency, supported: [...SUPPORTED_CURRENCIES] },
      message: `Unsupported currency: ${currency}`,
    });
  }
}

/** Build Money from a bigint (or an integer-shaped string) in minor units. */
export function money(amountMinor: bigint | string, currency: CurrencyCode = 'INR'): Money {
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

/** Parse the wire shape (`{ amountMinor: "199900", currency: "INR" }`). */
export function moneyFromJson(value: {
  readonly amountMinor: string;
  readonly currency: string;
}): Money {
  assertCurrency(value.currency);
  return money(parseMinor(value.amountMinor), value.currency);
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

export function sumMoney(values: readonly Money[], currency: CurrencyCode = 'INR'): Money {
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
