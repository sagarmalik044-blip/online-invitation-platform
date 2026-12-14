import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadWorkerConfig, workerConfigSchema } from './worker-config.ts';

/**
 * The catalogue is data (R-1), so the tests guard the data itself:
 *  - the config parses and its invariants hold;
 *  - ad-hoc queue/job names, dangling routes and malformed schedules are rejected;
 *  - the numbers match the owning document `docs/backend/QUEUES_AND_JOBS.md`, read here as
 *    a file — a transcription drift between the doc and the config fails this test instead
 *    of shipping.
 */

const DOC_URL = new URL('../../../../docs/backend/QUEUES_AND_JOBS.md', import.meta.url);

interface DocRow {
  readonly queue: string;
  readonly job: string;
  readonly attempts: number | null;
  readonly timeoutMs: number | null;
}

function parseDurationMs(text: string): number | null {
  const match = /(\d+)\s*(s|min|h)\b/.exec(text);
  if (match === null) return null;
  const value = Number(match[1]);
  const unit = match[2];
  if (unit === 's') return value * 1000;
  if (unit === 'min') return value * 60 * 1000;
  return value * 60 * 60 * 1000;
}

/** Parse the catalogue table rows: `| **queue** → \`job\` | trigger | …`. */
function parseDocRows(markdown: string): DocRow[] {
  const rows: DocRow[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    const firstCellMatch = /^\|\s*\*\*([a-z0-9-]+)\*\*\s*→\s*(.*?)\s*\|/.exec(line);
    if (firstCellMatch === null) continue;
    const queue = firstCellMatch[1];
    const firstCell = firstCellMatch[2] ?? '';
    if (queue === undefined) continue;

    // One table row can name several jobs (`analytics.rollup-hourly` / `daily`); the bare
    // shorthand takes its queue as the prefix. Backticked names in a parenthetical (flags,
    // aliases such as `media.video` or `tokens:reencrypt`) are not job names.
    const head = firstCell.split('(')[0] ?? '';
    const jobs = [...head.matchAll(/`([^`]+)`/g)]
      .map((match) => match[1])
      .filter((token): token is string => token !== undefined)
      .filter((token) => /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(token))
      .map((token) => (token.includes('.') ? token : `${queue}.${token}`));
    if (jobs.length === 0) continue;

    const cells = line.split('|');
    // | first | trigger | payload | C | retry | timeout | idem | dlq | alert |
    const retryCell = (cells[5] ?? '').trim();
    const timeoutCell = (cells[6] ?? '').trim();
    const attemptsMatch = /^(\d+)/.exec(retryCell);
    // A combined timeout cell ("15 / 60 min") maps one value per job; this test compares
    // retry counts for those rows and skips the ambiguous timeout.
    const combinedTimeout = timeoutCell.includes(' / ');

    for (const job of jobs) {
      rows.push({
        queue,
        job,
        attempts: attemptsMatch === null ? null : Number(attemptsMatch[1]),
        timeoutMs: combinedTimeout ? null : parseDurationMs(timeoutCell),
      });
    }
  }
  return rows;
}

describe('worker config (data, R-1)', () => {
  it('parses the shipped config', () => {
    const config = loadWorkerConfig();
    expect(config.schemaVersion).toBe(1);
    expect(Object.keys(config.queues).length).toBeGreaterThanOrEqual(25);
    expect(config.schedulers.declarations.length).toBeGreaterThanOrEqual(20);
  });

  it('keeps the doc and the config in step: every catalogue row exists with its retry/timeout', () => {
    const doc = parseDocRows(readFileSync(DOC_URL, 'utf8'));
    const config = loadWorkerConfig();

    // A parser that silently matched nothing would otherwise pass vacuously.
    expect(doc.length).toBeGreaterThanOrEqual(60);

    const missing: string[] = [];
    const attemptsMismatch: string[] = [];
    const timeoutMismatch: string[] = [];

    for (const row of doc) {
      const queue = config.queues[row.queue];
      if (queue === undefined) {
        missing.push(`queue ${row.queue} (job ${row.job})`);
        continue;
      }
      const job = queue.jobs[row.job];
      if (job === undefined) {
        missing.push(`job ${row.job} on ${row.queue}`);
        continue;
      }
      if (row.attempts !== null && job.attempts !== row.attempts) {
        attemptsMismatch.push(`${row.job}: doc ${row.attempts} vs config ${job.attempts}`);
      }
      if (row.timeoutMs !== null && job.timeoutMs !== row.timeoutMs) {
        timeoutMismatch.push(`${row.job}: doc ${row.timeoutMs} ms vs config ${job.timeoutMs} ms`);
      }
    }

    expect(missing).toEqual([]);
    expect(attemptsMismatch).toEqual([]);
    expect(timeoutMismatch).toEqual([]);
  });

  it('every configured job is a catalogue row (no invented job names)', () => {
    const doc = parseDocRows(readFileSync(DOC_URL, 'utf8'));
    const docKeys = new Set(doc.map((row) => `${row.queue}.${row.job}`));
    const config = loadWorkerConfig();

    const invented: string[] = [];
    for (const [queueName, queue] of Object.entries(config.queues)) {
      for (const jobName of Object.keys(queue.jobs)) {
        if (!docKeys.has(`${queueName}.${jobName}`)) invented.push(`${queueName}.${jobName}`);
      }
    }
    expect(invented).toEqual([]);
  });

  it('rejects an ad-hoc queue name and a job that does not carry its queue', () => {
    const config = loadWorkerConfig();
    const clone = structuredClone(config);

    const adhoc = structuredClone(clone) as unknown as {
      queues: Record<string, unknown>;
      eventRoutes: Record<string, unknown>;
    };
    adhoc.queues['adhoc-queue'] = { concurrency: 1, jobs: {} };
    expect(workerConfigSchema.safeParse(adhoc).success).toBe(false);

    const mismatched = structuredClone(clone);
    mismatched.queues.payments!.jobs['orders.issue-invoice'] = { attempts: 1, timeoutMs: 1000 };
    expect(workerConfigSchema.safeParse(mismatched).success).toBe(false);

    const danglingRoute = structuredClone(clone) as unknown as {
      eventRoutes: Record<string, { queue: string; job: string }[]>;
    };
    danglingRoute.eventRoutes['order.paid'] = [{ queue: 'nowhere', job: 'nowhere.job' }];
    expect(workerConfigSchema.safeParse(danglingRoute).success).toBe(false);

    const badSchedule = structuredClone(clone);
    badSchedule.schedulers.declarations[0]!.id = 'not-the-job-name';
    expect(workerConfigSchema.safeParse(badSchedule).success).toBe(false);
  });

  it('declares the admin-set payout schedule without a pattern and registers it disabled', () => {
    const config = loadWorkerConfig();
    const build = config.schedulers.declarations.find((d) => d.id === 'payouts.build-batch');
    expect(build).toBeDefined();
    expect(build?.pattern ?? null).toBeNull();
    expect(build?.everyMs ?? null).toBeNull();
    expect(build?.enabled).toBe(false);
  });
});
