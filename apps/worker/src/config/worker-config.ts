import { readFileSync } from 'node:fs';
import { z } from 'zod';

/**
 * The worker's configuration is **data, not code** (owner rule R-1; QUEUES_AND_JOBS:
 * "Concurrency, schedules, intervals, thresholds and alert levels below are defaults held
 * in configuration, not code constants").
 *
 * `apps/worker/config/worker.json` carries:
 *  - every queue and job name of the catalogue (QUEUES_AND_JOBS "Job catalogue"), with its
 *    attempts, timeout and concurrency — an ad-hoc queue or job name cannot be used because
 *    the registry validates names against this file;
 *  - the repeatable jobs (QUEUES_AND_JOBS "Scheduling") with their cron/every expression and
 *    timezone, including the one admin-set schedule that has no pattern yet;
 *  - the outbox relay poll/batch/lag numbers and the shutdown drain budget.
 *
 * Environment variables hold infrastructure only (ENVIRONMENTS §4): URLs and the metrics
 * port. Nothing business-shaped comes from the environment.
 */

const queueNameSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/, 'queue names are lower-case words separated by hyphens');

const jobNameSchema = z
  .string()
  .regex(
    /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/,
    'job names are `<queue>.<job>` (lower-case words separated by hyphens)',
  );

const eventTypeSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/, 'event types are `<aggregate>.<verb>`');

const jobConfigSchema = z
  .strictObject({
    /** Total attempts, DLQ after the last one (QUEUES_AND_JOBS, Retry column). */
    attempts: z.number().int().min(1).max(20),
    /** Per-job timeout in milliseconds (QUEUES_AND_JOBS, Timeout column). */
    timeoutMs: z
      .number()
      .int()
      .min(100)
      .max(24 * 60 * 60 * 1000),
    /** Per-job backoff override; the global default is exponential full jitter. */
    backoff: z.enum(['exponential', 'fixed']).optional(),
    backoffDelayMs: z.number().int().min(1).optional(),
  })
  .strict();

const queueConfigSchema = z
  .strictObject({
    /** Concurrency per instance for this queue (QUEUES_AND_JOBS, C column). */
    concurrency: z.number().int().min(1).max(64),
    jobs: z.record(jobNameSchema, jobConfigSchema),
  })
  .strict();

const scheduleSchema = z
  .strictObject({
    /** Stable job-scheduler id; unique, so two replicas upsert the same scheduler. */
    id: z.string().min(1),
    queue: queueNameSchema,
    job: jobNameSchema,
    /** Standard 5-field cron in the declaration's timezone. */
    pattern: z.string().min(1).nullable().optional(),
    /** Fixed interval alternative to a cron pattern (milliseconds). */
    everyMs: z.number().int().min(1000).nullable().optional(),
    timezone: z.string().min(1),
    data: z.record(z.string(), z.unknown()).default({}),
    /** false = declared but not registered (admin-set schedule or handler not built yet). */
    enabled: z.boolean().default(true),
    note: z.string().min(1).optional(),
  })
  .strict();

