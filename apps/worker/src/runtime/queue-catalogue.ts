import type { JobsOptions } from 'bullmq';
import type { JobConfig, QueueConfig, WorkerConfig } from '../config/worker-config.ts';
import { FULL_JITTER_BACKOFF } from './backoff.ts';

/**
 * Queue and job lookup against the data-declared catalogue (`config/worker.json`).
 *
 * There is **no ad-hoc queue name**: every producer, consumer, scheduler and route goes
 * through these helpers, and an unknown name is a configuration/programmer error that stops
 * the call instead of inventing a queue (QUEUES_AND_JOBS "Queues, workers and code location").
 */

export function queueNames(config: WorkerConfig): readonly string[] {
  return Object.keys(config.queues);
}

export function getQueueConfig(config: WorkerConfig, queue: string): QueueConfig {
  const found = config.queues[queue];
  if (found === undefined) {
    throw new TypeError(`unknown queue "${queue}": not in apps/worker/config/worker.json`);
  }
  return found;
}

export function getJobConfig(config: WorkerConfig, queue: string, job: string): JobConfig {
  const queueConfig = getQueueConfig(config, queue);
  const found = queueConfig.jobs[job];
  if (found === undefined) {
    throw new TypeError(`unknown job "${job}" on queue "${queue}": not in the catalogue`);
  }
  return found;
}

export function isMoneyQueue(config: WorkerConfig, queue: string): boolean {
  return config.moneyQueues.includes(queue);
}

/** ADR-012 Amendment 1: jobs on these queues receive the separate analytics database. */
export function isAnalyticsQueue(config: WorkerConfig, queue: string): boolean {
  return config.analyticsQueues.includes(queue);
}

export function idempotencyTtlMs(config: WorkerConfig, queue: string): number {
  return isMoneyQueue(config, queue)
    ? config.defaults.moneyIdempotencyTtlMs
    : config.defaults.idempotencyTtlMs;
}

/**
 * BullMQ job options for one catalogue job. `attempts` and the backoff come from the
 * declared policy; completed/failed jobs are kept long enough for the DLQ move and the
 * ops dashboard, and are then aged out (nothing is dropped before it is dead-lettered).
 */
export function jobOptionsFor(config: WorkerConfig, queue: string, job: string): JobsOptions {
  const jobConfig = getJobConfig(config, queue, job);
  const backoffKind = jobConfig.backoff ?? config.defaults.backoff;
  const backoffDelayMs = jobConfig.backoffDelayMs ?? config.defaults.backoffDelayMs;

  const backoff: JobsOptions['backoff'] =
    backoffKind === 'fixed'
      ? { type: 'fixed', delay: backoffDelayMs }
      : { type: FULL_JITTER_BACKOFF, delay: backoffDelayMs };

  return {
    attempts: jobConfig.attempts,
    backoff,
    removeOnComplete: { age: 60 * 60, count: 1_000 },
    removeOnFail: { age: 7 * 24 * 60 * 60, count: 5_000 },
  };
}

/** Queues that have at least one registered handler, in catalogue order. */
export function queuesWithHandlers(
  config: WorkerConfig,
  hasHandler: (queue: string, job: string) => boolean,
): readonly string[] {
  return queueNames(config).filter((queue) => {
    const queueConfig = config.queues[queue];
    if (queueConfig === undefined) return false;
    return Object.keys(queueConfig.jobs).some((job) => hasHandler(queue, job));
  });
}
