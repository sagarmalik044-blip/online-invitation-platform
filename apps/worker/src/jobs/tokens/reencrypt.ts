import {
  AppError,
  IDEMPOTENCY_TTL_MS,
  actorIdOf,
  hashCapabilityToken,
  type Actor,
  type SecretBox,
  type SqlQueryable,
} from '@inv/core';
import { z } from 'zod';
import { runJobIdempotent } from '../../runtime/idempotent-job.ts';
import type { JobContext, JobHandler } from '../../runtime/job-registry.ts';

/**
 * `tokens.reencrypt` — P6-06 (QUEUES_AND_JOBS line 72: trigger "Admin key rotation (new `kid`
 * active), or a lazy re-encrypt backlog above threshold", payload `{kidFrom, kidTo, cursor?,
 * batchSize}`, concurrency 1, attempts 10 exponential, timeout 5 min per batch, idempotency
 * key `reencrypt:{kidFrom}:{kidTo}:{cursor}`; RUNBOOKS RB-06 steps 3–4).
 *
 * **What it does.** Re-encrypts `guest_links.token_ciphertext` rows that still carry the old
 * key id `kidFrom` under `kidTo` — **the tokens themselves never change**, so links already
 * sent keep working (ADR-002 §1; RB-06: "Rotation never changes the tokens themselves").
 * Under `runJobIdempotent` and as `app_worker` (migration 009: `guest_links` SELECT/UPDATE):
 *
 *  1. reads a batch of rows with `token_key_id = kidFrom` (id-ordered, `id > cursor` when a
 *     cursor is given, at most `batchSize` — default 1000, max 1000), tenant by tenant in
 *     each tenant's RLS context;
 *  2. for each row decrypts the envelope with the old key (kid read from the envelope prefix,
 *     AAD = link id), checks `SHA-256(token) = token_hash` (a mismatch is a data fault →
 *     INTERNAL, never a rewritten ciphertext), re-encrypts under `kidTo` and updates
 *     `token_ciphertext` + `token_key_id` with the old kid in the WHERE clause;
 *  3. logs `tokens.reencrypt` with `{kidFrom, kidTo, processed, updated, remaining, nextCursor}`
 *     — `remaining = 0` is RB-06 step 4's signal that the old key can be kept decrypt-only for
 *     30 days and then retired.
 *
 * **Honest limit (documented on the card):** QUEUES_AND_JOBS says the job "self-re-enqueues
 * with the next cursor". `JobContext` exposes no queue handle (job-registry.ts), so this
 * handler processes one batch per invocation and reports `nextCursor`; the operator (or the
 * admin rotation flow, P6-25 — there is no rotation endpoint in this card's catalogue slice)
 * enqueues the next batch with `cursor = nextCursor`, or repeats without a cursor until
 * `remaining = 0`. The batch itself is idempotent either way.
 *
 * The old key must still be in the process key ring (`TOKEN_ENCRYPTION_KEYS`): a missing kid
 * fails the job loudly instead of skipping rows.
 */

const KID_RE = /^[A-Za-z0-9_-]{1,32}$/;

const payloadSchema = z.strictObject({
  kidFrom: z.string().regex(KID_RE),
  kidTo: z.string().regex(KID_RE),
  cursor: z.uuid().optional(),
  batchSize: z.number().int().min(1).max(1000).optional(),
});

async function useTenant(tx: SqlQueryable, tenantId: string, actor: Actor): Promise<void> {
  await tx.query(
    `SELECT set_config('app.tenant_id', $1, true),
            set_config('app.actor_id', $2, true),
            set_config('app.actor_type', $3, true)`,
    [tenantId, actorIdOf(actor), actor.type],
  );
}

export interface TokensReencryptDeps {
  readonly secretBox: SecretBox | null;
}

interface Candidate {
  readonly tenantId: string;
  readonly id: string;
  readonly tokenHash: Buffer;
  readonly tokenCiphertext: Buffer;
  readonly tokenKeyId: string | null;
}

