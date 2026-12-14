import { randomInt } from 'node:crypto';
import type { BackoffStrategy } from 'bullmq';

/**
 * Retry backoff (QUEUES_AND_JOBS, "Retry defaults"): **exponential with full jitter,
 * base 2 s, cap 10 min**, with `attempts` per job.
 *
 * BullMQ's built-in `exponential` supports a jitter percentage but **no cap** (measured in
 * bullmq 6.7.13 `classes/backoffs.js`: `round(2^(attemptsMade-1) * delay)`, jitter scales
 * that value, nothing clamps it). With 10-attempt jobs the built-in would reach ~17 min,
 * past the declared 10-minute cap, so the worker registers this custom strategy:
 *
 *   maxDelay = min(cap, base * 2^(attemptsMade - 1))
 *   delay    = random integer in [0, maxDelay]      (full jitter)
 *
 * `Math.random()` is banned in product code by the P5-05 lint gate (ids must come from
 * crypto); jitter is not an id, and `crypto.randomInt` is used anyway so the ban stays
 * absolute.
 */

export const FULL_JITTER_BACKOFF = 'exponential-full-jitter';

export interface FullJitterInput {
  readonly attemptsMade: number;
  readonly baseDelayMs: number;
  readonly capMs: number;
}

/** Upper bound of the next delay, before jitter (exported for the unit test). */
export function fullJitterCeiling(input: FullJitterInput): number {
  const attempt = Math.max(1, Math.trunc(input.attemptsMade));
  const exponential = input.baseDelayMs * 2 ** (attempt - 1);
  return Math.min(input.capMs, exponential);
}

export function fullJitterDelay(
  input: FullJitterInput,
  randomBelow: (maxExclusive: number) => number,
): number {
  const ceiling = fullJitterCeiling(input);
  if (ceiling <= 0) return 0;
  // randomInt(max) returns [0, max); the ceiling itself is an allowed delay.
  return Math.min(ceiling, randomBelow(ceiling + 1));
}

/**
 * The strategy BullMQ calls for a job whose `backoff.type` is `exponential-full-jitter`.
 * `job.opts.backoff.delay` carries the per-job base (QUEUES_AND_JOBS rows override the
 * default where the catalogue says so); the cap is the configured global.
 */
export function createFullJitterBackoff(
  capMs: number,
  defaultBaseDelayMs: number,
): BackoffStrategy {
  return (attemptsMade, type, _err, job) => {
    if (type !== FULL_JITTER_BACKOFF) {
      // A different custom type is a configuration error; fall back to the declared base so
      // the job still retries, and let the caller's validation have caught the name.
      return defaultBaseDelayMs;
    }
    const jobBackoff = job?.opts?.backoff;
    const configuredBase =
      typeof jobBackoff === 'object' && typeof jobBackoff.delay === 'number'
        ? jobBackoff.delay
        : defaultBaseDelayMs;
    return fullJitterDelay({ attemptsMade, baseDelayMs: configuredBase, capMs }, (maxExclusive) =>
      randomInt(maxExclusive),
    );
  };
}
