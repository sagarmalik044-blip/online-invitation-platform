import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { Pool } from 'pg';
import {
  SystemClock,
  appendOutbox,
  createIdGenerator,
  fromPgPool,
  idOf,
  withTenantTx,
} from '@inv/core';
import type { Actor, IdGenerator, SqlPool } from '@inv/core';
import type { JobEnvelope } from '@inv/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * P5-07 integration proof on the real local stack: PostgreSQL 17.12 (`ih_p507`, migration
 * 001 + P5-04 seed), Valkey 9.0.6 and BullMQ 6.7.13. Every worker is a **separate process**
 * started with `startWorkerRuntime` — the same runtime `apps/worker/src/main.ts` runs — and
 * receives a real SIGTERM.
 *
 * The fixture adapters live in `tests/fixtures/worker/fixture-worker-main.ts`; they are
 * test code (the product adapters arrive with their module cards) but every path they use —
 * relay, queue, worker, timeout, DLQ move, scheduler lock, shutdown — is the product path.
 */

const RUN = `p507w-${randomUUID().slice(0, 8)}`;
const DATABASE_URL = process.env['DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p507';
const VALKEY_URL = process.env['VALKEY_URL'] ?? 'redis://localhost:6379';

const PLATFORM_TENANT = idOf<'TenantId'>('01900000-0000-7000-8000-000000000001');
const SYSTEM_ACTOR: Actor = { type: 'system', job: 'p507-integration-test' };

const FIXTURE_MAIN = fileURLToPath(
  new URL('../fixtures/worker/fixture-worker-main.ts', import.meta.url),
);

const clock = new SystemClock();
const ids: IdGenerator = createIdGenerator(clock);

let pool: Pool;
let db: SqlPool;
let redis: Redis;
const children: ChildProcess[] = [];
const queues: Queue[] = [];

interface FixtureChild {
  readonly proc: ChildProcess;
  readonly port: number;
  readonly prefix: string;
  stdout(): string;
  stderr(): string;
}

async function sleep(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitFor<T>(
  check: () => Promise<T | undefined | false>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  const deadline = performance.now() + timeoutMs;
  let last: unknown;
  while (performance.now() < deadline) {
    try {
      const value = await check();
      if (value !== undefined && value !== false) return value;
    } catch (error) {
      last = error;
    }
    await sleep(100);
  }
  throw new Error(
    `timed out waiting for ${label}${last === undefined ? '' : ` (last error: ${String(last)})`}`,
  );
}

async function startFixture(
  mode: string,
  prefix: string,
  port: number,
  extraEnv: Record<string, string> = {},
): Promise<FixtureChild> {
  const proc = spawn(process.execPath, [FIXTURE_MAIN], {
    env: {
      ...process.env,
      DATABASE_URL,
      VALKEY_URL,
      FIXTURE_MODE: mode,
      FIXTURE_RUN: RUN,
      WORKER_PREFIX: prefix,
      WORKER_METRICS_PORT: String(port),
      ...extraEnv,
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  children.push(proc);

  let stdout = '';
  let stderr = '';
  proc.stdout?.on('data', (chunk: Buffer) => {
    stdout += chunk.toString('utf8');
  });
  proc.stderr?.on('data', (chunk: Buffer) => {
    stderr += chunk.toString('utf8');
  });

  const child: FixtureChild = {
    proc,
    port,
    prefix,
    stdout: () => stdout,
    stderr: () => stderr,
  };

  await waitFor(
    async () => {
      if (proc.exitCode !== null) {
        throw new Error(
          `fixture worker ${mode} exited (${proc.exitCode}) before ready\nstderr:\n${stderr.slice(-4000)}\nstdout:\n${stdout.slice(-4000)}`,
        );
      }
      try {
        const response = await fetch(`http://127.0.0.1:${port}/healthz`);
        return response.ok;
      } catch {
        return undefined;
      }
    },
    30_000,
    `fixture worker ${mode} on port ${port}\nstderr:\n${stderr.slice(-4000)}`,
  );

  return child;
}

function openQueue(name: string, prefix: string): Queue {
  const queue = new Queue(name, { connection: redis, prefix });
  queues.push(queue);
  return queue;
}

function envelope(data: Record<string, unknown>, idempotencyKey: string): JobEnvelope {
  return {
    jobVersion: 1,
    tenantId: PLATFORM_TENANT,
    causationId: idempotencyKey,
    idempotencyKey,
    data,
  };
}

async function count(slugPattern: string): Promise<number> {
  const result = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM tenants WHERE slug LIKE $1`,
    [slugPattern],
  );
  return result.rows[0]?.n ?? 0;
}

/**
 * Windows force-terminates on `kill('SIGTERM')`, so the same shutdown entry point the
 * SIGTERM handler calls is triggered over stdin here. The real Linux SIGTERM measurement is
 * `tests/fixtures/worker/linux-sigterm-proof.sh` (run under WSL, output pasted in the card).
 */
async function gracefulStop(child: FixtureChild): Promise<{ exitMs: number; code: number | null }> {
  if (child.proc.exitCode !== null) return { exitMs: 0, code: child.proc.exitCode };
  const started = performance.now();
  child.proc.stdin?.write('SIGTERM\n');
  const [code] = (await once(child.proc, 'exit')) as [number | null, NodeJS.Signals | null];
  return { exitMs: Math.round(performance.now() - started), code };
}

beforeAll(async () => {
  pool = new Pool({ connectionString: DATABASE_URL, max: 6 });
  db = fromPgPool(pool);
  redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: null });

  const tables = await db.query<{ present: boolean }>(
    `SELECT to_regclass('public.outbox_events') IS NOT NULL
        AND to_regclass('public.processed_events') IS NOT NULL
        AND to_regclass('public.idempotency_keys') IS NOT NULL AS present`,
  );
  if (tables.rows[0]?.present !== true) {
    throw new Error(
      `database ${DATABASE_URL} is not migrated; run ` +
        `'DATABASE_URL=${DATABASE_URL} pnpm --dir packages/db migrate:deploy' and 'seed'`,
    );
  }
  const tenants = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM tenants`);
  if ((tenants.rows[0]?.n ?? 0) < 2) {
    throw new Error(
      `database ${DATABASE_URL} has no P5-04 seed; run 'pnpm --dir packages/db seed'`,
    );
  }
});

afterAll(async () => {
  for (const child of children) {
    if (child.exitCode === null) {
      child.kill('SIGKILL');
      await once(child, 'exit').catch(() => undefined);
    }
  }
  for (const queue of queues) {
    await queue.obliterate({ force: true }).catch(() => undefined);
    await queue.close().catch(() => undefined);
  }
  await db.query(`DELETE FROM tenants WHERE slug LIKE $1`, [`${RUN}%`]);
  await db.query(`DELETE FROM outbox_events WHERE aggregate_id LIKE $1`, [`${RUN}%`]);
  await db.query(`DELETE FROM processed_events WHERE consumer LIKE $1`, [`${RUN}%`]);
  await db.query(`DELETE FROM idempotency_keys WHERE scope LIKE 'job:%'`);
  redis.disconnect();
  await pool.end();
});

describe('P5-07 worker skeleton (real PostgreSQL + Valkey + BullMQ)', () => {
  it('round-trips one job outbox → queue → consumer, publishes once, and a duplicate delivery changes state once', async () => {
    const prefix = `${RUN}-rt`;
    const child = await startFixture('roundtrip', prefix, 19_461);
    const localization = openQueue('localization', prefix);

    const eventId = ids.uuidv7();
    await withTenantTx(
      db,
      { tenantId: PLATFORM_TENANT, actor: SYSTEM_ACTOR, clock },
      async (tx) => {
        await appendOutbox(
          tx,
          { clock, ids },
          {
            id: eventId,
            tenantId: PLATFORM_TENANT,
            aggregateType: 'guest',
            aggregateId: `${RUN}-rt-event`,
            eventType: 'guest.imported',
            eventVersion: 1,
            payload: { guestId: 'guest-1' },
          },
        );
      },
    );

    // Consumer ran exactly once (processed_events row) — the row is the DB state proof.
    await waitFor(
      async () => {
        const result = await db.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM processed_events WHERE consumer = $1 AND event_id = $2`,
          [`${RUN}.roundtrip.localization`, eventId],
        );
        return (result.rows[0]?.n ?? 0) === 1 ? true : undefined;
      },
      30_000,
      'consumer to apply the outbox event',
    );

    const outbox = await db.query<{ published_at: Date | null; attempts: number }>(
      `SELECT published_at, attempts FROM outbox_events WHERE id = $1`,
      [eventId],
    );
    expect(outbox.rows[0]?.published_at).not.toBeNull();

    const jobId = `${eventId}.localization.transliterate`;
    const job = await localization.getJob(jobId);
    expect(job).toBeDefined();
    // The dedupe row commits inside the handler; BullMQ marks the job completed a moment
    // later, so wait for the queue state instead of assuming the two are simultaneous.
    await waitFor(
      async () => ((await job?.getState()) === 'completed' ? true : undefined),
      20_000,
      'job to reach the completed state',
    );
    const roundtripCounts = await localization.getJobCounts(
      'completed',
      'failed',
      'wait',
      'active',
      'delayed',
    );
    console.log(`roundtrip queue counts: ${JSON.stringify(roundtripCounts)}`);

    expect(await count(`${RUN}-roundtrip-run-%`)).toBe(1);
    expect(await count(`${RUN}-roundtrip-effect-%`)).toBe(1);

    // Crash between publish and mark: the relay re-delivers the same event id; BullMQ
    // jobId uniqueness makes the second publish a no-op and the consumer still sees one
    // effect. Simulate by un-publishing the row and letting the live relay find it again.
    await db.query(`UPDATE outbox_events SET published_at = NULL WHERE id = $1`, [eventId]);
    await waitFor(
      async () => {
        const result = await db.query<{ published_at: Date | null }>(
          `SELECT published_at FROM outbox_events WHERE id = $1`,
          [eventId],
        );
        return result.rows[0]?.published_at != null ? true : undefined;
      },
      20_000,
      'relay to re-publish the un-marked row',
    );
    const afterReplay = await localization.getJobCounts(
      'completed',
      'failed',
      'wait',
      'active',
      'delayed',
      'prioritized',
    );
    const replayJobs =
      (afterReplay['completed'] ?? 0) +
      (afterReplay['failed'] ?? 0) +
      (afterReplay['wait'] ?? 0) +
      (afterReplay['active'] ?? 0) +
      (afterReplay['delayed'] ?? 0) +
      (afterReplay['prioritized'] ?? 0);
    expect(replayJobs).toBe(1); // still exactly one job for this event
    expect(await job?.getState()).toBe('completed');
    expect(await count(`${RUN}-roundtrip-effect-%`)).toBe(1);

    // Duplicate delivery with a different job id and the same event id: the handler runs
    // again (a run row), the effect does not.
    await localization.add(
      'localization.transliterate',
      envelope({ eventId, eventType: 'guest.imported' }, eventId),
      {
        jobId: `${eventId}.duplicate`,
        attempts: 3,
        backoff: { type: 'fixed', delay: 100 },
      },
    );
    await waitFor(
      async () => ((await count(`${RUN}-roundtrip-run-%`)) === 2 ? true : undefined),
      20_000,
      'duplicate delivery handler run',
    );
    const afterDuplicate = await db.query<{ slug: string }>(
      `SELECT slug FROM tenants WHERE slug LIKE $1 ORDER BY slug`,
      [`${RUN}-roundtrip-%`],
    );
    console.log(
      `duplicate attempt rows: ${JSON.stringify(afterDuplicate.rows.map((row) => row.slug))}`,
    );
    expect(await count(`${RUN}-roundtrip-run-%`)).toBe(2);
    expect(await count(`${RUN}-roundtrip-effect-%`)).toBe(1);
    const processed = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM processed_events WHERE consumer = $1 AND event_id = $2`,
      [`${RUN}.roundtrip.localization`, eventId],
    );
    expect(processed.rows[0]?.n).toBe(1);

    const stop = await gracefulStop(child);
    console.log(`roundtrip worker exit: code=${stop.code} after ${stop.exitMs} ms`);
    expect(stop.code).toBe(0);
  }, 120_000);

  it('retries a poison job the declared number of times, then lands it in the DLQ with its metric; a non-retryable error lands at once', async () => {
    const prefix = `${RUN}-poison`;
    const port = 19_462;
    const child = await startFixture('poison', prefix, port);
    const payouts = openQueue('payouts', prefix);
    const payoutsDlq = openQueue('payouts.dlq', prefix);
    const webhooks = openQueue('webhooks', prefix);
    const webhooksDlq = openQueue('webhooks.dlq', prefix);

    const poisonId = `${RUN}-poison-retryable`;
    await payouts.add('payouts.verify', envelope({ payoutId: 'payout-1' }, poisonId), {
      jobId: poisonId,
      attempts: 5,
      backoff: { type: 'exponential-full-jitter', delay: 2_000 },
    });

    const retryable = await waitFor(
      async () => payoutsDlq.getJob(poisonId),
      90_000,
      'retryable poison job to reach the DLQ',
    );
    console.log(`retryable DLQ record: ${JSON.stringify(retryable.data)}`);
    expect(retryable.data.errorCode).toBe('DEPENDENCY_UNAVAILABLE');
    expect(retryable.data.attemptsMade).toBe(5);
    expect(retryable.data.failedReason).toContain('retryable');

    const immediateId = `${RUN}-poison-immediate`;
    await webhooks.add('webhooks.process', envelope({ webhookEventId: 'webhook-1' }, immediateId), {
      jobId: immediateId,
      attempts: 10,
    });
    const immediate = await waitFor(
      async () => webhooksDlq.getJob(immediateId),
      30_000,
      'non-retryable poison job to reach the DLQ',
    );
    console.log(`non-retryable DLQ record: ${JSON.stringify(immediate.data)}`);
    expect(immediate.data.errorCode).toBe('VALIDATION_FAILED');
    expect(immediate.data.attemptsMade).toBe(1); // no retries for retryable:false

    const metrics = await (await fetch(`http://127.0.0.1:${port}/metrics`)).text();
    const dlqLines = metrics.split('\n').filter((line) => line.startsWith('worker_dlq_'));
    console.log(`DLQ metrics:\n${dlqLines.join('\n')}`);
    expect(
      dlqLines.some(
        (line) =>
          line.startsWith('worker_dlq_messages_total{') &&
          line.includes('queue="payouts"') &&
          line.includes('reason="retries_exhausted"') &&
          line.trimEnd().endsWith(' 1'),
      ),
    ).toBe(true);
    expect(
      dlqLines.some(
        (line) =>
          line.startsWith('worker_dlq_messages_total{') &&
          line.includes('queue="webhooks"') &&
          line.includes('reason="unrecoverable"') &&
          line.trimEnd().endsWith(' 1'),
      ),
    ).toBe(true);
    expect(
      dlqLines.some(
        (line) => line.startsWith('worker_dlq_depth{') && line.includes('queue="payouts"'),
      ),
    ).toBe(true);

    const stop = await gracefulStop(child);
    expect(stop.code).toBe(0);
  }, 150_000);

  it('drains in-flight jobs on SIGTERM during a 30 s burst, exits within 60 s, and loses no job', async () => {
    const prefix = `${RUN}-shutdown`;
    const child = await startFixture('shutdown', prefix, 19_463);
    const notifications = openQueue('notifications', prefix);

    const total = 200;
    const producer = (async () => {
      for (let index = 0; index < total; index += 1) {
        await notifications.add(
          'notifications.email',
          envelope({ outboundMessageId: `${RUN}-msg-${index}` }, `${RUN}-msg-${index}`),
          {
            jobId: `${RUN}-burst-${index}`,
            attempts: 6,
            backoff: { type: 'fixed', delay: 1_000 },
          },
        );
        await sleep(150);
      }
    })();

    await sleep(5_000); // shutdown in the middle of the 30 s burst
    const stop = await gracefulStop(child);
    const exitMs = stop.exitMs;
    const exitCode = stop.code;
    await producer; // the burst keeps producing until its own 30 s are over

    const counts = await notifications.getJobCounts(
      'completed',
      'wait',
      'active',
      'delayed',
      'failed',
      'prioritized',
    );
    const accounted =
      (counts['completed'] ?? 0) +
      (counts['wait'] ?? 0) +
      (counts['active'] ?? 0) +
      (counts['delayed'] ?? 0) +
      (counts['failed'] ?? 0) +
      (counts['prioritized'] ?? 0);
    console.log(
      `shutdown: SIGTERM→exit ${exitMs} ms, code=${exitCode}, queue counts=${JSON.stringify(counts)}, accounted=${accounted}/${total}`,
    );

    expect(exitCode).toBe(0);
    expect(exitMs).toBeLessThanOrEqual(60_000);
    expect(counts['active'] ?? 0).toBe(0);
    expect(counts['failed'] ?? 0).toBe(0);
    expect(accounted).toBe(total);
    expect(counts['completed'] ?? 0).toBeGreaterThan(0);
    // Every completed job also wrote its row: the in-flight ones really finished.
    expect(await count(`${RUN}-shutdown-run-%`)).toBe(counts['completed'] ?? 0);
  }, 180_000);

  it('runs each scheduler tick once with two replicas: one Redis leader, one job per interval', async () => {
    const prefix = `${RUN}-sched`;
    const portA = 19_464;
    const portB = 19_465;
    const env = { FIXTURE_SCHEDULER_TICK_MS: '1000' };
    // Both replicas must be up before the window starts. The leader's first tick happens at
    // its boot (a 1 s schedule starts immediately), and a fixture replica takes ~4–7 s to
    // boot on this machine (node + module load + 54 queue objects). Starting them one after
    // the other therefore counted ticks produced *before* the second replica existed:
    // measured 2026-12-13, 11.65 s window → 12 rows from a correct 1 tick/s scheduler, with
    // 12 distinct BullMQ job ids (one per slot) — the scheduler was right, the window was
    // not 7 s. Start both concurrently and count the delta from the moment both are ready,
    // so the window is the 7 s this test claims. The ≤ 9 bound is unchanged.
    const [childA, childB] = await Promise.all([
      startFixture('scheduler', prefix, portA, env),
      startFixture('scheduler', prefix, portB, env),
    ]);
    const seo = openQueue('seo', prefix);

    const baseline = await count(`${RUN}-sched-run-%`);
    await sleep(7_000);
    const ticks = (await count(`${RUN}-sched-run-%`)) - baseline;
    const metricsA = await (await fetch(`http://127.0.0.1:${portA}/metrics`)).text();
    const metricsB = await (await fetch(`http://127.0.0.1:${portB}/metrics`)).text();
    const leaderGauge = (text: string): number => {
      const match = /^worker_scheduler_leader(?:\{[^}]*\})? (\d+)$/m.exec(text);
      return match === null ? 0 : Number(match[1]);
    };
    const leaders = leaderGauge(metricsA) + leaderGauge(metricsB);
    console.log(`scheduler leaders: A=${leaderGauge(metricsA)} B=${leaderGauge(metricsB)}`);

    const counts = await seo.getJobCounts('completed', 'wait', 'active', 'delayed', 'failed');
    console.log(
      `scheduler ticks in the 7 s window at 1/s: run rows=${ticks} (baseline ${baseline}), queue counts=${JSON.stringify(counts)}`,
    );

    expect(leaders).toBe(1);
    // A 1 s schedule over ~7 s is ~5-7 ticks; two replicas producing their own ticks
    // would be ~10-14. The upper bound is what proves the claim.
    expect(ticks).toBeGreaterThanOrEqual(4);
    expect(ticks).toBeLessThanOrEqual(9);

    const stopA = await gracefulStop(childA);
    const stopB = await gracefulStop(childB);
    expect(stopA.code).toBe(0);
    expect(stopB.code).toBe(0);
  }, 120_000);
});