export function createTokensReencrypt(deps: TokensReencryptDeps): JobHandler {
  return async (context: JobContext) => {
    const parsed = payloadSchema.safeParse(context.envelope.data);
    if (!parsed.success) {
      throw new AppError('VALIDATION_FAILED', {
        message: `tokens.reencrypt payload invalid: ${parsed.error.issues[0]?.message ?? 'unknown'}`,
      });
    }
    const secretBox = deps.secretBox;
    if (secretBox === null) {
      throw new AppError('DEPENDENCY_UNAVAILABLE', {
        message: 'tokens.reencrypt needs the token key ring (TOKEN_ENCRYPTION_KEYS)',
      });
    }
    const p = parsed.data;
    if (p.kidFrom === p.kidTo) {
      throw new AppError('VALIDATION_FAILED', {
        message: 'tokens.reencrypt kidFrom and kidTo must differ',
      });
    }
    if (!secretBox.keyIds.includes(p.kidFrom) || !secretBox.keyIds.includes(p.kidTo)) {
      throw new AppError('DEPENDENCY_UNAVAILABLE', {
        message: 'tokens.reencrypt needs both kidFrom and kidTo in the token key ring',
      });
    }
    const batchSize = p.batchSize ?? 1000;
    const actor: Actor = { type: 'system', job: context.jobName };

    const result = await runJobIdempotent(
      { db: context.db, clock: context.clock, ids: context.ids },
      context,
      IDEMPOTENCY_TTL_MS.default,
      async (tx) => {
        const tenants = await tx.query<{ id: string }>('SELECT id FROM tenants ORDER BY id ASC');
        const candidates: Candidate[] = [];
        for (const tenant of tenants.rows) {
          if (candidates.length >= batchSize) break;
          await useTenant(tx, tenant.id, actor);
          const rows = await tx.query<{
            id: string;
            token_hash: Buffer;
            token_ciphertext: Buffer;
            token_key_id: string | null;
          }>(
            `SELECT id, token_hash, token_ciphertext, token_key_id
               FROM guest_links
              WHERE tenant_id = $1
                AND token_key_id = $2
                AND token_ciphertext IS NOT NULL
                AND ($3::uuid IS NULL OR id > $3::uuid)
              ORDER BY id ASC
              LIMIT $4`,
            [tenant.id, p.kidFrom, p.cursor ?? null, batchSize - candidates.length],
          );
          for (const row of rows.rows) {
            candidates.push({
              tenantId: tenant.id,
              id: row.id,
              tokenHash: row.token_hash,
              tokenCiphertext: row.token_ciphertext,
              tokenKeyId: row.token_key_id,
            });
          }
        }

        let updated = 0;
        for (const candidate of candidates) {
          // The tenant GUC is transaction-local and the candidate scan may have crossed
          // tenants: set this candidate's tenant before its UPDATE so RLS binds the row.
          await useTenant(tx, candidate.tenantId, actor);
          const decrypted = secretBox.decrypt(candidate.tokenCiphertext, candidate.id);
          if (decrypted.keyId !== p.kidFrom) {
            throw new AppError('INTERNAL', {
              message: `guest_links row ${candidate.id} ciphertext kid does not match token_key_id`,
            });
          }
          if (
            !hashCapabilityToken(decrypted.plaintext.toString('utf8')).equals(candidate.tokenHash)
          ) {
            throw new AppError('INTERNAL', {
              message: `guest_links row ${candidate.id} ciphertext does not match its token hash`,
            });
          }
          const reencrypted = secretBox.encrypt(decrypted.plaintext, candidate.id, p.kidTo);
          const changed = await tx.query<{ id: string }>(
            `UPDATE guest_links
                SET token_ciphertext = $3, token_key_id = $4
              WHERE tenant_id = $1 AND id = $2 AND token_key_id = $5
              RETURNING id`,
            [
              candidate.tenantId,
              candidate.id,
              reencrypted.ciphertext,
              reencrypted.keyId,
              p.kidFrom,
            ],
          );
          if (changed.rows.length > 0) updated += 1;
        }

        // Remaining rows on the old kid across tenants (RB-06 step 4 signal).
        let remaining = 0;
        for (const tenant of tenants.rows) {
          await useTenant(tx, tenant.id, actor);
          const counted = await tx.query<{ n: number }>(
            `SELECT count(*)::int AS n
               FROM guest_links
              WHERE tenant_id = $1 AND token_key_id = $2 AND token_ciphertext IS NOT NULL`,
            [tenant.id, p.kidFrom],
          );
          remaining += counted.rows[0]?.n ?? 0;
        }

        const last = candidates[candidates.length - 1];
        const batchFull = candidates.length === batchSize;
        context.metrics.counter('worker_tokens_reencrypted_total', updated, {});
        context.logger.info('tokens.reencrypt', {
          kid_from: p.kidFrom,
          kid_to: p.kidTo,
          cursor: p.cursor ?? null,
          processed: candidates.length,
          updated,
          remaining,
          next_cursor: batchFull && last !== undefined ? last.id : null,
          job_id: context.jobId,
          attempt: context.attempt,
        });
      },
    );

    if (result.replayed) {
      context.logger.info('tokens.reencrypt.deduplicated', { job_id: context.jobId });
    }
  };
}
