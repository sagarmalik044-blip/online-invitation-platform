import { outboxJobDataSchema } from '@inv/contracts';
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
 * `links.record-open` — P6-06 (QUEUES_AND_JOBS line 71: trigger `link.opened`, payload
 * `{linkId, at, uaClass}`, concurrency 32, attempts 5, timeout 5 s, "Drop after max attempts
 * (analytics loss is tolerable)").
 *
 * **What it does.** The resolver (`GET /v1/internal/links/{token}/resolve`) appends a
 * `link.opened` outbox row for a known ACTIVE or ENDED link; the relay routes it to this job
 * (`apps/worker/config/worker.json`). The handler, under `runJobIdempotent` (key = the outbox
 * event id) and in the tenant's RLS context as `app_worker`:
 *
 *  1. validates the outbox envelope + payload;
 *  2. reads the link (`guest_links`: event, guest) and the live lifetime boundary
 *     (the same end-of-event-day + N hours expression as `resolve_guest_link()`, computed
 *     inline because `app_worker` holds no EXECUTE on the definer helpers);
 *  3. upserts `guest_link_stats`: `first_opened_at`, `last_opened_at`, `open_count + 1` and
 *     the day counter (`distinct_sessions_day` / `distinct_sessions_date`). **Honest limit:**
 *     the payload carries no session identifier (QUEUES_AND_JOBS line 71), so the day counter
 *     counts opens on that UTC date — until P6-08 adds a session key to `link.opened` it is
 *     an upper bound on distinct sessions, never a lower one;
 *  4. appends the `link_events` row: `EXPIRED_OPEN` when `at > live_until` (opened after the
 *     lifetime — the promo page was shown, L-1), otherwise `OPENED_FIRST` when this was the
 *     first recorded open (`open_count` came back 1) and `OPENED` after that;
 *  5. for an `EXPIRED_OPEN` also appends `link.expired_open` (MODULE_SPECS §12). That event
 *     has no declared route yet, so the relay records the honest unrouted failure and never
 *     drops the row (the P5-17/P6-04/P6-05 pattern).
 *
 * The outbox route stamps `published_at`, so the job is at-least-once; the idempotency dedupe
 * makes a re-delivery a no-op. `is_bot` is false for the resolver's opens (no crawler
 * classification exists yet — G15); `meta` holds `{uaClass}` only.
 */

const payloadSchema = z.strictObject({
  linkId: z.uuid(),
  at: z.iso.datetime(),
  uaClass: z.string().min(1).max(64).nullable().optional(),
});

async function useTenant(tx: SqlQueryable, tenantId: string, actor: Actor): Promise<void> {
  await tx.query(
    `SELECT set_config('app.tenant_id', $1, true),
            set_config('app.actor_id', $2, true),
            set_config('app.actor_type', $3, true)`,
    [tenantId, actorIdOf(actor), actor.type],
  );
}

