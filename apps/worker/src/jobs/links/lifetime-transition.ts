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
 * `links.lifetime-transition` — P6-06 (QUEUES_AND_JOBS line 105: cron every 5 minutes, payload
 * `{windowStart, windowEnd}`, concurrency 1, attempts 5, timeout 5 min, idempotency key
 * `lifetime:{windowEnd}`; worker.json scheduler `links.lifetime-transition`, every 5 min).
 *
 * **What it does.** Finds the events whose live boundary (`linkEndsAt` — end of the event's
 * local day, from the last ceremony, plus the live lifetime: the event's override hours else
 * the setting `events.link_lifetime_hours_after_event_day` else 24; L-1, ADR-018) fell in
 * `(windowStart, windowEnd]` and appends one `event.links_ended` outbox row per event
 * (MODULE_SPECS §9; QUEUES_AND_JOBS line 132). `event.links_ended` has no declared route in
 * `worker.json` yet (its consumers — the growth promo hand-off and notifications — are
 * P6-19/P6-31), so the relay records the honest unrouted failure and never drops the row.
 *
 * **The resolver already answers live** — `resolve_guest_link()` computes `live_until` on
 * every request — so this job only exists for the side effects that are not live: the
 * `event.links_ended` event and the CDN / shell cache purge by cache tag. **No CDN or shell
 * cache exists yet** (P6-08; OQ-11 accounts), so the purge step is logged as
 * `cache_purge: not_configured` and nothing is faked.
 *
 * **Idempotent.** A cron tick's job id gives the dedupe key (`scheduler:<id>` + BullMQ job
 * id, `effectiveIdempotencyKey`). A window evaluated twice (two ticks in the same 5-minute
 * bucket, or a manual replay) does not write a second `event.links_ended` for an event that
 * already has one — the handler checks the outbox row for the event first.
 *
 * Window defaults: `windowEnd` = the tick's clock now, `windowStart` = `windowEnd - 5 min`
 * (the cron interval). Each tenant's statements run inside the job transaction with
 * `app.tenant_id` set transaction-locally; the role is `app_worker` (events + ceremonies
 * SELECT from migration 006, platform_settings/outbox_events from 001).
 */

const payloadSchema = z.strictObject({
  windowStart: z.iso.datetime().optional(),
  windowEnd: z.iso.datetime().optional(),
});

const WINDOW_MS = 5 * 60 * 1000;

/** The live link boundary of event alias `e` (same expression as resolve_guest_link()). */
const LINK_ENDS_AT_SQL = `(
  (date_trunc('day',
     COALESCE(
       (SELECT max(COALESCE(c.ends_at, c.starts_at))
          FROM ceremonies c
         WHERE c.tenant_id = e.tenant_id AND c.event_id = e.id AND c.deleted_at IS NULL),
       e.retention_anchor_at, e.ends_at, e.starts_at) AT TIME ZONE e.timezone)
   + interval '1 day') AT TIME ZONE e.timezone
) + make_interval(hours => COALESCE(
      e.link_lifetime_override_hours,
      (SELECT (value #>> '{}')::int FROM platform_settings
        WHERE key = 'events.link_lifetime_hours_after_event_day'),
      24))`;

async function useTenant(tx: SqlQueryable, tenantId: string, actor: Actor): Promise<void> {
  await tx.query(
    `SELECT set_config('app.tenant_id', $1, true),
            set_config('app.actor_id', $2, true),
            set_config('app.actor_type', $3, true)`,
    [tenantId, actorIdOf(actor), actor.type],
  );
}

export const linksLifetimeTransition: JobHandler = async (context: JobContext) => {
  const parsed = payloadSchema.safeParse(context.envelope.data);
  if (!parsed.success) {
    throw new AppError('VALIDATION_FAILED', {
      message: `links.lifetime-transition payload invalid: ${parsed.error.issues[0]?.message ?? 'unknown'}`,
    });
  }
  const now = context.clock.now();
  const windowEnd = parsed.data.windowEnd === undefined ? now : new Date(parsed.data.windowEnd);
  const windowStart =
    parsed.data.windowStart === undefined
      ? new Date(windowEnd.getTime() - WINDOW_MS)
      : new Date(parsed.data.windowStart);
  if (windowStart.getTime() >= windowEnd.getTime()) {
    throw new AppError('VALIDATION_FAILED', {
      message: 'links.lifetime-transition windowStart must be before windowEnd',
    });
  }
  const actor: Actor = { type: 'system', job: context.jobName };

  const result = await runJobIdempotent(
    { db: context.db, clock: context.clock, ids: context.ids },
    context,
    IDEMPOTENCY_TTL_MS.default,
    async (tx) => {
      const tenants = await tx.query<{ id: string }>('SELECT id FROM tenants ORDER BY id ASC');
      let due = 0;
      let emitted = 0;

      for (const tenant of tenants.rows) {
        await useTenant(tx, tenant.id, actor);
        const events = await tx.query<{ id: string; link_ends_at: Date }>(
          `SELECT e.id, ${LINK_ENDS_AT_SQL} AS link_ends_at
             FROM events e
            WHERE e.tenant_id = $2
              AND e.deleted_at IS NULL
              AND e.status IN ('PUBLISHED', 'ENDED')
              AND ${LINK_ENDS_AT_SQL} > $1
              AND ${LINK_ENDS_AT_SQL} <= $3
            ORDER BY e.id ASC`,
          [windowStart, tenant.id, windowEnd],
        );
        due += events.rows.length;
        for (const row of events.rows) {
          const existing = await tx.query<{ exists: boolean }>(
            `SELECT EXISTS (
               SELECT 1 FROM outbox_events
                WHERE aggregate_type = 'event' AND aggregate_id = $1
                  AND event_type = 'event.links_ended'
             ) AS exists`,
            [row.id],
          );
          if (existing.rows[0]?.exists === true) continue;
          await appendOutbox(
            tx,
            { clock: context.clock, ids: context.ids },
            {
              tenantId: idOf<'TenantId'>(tenant.id),
              aggregateType: 'event',
              aggregateId: row.id,
              eventType: 'event.links_ended',
              eventVersion: 1,
              payload: {
                eventId: row.id,
                linkEndsAt: row.link_ends_at.toISOString(),
                windowStart: windowStart.toISOString(),
                windowEnd: windowEnd.toISOString(),
              },
            },
          );
          emitted += 1;
        }
      }

      context.metrics.counter('worker_link_lifetime_transition_total', emitted, {});
      context.logger.info('links.lifetime_transition', {
        window_start: windowStart.toISOString(),
        window_end: windowEnd.toISOString(),
        tenants: tenants.rows.length,
        due,
        emitted,
        // The CDN / shell-cache purge by cache tag is P6-08's edge (OQ-11 accounts):
        // nothing is purged here and nothing pretends to be.
        cache_purge: 'not_configured',
        job_id: context.jobId,
        attempt: context.attempt,
      });
    },
  );

  if (result.replayed) {
    context.logger.info('links.lifetime_transition.deduplicated', { job_id: context.jobId });
  }
};
