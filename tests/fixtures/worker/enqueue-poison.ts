import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

/**
 * Enqueues one poison job for the Prometheus DLQ-alert proof.
 * Env: VALKEY_URL, WORKER_PREFIX, POISON_JOB_ID.
 */

const url = process.env['VALKEY_URL'] ?? 'redis://localhost:6379';
const prefix = process.env['WORKER_PREFIX'] ?? 'p507-prom';
const jobId = process.env['POISON_JOB_ID'] ?? `p507-prom-poison-${Date.now()}`;

const redis = new Redis(url, { maxRetriesPerRequest: null });
const queue = new Queue('payouts', { connection: redis, prefix });

await queue.add(
  'payouts.verify',
  {
    jobVersion: 1,
    tenantId: null,
    causationId: jobId,
    idempotencyKey: jobId,
    data: { payoutId: 'prometheus-proof' },
  },
  {
    jobId,
    attempts: 5,
    backoff: { type: 'exponential-full-jitter', delay: 2_000 },
  },
);

console.log(`enqueued poison job ${jobId} on payouts.verify (attempts 5, full-jitter backoff)`);
await queue.close();
redis.disconnect();
