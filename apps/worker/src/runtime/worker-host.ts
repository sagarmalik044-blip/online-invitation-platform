import { jobEnvelopeSchema } from '@inv/contracts';
import { AppError } from '@inv/core';
import type { Clock, FlagClient, IdGenerator, MetricsSink, SqlPool } from '@inv/core';
import { UnrecoverableError, Queue, Worker } from 'bullmq';
import type { Job } from 'bullmq';
import type { Redis } from 'ioredis';
import type { JobConfig, WorkerConfig } from '../config/worker-config.ts';
import { createFullJitterBackoff } from './backoff.ts';
import { NonRetryableJobError, buildDlqPayload, dlqDecision, dlqQueueName } from './dlq.ts';
import type { JobHandlerRegistry } from './job-registry.ts';
import type { Logger } from './logger.ts';
import { WORKER_METRICS } from './metrics.ts';
import { getJobConfig, queuesWithHandlers } from './queue-catalogue.ts';

/**
 * The worker host: opens the BullMQ queues, starts one Worker per queue that has a
 * registered handler, enforces the declared per-job timeout, moves exhausted jobs to the
 * DLQ, and exports queue/DLQ metrics (QUEUES_AND_JOBS "Metrics").
 *
 * One process hosts every queue (QUEUES_AND_JOBS "Queues, workers and code location");
 * replicas scale on depth and age. Nothing here knows a domain module: handlers are
 * registered by adapters, so the same runtime is what the product will run.
 */

export class JobTimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    super(`job exceeded its ${timeoutMs} ms timeout`);
    this.name = 'JobTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export interface WorkerHostOptions {
  readonly config: WorkerConfig;
  readonly db: SqlPool;
  /** Analytics pool; only queues declared in `analyticsQueues` ever receive it. */
  readonly analyticsDb?: SqlPool | null;
  readonly queueRedis: Redis;
  readonly newWorkerRedis: () => Redis;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  readonly metrics: MetricsSink;
  readonly handlers: JobHandlerRegistry;
  /** The feature-flag client (P5-10); jobs read flags only through `JobContext.flags`. */
  readonly flags: FlagClient;
  /** BullMQ key prefix; keeps test runs isolated from each other. */
  readonly keyPrefix?: string;
}

export interface DrainResult {
  readonly forced: boolean;
  readonly durationMs: number;
  readonly activeAtStart: number;
}

export class WorkerHost {
  readonly queues = new Map<string, Queue>();
  readonly dlqQueues = new Map<string, Queue>();
  readonly workers = new Map<string, Worker>();

  private readonly options: WorkerHostOptions;
  private readonly keyPrefix: string;
  private readonly workerClients: Redis[] = [];
  private readonly pendingDlq = new Set<Promise<void>>();
  private sampleTimer: NodeJS.Timeout | undefined;
  private started = false;

  constructor(options: WorkerHostOptions) {
    this.options = options;
    this.keyPrefix = options.keyPrefix ?? 'bull';
  }

  /** Open every configured queue and its DLQ; opening a queue creates no Redis data. */
  openQueues(): void {
    if (this.queues.size > 0) return;
    for (const queueName of Object.keys(this.options.config.queues)) {
      this.queues.set(
        queueName,
        new Queue(queueName, { connection: this.options.queueRedis, prefix: this.keyPrefix }),
      );
      this.dlqQueues.set(
        queueName,
        new Queue(dlqQueueName(queueName), {
          connection: this.options.queueRedis,
          prefix: this.keyPrefix,
        }),
      );
    }
  }

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    this.openQueues();

    // ADR-012 Amendment 1, fail closed: a handler on an analytics queue must receive the
    // separate analytics database; the product pool is never passed to it.
    const analyticsQueues = new Set(this.options.config.analyticsQueues);
    if (this.options.analyticsDb == null) {
      const analyticsHandlers = this.options.handlers
        .list()
        .filter((entry) => analyticsQueues.has(entry.queue));
      if (analyticsHandlers.length > 0) {
        throw new TypeError(
          `analytics queue handler(s) ${analyticsHandlers
            .map((entry) => `${entry.queue}.${entry.job}`)
            .join(', ')} require ANALYTICS_DATABASE_URL (ADR-012 Amendment 1)`,
        );
      }
    }

    const queueNames = queuesWithHandlers(this.options.config, (queue, job) =>
      this.options.handlers.has(queue, job),
    );

