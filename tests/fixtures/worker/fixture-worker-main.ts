import { randomUUID } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { AppError, consumeEventOnce, idOf, withTenantTx } from '@inv/core';
import type { Clock, SqlQueryable, TenantId } from '@inv/core';
import {
  JobHandlerRegistry,
  loadWorkerConfig,
  runJobIdempotent,
  startWorkerRuntime,
} from '@inv/worker';
import type { ScheduleDeclaration, WorkerConfig } from '@inv/worker';

/**
 * Fixture worker process for the P5-07 integration proof. It runs the **real** runtime
 * (`startWorkerRuntime`) — real PostgreSQL, real Valkey, real BullMQ, real signals — and
 * registers fixture adapters for catalogue jobs, because the product adapters land with
 * their module cards.
 *
 * Modes (FIXTURE_MODE):
 *  - `roundtrip`: outbox relay on; `localization.transliterate` writes a run row and, inside
 *    `consumeEventOnce`, one effect row. Two deliveries of one event must change state once.
 *  - `poison`: `payouts.verify` throws a retryable AppError (declared retries then DLQ) and
 *    `webhooks.process` throws a non-retryable AppError (immediate DLQ).
 *  - `shutdown`: `notifications.email` sleeps 1.5 s then writes a row; used for the SIGTERM
 *    drain proof under a 30 s burst.
 *  - `scheduler`: `seo.build-sitemaps` on a 1 s fixture schedule, wrapped in the job
 *    idempotency helper; two replicas must produce one tick per interval, not two.
 */

const MODE = process.env['FIXTURE_MODE'] ?? 'roundtrip';
const RUN = process.env['FIXTURE_RUN'] ?? 'p507w';

function requireEnv(key: string): string {
  const value = process.env[key];
  if (value === undefined || value.length === 0) {
    throw new TypeError(`fixture worker: ${key} is required`);
  }
  return value;
}

async function insertRow(
  tx: SqlQueryable,
  ctxClock: Clock,
  ids: { uuidv7(): string },
  slug: string,
): Promise<void> {
  await tx.query(
    `INSERT INTO tenants (id, slug, name, kind, created_at, updated_at)
     VALUES ($1, $2, $3, 'BUSINESS', $4, $4)`,
    [ids.uuidv7(), slug, slug, ctxClock.now()],
  );
}

const handlers = new JobHandlerRegistry();

if (MODE === 'roundtrip') {
  handlers.register('localization', 'localization.transliterate', async (ctx) => {
    const data = ctx.envelope.data as { eventId?: unknown };
    const eventId = String(data.eventId ?? ctx.envelope.idempotencyKey);
    const tenantId =
      ctx.envelope.tenantId === null ? null : idOf<'TenantId'>(ctx.envelope.tenantId);

    // A run marker per handler execution (outside the dedupe transaction) so the proof can
    // show "the handler ran twice, the effect happened once".
    await insertRow(ctx.db, ctx.clock, ctx.ids, `${RUN}-${MODE}-run-${randomUUID()}`);

    await withTenantTx(
      ctx.db,
      {
        tenantId: tenantId as TenantId | null,
        actor: { type: 'system', job: `fixture.${MODE}` },
        clock: ctx.clock,
      },
      async (tx) => {
        await consumeEventOnce(
          tx,
          { clock: ctx.clock, ids: ctx.ids },
          `${RUN}.${MODE}.localization`,
          eventId,
          async (handlerTx) => {
            await insertRow(handlerTx, ctx.clock, ctx.ids, `${RUN}-${MODE}-effect-${eventId}`);
          },
        );
      },
    );
    ctx.logger.info('fixture.handled', { mode: MODE, event_id: eventId });
  });
}

if (MODE === 'poison') {
  handlers.register('payouts', 'payouts.verify', async () => {
    throw new AppError('DEPENDENCY_UNAVAILABLE', { message: 'fixture poison: retryable' });
  });
  handlers.register('webhooks', 'webhooks.process', async () => {
    throw new AppError('VALIDATION_FAILED', { message: 'fixture poison: non-retryable' });
  });
}

if (MODE === 'shutdown') {
  handlers.register('notifications', 'notifications.email', async (ctx) => {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 1_500);
    });
    await insertRow(ctx.db, ctx.clock, ctx.ids, `${RUN}-${MODE}-run-${randomUUID()}`);
  });
}

if (MODE === 'sigterm-linux') {
  // Linux SIGTERM proof: no database is reachable from WSL to the Windows PostgreSQL
  // (host firewall, verified), so the side effect is a file line; the queue state and the
  // measured exit time carry the proof. Same runtime, same handlers, real SIGTERM.
  const doneFile = requireEnv('FIXTURE_DONE_FILE');
  handlers.register('notifications', 'notifications.email', async (ctx) => {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 1_500);
    });
    await appendFile(doneFile, `${ctx.jobId}\n`, 'utf8');
  });
}

if (MODE === 'scheduler') {
  handlers.register('seo', 'seo.build-sitemaps', async (ctx) => {
    await runJobIdempotent(
      { db: ctx.db, clock: ctx.clock, ids: ctx.ids },
      ctx,
      86_400_000,
      async (tx) => {
        await insertRow(tx, ctx.clock, ctx.ids, `${RUN}-sched-run-${randomUUID()}`);
      },
    );
  });
}

const baseConfig = loadWorkerConfig();
let config: WorkerConfig = baseConfig;
let extraSchedules: ScheduleDeclaration[] | undefined;

if (MODE === 'scheduler') {
  // The fixture owns the schedule list so the doc's 6-hourly declaration does not also run.
  config = {
    ...baseConfig,
    schedulers: { ...baseConfig.schedulers, declarations: [] },
  };
  extraSchedules = [
    {
      id: 'seo.build-sitemaps',
      queue: 'seo',
      job: 'seo.build-sitemaps',
      pattern: null,
      everyMs: 1_000,
      timezone: 'UTC',
      data: { fixture: 'scheduler' },
      enabled: true,
    },
  ];
}

const runtime = await startWorkerRuntime({
  config,
  databaseUrl: requireEnv('DATABASE_URL'),
  valkeyUrl: requireEnv('VALKEY_URL'),
  metricsPort: Number(requireEnv('WORKER_METRICS_PORT')),
  keyPrefix: requireEnv('WORKER_PREFIX'),
  handlers,
  startRelay: MODE === 'roundtrip',
  startSchedulers: MODE === 'scheduler',
  ...(MODE === 'sigterm-linux' ? { startOutboxListener: false } : {}),
  ...(extraSchedules !== undefined ? { extraSchedules } : {}),
  ...(process.env['FIXTURE_SCHEDULER_TICK_MS'] !== undefined
    ? { schedulerTickIntervalMs: Number(process.env['FIXTURE_SCHEDULER_TICK_MS']) }
    : {}),
});

let shuttingDown = false;
const stop = (signal: string): void => {
  if (shuttingDown) return;
  shuttingDown = true;
  void runtime
    .shutdown(signal)
    .then(() => {
      process.exit(0);
    })
    .catch(() => {
      process.exit(1);
    });
};

process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));

// Windows cannot deliver a catchable SIGTERM to a child process (libuv terminates it), so
// the Windows integration test triggers the same `stop()` entry point over stdin. A real
// Linux SIGTERM is measured by tests/fixtures/worker/linux-sigterm-proof.sh under WSL.
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => {
  if (chunk.includes('SIGTERM')) stop('SIGTERM');
});
process.stdin.resume();
