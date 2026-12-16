import {
  FixedClock,
  createIdGenerator,
  createRecordingMetrics,
  type FlagClient,
  type SqlPool,
} from '@inv/core';
import { describe, expect, it } from 'vitest';
import type { JobContext } from '../../runtime/job-registry.ts';
import { createNullLogger } from '../../runtime/logger.ts';
import { createInvitationsPublishFanout } from './publish-fanout.ts';

/**
 * P6-04 unit tests for `invitations.publish-fanout` contract handling: a malformed envelope,
 * a wrong event type, an invalid payload, a mismatched aggregate or a tenant-less envelope
 * fails closed as `VALIDATION_FAILED` (non-retryable → DLQ) before any database access.
 * The full path (as `app_worker` under RLS, snapshot check, shell-warm hook called exactly
 * once across a duplicate delivery, relay routing) is
 * `tests/integration/invitations.integration.test.ts`.
 */

const clock = new FixedClock(new Date('2026-12-15T00:00:00.000Z'));
const ids = createIdGenerator(clock);
const TENANT = '01900000-0000-7000-8000-000000000001';
const INVITATION = '01900000-0000-7000-8000-000000000601';
const VERSION = '01900000-0000-7000-8000-000000000801';
const EVENT = '01900000-0000-7000-8000-000000000501';
const OUTBOX = '01900000-0000-7000-8000-000000000901';

const validPayload = {
  invitationVersionId: VERSION,
  invitationId: INVITATION,
  eventId: EVENT,
  versionNo: 1,
  contentHash: 'a'.repeat(64),
  eventTitle: 'Aarav weds Meher',
  couple: { bride: 'Meera', groom: 'Aarav' },
  externalLinks: [],
};

function contextWith(data: unknown, tenantId: string | null = TENANT): JobContext {
  return {
    queue: 'invitations',
    jobName: 'invitations.publish-fanout',
    jobId: 'job-1',
    attempt: 1,
    envelope: {
      jobVersion: 1,
      tenantId,
      causationId: OUTBOX,
      idempotencyKey: OUTBOX,
      data: data as Record<string, unknown>,
    },
    clock,
    ids,
    logger: createNullLogger(),
    metrics: createRecordingMetrics(),
    // Every failure below happens before the database is touched.
    db: null as unknown as SqlPool,
    analyticsDb: null,
    flags: null as unknown as FlagClient,
    signal: new AbortController().signal,
  };
}

function outboxData(overrides: Record<string, unknown> = {}) {
  return {
    eventId: OUTBOX,
    eventType: 'invitation.version_published',
    eventVersion: 1,
    aggregateType: 'invitation',
    aggregateId: INVITATION,
    occurredAt: '2026-12-15T00:00:00.000Z',
    payload: validPayload,
    ...overrides,
  };
}

describe('invitations.publish-fanout — contract validation fails closed before the DB', () => {
  it('rejects an envelope whose data is not the outbox shape', async () => {
    const handler = createInvitationsPublishFanout();
    await expect(handler(contextWith({ asOf: '2026-12-15T00:00:00.000Z' }))).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
  });

  it('rejects a different event type', async () => {
    const handler = createInvitationsPublishFanout();
    await expect(
      handler(contextWith(outboxData({ eventType: 'invitation.unpublished' }))),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('rejects a payload that fails the invitation.version_published contract', async () => {
    const handler = createInvitationsPublishFanout();
    await expect(
      handler(contextWith(outboxData({ payload: { ...validPayload, versionNo: 0 } }))),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('rejects an aggregate that does not match the payload invitation', async () => {
    const handler = createInvitationsPublishFanout();
    await expect(
      handler(contextWith(outboxData({ aggregateId: '01900000-0000-7000-8000-0000000006ff' }))),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('requires a tenant-scoped envelope', async () => {
    const handler = createInvitationsPublishFanout();
    await expect(handler(contextWith(outboxData(), null))).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
  });
});