export const workerConfigSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    defaults: z
      .strictObject({
        backoff: z.enum(['exponential', 'fixed']),
        backoffDelayMs: z.number().int().min(1),
        backoffCapMs: z.number().int().min(1),
        idempotencyTtlMs: z.number().int().min(60_000),
        moneyIdempotencyTtlMs: z.number().int().min(60_000),
      })
      .strict(),
    moneyQueues: z.array(queueNameSchema).min(1),
    /**
     * Queues whose jobs belong to the **analytics database** (ADR-012 Amendment 1: a
     * separate PostgreSQL instance). The runtime gives these handlers the analytics pool
     * and gives every other queue the product pool only — a product job cannot reach the
     * analytics database through the job context.
     */
    analyticsQueues: z.array(queueNameSchema).min(1),
    relay: z
      .strictObject({
        pollMs: z.number().int().min(10).max(60_000),
        batchLimit: z.number().int().min(1).max(5000),
        lagWarningSeconds: z.number().int().min(1),
        lagPageSeconds: z.number().int().min(1),
        purgePublishedAfterMs: z.number().int().min(0),
      })
      .strict(),
    shutdown: z
      .strictObject({
        /** CI_CD §7 step 4: graceful shutdown ≤ 60 s; QUEUES_AND_JOBS drains for up to 30 s. */
        drainTimeoutMs: z.number().int().min(100).max(60_000),
      })
      .strict(),
    metrics: z.strictObject({ sampleIntervalMs: z.number().int().min(1000).max(300_000) }).strict(),
    schedulers: z
      .strictObject({
        lockTtlMs: z.number().int().min(1000).max(300_000),
        declarations: z.array(scheduleSchema),
      })
      .strict(),
    queues: z.record(queueNameSchema, queueConfigSchema),
    eventRoutes: z.record(
      eventTypeSchema,
      z
        .array(
          z.strictObject({
            queue: queueNameSchema,
            job: jobNameSchema,
          }),
        )
        .min(1),
    ),
  })
  .strict()
  .superRefine((config, ctx) => {
    const queues = Object.keys(config.queues);
    if (queues.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'at least one queue is required' });
    }

    for (const queue of config.moneyQueues) {
      if (!(queue in config.queues)) {
        ctx.addIssue({ code: 'custom', message: `moneyQueues names unknown queue "${queue}"` });
      }
    }

    for (const queue of config.analyticsQueues) {
      if (!(queue in config.queues)) {
        ctx.addIssue({ code: 'custom', message: `analyticsQueues names unknown queue "${queue}"` });
      }
      if (config.moneyQueues.includes(queue)) {
        ctx.addIssue({
          code: 'custom',
          message: `queue "${queue}" cannot be both a money queue and an analytics queue`,
        });
      }
    }

    for (const [queueName, queue] of Object.entries(config.queues)) {
      const jobs = Object.keys(queue.jobs);
      if (jobs.length === 0) {
        ctx.addIssue({ code: 'custom', message: `queue "${queueName}" declares no jobs` });
      }
      for (const jobName of jobs) {
        // The catalogue's invariant: a job's name carries its queue (`payments.expire-orders`).
        if (!jobName.startsWith(`${queueName}.`)) {
          ctx.addIssue({
            code: 'custom',
            message: `queue "${queueName}" declares job "${jobName}", which is not "${queueName}.<job>"`,
          });
        }
      }
    }

    for (const [eventType, routes] of Object.entries(config.eventRoutes)) {
      for (const route of routes) {
        const queue = config.queues[route.queue];
        if (queue === undefined) {
          ctx.addIssue({
            code: 'custom',
            message: `eventRoutes["${eventType}"] targets unknown queue "${route.queue}"`,
          });
        } else if (!(route.job in queue.jobs)) {
          ctx.addIssue({
            code: 'custom',
            message: `eventRoutes["${eventType}"] targets unknown job "${route.job}" on "${route.queue}"`,
          });
        }
      }
    }

    const ids = new Set<string>();
    for (const schedule of config.schedulers.declarations) {
      if (ids.has(schedule.id)) {
        ctx.addIssue({ code: 'custom', message: `duplicate schedule id "${schedule.id}"` });
      }
      ids.add(schedule.id);
      const queue = config.queues[schedule.queue];
      if (queue === undefined) {
        ctx.addIssue({
          code: 'custom',
          message: `schedule "${schedule.id}" targets unknown queue "${schedule.queue}"`,
        });
        continue;
      }
      if (!(schedule.job in queue.jobs)) {
        ctx.addIssue({
          code: 'custom',
          message: `schedule "${schedule.id}" targets unknown job "${schedule.job}" on "${schedule.queue}"`,
        });
      }
      if (schedule.job !== schedule.id) {
        ctx.addIssue({
          code: 'custom',
          message: `schedule id "${schedule.id}" must equal its job name "${schedule.job}"`,
        });
      }
      const pattern = schedule.pattern ?? null;
      if (schedule.enabled && pattern === null && (schedule.everyMs ?? null) === null) {
        ctx.addIssue({
          code: 'custom',
          message: `schedule "${schedule.id}" is enabled but has neither a pattern nor everyMs`,
        });
      }
      if (pattern !== null && (schedule.everyMs ?? null) !== null) {
        ctx.addIssue({
          code: 'custom',
          message: `schedule "${schedule.id}" sets both pattern and everyMs`,
        });
      }
    }

    if (config.defaults.backoffCapMs < config.defaults.backoffDelayMs) {
      ctx.addIssue({ code: 'custom', message: 'backoffCapMs must be >= backoffDelayMs' });
    }
  });

export type WorkerConfig = z.infer<typeof workerConfigSchema>;
export type QueueConfig = z.infer<typeof queueConfigSchema>;
export type JobConfig = z.infer<typeof jobConfigSchema>;
export type ScheduleDeclaration = z.infer<typeof scheduleSchema>;
export type EventRoute = z.infer<typeof workerConfigSchema>['eventRoutes'][string][number];

/** Default config file shipped with the package; tests may pass another path/URL. */
export const DEFAULT_CONFIG_URL = new URL('../../config/worker.json', import.meta.url);

export interface LoadWorkerConfigOptions {
  readonly source?: string | URL;
}

/**
 * Parse the worker configuration once at boot. Invalid configuration stops the process with
 * a readable message (ENVIRONMENTS §4: fail closed) — never a half-configured worker.
 */
export function loadWorkerConfig(options: LoadWorkerConfigOptions = {}): WorkerConfig {
  const source = options.source ?? DEFAULT_CONFIG_URL;
  const text = readFileSync(source, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new TypeError(
      `worker config ${String(source)} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  const result = workerConfigSchema.safeParse(parsed);
  if (!result.success) {
    throw new TypeError(
      `worker config ${String(source)} is invalid: ${result.error.issues
        .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
        .join('; ')}`,
    );
  }
  return result.data;
}
