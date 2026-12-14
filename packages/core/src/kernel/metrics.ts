/**
 * Metrics seam (P5-05).
 *
 * The kernel emits counters and gauges through this interface; the runtime binds it to
 * OpenTelemetry (P5-15) or to a recording sink in tests. No vendor import lives here.
 *
 * The outbox lag alert is **AL-06** (docs/backend/QUEUES_AND_JOBS.md, "Outbox relay":
 * oldest unpublished row older than 60 s = warning; 300 s = page). The kernel measures and
 * emits; the alert rule itself is P5-15's.
 */

export interface MetricTags {
  readonly [key: string]: string;
}

export interface MetricsSink {
  gauge(name: string, value: number, tags?: MetricTags): void;
  counter(name: string, value?: number, tags?: MetricTags): void;
}

export const ALERT_OUTBOX_LAG = 'AL-06';

export const KERNEL_METRICS = Object.freeze({
  outboxUnpublishedRows: 'outbox.unpublished_rows',
  outboxOldestUnpublishedSeconds: 'outbox.oldest_unpublished_seconds',
  outboxLagAlarm: 'outbox.lag_alarm',
});

export interface MetricSample {
  readonly kind: 'counter' | 'gauge';
  readonly name: string;
  readonly value: number;
  readonly tags: MetricTags;
}

/** A sink that remembers every sample — for tests and for local development. */
export function createRecordingMetrics(): MetricsSink & {
  readonly samples: readonly MetricSample[];
} {
  const recorded: MetricSample[] = [];
  return {
    samples: recorded,
    gauge(name, value, tags = {}) {
      recorded.push({ kind: 'gauge', name, value, tags });
    },
    counter(name, value = 1, tags = {}) {
      recorded.push({ kind: 'counter', name, value, tags });
    },
  };
}
