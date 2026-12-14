import { withIdempotency } from '@inv/core';
import type { Clock, IdGenerator, SqlPool, SqlQueryable } from '@inv/core';
import type { JobContext } from './job-registry.ts';

/**
 * Job-level idempotency (QUEUES_AND_JOBS, "Idempotency": every job is idempotent on its
 * key; where re-execution would cause a side effect, the dedupe row and the side effect
 * commit together).
 *
 * **Baseline gap, stated not hidden.** The queue document names a `processed_jobs(job, key)`
 * table; no such table exists in `packages/db/prisma/schema.prisma`, in migration 001, or in
 * the MODULE_SPECS table list (`outbox`, `job_heartbeats`, `*_status_history` are the only
 * kernel entries). Adding one is a schema/migration change (ih-db's claim, and the schema
 * parity guard), so this card uses the storage the kernel already owns: KERNEL.md §4's
 * `idempotency_keys`, whose derived-key table explicitly covers internal and job flows
 * (`payout:{payoutId}`, `{sourceType}:{sourceId}:{journalType}`). Scope is
 * `job:<queue>.<job>`, key is the envelope's idempotency key. When processed_jobs lands,
 * this helper is the one place to switch.
 *
 * A reused key with a **different** body raises `IDEMPOTENCY_KEY_REUSED` (409, not
 * retryable), so the job fails to the DLQ instead of silently changing behaviour.
 */

export interface JobIdempotencyDeps {
  readonly db: SqlPool;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/**
 * Scheduled ticks share one template, so the template key is combined with the BullMQ job
 * id (unique per tick, stable across retries of that tick).
 */
export function effectiveIdempotencyKey(context: Pick<JobContext, 'jobId' | 'envelope'>): string {
  const base = context.envelope.idempotencyKey;
  return base.startsWith('scheduler:') ? `${base}:${context.jobId}` : base;
}

export interface RunJobResult {
  readonly replayed: boolean;
}

/**
 * Run the side effect under the job's idempotency key. `work` receives the transaction —
 * the dedupe row (`COMPLETED`) and the side effect commit together, so a crash rolls both
 * back and the retry runs; a duplicate delivery finds the completed row and does not run
 * the work again.
 */
export async function runJobIdempotent(
  deps: JobIdempotencyDeps,
  context: JobContext,
  ttlMs: number,
  work: (tx: SqlQueryable) => Promise<void>,
): Promise<RunJobResult> {
  const scope = `job:${context.queue}.${context.jobName}`;
  const key = effectiveIdempotencyKey(context);

  const result = await withIdempotency(
    deps.db,
    { clock: deps.clock, ids: deps.ids },
    {
      scope,
      key,
      requestBody: { job: context.jobName, data: context.envelope.data },
      ttlMs,
    },
    async (tx) => {
      await work(tx);
      return { status: 200, body: { ok: true } };
    },
  );

  if (result.replayed) {
    context.metrics.counter('worker_jobs_deduplicated_total', 1, {
      queue: context.queue,
      job: context.jobName,
    });
    context.logger.info('job.deduplicated', {
      queue: context.queue,
      job: context.jobName,
      job_id: context.jobId,
    });
  }

  return { replayed: result.replayed };
}
