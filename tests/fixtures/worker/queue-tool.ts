import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

/**
 * Queue producer / counter for the Linux SIGTERM proof (runs under WSL with Node 24).
 * Uses only Valkey and BullMQ, so it needs no database.
 *
 * Env: QUEUE_MODE=produce|count, WORKER_PREFIX, VALKEY_URL, BURST_TOTAL, BURST_INTERVAL_MS.
 */

const mode = process.env['QUEUE_MODE'] ?? 'count';
const prefix = process.env['WORKER_PREFIX'] ?? 'p507-linux';
const url = process.env['VALKEY_URL'] ?? 'redis://127.0.0.1:6379';
const total = Number(process.env['BURST_TOTAL'] ?? '200');
const intervalMs = Number(process.env['BURST_INTERVAL_MS'] ?? '150');

const sleep = async (ms: number): Promise<void> => {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
};

const redis = new Redis(url, { maxRetriesPerRequest: null });
const queue = new Queue('notifications', { connection: redis, prefix });

if (mode === 'produce') {
  console.log(`producer: start total=${total} interval_ms=${intervalMs}`);
  for (let index = 0; index < total; index += 1) {
    await queue.add(
      'notifications.email',
      {
        jobVersion: 1,
        tenantId: null,
        causationId: `${prefix}-linux-burst`,
        idempotencyKey: `${prefix}-msg-${index}`,
        data: { outboundMessageId: `${prefix}-msg-${index}` },
      },
      {
        jobId: `${prefix}-burst-${index}`,
        attempts: 6,
        backoff: { type: 'fixed', delay: 1_000 },
      },
    );
    await sleep(intervalMs);
  }
  console.log(`producer: added ${total} jobs over ${Math.round((total * intervalMs) / 1000)} s`);
} else {
  const counts = await queue.getJobCounts(
    'completed',
    'wait',
    'active',
    'delayed',
    'failed',
    'prioritized',
  );
  const sum =
    (counts['completed'] ?? 0) +
    (counts['wait'] ?? 0) +
    (counts['active'] ?? 0) +
    (counts['delayed'] ?? 0) +
    (counts['failed'] ?? 0) +
    (counts['prioritized'] ?? 0);
  console.log(`queue counts: ${JSON.stringify(counts)}`);
  console.log(`accounted: ${sum}`);
}

await queue.close();
redis.disconnect();
