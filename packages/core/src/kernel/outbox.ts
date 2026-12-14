import type { Clock } from './clock.ts';
import type { SqlPool, SqlQueryable } from './db.ts';
import type { IdGenerator, TenantId } from './ids.ts';
import { KERNEL_METRICS, ALERT_OUTBOX_LAG } from './metrics.ts';
import type { MetricsSink } from './metrics.ts';
import { AppError } from './result.ts';

/**
 * Transactional outbox (KERNEL.md §5) on the `outbox_events` table P5-04 created, with the
 * relay and consumer-dedupe rules of docs/backend/QUEUES_AND_JOBS.md:
 *
 * - **Write:** `appendOutbox(tx, …)` inserts inside the caller's transaction. There is no
 *   other way to publish a domain event, so "state changed but no event" cannot happen.
 * - **Relay:** claims unpublished rows `FOR UPDATE SKIP LOCKED`, hands each to a publisher
 *   (the BullMQ topic adapter in apps/worker, P5-07), then stamps `published_at`. A
 *   committed row is published exactly once; a failed publish leaves it unpublished with
 *   `attempts + 1` and the error recorded, bounded by the alert on `attempts` and age.
 *   Delivery is at-least-once at the edges (a crash between `publish` and `COMMIT`
 *   re-delivers that row) — the consumer dedupe below turns that into an exactly-once
 *   *effect*, which is the guarantee the contract actually needs.
 * - **Consume:** `consumeEventOnce` inserts `(consumer, event_id)` into `processed_events`
 *   in the consumer's own transaction; a duplicate delivery inserts nothing and the handler
 *   does not run, so a retry changes nothing.
 * - **Alert:** `measureOutboxLag` + `emitOutboxLagMetrics` raise **AL-06** when the oldest
 *   unpublished row is older than 60 s (QUEUES_AND_JOBS "Outbox relay", threshold passed in
 *   by configuration, not buried as a constant of the check).
 */

export interface KernelDeps {
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface OutboxEventInput {
  /** Defaults to a fresh UUIDv7 (the event id). */
  readonly id?: string;
  readonly tenantId?: TenantId | null;
  /** 'order', 'guest', 'invitation', … */
  readonly aggregateType: string;
  readonly aggregateId: string;
  /** 'order.paid', 'guest.imported', … (contract per event, validated from P5-06 on) */
  readonly eventType: string;
  readonly eventVersion: number;
  readonly payload: unknown;
}

export interface OutboxEventRow {
  readonly id: string;
  readonly tenantId: string | null;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly eventType: string;
  readonly eventVersion: number;
  readonly payload: unknown;
  readonly createdAt: Date;
  readonly attempts: number;
}

interface OutboxDbRow {
  readonly id: string;
  readonly tenant_id: string | null;
  readonly aggregate_type: string;
  readonly aggregate_id: string;
  readonly event_type: string;
  readonly event_version: number;
  readonly payload: unknown;
  readonly created_at: Date;
  readonly attempts: number;
}

function toEventRow(row: OutboxDbRow): OutboxEventRow {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    aggregateType: row.aggregate_type,
    aggregateId: row.aggregate_id,
    eventType: row.event_type,
    eventVersion: row.event_version,
    payload: row.payload,
    createdAt: row.created_at,
    attempts: row.attempts,
  };
}

/**
 * Append one domain event inside the caller's transaction and return its id.
 * Nothing else may insert into `outbox_events` (QUEUES_AND_JOBS).
 */
