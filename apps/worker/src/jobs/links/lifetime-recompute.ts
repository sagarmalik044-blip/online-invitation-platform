import { outboxJobDataSchema } from '@inv/contracts';
import {
  AppError,
  IDEMPOTENCY_TTL_MS,
  actorIdOf,
  type Actor,
  type SqlQueryable,
} from '@inv/core';
import { z } from 'zod';
import { runJobIdempotent } from '../../runtime/idempotent-job.ts';
import type { JobContext, JobHandler } from '../../runtime/job-registry.ts';

/**
 * `links.lifetime-recompute` — P6-06 (QUEUES_AND_JOBS line 106: trigger
 * `link_lifetime.changed`, payload `{settingVersionId}`, concurrency 1, attempts 5, timeout
 * 15 min, idempotency key `lifetimerecalc:{settingVersionId}`; routed in
 * `apps/worker/config/worker.json`).
 *
 * **What it does.** The admin changes the live setting
 * `events.link_lifetime_hours_after_event_day` and the settings module appends a
 * `link_lifetime.changed` outbox event `{settingVersionId}` (the events module's event,
 * MODULE_SPECS §9). Because the lifetime is read at request time — `resolve_guest_link()`
 * computes `live_until` on every call and nothing is stored (L-1; DATA_MODEL §5) — the only
 * work left for this job is cache invalidation: "it finds events whose state flips in either
 * direction and purges their caches" (QUEUES_AND_JOBS line 133). No CDN / shell cache exists
 * yet (P6-08; OQ-11), so the handler:
 *
 *  1. validates the envelope and payload, then reads the setting version and its previous
 *     version from `platform_setting_versions` (old hours → new hours);
 *  2. per tenant, counts the non-deleted events (without a per-event override) whose live
 *     boundary flips between "not yet ended" and "ended" at the tick's clock instant when
 *     the hours change from old to new — `flips`, the number of events a cache would have
 *     to purge;
 *  3. logs `links.lifetime_recompute` with `{settingVersionId, oldHours, newHours,
 *     eventsChecked, flips, cache_purge: 'not_configured'}` and emits
 *     `worker_link_lifetime_recompute_total`.
 *
 * It changes no row: the resolver's answer is already live. The idempotency key dedupes a
 * duplicate delivery of the same outbox event.
 */

const payloadSchema = z.strictObject({
  settingVersionId: z.uuid(),
});

const SETTING_KEY = 'events.link_lifetime_hours_after_event_day';
const DAY_END_SQL = `(date_trunc('day',
    COALESCE(
      (SELECT max(COALESCE(c.ends_at, c.starts_at))
         FROM ceremonies c
        WHERE c.tenant_id = e.tenant_id AND c.event_id = e.id AND c.deleted_at IS NULL),
      e.retention_anchor_at, e.ends_at, e.starts_at) AT TIME ZONE e.timezone)
  + interval '1 day') AT TIME ZONE e.timezone`;

async function useTenant(tx: SqlQueryable, tenantId: string, actor: Actor): Promise<void> {
  await tx.query(
    `SELECT set_config('app.tenant_id', $1, true),
            set_config('app.actor_id', $2, true),
            set_config('app.actor_type', $3, true)`,
    [tenantId, actorIdOf(actor), actor.type],
  );
}

function hoursOf(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new AppError('INTERNAL', {
      message: `${SETTING_KEY} version value is not a non-negative integer`,
    });
  }
  return value;
}

