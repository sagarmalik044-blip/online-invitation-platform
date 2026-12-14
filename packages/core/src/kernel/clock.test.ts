import { describe, expect, it } from 'vitest';
import { AdvancingClock, FixedClock, SystemClock } from './clock.ts';

describe('Clock', () => {
  it('FixedClock returns the same instant, as a copy', () => {
    const instant = new Date(Date.UTC(2026, 0, 1, 0, 0, 0));
    const clock = new FixedClock(instant);
    const first = clock.now();
    first.setUTCFullYear(1999); // mutating the returned Date must not affect the clock

    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(clock.now()).not.toBe(clock.now());
  });

  it('FixedClock can jump to a new instant', () => {
    const clock = new FixedClock(new Date(Date.UTC(2026, 0, 1)));
    clock.set(new Date(Date.UTC(2026, 0, 2)));
    expect(clock.now().toISOString()).toBe('2026-01-02T00:00:00.000Z');
  });

  it('AdvancingClock advances by the step on every read and can be peeked', () => {
    const clock = new AdvancingClock(new Date(Date.UTC(2026, 0, 1)), 500);
    expect(clock.peek().toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:00.500Z');
    clock.advance(2_000);
    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:03.000Z');
  });

  it('SystemClock reads the wall clock within a tolerance', () => {
    const before = Date.now();
    const value = new SystemClock().now().getTime();
    const after = Date.now();
    expect(value).toBeGreaterThanOrEqual(before);
    expect(value).toBeLessThanOrEqual(after);
  });

  it('rejects invalid construction', () => {
    expect(() => new FixedClock(new Date(Number.NaN))).toThrow(TypeError);
    expect(() => new AdvancingClock(new Date(), 0)).toThrow(TypeError);
    expect(() => new AdvancingClock(new Date(), 1.5)).toThrow(TypeError);
  });
});
