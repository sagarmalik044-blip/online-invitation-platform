import {
  AppError,
  IDEMPOTENCY_TTL_MS,
  actorIdOf,
  appendOutbox,
  idOf,
  type Actor,
  type SqlQueryable,
} from '@inv/core';
import { z } from 'zod';
import { runJobIdempotent } from '../../runtime/idempotent-job.ts';
import type { JobContext, JobHandler } from '../../runtime/job-registry.ts';

/**
 * `events.end-scheduler` — the events module's end transition (QUEUES_AND_JOBS: cron every
 * 15 min, payload `{asOf}`, concurrency 1, attempts 3, timeout 5 min; PHASE6-PLAN §P6-02
 * item 4).
 *
 * **What it does.** For every tenant, finds events in `PUBLISHED` whose end anchor has
 * passed and transitions them to `ENDED` (FR-EVT-02: PUBLISHED → ENDED), appending one
 * `event.ended` outbox row per event in the same transaction. `event.ended` is already
 * routed in `apps/worker/config/worker.json` (`notifications.thank-you-plan`, P6-19); the
 * other event-family events (`event.created`, `event.updated`, `event.archived`) have no
 * declared route yet and the relay records the honest unrouted failure, unchanged.
 *
 * **The end anchor** is the same one L-1 and the SQL draft's `resolve_guest_link()` use:
 * the last ceremony's end (`max(coalesce(ends_at, starts_at))` over the event's live
 * functions), else `events.retention_anchor_at`, `events.ends_at`, `events.starts_at`.
 * The ceremonies max is computed live because the P5-17 ceremonies module does not write
 * `retention_anchor_at`.
 *
 * **What it never touches.** `DRAFT` (not published), `ARCHIVED`, `ENDED` (already done) and
 * `SUSPENDED` — the system never suspends or un-suspends an event (L-18; only the staff
 * `events.suspend` path does). `deleted_at IS NOT NULL` rows are ignored.
 *
 * **Idempotent, and safe under a race.** The transition itself is a compare-and-set
 * (`UPDATE … WHERE status = 'PUBLISHED'`), so re-running a tick changes nothing and never
 * writes a second `event.ended` row. On top of that the job runs inside the worker's
 * `runJobIdempotent` (`idempotency_keys`, scope `job:events.events.end-scheduler`, key
 * `scheduler:events.end-scheduler:<jobId>`), so a duplicate delivery of the same tick is
 * deduplicated and the outbox append shares the transaction with the state change.
 *
 * **Role and tenancy.** Runs as the background-job role `app_worker`; migration 006 grants
 * it exactly `SELECT, UPDATE ON events` (the verbs this job uses). `tenants` SELECT and
 * `outbox_events` grants are migration 001's. Each tenant's statements run inside one
 * transaction with `app.tenant_id` / `app.actor_id` / `app.actor_type` set transaction-
 * locally (`set_config(…, true)`), so the `tenant_isolation` RLS policy binds every row and
 * the connection returns to the pool with no tenant attached.
 */

const payloadSchema = z.strictObject({
  /** The evaluation instant, ISO-8601 UTC. Absent → the injected clock's now. */
  asOf: z.iso.datetime().optional(),
});

const END_ANCHOR_SQL = `COALESCE(
  (SELECT max(COALESCE(c.ends_at, c.starts_at))
     FROM ceremonies c
    WHERE c.tenant_id = e.tenant_id
      AND c.event_id = e.id
      AND c.deleted_at IS NULL),
  e.retention_anchor_at, e.ends_at, e.starts_at
)`;

async function useTenant(tx: SqlQueryable, tenantId: string, actor: Actor): Promise<void> {
  await tx.query(
    `SELECT set_config('app.tenant_id', $1, true),
            set_config('app.actor_id', $2, true),
            set_config('app.actor_type', $3, true)`,
    [tenantId, actorIdOf(actor), actor.type],
  );
}

export const eventsEndScheduler: JobHandler = async (context: JobContext) => {
  const parsed = payloadSchema.safeParse(context.envelope.data);
  if (!parsed.success) {
    // A malformed tick payload is a contract bug: non-retryable → DLQ, never guessed at.
    throw new AppError('VALIDATION_FAILED', {
      message: `events.end-scheduler payload invalid: ${parsed.error.issues[0]?.message ?? 'unknown'}`,
    });
  }
  const asOf = parsed.data.asOf === undefined ? context.clock.now() : new Date(parsed.data.asOf);
  const actor: Actor = { type: 'system', job: context.jobName };

  const result = await runJobIdempotent(
    { db: context.db, clock: context.clock, ids: context.ids },
    context,
    IDEMPOTENCY_TTL_MS.default,
    async (tx) => {
      const tenants = await tx.query<{ id: string }>('SELECT id FROM tenants ORDER BY id ASC');
      let ended = 0;
      let scanned = 0;

      for (const tenant of tenants.rows) {
        await useTenant(tx, tenant.id, actor);
        const due = await tx.query<{ id: string }>(
          `SELECT e.id
             FROM events e
            WHERE e.tenant_id = $2
              AND e.status = 'PUBLISHED'
              AND e.deleted_at IS NULL
              AND ${END_ANCHOR_SQL} <= $1
            FOR UPDATE OF e SKIP LOCKED`,
          [asOf, tenant.id],
        );
        scanned += due.rows.length;
        const now = context.clock.now();

        for (const row of due.rows) {
          const updated = await tx.query<{ id: string }>(
            `UPDATE events
                SET status = 'ENDED', lock_version = lock_version + 1, updated_at = $3
              WHERE tenant_id = $1 AND id = $2 AND status = 'PUBLISHED'
              RETURNING id`,
            [tenant.id, row.id, now],
          );
          if (updated.rows.length === 0) continue;
          await appendOutbox(
            tx,
            { clock: context.clock, ids: context.ids },
            {
              tenantId: idOf<'TenantId'>(tenant.id),
              aggregateType: 'event',
              aggregateId: row.id,
              eventType: 'event.ended',
              eventVersion: 1,
              payload: { eventId: row.id, endedAt: asOf.toISOString() },
            },
          );
          ended += 1;
        }
      }

      context.logger.info('events.end_scheduler', {
        as_of: asOf.toISOString(),
        tenants: tenants.rows.length,
        due: scanned,
        ended,
        job_id: context.jobId,
        attempt: context.attempt,
      });
      if (ended > 0) {
        context.metrics.counter('worker_events_ended_total', ended, {});
      }
    },
  );

  if (result.replayed) {
    context.logger.info('events.end_scheduler.deduplicated', { job_id: context.jobId });
  }
};