    if (queueNames.length === 0) {
      this.options.logger.warn('worker.skeleton_mode', {
        note: 'no product job handler is registered yet; queues are open, no consumer starts (module cards add adapters under src/jobs)',
      });
    }

    for (const queueName of queueNames) {
      const queueConfig = this.options.config.queues[queueName];
      if (queueConfig === undefined) continue;
      const client = this.options.newWorkerRedis();
      this.workerClients.push(client);
      const worker = new Worker(queueName, (job) => this.process(queueName, job), {
        connection: client,
        prefix: this.keyPrefix,
        concurrency: queueConfig.concurrency,
        // BullMQ's built-in exponential has no cap; this one carries the declared 10 min cap.
        settings: {
          backoffStrategy: createFullJitterBackoff(
            this.options.config.defaults.backoffCapMs,
            this.options.config.defaults.backoffDelayMs,
          ),
        },
      });

      worker.on('completed', (job) => {
        this.options.logger.info('job.completed', {
          queue: queueName,
          job: job.name,
          job_id: String(job.id),
          attempt: job.attemptsMade,
        });
      });
      worker.on('failed', (job, error) => {
        if (job === null || job === undefined) return;
        this.onFailed(queueName, job, error);
      });
      worker.on('stalled', (jobId) => {
        this.options.metrics.counter('worker_jobs_stalled_total', 1, {
          queue: queueName,
          job_id: jobId,
        });
        this.options.logger.warn('job.stalled', { queue: queueName, job_id: jobId });
      });
      worker.on('error', (error) => {
        this.options.metrics.counter('worker_errors_total', 1, { queue: queueName });
        this.options.logger.error('worker.error', {
          queue: queueName,
          cause: error.message,
        });
      });

      this.workers.set(queueName, worker);
    }

    await Promise.all([...this.workers.values()].map((worker) => worker.waitUntilReady()));

    // Pre-initialise the DLQ counter at 0 for every catalogue job. Prometheus' increase()
    // treats the first sample of a series as its baseline; a series that first appears with
    // value 1 would report an increase of 0, so the AL-05 rule would miss the first DLQ
    // message. A 0 sample at boot makes the first arrival visible (measured with
    // Prometheus 3.16.0 in the P5-07 proof).
    for (const [queueName, queueConfig] of Object.entries(this.options.config.queues)) {
      for (const jobName of Object.keys(queueConfig.jobs)) {
        for (const reason of ['retries_exhausted', 'unrecoverable'] as const) {
          this.options.metrics.counter(WORKER_METRICS.dlqMessages, 0, {
            queue: queueName,
            worker_job: jobName,
            reason,
          });
        }
      }
    }

    this.options.logger.info('worker.started', {
      queues: queueNames.length,
      handlers: this.options.handlers.size,
      queue_names: queueNames.join(','),
    });

