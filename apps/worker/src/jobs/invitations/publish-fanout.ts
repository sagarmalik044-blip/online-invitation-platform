import { invitationVersionPublishedPayloadSchema, outboxJobDataSchema } from '@inv/contracts';
import {
  AppError,
  IDEMPOTENCY_TTL_MS,
  actorIdOf,
  idOf,
  type Actor,
  type SqlQueryable,
  type TenantId,
} from '@inv/core';
import { runJobIdempotent } from '../../runtime/idempotent-job.ts';
import type { JobContext, JobHandler } from '../../runtime/job-registry.ts';

/**
 * `invitations.publish-fanout` — P6-04 (QUEUES_AND_JOBS line 75: trigger
 * `invitation.version_published`, payload `{invitationVersionId}`, concurrency 4, attempts 5,
 * timeout 2 min, idempotency key `fanout:{versionId}`, "Retry. Caches go cold, which is not a
 * correctness problem."; PHASE6-PLAN §P6-04 item 4).
 *
 * **What it does.** The outbox relay already maps `invitation.version_published` to this
 * job (`apps/worker/config/worker.json`), so the handler receives the outbox envelope:
 * `data.payload` is the validated `invitationVersionPublishedPayloadSchema` the publish
 * transaction wrote. The handler:
 *
 *  1. validates the envelope + payload contracts (a malformed payload is a contract bug —
 *     non-retryable, straight to the DLQ, never guessed at);
 *  2. under `runJobIdempotent` (kernel `idempotency_keys`, scope
 *     `job:invitations.invitations.publish-fanout`, key = the outbox event id = the
 *     envelope's idempotency key), reads the published snapshot **as `app_worker`** under
 *     RLS (`invitation_versions` SELECT is the single grant migration 007 gives the worker
 *     role) and checks it against the payload (`invitationId`, `versionNo`, `contentHash`);
 *  3. calls the **shell-warm hook** — the P6-08 guest invitation site owns the CDN /
 *     server-side shell cache; this card ships the typed hook and a no-op default
 *     (`NOOP_SHELL_WARM_HOOK`) so the job is registered and observable before the shell
 *     exists. `createInvitationsPublishFanout({ warmShell })` is what P6-08 passes the real
 *     warmer to; the integration test passes a recording hook and proves it is called
 *     exactly once across a duplicate delivery.
 *
 * **Idempotent.** The dedupe row and the work commit in the same transaction: a duplicate
 * delivery of the same outbox event (same idempotency key) replays the completed key and
 * does not call the hook again. A *new* publish is a new outbox event (new key) → runs.
 * Failure of the hook itself propagates as a plain error → BullMQ retries with the
 * catalogue's backoff; the dedupe key is left `FAILED` and taken over on retry.
 *
 * **Role and tenancy.** Runs as `app_worker`; every statement runs inside the job
 * transaction with `app.tenant_id` / `app.actor_id` / `app.actor_type` set transaction-
 * locally (`set_config(…, true)`), so `tenant_isolation` binds the snapshot read and the
 * connection returns to the pool with no tenant attached.
 */

export interface InvitationShellWarmInput {
  readonly tenantId: TenantId;
  readonly invitationVersionId: string;
  readonly invitationId: string;
  readonly eventId: string;
  readonly versionNo: number;
  readonly contentHash: string;
}

/**
 * The shell-warm port (P6-08). The guest site warms the cacheable guest-agnostic shell for
 * this `invitation_version` (ADR-002 §5 cache key). A failure rejects → the job retries;
 * "caches go cold, which is not a correctness problem" (QUEUES_AND_JOBS).
 */
export type InvitationShellWarmHook = (input: InvitationShellWarmInput) => Promise<void>;

/** Default until P6-08 wires the real guest-site shell warmer: no-op (never fakes a warm). */
export const NOOP_SHELL_WARM_HOOK: InvitationShellWarmHook = async () => undefined;

export interface PublishFanoutDeps {
  /** P6-08 supplies the real shell warmer; omitted → `NOOP_SHELL_WARM_HOOK`. */
  readonly warmShell?: InvitationShellWarmHook;
}

