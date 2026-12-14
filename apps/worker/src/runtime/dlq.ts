import { UnrecoverableError } from 'bullmq';
import type { ErrorCode } from '@inv/contracts';

/**
 * A declared non-retryable `AppError` (registry `retryable: false`) wrapped in BullMQ's
 * `UnrecoverableError` so the job goes to the DLQ after its first attempt while keeping the
 * registry code for the DLQ record and the alert.
 */
export class NonRetryableJobError extends UnrecoverableError {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'NonRetryableJobError';
    this.code = code;
  }
}

/**
 * Dead-letter handling (QUEUES_AND_JOBS, "Dead-letter queues").
 *
 * Each queue has `<queue>.dlq`. A job is dead-lettered when:
 *  - its declared `attempts` are exhausted (the retry policy of the catalogue), or
 *  - it failed with a **non-retryable** `AppError` (`retryable: false`), which the worker
 *    turns into BullMQ's `UnrecoverableError` so no attempt is wasted.
 *
 * Nothing is dropped silently: the DLQ queue keeps the original payload and the failure,
 * a metric counts it, and P5-15's dashboard/alert rule reads that metric (AL-05).
 */

export function dlqQueueName(queue: string): string {
  return `${queue}.dlq`;
}

export function isDlqQueueName(name: string): boolean {
  return name.endsWith('.dlq');
}

export type DlqReason = 'unrecoverable' | 'retries_exhausted';

export interface DlqDecision {
  readonly final: boolean;
  readonly reason: DlqReason | null;
}

/**
 * Decide from the `failed` event. `attemptsMade` is the number of finished attempts
 * (BullMQ increments it before emitting the event); `attempts` is the declared total.
 */
export function dlqDecision(input: {
  readonly error: unknown;
  readonly attemptsMade: number;
  readonly attempts: number;
}): DlqDecision {
  if (input.error instanceof UnrecoverableError) {
    return { final: true, reason: 'unrecoverable' };
  }
  if (input.attemptsMade >= input.attempts) {
    return { final: true, reason: 'retries_exhausted' };
  }
  return { final: false, reason: null };
}

export interface DlqPayload {
  readonly originalQueue: string;
  readonly originalJobId: string;
  readonly jobName: string;
  readonly payload: unknown;
  readonly failedReason: string;
  readonly errorCode: string | null;
  readonly attemptsMade: number;
  readonly failedAt: string;
}

export interface BuildDlqPayloadInput {
  readonly queue: string;
  readonly jobId: string;
  readonly jobName: string;
  readonly payload: unknown;
  readonly error: unknown;
  readonly errorCode: string | null;
  readonly attemptsMade: number;
  readonly failedAt: string;
}

export function buildDlqPayload(input: BuildDlqPayloadInput): DlqPayload {
  const failedReason = input.error instanceof Error ? input.error.message : String(input.error);

  return {
    originalQueue: input.queue,
    originalJobId: input.jobId,
    jobName: input.jobName,
    payload: input.payload,
    failedReason,
    errorCode: input.errorCode,
    attemptsMade: input.attemptsMade,
    failedAt: input.failedAt,
  };
}
