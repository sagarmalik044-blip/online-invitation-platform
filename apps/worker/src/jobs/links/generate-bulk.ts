import {
  AppError,
  IDEMPOTENCY_TTL_MS,
  actorIdOf,
  appendOutbox,
  generateCapabilityToken,
  hashCapabilityToken,
  idOf,
  type Actor,
  type SecretBox,
  type SqlQueryable,
} from '@inv/core';
import { z } from 'zod';
import { runJobIdempotent } from '../../runtime/idempotent-job.ts';
import type { JobContext, JobHandler } from '../../runtime/job-registry.ts';

/**
 * `links.generate-bulk` — P6-06 (QUEUES_AND_JOBS line 70: trigger "Generate request for more
 * than 500 guests", payload `{eventId, guestIds[] or "all", requestId}`, concurrency 2 grouped
 * per tenant, attempts 5, timeout 5 min, idempotency key `links:{eventId}:{idemKey}`,
 * "partial state is safe because of the unique active link per guest").
 *
 * **What it does.** The API's `POST /events/{eventId}/links:generate` enqueues this job only
 * when more than 500 guests would get a new link (catalogue §9 line 153). The handler:
 *
 *  1. validates the job data contract (`{eventId, guestIds | "all", requestId}`);
 *  2. under `runJobIdempotent` (scope `job:links.links.generate-bulk`, key = the envelope's
 *     idempotency key `links:<eventId>:<Idempotency-Key>`), in the tenant's RLS context
 *     (`app.worker` after migration 009: `guest_links` SELECT/INSERT/UPDATE, `link_events`
 *     SELECT/INSERT, `guests` SELECT, `invitations` SELECT, `events` SELECT/UPDATE from 006),
 *     reads the event, its current `invitations.published_version_id` and the guests that
 *     have no ACTIVE personal link — all live guests for `"all"`, the listed live guests
 *     otherwise;
 *  3. for each target inserts the `guest_links` row exactly like the synchronous path:
 *     a fresh 22-char base62 capability token (128 CSPRNG bits), `token_hash = SHA-256`,
 *     `token_ciphertext` AES-256-GCM (`kid` prefix, AAD = link id), `pinned_invitation_version_id`
 *     = the published version, `created_by` = the event owner (the host who asked for the
 *     links — `created_by` is a uuid column and a system actor has no uuid); plus a `CREATED`
 *     `link_events` row and a `link.created` outbox row per link, in the same transaction;
 *  4. skips a guest that already has an ACTIVE GUEST link and skips an event that is
 *     suspended/archived or has no published invitation — the job never rotates a token that
 *     may have been sent. If the unique index `guest_links_one_active_per_guest` fires on a
 *     concurrent insert (an API call raced the job), the insert does `ON CONFLICT DO NOTHING`
 *     and the guest is skipped — partial state is safe.
 *
 * A duplicate delivery of the same job replays the dedupe row and writes nothing.
 */

const payloadSchema = z.strictObject({
  eventId: z.uuid(),
  guestIds: z.union([z.literal('all'), z.array(z.uuid()).min(1).max(5000)]),
  requestId: z.string().min(1),
});

async function useTenant(tx: SqlQueryable, tenantId: string, actor: Actor): Promise<void> {
  await tx.query(
    `SELECT set_config('app.tenant_id', $1, true),
            set_config('app.actor_id', $2, true),
            set_config('app.actor_type', $3, true)`,
    [tenantId, actorIdOf(actor), actor.type],
  );
}

export interface LinksGenerateBulkDeps {
  readonly secretBox: SecretBox | null;
  readonly generateToken?: () => string;
}

