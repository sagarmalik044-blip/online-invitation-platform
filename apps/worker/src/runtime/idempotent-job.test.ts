import { describe, expect, it } from 'vitest';
import { effectiveIdempotencyKey } from './idempotent-job.ts';

describe('job idempotency key derivation', () => {
  it('keeps the outbox event id as the key', () => {
    expect(
      effectiveIdempotencyKey({
        jobId: 'anything',
        envelope: {
          jobVersion: 1,
          tenantId: null,
          causationId: 'event-1',
          idempotencyKey: 'event-1',
          data: {},
        },
      }),
    ).toBe('event-1');
  });

  it('adds the tick job id to a scheduler template key', () => {
    expect(
      effectiveIdempotencyKey({
        jobId: 'scheduled-job-7',
        envelope: {
          jobVersion: 1,
          tenantId: null,
          causationId: 'scheduler:events.end-scheduler',
          idempotencyKey: 'scheduler:events.end-scheduler',
          data: {},
        },
      }),
    ).toBe('scheduler:events.end-scheduler:scheduled-job-7');
  });
});
