import { CURRENCY_SETTINGS } from '@inv/contracts';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AppError } from './result.ts';
import {
  addMoney,
  allocate,
  applyRateBps,
  createCurrencyAllowList,
  money,
  moneyFromJson,
  moneyToJson,
  mulBps,
  subtractMoney,
  sumMoney,
} from './money.ts';

const PROPERTY_RUNS = 10_000;

// The allow-list is configuration (CODE-1 / G-02): the test reads the registry's declared
// default instead of a code literal, exactly like a runtime builds it from the setting.
const configured = createCurrencyAllowList(CURRENCY_SETTINGS.supported.defaultValue);
const inr = configured.parse('INR');

describe('Money', () => {
  it('is integer minor units and rounds-trips the wire shape as a string', () => {
    const value = money(199_900n, inr);
    expect(value).toEqual({ amountMinor: 199_900n, currency: 'INR' });
    expect(moneyToJson(value)).toEqual({ amountMinor: '199900', currency: 'INR' });
    expect(moneyFromJson({ amountMinor: '199900', currency: 'INR' }, configured)).toEqual(value);
  });

  it('rejects non-integer amounts and unknown currencies', () => {
    expect(() => moneyFromJson({ amountMinor: '1999.00', currency: 'INR' }, configured)).toThrow(
      AppError,
    );
    expect(() => moneyFromJson({ amountMinor: '1999e3', currency: 'INR' }, configured)).toThrow(
      AppError,
    );
    expect(() => moneyFromJson({ amountMinor: '0199900', currency: 'INR' }, configured)).toThrow(
      AppError,
    );
    expect(() => moneyFromJson({ amountMinor: '100', currency: 'USD' }, configured)).toThrow(
      AppError,
    );
  });

  it('validates a currency against the configured allow-list, not a code literal (G-02)', () => {
    const wider = createCurrencyAllowList(['INR', 'USD']);
    expect(configured.allows('USD')).toBe(false);
    expect(wider.allows('USD')).toBe(true);
    const usd = moneyFromJson({ amountMinor: '100', currency: 'USD' }, wider);
    expect(usd).toEqual({ amountMinor: 100n, currency: 'USD' });

    // The rejection names the configured list, so the error is observable configuration.
    try {
      moneyFromJson({ amountMinor: '100', currency: 'USD' }, configured);
      expect.unreachable('USD must be rejected against the seeded allow-list');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).details).toEqual({ currency: 'USD', supported: ['INR'] });
    }
  });

  it('rejects an empty, malformed or duplicate configured allow-list', () => {
    expect(() => createCurrencyAllowList([])).toThrow(TypeError);
    expect(() => createCurrencyAllowList(['inr'])).toThrow(TypeError);
    expect(() => createCurrencyAllowList(['INRR'])).toThrow(TypeError);
    expect(() => createCurrencyAllowList(['INR', 'INR'])).toThrow(TypeError);
  });

  it('adds and subtracts without floats', () => {
    expect(addMoney(money(1n, inr), money(2n, inr))).toEqual(money(3n, inr));
    expect(subtractMoney(money(1n, inr), money(2n, inr))).toEqual(money(-1n, inr));
    expect(sumMoney([money(10n, inr), money(20n, inr), money(-5n, inr)], inr)).toEqual(
      money(25n, inr),
    );
  });

  it('refuses to mix currencies', () => {
    const usd = money(1n, createCurrencyAllowList(['INR', 'USD']).parse('USD'));
    expect(() => addMoney(money(1n, inr), usd)).toThrow(AppError);
    expect(() => sumMoney([money(1n, inr), usd], inr)).toThrow(AppError);
  });

  it('mulBps floors (KERNEL.md §7)', () => {
    expect(mulBps(money(199_900n, inr), 1_800n)).toEqual(money(35_982n, inr));
    expect(mulBps(money(1n, inr), 3_333n)).toEqual(money(0n, inr));
    expect(mulBps(money(100n, inr), 12_500n)).toEqual(money(125n, inr));
  });

  it('applyRateBps honours FLOOR and HALF_UP, including negatives', () => {
    expect(applyRateBps(money(100n, inr), 150n, 'FLOOR')).toEqual(money(1n, inr));
    expect(applyRateBps(money(100n, inr), 150n, 'HALF_UP')).toEqual(money(2n, inr));
    expect(applyRateBps(money(100n, inr), 125n, 'HALF_UP')).toEqual(money(1n, inr));
    expect(applyRateBps(money(-100n, inr), 150n, 'HALF_UP')).toEqual(money(-2n, inr));
    expect(applyRateBps(money(-100n, inr), 150n, 'FLOOR')).toEqual(money(-2n, inr));
  });

  it('allocate never loses or invents a paisa on fixed cases', () => {
    expect(allocate(money(100n, inr), [1n, 1n, 1n], 0).map((m) => m.amountMinor)).toEqual([
      34n,
      33n,
      33n,
    ]);
    expect(allocate(money(100n, inr), [1n, 1n, 1n], 2).map((m) => m.amountMinor)).toEqual([
      33n,
      33n,
      34n,
    ]);
    expect(allocate(money(1n, inr), [1n, 1n, 1n], 1).map((m) => m.amountMinor)).toEqual([
      0n,
      1n,
      0n,
    ]);
    expect(allocate(money(0n, inr), [5n, 5n], 0).map((m) => m.amountMinor)).toEqual([0n, 0n]);
    expect(allocate(money(-100n, inr), [1n, 1n, 1n], 0).map((m) => m.amountMinor)).toEqual([
      -34n,
      -33n,
      -33n,
    ]);
    expect(allocate(money(-100n, inr), [1n, 1n, 1n], 2).map((m) => m.amountMinor)).toEqual([
      -33n,
      -33n,
      -34n,
    ]);
    expect(allocate(money(-1n, inr), [1n, 1n, 1n], 0).map((m) => m.amountMinor)).toEqual([
      -1n,
      0n,
      0n,
    ]);
    expect(allocate(money(1_000n, inr), [7_000n, 3_000n], 1).map((m) => m.amountMinor)).toEqual([
      700n,
      300n,
    ]);
  });

  it('allocate rejects invalid weights and indices', () => {
    expect(() => allocate(money(100n, inr), [], 0)).toThrow(AppError);
    expect(() => allocate(money(100n, inr), [0n, 0n], 0)).toThrow(AppError);
    expect(() => allocate(money(100n, inr), [-1n, 2n], 0)).toThrow(AppError);
    expect(() => allocate(money(100n, inr), [1n, 1n], 2)).toThrow(AppError);
    expect(() => allocate(money(100n, inr), [1n, 1n], -1)).toThrow(AppError);
    expect(() => allocate(money(100n, inr), [1n, 1n], 0.5)).toThrow(AppError);
  });

  it(`sums to the gross over ${PROPERTY_RUNS} random cases (fast-check)`, () => {
    const weights = fc
      .array(fc.bigInt({ min: 0n, max: 1_000_000n }), { minLength: 1, maxLength: 10 })
      .map((parts) => (parts.every((part) => part === 0n) ? [...parts.slice(1), 1n] : parts));

    fc.assert(
      fc.property(
        fc.bigInt({ min: -(10n ** 12n), max: 10n ** 12n }),
        weights,
        fc.nat({ max: 4_096 }),
        (totalMinor, parts, pick) => {
          const remainderTo = pick % parts.length;
          const total = money(totalMinor, inr);
          const shares = allocate(total, parts, remainderTo);

          // 1. Nothing lost, nothing invented.
          const sum = shares.reduce((running, share) => running + share.amountMinor, 0n);
          expect(sum).toBe(totalMinor);
          expect(shares).toHaveLength(parts.length);

          // 2. Every share is floor(|total| × w_i / Σw) with the total's sign; the
          //    remainderTo share also carries the non-negative remainder.
          const weightSum = parts.reduce((running, part) => running + part, 0n);
          const magnitude = totalMinor < 0n ? -totalMinor : totalMinor;
          const sign = totalMinor < 0n ? -1n : 1n;
          const floorDiv = (numerator: bigint, denominator: bigint): bigint => {
            const quotient = numerator / denominator;
            return numerator % denominator !== 0n && numerator < 0n ? quotient - 1n : quotient;
          };
          let remainder = magnitude;
          for (let index = 0; index < parts.length; index += 1) {
            const floored = floorDiv(magnitude * parts[index]!, weightSum);
            remainder -= floored;
            if (index !== remainderTo) {
              expect(shares[index]!.amountMinor).toBe(floored * sign);
            }
          }
          expect(remainder).toBeGreaterThanOrEqual(0n);
          expect(shares[remainderTo]!.amountMinor).toBe(
            (floorDiv(magnitude * parts[remainderTo]!, weightSum) + remainder) * sign,
          );

          // 3. Shares never flip sign relative to the total.
          for (const share of shares) {
            expect(share.amountMinor === 0n || totalMinor > 0n === share.amountMinor > 0n).toBe(
              true,
            );
          }
          return true;
        },
      ),
      { numRuns: PROPERTY_RUNS },
    );

    // Printed in the test output as the evidence the acceptance criterion asks for.
    console.log(`money.allocate property: ${PROPERTY_RUNS} random cases, 0 failures`);
  });
});