export function createLinksGenerateBulk(deps: LinksGenerateBulkDeps): JobHandler {
  const generateToken = deps.generateToken ?? (() => generateCapabilityToken());

  return async (context: JobContext) => {
    const parsed = payloadSchema.safeParse(context.envelope.data);
    if (!parsed.success) {
      throw new AppError('VALIDATION_FAILED', {
        message: `links.generate-bulk payload invalid: ${parsed.error.issues[0]?.message ?? 'unknown'}`,
      });
    }
    const tenantId = context.envelope.tenantId;
    if (tenantId === null) {
      throw new AppError('VALIDATION_FAILED', {
        message: 'links.generate-bulk requires a tenant-scoped envelope',
      });
    }
    const secretBox = deps.secretBox;
    if (secretBox === null) {
      throw new AppError('DEPENDENCY_UNAVAILABLE', {
        message: 'links.generate-bulk needs the token key ring (TOKEN_ENCRYPTION_KEYS)',
      });
    }
    const payload = parsed.data;
    const actor: Actor = { type: 'system', job: context.jobName };
    const kernelDeps = { clock: context.clock, ids: context.ids };

    const result = await runJobIdempotent(
      { db: context.db, clock: context.clock, ids: context.ids },
      context,
      IDEMPOTENCY_TTL_MS.default,
      async (tx) => {
        await useTenant(tx, tenantId, actor);

        const eventResult = await tx.query<{
          id: string;
          owner_user_id: string;
          status: string;
        }>(
          `SELECT id, owner_user_id, status
             FROM events
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
          [payload.eventId, tenantId],
        );
        const event = eventResult.rows[0];
        if (event === undefined) {
          context.logger.warn('links.generate_bulk_event_missing', {
            event_id: payload.eventId,
            job_id: context.jobId,
          });
          return;
        }
        if (event.status === 'SUSPENDED' || event.status === 'ARCHIVED') {
          context.logger.info('links.generate_bulk_event_not_active', {
            event_id: payload.eventId,
            status: event.status,
            job_id: context.jobId,
          });
          return;
        }

        const invitation = await tx.query<{ published_version_id: string | null }>(
          `SELECT published_version_id FROM invitations
            WHERE tenant_id = $1 AND event_id = $2`,
          [tenantId, payload.eventId],
        );
        const publishedVersionId = invitation.rows[0]?.published_version_id ?? null;
        if (publishedVersionId === null) {
          context.logger.warn('links.generate_bulk_no_published_invitation', {
            event_id: payload.eventId,
            job_id: context.jobId,
          });
          return;
        }

        let targets: { id: string; group_id: string | null }[];
        if (payload.guestIds === 'all') {
          const candidates = await tx.query<{ id: string; group_id: string | null }>(
            `SELECT g.id, g.group_id
               FROM guests g
              WHERE g.tenant_id = $1 AND g.event_id = $2 AND g.deleted_at IS NULL
                AND NOT EXISTS (
                  SELECT 1 FROM guest_links l
                   WHERE l.tenant_id = g.tenant_id AND l.guest_id = g.id
                     AND l.kind = 'GUEST' AND l.status = 'ACTIVE')
              ORDER BY g.created_at ASC, g.id ASC`,
            [tenantId, payload.eventId],
          );
          targets = candidates.rows;
        } else {
          const candidates = await tx.query<{ id: string; group_id: string | null }>(
            `SELECT g.id, g.group_id
               FROM guests g
              WHERE g.tenant_id = $1 AND g.event_id = $2
                AND g.id = ANY($3::uuid[]) AND g.deleted_at IS NULL
                AND NOT EXISTS (
                  SELECT 1 FROM guest_links l
                   WHERE l.tenant_id = g.tenant_id AND l.guest_id = g.id
                     AND l.kind = 'GUEST' AND l.status = 'ACTIVE')
              ORDER BY g.created_at ASC, g.id ASC`,
            [tenantId, payload.eventId, [...new Set(payload.guestIds)]],
          );
          targets = candidates.rows;
        }

        const now = context.clock.now();
        let generated = 0;
        for (const target of targets) {
          const linkId = context.ids.uuidv7();
          const token = generateToken();
          const tokenHash = hashCapabilityToken(token);
          const { keyId, ciphertext } = secretBox.encrypt(Buffer.from(token, 'utf8'), linkId);
          const inserted = await tx.query<{ id: string }>(
            `INSERT INTO guest_links
               (id, tenant_id, event_id, guest_id, group_id, kind, token_hash, token_ciphertext,
                token_key_id, pinned_invitation_version_id, status, created_by, created_at)
             VALUES ($1, $2, $3, $4, $5, 'GUEST', $6, $7, $8, $9, 'ACTIVE', $10, $11)
             ON CONFLICT (guest_id) WHERE status = 'ACTIVE' AND kind = 'GUEST' DO NOTHING
             RETURNING id`,
            [
              linkId,
              tenantId,
              payload.eventId,
              target.id,
              target.group_id,
              tokenHash,
              ciphertext,
              keyId,
              publishedVersionId,
              event.owner_user_id,
              now,
            ],
          );
          if (inserted.rows.length === 0) continue; // a racing writer won the active link

          await tx.query(
            `INSERT INTO link_events
               (id, occurred_at, tenant_id, link_id, event_id, guest_id, type, channel, is_bot, meta)
             VALUES ($1, $2, $3, $4, $5, $6, 'CREATED', NULL, false, $7::jsonb)`,
            [
              context.ids.uuidv7(),
              now,
              tenantId,
              linkId,
              payload.eventId,
              target.id,
              JSON.stringify({ kind: 'GUEST', bulk: true }),
            ],
          );
          await appendOutbox(tx, kernelDeps, {
            tenantId: idOf<'TenantId'>(tenantId),
            aggregateType: 'link',
            aggregateId: linkId,
            eventType: 'link.created',
            eventVersion: 1,
            payload: {
              linkId,
              eventId: payload.eventId,
              guestId: target.id,
              kind: 'GUEST',
              invitationVersionId: publishedVersionId,
              requestId: payload.requestId,
            },
          });
          generated += 1;
        }

        context.metrics.counter('worker_links_generated_total', generated, { mode: 'bulk' });
        context.logger.info('links.generate_bulk', {
          event_id: payload.eventId,
          requested: payload.guestIds === 'all' ? 'all' : payload.guestIds.length,
          eligible: targets.length,
          generated,
          job_id: context.jobId,
          attempt: context.attempt,
        });
      },
    );

    if (result.replayed) {
      context.logger.info('links.generate_bulk.deduplicated', { job_id: context.jobId });
    }
  };
}
