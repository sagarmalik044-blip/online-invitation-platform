import { describe, expect, it } from 'vitest';
import { MetricsRegistry, sanitizeMetricName } from './metrics.ts';

describe('Prometheus metrics registry', () => {
  it('counters accumulate per label set, gauges replace', () => {
    const registry = new MetricsRegistry();
    registry.counter('worker_jobs_processed_total', 1, { queue: 'payments' });
    registry.counter('worker_jobs_processed_total', 2, { queue: 'payments' });
    registry.counter('worker_jobs_processed_total', 1, { queue: 'ledger' });
    registry.gauge('worker_dlq_depth', 1, { queue: 'payouts' });
    registry.gauge('worker_dlq_depth', 3, { queue: 'payouts' });

    expect(registry.value('counter', 'worker_jobs_processed_total', { queue: 'payments' })).toBe(3);
    expect(registry.value('counter', 'worker_jobs_processed_total', { queue: 'ledger' })).toBe(1);
    expect(registry.value('gauge', 'worker_dlq_depth', { queue: 'payouts' })).toBe(3);
  });

  it('renders the Prometheus text format and maps dotted kernel names to valid metric names', () => {
    const registry = new MetricsRegistry();
    registry.counter('outbox.lag_alarm', 1, { alert: 'AL-06', thresholdSeconds: '60' });
    registry.gauge('outbox.oldest_unpublished_seconds', 61);

    const text = registry.render();
    expect(text).toContain('# TYPE outbox_lag_alarm counter');
    expect(text).toContain('outbox_lag_alarm{alert="AL-06",thresholdSeconds="60"} 1');
    expect(text).toContain('# TYPE outbox_oldest_unpublished_seconds gauge');
    expect(text).toContain('outbox_oldest_unpublished_seconds 61');
    expect(sanitizeMetricName('worker_dlq_depth')).toBe('worker_dlq_depth');
  });

  it('escapes label values', () => {
    const registry = new MetricsRegistry();
    registry.counter('worker_test_total', 1, { reason: 'a"b\\c' });
    expect(registry.render()).toContain('reason="a\\"b\\\\c"');
  });

  it('cannot be spoofed by a caller with a different kind for the same name', () => {
    const registry = new MetricsRegistry();
    registry.gauge('worker_x', 5);
    registry.counter('worker_x', 2);
    // First kind wins for a given name; the second call is kept out rather than corrupting
    // the exposition (a counter and gauge of one name is a programmer error).
    expect(registry.value('gauge', 'worker_x')).toBe(5);
    expect(registry.value('counter', 'worker_x')).toBeUndefined();
  });
});
