import { describe, expect, it } from 'vitest';
import { fullJitterCeiling, fullJitterDelay } from './backoff.ts';

/**
 * QUEUES_AND_JOBS: exponential backoff with full jitter, base 2 s, cap 10 min.
 * The built-in BullMQ exponential has no cap (measured in 6.7.13 `classes/backoffs.js`),
 * so these numbers are the declared policy.
 */
describe('full-jitter exponential backoff', () => {
  const base = 2_000;
  const cap = 600_000;

  it('doubles per attempt and clamps at the 10-minute cap', () => {
    expect(fullJitterCeiling({ attemptsMade: 1, baseDelayMs: base, capMs: cap })).toBe(2_000);
    expect(fullJitterCeiling({ attemptsMade: 2, baseDelayMs: base, capMs: cap })).toBe(4_000);
    expect(fullJitterCeiling({ attemptsMade: 5, baseDelayMs: base, capMs: cap })).toBe(32_000);
    // 2 s * 2^9 = 1024 s > 600 s → capped.
    expect(fullJitterCeiling({ attemptsMade: 10, baseDelayMs: base, capMs: cap })).toBe(600_000);
    // Never above the cap, whatever the attempt count.
    expect(fullJitterCeiling({ attemptsMade: 30, baseDelayMs: base, capMs: cap })).toBe(600_000);
  });

  it('is full jitter: the delay can be 0 and can reach the ceiling', () => {
    const zero = fullJitterDelay({ attemptsMade: 3, baseDelayMs: base, capMs: cap }, () => 0);
    const max = fullJitterDelay(
      { attemptsMade: 3, baseDelayMs: base, capMs: cap },
      (maxExclusive) => maxExclusive - 1,
    );
    expect(zero).toBe(0);
    expect(max).toBe(8_000);
  });

  it('never returns a delay above min(cap, base * 2^(attempt-1))', () => {
    let state = 42;
    const lcg = (maxExclusive: number): number => {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      return state % maxExclusive;
    };
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const ceiling = fullJitterCeiling({ attemptsMade: attempt, baseDelayMs: base, capMs: cap });
      for (let sample = 0; sample < 100; sample += 1) {
        const delay = fullJitterDelay(
          { attemptsMade: attempt, baseDelayMs: base, capMs: cap },
          lcg,
        );
        expect(delay).toBeGreaterThanOrEqual(0);
        expect(delay).toBeLessThanOrEqual(ceiling);
      }
    }
  });
});
