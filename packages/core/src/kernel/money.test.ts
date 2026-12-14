import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AppError } from './result.ts';
import {
  addMoney,
  allocate,
  applyRateBps,
  money,
  moneyFromJson,
  moneyToJson,
  mulBps,
  subtractMoney,
  sumMoney,
} from './money.ts';

const PROPERTY_RUNS = 10_000;

describe('Money', () => {
  it('is integer minor units and rounds-trips the wire shape as a string', () => {
    const value = money(199_900n);
    expect(value).toEqual({ amountMinor: 199_900n, currency: 'INR' });
    expect(moneyToJson(value)).toEqual({ amountMinor: '199900', currency: 'INR' });
    expect(moneyFromJson({ amountMinor: '199900', currency: 'INR' })).toEqual(value);
  });

  it('rejects non-integer amounts and unknown currencies', () => {
    expect(() => moneyFromJson({ amountMinor: '1999.00', currency: 'INR' })).toThrow(AppError);
    expect(() => moneyFromJson({ amountMinor: '1999e3', currency: 'INR' })).toThrow(AppError);
    expect(() => moneyFromJson({ amountMinor: '0199900', currency: 'INR' })).toThrow(AppError);
    expect(() => moneyFromJson({ amountMinor: '100', currency: 'USD' })).toThrow(AppError);
  });

  it('adds and subtracts without floats', () => {
    expect(addMoney(money(1n), money(2n))).toEqual(money(3n));
    expect(subtractMoney(money(1n), money(2n))).toEqual(money(-1n));
    expect(sumMoney([money(10n), money(20n), money(-5n)])).toEqual(money(25n));
  });

  it('refuses to mix currencies', () => {
    const usd = { amountMinor: 1n, currency: 'USD' as never };
    expect(() => addMoney(money(1n), usd)).toThrow(AppError);
    expect(() => sumMoney([money(1n), usd])).toThrow(AppError);
  });

  it('mulBps floors (KERNEL.md §7)', () => {
    expect(mulBps(money(199_900n), 1_800n)).toEqual(money(35_982n));
    expect(mulBps(money(1n), 3_333n)).toEqual(money(0n));
    expect(mulBps(money(100n), 12_500n)).toEqual(money(125n));
  });

  it('applyRateBps honours FLOOR and HALF_UP, including negatives', () => {
    expect(applyRateBps(money(100n), 150n, 'FLOOR')).toEqual(money(1n));
    expect(applyRateBps(money(100n), 150n, 'HALF_UP')).toEqual(money(2n));
    expect(applyRateBps(money(100n), 125n, 'HALF_UP')).toEqual(money(1n));
    expect(applyRateBps(money(-100n), 150n, 'HALF_UP')).toEqual(money(-2n));
    expect(applyRateBps(money(-100n), 150n, 'FLOOR')).toEqual(money(-2n));
  });

  it('allocate never loses or invents a paisa on fixed cases', () => {
    expect(allocate(money(100n), [1n, 1n, 1n], 0).map((m) => m.amountMinor)).toEqual([
      34n,
      33n,
      33n,
    ]);
    expect(allocate(money(100n), [1n, 1n, 1n], 2).map((m) => m.amountMinor)).toEqual([
      33n,
      33n,
      34n,
    ]);
    expect(allocate(money(1n), [1n, 1n, 1n], 1).map((m) => m.amountMinor)).toEqual([0n, 1n, 0n]);
    expect(allocate(money(0n), [5n, 5n], 0).map((m) => m.amountMinor)).toEqual([0n, 0n]);
    expect(allocate(money(-100n), [1n, 1n, 1n], 0).map((m) => m.amountMinor)).toEqual([
      -34n,
      -33n,
      -33n,
    ]);
    expect(allocate(money(-100n), [1n, 1n, 1n], 2).map((m) => m.amountMinor)).toEqual([
      -33n,
      -33n,
      -34n,
    ]);
    expect(allocate(money(-1n), [1n, 1n, 1n], 0).map((m) => m.amountMinor)).toEqual([-1n, 0n, 0n]);
    expect(allocate(money(1_000n), [7_000n, 3_000n], 1).map((m) => m.amountMinor)).toEqual([
      700n,
      300n,
    ]);
  });

  it('allocate rejects invalid weights and indices', () => {
    expect(() => allocate(money(100n), [], 0)).toThrow(AppError);
    expect(() => allocate(money(100n), [0n, 0n], 0)).toThrow(AppError);
    expect(() => allocate(money(100n), [-1n, 2n], 0)).toThrow(AppError);
    expect(() => allocate(money(100n), [1n, 1n], 2)).toThrow(AppError);
    expect(() => allocate(money(100n), [1n, 1n], -1)).toThrow(AppError);
    expect(() => allocate(money(100n), [1n, 1n], 0.5)).toThrow(AppError);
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
          const total = money(totalMinor);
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