export const linksRecordOpen: JobHandler = async (context: JobContext) => {
  const data = outboxJobDataSchema.safeParse(context.envelope.data);
  if (!data.success) {
    throw new AppError('VALIDATION_FAILED', {
      message: `links.record-open envelope data invalid: ${data.error.issues[0]?.message ?? 'unknown'}`,
    });
  }
  if (data.data.eventType !== 'link.opened') {
    throw new AppError('VALIDATION_FAILED', {
      message: `links.record-open received event type ${data.data.eventType}`,
    });
  }
  const payload = payloadSchema.safeParse(data.data.payload);
  if (!payload.success) {
    throw new AppError('VALIDATION_FAILED', {
      message: `links.record-open payload invalid: ${payload.error.issues[0]?.message ?? 'unknown'}`,
    });
  }
  if (data.data.aggregateId !== payload.data.linkId) {
    throw new AppError('VALIDATION_FAILED', {
      message: 'links.record-open aggregateId does not match the linkId in the payload',
    });
  }
  const tenantId = context.envelope.tenantId;
  if (tenantId === null) {
    throw new AppError('VALIDATION_FAILED', {
      message: 'links.record-open requires a tenant-scoped envelope',
    });
  }
  const p = payload.data;
  const at = new Date(p.at);
  const actor: Actor = { type: 'system', job: context.jobName };

  const result = await runJobIdempotent(
    { db: context.db, clock: context.clock, ids: context.ids },
    context,
    IDEMPOTENCY_TTL_MS.default,
    async (tx) => {
      await useTenant(tx, tenantId, actor);

      const linkResult = await tx.query<{ id: string; event_id: string; guest_id: string | null }>(
        `SELECT id, event_id, guest_id
           FROM guest_links
          WHERE tenant_id = $1 AND id = $2`,
        [tenantId, p.linkId],
      );
      const link = linkResult.rows[0];
      if (link === undefined) {
        throw new AppError('INTERNAL', {
          message: `guest_links row ${p.linkId} for tenant ${tenantId} is missing`,
        });
      }

      const boundary = await tx.query<{ live_until: Date | null }>(
        `SELECT (
             (date_trunc('day',
                COALESCE(
                  (SELECT max(COALESCE(c.ends_at, c.starts_at))
                     FROM ceremonies c
                    WHERE c.tenant_id = e.tenant_id
                      AND c.event_id = e.id
                      AND c.deleted_at IS NULL),
                  e.retention_anchor_at, e.ends_at, e.starts_at) AT TIME ZONE e.timezone)
              + interval '1 day') AT TIME ZONE e.timezone
           ) + make_interval(hours => COALESCE(
                 e.link_lifetime_override_hours,
                 (SELECT (value #>> '{}')::int FROM platform_settings
                   WHERE key = 'events.link_lifetime_hours_after_event_day'),
                 24)) AS live_until
           FROM events e
          WHERE e.tenant_id = $1 AND e.id = $2`,
        [tenantId, link.event_id],
      );
      const liveUntil = boundary.rows[0]?.live_until ?? null;
      const expired = liveUntil !== null && at.getTime() > liveUntil.getTime();

      const day = at.toISOString().slice(0, 10);
      const stats = await tx.query<{ open_count: number }>(
        `INSERT INTO guest_link_stats
           (link_id, tenant_id, first_opened_at, last_opened_at, open_count,
            distinct_sessions_day, distinct_sessions_date)
         VALUES ($1, $2, $3, $3, 1, 1, $4::date)
         ON CONFLICT (link_id) DO UPDATE SET
           first_opened_at = COALESCE(guest_link_stats.first_opened_at, EXCLUDED.first_opened_at),
           last_opened_at = GREATEST(
             COALESCE(guest_link_stats.last_opened_at, EXCLUDED.last_opened_at),
             EXCLUDED.last_opened_at),
           open_count = guest_link_stats.open_count + 1,
           distinct_sessions_day = CASE
             WHEN guest_link_stats.distinct_sessions_date = EXCLUDED.distinct_sessions_date
               THEN guest_link_stats.distinct_sessions_day + 1
             ELSE 1 END,
           distinct_sessions_date = EXCLUDED.distinct_sessions_date
         RETURNING open_count`,
        [p.linkId, tenantId, at, day],
      );
      const openCount = stats.rows[0]?.open_count ?? 1;
      const type = expired ? 'EXPIRED_OPEN' : openCount === 1 ? 'OPENED_FIRST' : 'OPENED';

      await tx.query(
        `INSERT INTO link_events
           (id, occurred_at, tenant_id, link_id, event_id, guest_id, type, channel, is_bot, meta)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, false, $8::jsonb)`,
        [
          context.ids.uuidv7(),
          at,
          tenantId,
          p.linkId,
          link.event_id,
          link.guest_id,
          type,
          JSON.stringify({ uaClass: p.uaClass ?? null }),
        ],
      );

      if (expired) {
        await appendOutbox(
          tx,
          { clock: context.clock, ids: context.ids },
          {
            tenantId: idOf<'TenantId'>(tenantId),
            aggregateType: 'link',
            aggregateId: p.linkId,
            eventType: 'link.expired_open',
            eventVersion: 1,
            payload: { linkId: p.linkId, eventId: link.event_id, at: p.at },
          },
        );
      }

      context.metrics.counter('worker_link_opens_recorded_total', 1, { type });
      context.logger.info('links.record_open', {
        link_id: p.linkId,
        event_id: link.event_id,
        type,
        open_count: openCount,
        job_id: context.jobId,
        attempt: context.attempt,
      });
    },
  );

  if (result.replayed) {
    context.logger.info('links.record_open.deduplicated', { job_id: context.jobId });
  }
};