export const linksLifetimeRecompute: JobHandler = async (context: JobContext) => {
  const data = outboxJobDataSchema.safeParse(context.envelope.data);
  if (!data.success) {
    throw new AppError('VALIDATION_FAILED', {
      message: `links.lifetime-recompute envelope data invalid: ${data.error.issues[0]?.message ?? 'unknown'}`,
    });
  }
  if (data.data.eventType !== 'link_lifetime.changed') {
    throw new AppError('VALIDATION_FAILED', {
      message: `links.lifetime-recompute received event type ${data.data.eventType}`,
    });
  }
  const payload = payloadSchema.safeParse(data.data.payload);
  if (!payload.success) {
    throw new AppError('VALIDATION_FAILED', {
      message: `links.lifetime-recompute payload invalid: ${payload.error.issues[0]?.message ?? 'unknown'}`,
    });
  }
  const { settingVersionId } = payload.data;
  const actor: Actor = { type: 'system', job: context.jobName };

  const result = await runJobIdempotent(
    { db: context.db, clock: context.clock, ids: context.ids },
    context,
    IDEMPOTENCY_TTL_MS.default,
    async (tx) => {
      const versionRow = await tx.query<{
        setting_id: string;
        version: number;
        value: unknown;
        key: string;
      }>(
        `SELECT v.setting_id, v.version, v.value, s.key
           FROM platform_setting_versions v
           JOIN platform_settings s ON s.id = v.setting_id
          WHERE v.id = $1`,
        [settingVersionId],
      );
      const version = versionRow.rows[0];
      if (version === undefined) {
        throw new AppError('INTERNAL', {
          message: `platform_setting_versions row ${settingVersionId} is missing`,
        });
      }
      if (version.key !== SETTING_KEY) {
        context.logger.warn('links.lifetime_recompute_unexpected_setting', {
          setting_key: version.key,
          setting_version_id: settingVersionId,
          job_id: context.jobId,
        });
        return;
      }

      const previous = await tx.query<{ value: unknown }>(
        `SELECT value FROM platform_setting_versions
          WHERE setting_id = $1 AND version < $2
          ORDER BY version DESC
          LIMIT 1`,
        [version.setting_id, version.version],
      );
      const oldHours = previous.rows[0] === undefined ? 24 : hoursOf(previous.rows[0].value);
      const newHours = hoursOf(version.value);
      const asOf = context.clock.now();

      // platform_setting_versions / platform_settings have no RLS (read-everywhere grants,
      // migration 001). Events are tenant-scoped, so loop the tenants inside the same tx.
      const tenants = await tx.query<{ id: string }>('SELECT id FROM tenants ORDER BY id ASC');
      let eventsChecked = 0;
      let flips = 0;
      for (const tenant of tenants.rows) {
        await useTenant(tx, tenant.id, actor);
        const counted = await tx.query<{ checked: number; flips: number }>(
          `WITH bounds AS (
             SELECT e.id, ${DAY_END_SQL} AS day_end
               FROM events e
              WHERE e.tenant_id = $1
                AND e.deleted_at IS NULL
                AND e.link_lifetime_override_hours IS NULL
           )
           SELECT count(*)::int AS checked,
                  count(*) FILTER (
                    WHERE (($2::timestamptz > day_end + make_interval(hours => $3))
                           <> ($2::timestamptz > day_end + make_interval(hours => $4)))
                  )::int AS flips
             FROM bounds`,
          [tenant.id, asOf, oldHours, newHours],
        );
        eventsChecked += counted.rows[0]?.checked ?? 0;
        flips += counted.rows[0]?.flips ?? 0;
      }

      context.metrics.counter('worker_link_lifetime_recompute_total', flips, {});
      context.logger.info('links.lifetime_recompute', {
        setting_version_id: settingVersionId,
        old_hours: oldHours,
        new_hours: newHours,
        events_checked: eventsChecked,
        flips,
        // The CDN / shell-cache purge by cache tag is P6-08's edge (OQ-11 accounts). The
        // resolver answer is already live; nothing is purged here and nothing pretends to be.
        cache_purge: 'not_configured',
        job_id: context.jobId,
        attempt: context.attempt,
      });
    },
  );

  if (result.replayed) {
    context.logger.info('links.lifetime_recompute.deduplicated', { job_id: context.jobId });
  }
};
