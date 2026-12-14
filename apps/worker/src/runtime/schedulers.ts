import type { JobEnvelope } from '@inv/contracts';
import type { Clock, IdGenerator, MetricsSink } from '@inv/core';
import type { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import type { ScheduleDeclaration, WorkerConfig } from '../config/worker-config.ts';
import type { JobHandlerRegistry } from './job-registry.ts';
import type { Logger } from './logger.ts';
import { WORKER_METRICS } from './metrics.ts';
import { jobOptionsFor } from './queue-catalogue.ts';

/**
 * Repeatable jobs (QUEUES_AND_JOBS "Scheduling"): BullMQ job schedulers, with **one active
 * scheduler** guaranteed by a Redis lock, and an idempotent claim so two replicas cannot
 * both win one tick.
 *
 * Two independent mechanisms, both proven in P5-07's integration test with two real worker
 * processes:
 *  1. **Leader lock** — `SET worker:scheduler:leader:<prefix> <token> NX PX ttl`, renewed
 *     with a compare-and-pexpire Lua script and released with a compare-and-del. Only the
 *     leader registers schedulers; a dead leader's lock expires after `lockTtlMs`.
 *  2. **Atomic upsert** — `queue.upsertJobScheduler(id, …)` is a single server-side script
 *     keyed by the scheduler id, so even during a failover overlap two upserts describe the
 *     same schedule and BullMQ still materialises one job per tick.
 *
 * Each executable declaration is upserted **once per leadership term**, not on every tick:
 * the worker that fetches a scheduled job already creates the next iteration (BullMQ
 * `updateJobScheduler`), so a renewal tick only renews the lock. Losing the lock clears the
 * registered set, so a re-acquire re-registers every declaration. Leadership loss does not
 * call `removeJobScheduler`: the scheduler is one Redis object keyed by id, shared by every
 * replica, so a stale leader's remove would delete the new leader's schedule.
 *
 * A declaration is registered only when a handler for its job exists in this process.
 * The doc's schedules whose module handlers are not built yet stay **declared** (counted
 * in `worker_schedules_declared`) and are logged as `scheduler.waiting_for_handler`; the
 * skeleton never runs a fake tick that would make a missed-retention alert lie.
 */

const LOCK_RENEW_SCRIPT = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('pexpire', KEYS[1], ARGV[2])
else
  return 0
end`;

const LOCK_RELEASE_SCRIPT = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
else
  return 0
end`;

export interface SchedulerManagerOptions {
  readonly config: WorkerConfig;
  readonly queues: ReadonlyMap<string, Queue>;
  readonly redis: Redis;
  readonly handlers: JobHandlerRegistry;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  readonly metrics: MetricsSink;
  /** BullMQ key prefix; the leader lock carries it too so test runs cannot collide. */
  readonly keyPrefix: string;
  /** Extra declarations for the integration proof (fixture schedules). */
  readonly extraDeclarations?: readonly ScheduleDeclaration[];
  /** Override the renewal cadence (tests); defaults to lockTtlMs / 3. */
  readonly tickIntervalMs?: number;
}

export interface SchedulerStatus {
  readonly leader: boolean;
  readonly declared: number;
  readonly registered: number;
  readonly waitingForHandler: readonly string[];
}

export class SchedulerManager {
  private readonly options: SchedulerManagerOptions;
  private readonly lockKey: string;
  private readonly token: string;
  private leader = false;
  private running = false;
  private timer: NodeJS.Timeout | undefined;
  private tickPromise: Promise<void> | undefined;
  private status: SchedulerStatus = {
    leader: false,
    declared: 0,
    registered: 0,
    waitingForHandler: [],
  };

  constructor(options: SchedulerManagerOptions) {
    this.options = options;
    this.lockKey = `worker:scheduler:leader:${options.keyPrefix}`;
    this.token = options.ids.uuidv7();
  }

  currentStatus(): SchedulerStatus {
    return this.status;
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;

    const declarations = [
      ...this.options.config.schedulers.declarations,
      ...(this.options.extraDeclarations ?? []),
    ];
    this.status = {
      leader: false,
      declared: declarations.length,
      registered: 0,
      waitingForHandler: declarations
        .filter((declaration) => !this.options.handlers.has(declaration.queue, declaration.job))
        .map((declaration) => declaration.id),
    };
    this.options.metrics.gauge(WORKER_METRICS.schedulesDeclared, declarations.length, {});
    this.options.metrics.gauge(WORKER_METRICS.schedulesRegistered, 0, {});

    await this.tick();
    const interval =
      this.options.tickIntervalMs ??
      Math.max(1_000, Math.floor(this.options.config.schedulers.lockTtlMs / 3));
    this.timer = setInterval(() => {
      this.tickPromise = this.tick().catch((error: unknown) => {
        this.options.metrics.counter(WORKER_METRICS.schedulerErrors, 1, {});
        this.options.logger.error('scheduler.tick_failed', {
          cause: error instanceof Error ? error.message : String(error),
        });
      });
    }, interval);
    this.timer.unref();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.timer !== undefined) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    await this.tickPromise;
    if (this.leader) {
      this.leader = false;
      this.registered.clear();
      this.options.metrics.gauge(WORKER_METRICS.schedulerLeader, 0, {});
      await this.options.redis
        .eval(LOCK_RELEASE_SCRIPT, 1, this.lockKey, this.token)
        .catch(() => undefined);
      this.options.logger.info('scheduler.released', { lock: this.lockKey });
    }
  }

  private async tick(): Promise<void> {
    if (!this.running) return;
    const wasLeader = this.leader;
    const leader = await this.ensureLeadership();
    if (wasLeader && !leader) {
      // The lock is no longer this replica's (expired and taken, or renew failed). Forget
      // what this term registered so the next acquisition re-registers every declaration.
      this.registered.clear();
    }
    this.status = { ...this.status, leader };
    this.options.metrics.gauge(WORKER_METRICS.schedulerLeader, leader ? 1 : 0, {});
    if (!leader) return;

    const declarations = [
      ...this.options.config.schedulers.declarations,
      ...(this.options.extraDeclarations ?? []),
    ];
    const executable = declarations.filter((declaration) => {
      const pattern = declaration.pattern ?? null;
      return (
        declaration.enabled &&
        (pattern !== null || (declaration.everyMs ?? null) !== null) &&
        this.options.handlers.has(declaration.queue, declaration.job)
      );
    });

    // Register only what this leadership term has not registered yet. A renewal tick does
    // not re-upsert: the same scheduler id is already in Redis, and each fetch of its job
    // creates the next iteration (BullMQ 6.7.13 `nextJobFromJobData` → `updateJobScheduler`).
    // Re-sending the upsert every second adds nothing and races that update in the override
    // script (`addJobScheduler-11.lua` walks forward to a free slot when the next slot is
    // already occupied, which can place an extra job).
    for (const declaration of executable) {
      if (this.registered.has(declaration.id)) continue;
      await this.register(declaration);
      this.registered.add(declaration.id);
    }

    this.status = {
      ...this.status,
      registered: executable.length,
      waitingForHandler: declarations
        .filter((declaration) => !this.options.handlers.has(declaration.queue, declaration.job))
        .map((declaration) => declaration.id),
    };
    this.options.metrics.gauge(WORKER_METRICS.schedulesRegistered, executable.length, {});
    this.options.metrics.counter(WORKER_METRICS.schedulerTicks, 1, {});
  }

  private async register(declaration: ScheduleDeclaration): Promise<void> {
    const queue = this.options.queues.get(declaration.queue);
    if (queue === undefined) {
      throw new TypeError(
        `scheduler "${declaration.id}" targets queue "${declaration.queue}", which is not open`,
      );
    }

    const envelope: JobEnvelope = {
      jobVersion: 1,
      tenantId: null,
      causationId: `scheduler:${declaration.id}`,
      // Combined with the BullMQ job id per tick by runJobIdempotent().
      idempotencyKey: `scheduler:${declaration.id}`,
      data: declaration.data,
    };

    const pattern = declaration.pattern ?? null;
    const repeat =
      pattern !== null
        ? { pattern, tz: declaration.timezone }
        : { every: declaration.everyMs ?? 60_000 };

    await queue.upsertJobScheduler(declaration.id, repeat, {
      name: declaration.job,
      data: envelope,
      opts: jobOptionsFor(this.options.config, declaration.queue, declaration.job),
    });

    this.options.logger.info('scheduler.registered', {
      scheduler: declaration.id,
      queue: declaration.queue,
      job: declaration.job,
      ...(pattern !== null
        ? { pattern, timezone: declaration.timezone }
        : { everyMs: declaration.everyMs ?? null }),
    });
  }

  /** Declaration ids already upserted by this leadership term; cleared on leadership loss. */
  private readonly registered = new Set<string>();

  private async ensureLeadership(): Promise<boolean> {
    if (this.leader) {
      const renewed = await this.options.redis.eval(
        LOCK_RENEW_SCRIPT,
        1,
        this.lockKey,
        this.token,
        String(this.options.config.schedulers.lockTtlMs),
      );
      if (renewed !== 1) {
        this.leader = false;
        this.options.logger.warn('scheduler.leadership_lost', { lock: this.lockKey });
      }
      return this.leader;
    }

    const result = await this.options.redis.set(
      this.lockKey,
      this.token,
      'PX',
      this.options.config.schedulers.lockTtlMs,
      'NX',
    );
    this.leader = result === 'OK';
    if (this.leader) {
      this.options.logger.info('scheduler.leader', {
        lock: this.lockKey,
        ttlMs: this.options.config.schedulers.lockTtlMs,
      });
    }
    return this.leader;
  }
}