    await this.sampleQueueMetrics();
    this.sampleTimer = setInterval(() => {
      void this.sampleQueueMetrics().catch((error: unknown) => {
        this.options.logger.warn('worker.metrics_sample_failed', {
          cause: error instanceof Error ? error.message : String(error),
        });
      });
    }, this.options.config.metrics.sampleIntervalMs);
    this.sampleTimer.unref();
  }

  activeQueues(): readonly string[] {
    return [...this.workers.keys()];
  }

  /**
   * Graceful shutdown: stop fetching new jobs on every worker, wait for in-flight jobs to
   * finish, bounded by the configured drain budget (CI_CD §7 step 4: ≤ 60 s; the catalogue
   * declares 30 s). A budget overrun force-closes; BullMQ's stalled checker then returns
   * unfinished jobs to the queue and they are retried, which is safe because jobs are
   * idempotent.
   */
  async drain(timeoutMs: number): Promise<DrainResult> {
    const startedAt = performance.now();
    const activeAtStart = await this.totalActive();

    await Promise.all(
      [...this.workers.values()].map(async (worker) => {
        try {
          await worker.pause(true);
        } catch {
          // A worker already closing is fine.
        }
      }),
    );

    let forced = false;
    const closed = Promise.all(
      [...this.workers.values()].map(async (worker) => {
        await worker.close();
      }),
    ).then(() => 'closed' as const);

    const timedOut = new Promise<'timeout'>((resolve) => {
      const timer = setTimeout(() => resolve('timeout'), timeoutMs);
      timer.unref();
    });

    const outcome = await Promise.race([closed, timedOut]);
    if (outcome === 'timeout') {
      forced = true;
      await Promise.all(
        [...this.workers.values()].map(async (worker) => {
          await worker.close(true);
        }),
      );
    }

    // DLQ moves scheduled by a final failure are part of the drain: do not lose the record.
    await Promise.all([...this.pendingDlq]);

    return {
      forced,
      durationMs: Math.round(performance.now() - startedAt),
      activeAtStart,
    };
  }

  async close(): Promise<void> {
    if (this.sampleTimer !== undefined) {
      clearInterval(this.sampleTimer);
      this.sampleTimer = undefined;
    }
    await Promise.all(
      [...this.workers.values()].map(async (worker) => {
        await worker.close().catch(() => undefined);
      }),
    );
    await Promise.all(
      [...this.queues.values()].map(async (queue) => {
        await queue.close().catch(() => undefined);
      }),
    );
    await Promise.all(
      [...this.dlqQueues.values()].map(async (queue) => {
        await queue.close().catch(() => undefined);
      }),
    );
    for (const client of this.workerClients) {
      client.disconnect();
    }
  }

  /** Queue depth / DLQ depth / oldest waiting job (OBSERVABILITY §3 "Queues"). */
  async sampleQueueMetrics(): Promise<void> {
    for (const [queueName, queue] of this.queues) {
      try {
        const counts = await queue.getJobCounts(
          'wait',
          'active',
          'delayed',
          'failed',
          'prioritized',
          'waiting-children',
        );
        const waiting =
          (counts['wait'] ?? 0) + (counts['prioritized'] ?? 0) + (counts['waiting-children'] ?? 0);
        this.options.metrics.gauge(WORKER_METRICS.queueDepth, waiting, {
          queue: queueName,
          state: 'waiting',
        });
        this.options.metrics.gauge(WORKER_METRICS.queueDepth, counts['active'] ?? 0, {
          queue: queueName,
          state: 'active',
        });
        this.options.metrics.gauge(WORKER_METRICS.queueDepth, counts['delayed'] ?? 0, {
          queue: queueName,
          state: 'delayed',
        });
        this.options.metrics.gauge(WORKER_METRICS.queueDepth, counts['failed'] ?? 0, {
          queue: queueName,
          state: 'failed',
        });
        if (waiting > 0) {
          const [oldest] = await queue.getJobs(['wait'], 0, 0, true);
          if (oldest !== undefined) {
            const ageSeconds = Math.max(
              0,
              (this.options.clock.now().getTime() - oldest.timestamp) / 1000,
            );
            this.options.metrics.gauge(WORKER_METRICS.queueOldestJobSeconds, ageSeconds, {
              queue: queueName,
            });
          }
        }
        await this.refreshDlqDepth(queueName);
      } catch (error) {
        this.options.logger.warn('worker.queue_metrics_failed', {
          queue: queueName,
          cause: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  private async process(queueName: string, job: Job): Promise<void> {
    const handler = this.options.handlers.get(queueName, job.name);
    if (handler === undefined) {
      throw new UnrecoverableError(`no handler registered for ${queueName}.${job.name}`);
    }

    const parsed = jobEnvelopeSchema.safeParse(job.data);
    if (!parsed.success) {
      throw new UnrecoverableError(
        `invalid job envelope for ${queueName}.${job.name}: ${parsed.error.issues[0]?.message ?? 'unknown'}`,
      );
    }

    const jobConfig: JobConfig = getJobConfig(this.options.config, queueName, job.name);
    const controller = new AbortController();
    const startedAt = performance.now();

    // `Promise.resolve().then` also catches a handler that throws synchronously.
    const handlerPromise = Promise.resolve().then(() =>
      handler({
        queue: queueName,
        jobName: job.name,
        jobId: String(job.id),
        attempt: job.attemptsMade + 1,
        envelope: parsed.data,
        clock: this.options.clock,
        ids: this.options.ids,
        logger: this.options.logger,
        metrics: this.options.metrics,
        db: this.options.db,
        analyticsDb: this.options.config.analyticsQueues.includes(queueName)
          ? (this.options.analyticsDb ?? null)
          : null,
        flags: this.options.flags,
        signal: controller.signal,
      }),
    );
    // If the timeout wins the race, the adapter can still reject later; that rejection is
    // handled here so it cannot crash the process as an unhandled rejection.
    handlerPromise.catch(() => undefined);

    const timeout = new Promise<never>((_resolve, reject) => {
      const timer = setTimeout(() => {
        const error = new JobTimeoutError(jobConfig.timeoutMs);
        controller.abort(error);
        reject(error);
      }, jobConfig.timeoutMs);
      timer.unref();
      controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    });

    try {
      await Promise.race([handlerPromise, timeout]);
      this.options.metrics.counter(WORKER_METRICS.jobsProcessed, 1, {
        queue: queueName,
        worker_job: job.name,
      });
    } catch (error) {
      this.options.metrics.counter(WORKER_METRICS.jobsFailed, 1, {
        queue: queueName,
        worker_job: job.name,
      });
      if (error instanceof JobTimeoutError) {
        this.options.metrics.counter(WORKER_METRICS.jobTimeouts, 1, {
          queue: queueName,
          worker_job: job.name,
        });
      }
      // Non-retryable AppError: no retries, straight to the DLQ (QUEUES_AND_JOBS).
      if (error instanceof AppError && !error.retryable) {
        throw new NonRetryableJobError(error.code, `${error.code}: ${error.message}`);
      }
      throw error;
    } finally {
      this.options.metrics.gauge(
        WORKER_METRICS.jobDurationSeconds,
        Math.round(performance.now() - startedAt) / 1000,
        { queue: queueName, worker_job: job.name },
      );
    }
  }

  private onFailed(queueName: string, job: Job, error: Error): void {
    const attempts = job.opts.attempts ?? 1;
    const decision = dlqDecision({
      error,
      attemptsMade: job.attemptsMade,
      attempts,
    });
    if (!decision.final || decision.reason === null) return;

    const moving = this.moveToDlq(queueName, job, error, decision.reason).catch(
      (cause: unknown) => {
        this.options.logger.error('dlq.move_failed', {
          queue: queueName,
          job_id: String(job.id),
          cause: cause instanceof Error ? cause.message : String(cause),
        });
      },
    );
    this.pendingDlq.add(moving);
    void moving.finally(() => this.pendingDlq.delete(moving));
  }

  private async moveToDlq(
    queueName: string,
    job: Job,
    error: Error,
    reason: 'unrecoverable' | 'retries_exhausted',
  ): Promise<void> {
    const dlq = this.dlqQueues.get(queueName);
    if (dlq === undefined) {
      throw new TypeError(`no DLQ open for queue "${queueName}"`);
    }

    const jobId = String(job.id);
    const payload = buildDlqPayload({
      queue: queueName,
      jobId,
      jobName: job.name,
      payload: job.data,
      error,
      errorCode:
        error instanceof AppError
          ? error.code
          : error instanceof NonRetryableJobError
            ? error.code
            : null,
      attemptsMade: job.attemptsMade,
      failedAt: this.options.clock.now().toISOString(),
    });

    await dlq.add(job.name, payload, {
      jobId,
      removeOnComplete: { age: 7 * 24 * 60 * 60, count: 10_000 },
      removeOnFail: { age: 30 * 24 * 60 * 60, count: 10_000 },
    });

    this.options.metrics.counter(WORKER_METRICS.dlqMessages, 1, {
      queue: queueName,
      worker_job: job.name,
      reason,
    });
    this.options.logger.error('job.dead_lettered', {
      queue: queueName,
      job: job.name,
      job_id: jobId,
      reason,
      attempts_made: job.attemptsMade,
      error_code: error instanceof AppError ? error.code : null,
      cause: error.message,
    });
    await this.refreshDlqDepth(queueName);
  }

  private async refreshDlqDepth(queueName: string): Promise<void> {
    const dlq = this.dlqQueues.get(queueName);
    if (dlq === undefined) return;
    const counts = await dlq.getJobCounts(
      'wait',
      'active',
      'delayed',
      'failed',
      'prioritized',
      'waiting-children',
    );
    const depth =
      (counts['wait'] ?? 0) +
      (counts['active'] ?? 0) +
      (counts['delayed'] ?? 0) +
      (counts['failed'] ?? 0) +
      (counts['prioritized'] ?? 0) +
      (counts['waiting-children'] ?? 0);
    this.options.metrics.gauge(WORKER_METRICS.dlqDepth, depth, { queue: queueName });
  }

  private async totalActive(): Promise<number> {
    let active = 0;
    for (const [queueName] of this.workers) {
      const queue = this.queues.get(queueName);
      if (queue === undefined) continue;
      const counts = await queue.getJobCounts('active');
      active += counts['active'] ?? 0;
    }
    return active;
  }
}
