import { outboxJobEnvelopeSchema } from '@inv/contracts';
import { AppError, emitOutboxLagMetrics, measureOutboxLag, relayOutboxOnce } from '@inv/core';
import type {
  Clock,
  IdGenerator,
  MetricsSink,
  OutboxEventRow,
  OutboxPublisher,
  SqlPool,
} from '@inv/core';
import type { Queue } from 'bullmq';
import { Client } from 'pg';
import type { WorkerConfig } from '../config/worker-config.ts';
import type { Logger } from './logger.ts';
import { WORKER_METRICS } from './metrics.ts';
import { jobOptionsFor } from './queue-catalogue.ts';

/**
 * The outbox relay (KERNEL.md §5; QUEUES_AND_JOBS "Outbox relay").
 *
 * Kernel `relayOutboxOnce` owns the transaction boundary: it claims unpublished rows
 * `FOR UPDATE SKIP LOCKED`, calls this publisher, stamps `published_at`, commits. The
 * publisher maps `event_type` to the queues/jobs the catalogue declares and adds one job
 * per subscriber with **`jobId = <eventId>.<job>`** — the event id is the idempotency key
 * of the publish, so a crash between publish and COMMIT re-delivers the row on the next
 * pass and BullMQ's `jobId` uniqueness turns the second add into a no-op. Consumers then
 * dedupe with `processed_events`, which is the exactly-once *effect* guarantee.
 *
 * An event type with no declared route is **not dropped**: the publisher throws, the
 * kernel records `attempts + 1` and `last_error`, the row stays unpublished and the
 * `outbox.unpublished_rows` / lag metrics (AL-06) show it. A route is added with the
 * producing module's event contract; nothing here guesses a queue name.
 */

export interface OutboxPublisherOptions {
  readonly config: WorkerConfig;
  readonly queues: ReadonlyMap<string, Queue>;
  readonly metrics: MetricsSink;
  readonly logger: Logger;
}

export function createOutboxPublisher(options: OutboxPublisherOptions): OutboxPublisher {
  const { config, queues, metrics, logger } = options;

  return {
    async publish(event: OutboxEventRow): Promise<void> {
      const routes = config.eventRoutes[event.eventType];
      if (routes === undefined || routes.length === 0) {
        metrics.counter(WORKER_METRICS.outboxUnrouted, 1, { eventType: event.eventType });
        throw new AppError('INTERNAL', {
          message: `outbox event "${event.eventType}" has no declared route; row stays unpublished (AL-06)`,
        });
      }

      // Validate the envelope contract before anything reaches Redis.
      const envelope = outboxJobEnvelopeSchema.parse({
        jobVersion: 1,
        tenantId: event.tenantId,
        causationId: event.id,
        idempotencyKey: event.id,
        data: {
          eventId: event.id,
          eventType: event.eventType,
          eventVersion: event.eventVersion,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          occurredAt: event.createdAt.toISOString(),
          payload: event.payload,
        },
      });

      for (const route of routes) {
        const queue = queues.get(route.queue);
        if (queue === undefined) {
          throw new AppError('INTERNAL', {
            message: `relay route targets queue "${route.queue}" which this process does not open`,
          });
        }
        await queue.add(route.job, envelope, {
          ...jobOptionsFor(config, route.queue, route.job),
          jobId: `${event.id}.${route.job}`,
        });
        metrics.counter(WORKER_METRICS.outboxPublished, 1, {
          eventType: event.eventType,
          queue: route.queue,
        });
        logger.info('outbox.published', {
          event_id: event.id,
          event_type: event.eventType,
          queue: route.queue,
          job: route.job,
        });
      }
    },
  };
}

export interface OutboxRelayOptions {
  readonly config: WorkerConfig;
  readonly db: SqlPool;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly metrics: MetricsSink;
  readonly logger: Logger;
  readonly publisher: OutboxPublisher;
}

export class OutboxRelay {
  private readonly options: OutboxRelayOptions;
  private running = false;
  private loopPromise: Promise<void> | undefined;
  private wakeResolve: (() => void) | undefined;
  private lastLagAtMs = 0;
  private lastPurgeAtMs = 0;

  constructor(options: OutboxRelayOptions) {
    this.options = options;
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.options.logger.info('outbox.relay_started', {
      pollMs: this.options.config.relay.pollMs,
      batchLimit: this.options.config.relay.batchLimit,
    });
    this.loopPromise = this.loop();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.wake();
    await this.loopPromise;
    this.loopPromise = undefined;
  }

  /** Wake the poll wait early (LISTEN/NOTIFY hook; also used by tests). */
  notify(): void {
    this.wake();
  }

