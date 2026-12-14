import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';
import { buildDlqPayload, dlqDecision, dlqQueueName, isDlqQueueName } from './dlq.ts';

describe('DLQ naming and decision (QUEUES_AND_JOBS)', () => {
  it('names each DLQ `<queue>.dlq`', () => {
    expect(dlqQueueName('payments')).toBe('payments.dlq');
    expect(isDlqQueueName('payments.dlq')).toBe(true);
    expect(isDlqQueueName('payments')).toBe(false);
  });

  it('retries while attempts remain', () => {
    expect(dlqDecision({ error: new Error('transient'), attemptsMade: 2, attempts: 5 })).toEqual({
      final: false,
      reason: null,
    });
  });

  it('dead-letters after the declared retries', () => {
    expect(dlqDecision({ error: new Error('transient'), attemptsMade: 5, attempts: 5 })).toEqual({
      final: true,
      reason: 'retries_exhausted',
    });
  });

  it('dead-letters at once for a non-retryable (UnrecoverableError) failure', () => {
    expect(
      dlqDecision({
        error: new UnrecoverableError('VALIDATION_FAILED: bad'),
        attemptsMade: 1,
        attempts: 8,
      }),
    ).toEqual({ final: true, reason: 'unrecoverable' });
  });

  it('keeps the original payload and failure in the DLQ record', () => {
    const payload = buildDlqPayload({
      queue: 'payouts',
      jobId: 'job-1',
      jobName: 'payouts.verify',
      payload: { jobVersion: 1, data: { payoutId: 'p-1' } },
      error: new Error('provider down'),
      errorCode: 'DEPENDENCY_UNAVAILABLE',
      attemptsMade: 5,
      failedAt: '2026-12-09T00:00:00.000Z',
    });
    expect(payload).toEqual({
      originalQueue: 'payouts',
      originalJobId: 'job-1',
      jobName: 'payouts.verify',
      payload: { jobVersion: 1, data: { payoutId: 'p-1' } },
      failedReason: 'provider down',
      errorCode: 'DEPENDENCY_UNAVAILABLE',
      attemptsMade: 5,
      failedAt: '2026-12-09T00:00:00.000Z',
    });
  });
});
