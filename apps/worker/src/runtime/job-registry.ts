import type { JobEnvelope } from '@inv/contracts';
import type { Clock, FlagClient, IdGenerator, MetricsSink, SqlPool } from '@inv/core';
import type { Logger } from './logger.ts';

/**
 * Job handler registry. Product adapters live in `apps/worker/src/jobs/<queue>/<job>.ts`
 * (QUEUES_AND_JOBS, "Queues, workers and code location") and register here at boot; this
 * module owns the shape they receive, so every adapter gets the same envelope, clock,
 * logger, metrics and tenant-transaction helpers.
 *
 * P5-07 ships the skeleton **without product adapters** (those arrive with their module
 * cards). The boot log says so; the integration proof injects fixture adapters that use
 * this same registry, so the wired path is the one the product will run.
 */

export interface JobContext {
  readonly queue: string;
  readonly jobName: string;
  /** BullMQ job id; stable across retries of the same job. */
  readonly jobId: string;
  /** 1-based attempt number (BullMQ's `attemptsMade` is the count of finished attempts). */
  readonly attempt: number;
  readonly envelope: JobEnvelope;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  readonly metrics: MetricsSink;
  /** Product database only. Analytics jobs receive the analytics pool (ADR-012 A1). */
  readonly db: SqlPool;
  /**
   * The analytics database pool (ADR-012 Amendment 1: separate instance). Non-null **only**
   * for a queue declared in `analyticsQueues`; a product queue always sees `null`, so a
   * product job cannot write the analytics database through this context.
   */
  readonly analyticsDb: SqlPool | null;
  /**
   * The feature-flag client (P5-10): OpenFeature-compatible provider backed by
   * `flag_versions` with a 15 s in-process cache. Jobs read flags through this client only
   * (KERNEL.md §11); a failed read resolves to the declared safe value, never throws.
   */
  readonly flags: FlagClient;
  /** Aborted when the job's declared timeout expires; adapters must pass it to work. */
  readonly signal: AbortSignal;
}

export type JobHandler = (context: JobContext) => Promise<void>;

interface RegisteredHandler {
  readonly queue: string;
  readonly job: string;
  readonly handler: JobHandler;
}

function key(queue: string, job: string): string {
  return `${queue}\u0000${job}`;
}

export class JobHandlerRegistry {
  private readonly handlers = new Map<string, RegisteredHandler>();

  register(queue: string, job: string, handler: JobHandler): void {
    const entry = key(queue, job);
    if (this.handlers.has(entry)) {
      throw new TypeError(`a handler for ${queue}.${job} is already registered`);
    }
    this.handlers.set(entry, { queue, job, handler });
  }

  get(queue: string, job: string): JobHandler | undefined {
    return this.handlers.get(key(queue, job))?.handler;
  }

  has(queue: string, job: string): boolean {
    return this.handlers.has(key(queue, job));
  }

  list(): readonly RegisteredHandler[] {
    return [...this.handlers.values()];
  }

  get size(): number {
    return this.handlers.size;
  }
}

/** Deps every adapter receives from the runtime (built once per process). */
export interface JobRuntimeDeps {
  readonly db: SqlPool;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  readonly metrics: MetricsSink;
  readonly flags: FlagClient;
}

export interface RegisterJobOptions {
  readonly queue: string;
  readonly job: string;
  readonly handler: JobHandler;
}

export function registerJob(registry: JobHandlerRegistry, options: RegisterJobOptions): void {
  registry.register(options.queue, options.job, options.handler);
}
