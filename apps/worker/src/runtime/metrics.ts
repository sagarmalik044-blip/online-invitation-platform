import type { MetricTags, MetricsSink } from '@inv/core';

/**
 * In-process metrics registry behind the kernel's `MetricsSink` seam (P5-05) and the
 * worker's own queue/DLQ metrics (QUEUES_AND_JOBS "Metrics"; OBSERVABILITY §3 "Queues").
 *
 * The registry renders the **Prometheus text exposition format** (version 0.0.4), which is
 * what a Prometheus server scrapes. Kernel metric names use dots (`outbox.unpublished_rows`);
 * Prometheus metric names may not, so the renderer maps every illegal character to `_` —
 * one documented mapping, applied only at exposition time.
 *
 * Local evidence: P5-07's proof scrapes this endpoint with a real Prometheus 3.16.0 and
 * shows the AL-05 DLQ rule firing. The production wiring (collector, Grafana Cloud) is
 * P5-15's; this file only makes the numbers observable.
 */

export interface MetricsSnapshotSample {
  readonly kind: 'counter' | 'gauge';
  readonly name: string;
  readonly value: number;
  readonly tags: MetricTags;
}

const METRIC_NAME_RE = /[^a-zA-Z0-9_:]/g;

export function sanitizeMetricName(name: string): string {
  return name.replace(METRIC_NAME_RE, '_');
}

function sanitizeLabelName(name: string): string {
  const sanitized = name.replace(METRIC_NAME_RE, '_');
  // Prometheus label names may not start with a digit or `__` (reserved).
  return /^[0-9]/.test(sanitized) ? `_${sanitized}` : sanitized;
}

function escapeLabelValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function tagKey(tags: MetricTags): string {
  return Object.entries(tags)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\u0000');
}

function formatLabels(tags: MetricTags): string {
  const entries = Object.entries(tags).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (entries.length === 0) return '';
  return `{${entries
    .map(([key, value]) => `${sanitizeLabelName(key)}="${escapeLabelValue(value)}"`)
    .join(',')}}`;
}

interface SampleState {
  readonly kind: 'counter' | 'gauge';
  readonly name: string;
  readonly tags: MetricTags;
  value: number;
}

export class MetricsRegistry implements MetricsSink {
  private readonly samples = new Map<string, SampleState>();

  counter(name: string, value = 1, tags: MetricTags = {}): void {
    const key = `${name}\u0000${tagKey(tags)}`;
    const existing = this.samples.get(key);
    if (existing !== undefined) {
      if (existing.kind === 'counter') existing.value += value;
      // Same name with another kind is a programmer error; keep the first kind so the
      // exposition stays valid and the worker never crashes on a metrics call.
      return;
    }
    this.samples.set(key, { kind: 'counter', name, tags, value });
  }

  gauge(name: string, value: number, tags: MetricTags = {}): void {
    const key = `${name}\u0000${tagKey(tags)}`;
    const existing = this.samples.get(key);
    if (existing !== undefined) {
      if (existing.kind === 'gauge') existing.value = value;
      return;
    }
    this.samples.set(key, { kind: 'gauge', name, tags, value });
  }

  /** A copy for assertions and for the metrics server. */
  snapshot(): readonly MetricsSnapshotSample[] {
    return [...this.samples.values()]
      .map((sample) => ({
        kind: sample.kind,
        name: sample.name,
        value: sample.value,
        tags: sample.tags,
      }))
      .sort((a, b) => {
        if (a.name !== b.name) return a.name < b.name ? -1 : 1;
        return tagKey(a.tags) < tagKey(b.tags) ? -1 : 1;
      });
  }

  value(kind: 'counter' | 'gauge', name: string, tags: MetricTags = {}): number | undefined {
    const sample = this.samples.get(`${name}\u0000${tagKey(tags)}`);
    return sample?.kind === kind ? sample.value : undefined;
  }

  /** Prometheus text exposition, sorted name → label set for a stable output. */
  render(): string {
    const lines: string[] = [];
    const typed = new Set<string>();
    for (const sample of this.snapshot()) {
      const metricName = sanitizeMetricName(sample.name);
      if (!typed.has(metricName)) {
        typed.add(metricName);
        lines.push(`# TYPE ${metricName} ${sample.kind}`);
      }
      lines.push(`${metricName}${formatLabels(sample.tags)} ${sample.value}`);
    }
    return `${lines.join('\n')}\n`;
  }
}

/** Worker metric names, one place (OBSERVABILITY §3 queue list + QUEUES_AND_JOBS metrics). */
export const WORKER_METRICS = Object.freeze({
  jobsProcessed: 'worker_jobs_processed_total',
  jobsFailed: 'worker_jobs_failed_total',
  jobDurationSeconds: 'worker_job_duration_seconds',
  jobTimeouts: 'worker_job_timeouts_total',
  dlqMessages: 'worker_dlq_messages_total',
  dlqDepth: 'worker_dlq_depth',
  queueDepth: 'worker_queue_depth',
  queueOldestJobSeconds: 'worker_queue_oldest_job_seconds',
  queueConsumers: 'worker_queue_consumers',
  outboxPublished: 'worker_outbox_published_total',
  outboxDuplicatePublish: 'worker_outbox_duplicate_publish_total',
  outboxUnrouted: 'worker_outbox_unrouted_total',
  outboxRelayErrors: 'worker_outbox_relay_errors_total',
  outboxLagAlarm: 'outbox_lag_alarm',
  flagEvaluationFailed: 'worker_flag_evaluation_failed_total',
  schedulesDeclared: 'worker_schedules_declared',
  schedulesRegistered: 'worker_schedules_registered',
  schedulerLeader: 'worker_scheduler_leader',
  schedulerTicks: 'worker_scheduler_ticks_total',
  schedulerErrors: 'worker_scheduler_errors_total',
  shutdownStarted: 'worker_shutdown_started_total',
  shutdownSeconds: 'worker_shutdown_seconds',
  shutdownForced: 'worker_shutdown_forced_total',
});
