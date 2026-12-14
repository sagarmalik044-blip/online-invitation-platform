import { describe, expect, it } from 'vitest';
import { loadWorkerConfig } from '../config/worker-config.ts';
import {
  getJobConfig,
  getQueueConfig,
  idempotencyTtlMs,
  isAnalyticsQueue,
  isMoneyQueue,
  jobOptionsFor,
  queueNames,
} from './queue-catalogue.ts';

describe('queue catalogue lookups', () => {
  const config = loadWorkerConfig();

  it('opens every catalogue queue and nothing else', () => {
    expect(queueNames(config)).toContain('payments');
    expect(queueNames(config)).toContain('trust-safety');
    expect(queueNames(config)).not.toContain('default');
    expect(() => getQueueConfig(config, 'adhoc')).toThrow(/unknown queue/);
    expect(() => getJobConfig(config, 'payments', 'payments.nope')).toThrow(/unknown job/);
  });

  it('builds job options from the declared retry policy', () => {
    const expire = jobOptionsFor(config, 'payments', 'payments.expire-orders');
    expect(expire.attempts).toBe(3);
    expect(expire.backoff).toEqual({ type: 'exponential-full-jitter', delay: 2_000 });
    expect(expire.removeOnFail).toEqual({ age: 7 * 24 * 60 * 60, count: 5_000 });

    // The one fixed-backoff row in the catalogue: reconciliation retries every 30 min.
    const reconciliation = jobOptionsFor(config, 'reconciliation', 'reconciliation.daily');
    expect(reconciliation.attempts).toBe(5);
    expect(reconciliation.backoff).toEqual({ type: 'fixed', delay: 1_800_000 });
  });

  it('uses the money TTL for money queues and the default elsewhere', () => {
    expect(isMoneyQueue(config, 'payouts')).toBe(true);
    expect(isMoneyQueue(config, 'notifications')).toBe(false);
    expect(idempotencyTtlMs(config, 'payouts')).toBe(config.defaults.moneyIdempotencyTtlMs);
    expect(idempotencyTtlMs(config, 'notifications')).toBe(config.defaults.idempotencyTtlMs);
  });

  it('marks only the analytics queue for the separate analytics database (ADR-012 A1)', () => {
    expect(isAnalyticsQueue(config, 'analytics')).toBe(true);
    expect(isAnalyticsQueue(config, 'payments')).toBe(false);
    expect(isAnalyticsQueue(config, 'media')).toBe(false);
  });
});