export async function appendOutbox(
  tx: SqlQueryable,
  deps: KernelDeps,
  event: OutboxEventInput,
): Promise<string> {
  if (event.aggregateType.length === 0 || event.aggregateId.length === 0) {
    throw new AppError('INTERNAL', { message: 'appendOutbox: aggregate type and id are required' });
  }
  if (event.eventType.length === 0) {
    throw new AppError('INTERNAL', { message: 'appendOutbox: event type is required' });
  }
  if (!Number.isInteger(event.eventVersion) || event.eventVersion < 1) {
    throw new AppError('INTERNAL', {
      message: 'appendOutbox: eventVersion must be a positive integer',
    });
  }

  const id = event.id ?? deps.ids.uuidv7();
  await tx.query(
    `INSERT INTO outbox_events
       (id, tenant_id, aggregate_type, aggregate_id, event_type, event_version, payload, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [
      id,
      event.tenantId ?? null,
      event.aggregateType,
      event.aggregateId,
      event.eventType,
      event.eventVersion,
      JSON.stringify(event.payload),
      deps.clock.now(),
    ],
  );
  return id;
}

export interface OutboxPublisher {
  /** Hand the event to the queue. `event.id` is the idempotency key of the publish. */
  publish(event: OutboxEventRow): Promise<void>;
}

export interface RelayResult {
  readonly claimed: number;
  readonly published: number;
  readonly failed: number;
}

export interface RelayOptions {
  readonly publisher: OutboxPublisher;
  /** Batch size; the production relay uses 500 (KERNEL.md §5). */
  readonly limit?: number;
}

/**
 * One relay pass. Claims a batch, publishes each row, stamps `published_at` (or records the
 * failure), and commits. Rows stay locked only for this pass; `SKIP LOCKED` lets a second
 * relay instance work on other rows instead of double-publishing.
 */
export async function relayOutboxOnce(
  db: SqlPool,
  deps: KernelDeps,
  options: RelayOptions,
): Promise<RelayResult> {
  const limit = options.limit ?? 500;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new AppError('INTERNAL', {
      message: 'relayOutboxOnce: limit must be a positive integer',
    });
  }

  const session = await db.connect();
  let published = 0;
  let failed = 0;
  try {
    await session.query('BEGIN');
    const batch = await session.query<OutboxDbRow>(
      `SELECT id, tenant_id, aggregate_type, aggregate_id, event_type, event_version,
              payload, created_at, attempts
         FROM outbox_events
        WHERE published_at IS NULL
        ORDER BY created_at, id
        FOR UPDATE SKIP LOCKED
        LIMIT $1`,
      [limit],
    );
    const claimed = batch.rows.length;

    for (const dbRow of batch.rows) {
      const event = toEventRow(dbRow);
      try {
        await options.publisher.publish(event);
        await session.query(
          `UPDATE outbox_events
              SET published_at = $2, attempts = attempts + 1, last_error = NULL
            WHERE id = $1`,
          [event.id, deps.clock.now()],
        );
        published += 1;
      } catch (error) {
        failed += 1;
        await session.query(
          `UPDATE outbox_events
              SET attempts = attempts + 1, last_error = $2
            WHERE id = $1`,
          [event.id, error instanceof Error ? error.message : String(error)],
        );
      }
    }

    await session.query('COMMIT');
    return { claimed, published, failed };
  } catch (error) {
    try {
      await session.query('ROLLBACK');
    } catch {
      // Connection gone; nothing to roll back.
    }
    throw error;
  } finally {
    session.release();
  }
}

export interface ConsumeResult<T> {
  readonly applied: boolean;
  readonly value?: T;
}

/**
 * Exactly-once *effect* for an at-least-once stream: the dedupe row and the handler's
 * writes share one transaction. A duplicate delivery inserts nothing, so the handler does
 * not run and nothing changes.
 */
export async function consumeEventOnce<T>(
  tx: SqlQueryable,
  deps: KernelDeps,
  consumer: string,
  eventId: string,
  handler: (tx: SqlQueryable) => Promise<T>,
): Promise<ConsumeResult<T>> {
  const inserted = await tx.query<{ event_id: string }>(
    `INSERT INTO processed_events (consumer, event_id, processed_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (consumer, event_id) DO NOTHING
     RETURNING event_id`,
    [consumer, eventId, deps.clock.now()],
  );

  if (inserted.rows.length === 0) {
    return { applied: false };
  }

  return { applied: true, value: await handler(tx) };
}

/** QUEUES_AND_JOBS: warning at 60 s, page at 300 s. Configuration may pass another value. */
export const OUTBOX_LAG_WARNING_SECONDS = 60;
export const OUTBOX_LAG_PAGE_SECONDS = 300;

export interface OutboxLag {
  /** Unpublished rows right now. */
  readonly unpublished: number;
  /** Age of the oldest unpublished row, or 0 when none. */
  readonly oldestAgeSeconds: number;
  readonly thresholdSeconds: number;
  readonly alerting: boolean;
}

/**
 * Measure the lag from the injected clock (not the database's `now()`), so tests and
 * replays get the same answer.
 */
export async function measureOutboxLag(
  db: SqlQueryable,
  clock: Clock,
  thresholdSeconds: number = OUTBOX_LAG_WARNING_SECONDS,
): Promise<OutboxLag> {
  const result = await db.query<{ unpublished: number; oldest: Date | null }>(
    `SELECT count(*)::int AS unpublished, min(created_at) AS oldest
       FROM outbox_events
      WHERE published_at IS NULL`,
  );
  const row = result.rows[0] ?? { unpublished: 0, oldest: null };
  const oldestAgeSeconds =
    row.oldest === null ? 0 : Math.max(0, (clock.now().getTime() - row.oldest.getTime()) / 1000);
  return {
    unpublished: row.unpublished,
    oldestAgeSeconds,
    thresholdSeconds,
    alerting: row.oldest !== null && oldestAgeSeconds >= thresholdSeconds,
  };
}

/** Emit the AL-06 gauges/counter for one measurement. */
export function emitOutboxLagMetrics(lag: OutboxLag, metrics: MetricsSink): void {
  metrics.gauge(KERNEL_METRICS.outboxUnpublishedRows, lag.unpublished);
  metrics.gauge(KERNEL_METRICS.outboxOldestUnpublishedSeconds, lag.oldestAgeSeconds);
  if (lag.alerting) {
    metrics.counter(KERNEL_METRICS.outboxLagAlarm, 1, {
      alert: ALERT_OUTBOX_LAG,
      thresholdSeconds: String(lag.thresholdSeconds),
    });
  }
}
