/**
 * The injectable clock (KERNEL.md §8).
 *
 * Domain code never reads the wall clock directly: it asks the context's `Clock`.
 * `SystemClock` is the only implementation that touches the real time, and lint bans
 * `new Date()` / `Date.now()` inside `packages/core/src/modules/**` so the rule is
 * enforced by a gate, not by habit. Tests use `FixedClock` / `AdvancingClock`.
 */
export interface Clock {
  now(): Date;
}

/** Production clock. The single place where the process reads the wall clock. */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/** A clock frozen at one instant (unit and integration tests). */
export class FixedClock implements Clock {
  private instantMs: number;

  constructor(instant: Date) {
    this.instantMs = instant.getTime();
    if (!Number.isFinite(this.instantMs)) {
      throw new TypeError('FixedClock needs a valid Date');
    }
  }

  now(): Date {
    return new Date(this.instantMs);
  }

  /** Change the frozen instant (tests that need two different moments). */
  set(instant: Date): void {
    this.instantMs = instant.getTime();
  }
}

/**
 * A clock that advances by `stepMs` on every `now()` call. Deterministic, and it makes
 * "two calls get different timestamps" explicit instead of accidental.
 */
export class AdvancingClock implements Clock {
  private currentMs: number;
  private readonly stepMs: number;

  constructor(start: Date, stepMs = 1000) {
    if (!Number.isInteger(stepMs) || stepMs <= 0) {
      throw new TypeError('AdvancingClock stepMs must be a positive integer');
    }
    this.currentMs = start.getTime();
    this.stepMs = stepMs;
  }

  now(): Date {
    const instant = new Date(this.currentMs);
    this.currentMs += this.stepMs;
    return instant;
  }

  /** Read the next instant without consuming it. */
  peek(): Date {
    return new Date(this.currentMs);
  }

  /** Move the clock forward without returning an instant. */
  advance(ms: number): void {
    this.currentMs += ms;
  }
}