async function useTenant(tx: SqlQueryable, tenantId: string, actor: Actor): Promise<void> {
  await tx.query(
    `SELECT set_config('app.tenant_id', $1, true),
            set_config('app.actor_id', $2, true),
            set_config('app.actor_type', $3, true)`,
    [tenantId, actorIdOf(actor), actor.type],
  );
}

export function createInvitationsPublishFanout(deps: PublishFanoutDeps = {}): JobHandler {
  const warmShell = deps.warmShell ?? NOOP_SHELL_WARM_HOOK;

  return async (context: JobContext) => {
    const data = outboxJobDataSchema.safeParse(context.envelope.data);
    if (!data.success) {
      throw new AppError('VALIDATION_FAILED', {
        message: `invitations.publish-fanout envelope data invalid: ${data.error.issues[0]?.message ?? 'unknown'}`,
      });
    }
    if (data.data.eventType !== 'invitation.version_published') {
      throw new AppError('VALIDATION_FAILED', {
        message: `invitations.publish-fanout received event type ${data.data.eventType}`,
      });
    }
    const payload = invitationVersionPublishedPayloadSchema.safeParse(data.data.payload);
    if (!payload.success) {
      throw new AppError('VALIDATION_FAILED', {
        message: `invitations.publish-fanout payload invalid: ${payload.error.issues[0]?.message ?? 'unknown'}`,
      });
    }
    const p = payload.data;
    if (data.data.aggregateId !== p.invitationId) {
      throw new AppError('VALIDATION_FAILED', {
        message:
          'invitations.publish-fanout aggregateId does not match the invitationId in the payload',
      });
    }
    const tenantId = context.envelope.tenantId;
    if (tenantId === null) {
      throw new AppError('VALIDATION_FAILED', {
        message: 'invitations.publish-fanout requires a tenant-scoped envelope',
      });
    }
    const actor: Actor = { type: 'system', job: context.jobName };

    const result = await runJobIdempotent(
      { db: context.db, clock: context.clock, ids: context.ids },
      context,
      IDEMPOTENCY_TTL_MS.default,
      async (tx) => {
        await useTenant(tx, tenantId, actor);
        const version = await tx.query<{
          id: string;
          invitation_id: string;
          version_no: number;
          content_hash: string;
        }>(
          `SELECT id, invitation_id, version_no, content_hash
             FROM invitation_versions
            WHERE id = $1 AND tenant_id = $2`,
          [p.invitationVersionId, tenantId],
        );
        const row = version.rows[0];
        if (row === undefined) {
          throw new AppError('INTERNAL', {
            message: `invitation_versions row ${p.invitationVersionId} for tenant ${tenantId} is missing`,
          });
        }
        if (
          row.invitation_id !== p.invitationId ||
          row.version_no !== p.versionNo ||
          row.content_hash !== p.contentHash
        ) {
          throw new AppError('INTERNAL', {
            message: `invitation_versions row ${p.invitationVersionId} does not match the published payload`,
          });
        }

        await warmShell({
          tenantId: idOf<'TenantId'>(tenantId),
          invitationVersionId: row.id,
          invitationId: row.invitation_id,
          eventId: p.eventId,
          versionNo: row.version_no,
          contentHash: row.content_hash,
        });

        context.metrics.counter('worker_invitation_publish_fanout_total', 1, {});
        context.logger.info('invitations.publish_fanout', {
          invitation_version_id: row.id,
          invitation_id: row.invitation_id,
          event_id: p.eventId,
          version_no: row.version_no,
          job_id: context.jobId,
          attempt: context.attempt,
        });
      },
    );

    if (result.replayed) {
      context.logger.info('invitations.publish_fanout.deduplicated', {
        invitation_version_id: p.invitationVersionId,
        job_id: context.jobId,
      });
    }
  };
}

/** The registered handler: real warmer arrives with P6-08; until then the no-op hook. */
export const invitationsPublishFanout: JobHandler = createInvitationsPublishFanout();