  /** One relay pass, exposed for the integration proof. */
  async runOnce(): Promise<{ claimed: number; published: number; failed: number }> {
    return relayOutboxOnce(
      this.options.db,
      { clock: this.options.clock, ids: this.options.ids },
      { publisher: this.options.publisher, limit: this.options.config.relay.batchLimit },
    );
  }

  private async loop(): Promise<void> {
    const { logger, metrics } = this.options;
    while (this.running) {
      let claimed: number;
      try {
        const result = await this.runOnce();
        claimed = result.claimed;
        if (result.published > 0 || result.failed > 0) {
          logger.info('outbox.relay_pass', {
            claimed: result.claimed,
            published: result.published,
            failed: result.failed,
          });
        }
        await this.housekeeping();
      } catch (error) {
        metrics.counter(WORKER_METRICS.outboxRelayErrors, 1, {});
        logger.error('outbox.relay_error', {
          cause: error instanceof Error ? error.message : String(error),
        });
        await this.sleep(1_000);
        continue;
      }

      if (claimed === 0) {
        await this.waitForWork();
      }
    }
  }

  private async housekeeping(): Promise<void> {
    const { config, metrics, clock, db, logger } = this.options;
    const nowMs = clock.now().getTime();

    // AL-06: gauges + alarm counter, every 5 s (the kernel owns the names and tags).
    if (nowMs - this.lastLagAtMs >= 5_000) {
      this.lastLagAtMs = nowMs;
      const lag = await measureOutboxLag(db, clock, config.relay.lagWarningSeconds);
      emitOutboxLagMetrics(lag, metrics);
      if (lag.alerting) {
        logger.warn('outbox.lag_alarm', {
          unpublished: lag.unpublished,
          oldest_age_seconds: lag.oldestAgeSeconds,
          threshold_seconds: lag.thresholdSeconds,
          alert: 'AL-06',
        });
      }
    }

    // KERNEL §5: published rows older than 7 days are archived or purged. Configuration
    // decides; the check never touches an unpublished row.
    if (config.relay.purgePublishedAfterMs > 0 && nowMs - this.lastPurgeAtMs >= 10 * 60 * 1000) {
      this.lastPurgeAtMs = nowMs;
      const cutoff = new Date(nowMs - config.relay.purgePublishedAfterMs);
      const deleted = await db.query<{ id: string }>(
        `DELETE FROM outbox_events
          WHERE published_at IS NOT NULL AND published_at < $1
          RETURNING id`,
        [cutoff],
      );
      if (deleted.rows.length > 0) {
        metrics.counter('worker_outbox_purged_total', deleted.rows.length, {});
        logger.info('outbox.purged', { rows: deleted.rows.length });
      }
    }
  }

  private waitForWork(): Promise<void> {
    return new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.wakeResolve = undefined;
        resolve();
      }, this.options.config.relay.pollMs);
      this.wakeResolve = () => {
        clearTimeout(timer);
        this.wakeResolve = undefined;
        resolve();
      };
    });
  }

  private wake(): void {
    this.wakeResolve?.();
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  }
}

export interface OutboxListener {
  close(): Promise<void>;
}

/**
 * `LISTEN outbox_new` (QUEUES_AND_JOBS "plus Postgres LISTEN outbox_new"). Honest note:
 * migration 001 has no trigger that emits `NOTIFY outbox_new`, so today this listener is
 * silent and the 250 ms poll is the wake mechanism. The channel is wired now so the relay
 * speeds up the moment ih-db adds the trigger; nothing depends on it for correctness.
 */
export async function listenForOutboxNotifications(options: {
  readonly databaseUrl: string;
  readonly logger: Logger;
  readonly onNotification: () => void;
}): Promise<OutboxListener> {
  let closed = false;
  let client: Client | null = null;

  const connect = async (): Promise<void> => {
    if (closed) return;
    const next = new Client({ connectionString: options.databaseUrl });
    client = next;
    next.on('error', (error: Error) => {
      options.logger.warn('outbox.listen_error', { cause: error.message });
    });
    next.on('notification', (message) => {
      if (message.channel === 'outbox_new') options.onNotification();
    });
    await next.connect();
    await next.query('LISTEN outbox_new');
    options.logger.info('outbox.listen', { channel: 'outbox_new' });
  };

  try {
    await connect();
  } catch (error) {
    options.logger.warn('outbox.listen_unavailable', {
      cause: error instanceof Error ? error.message : String(error),
    });
  }

  return {
    async close(): Promise<void> {
      closed = true;
      if (client !== null) {
        const current = client;
        client = null;
        await current.end().catch(() => undefined);
      }
    },
  };
}
