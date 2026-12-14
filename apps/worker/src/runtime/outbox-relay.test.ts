import { outboxJobEnvelopeSchema } from '@inv/contracts';
import type { OutboxEventRow } from '@inv/core';
import type { Queue } from 'bullmq';
import { describe, expect, it } from 'vitest';
import { loadWorkerConfig } from '../config/worker-config.ts';
import { createNullLogger } from './logger.ts';
import { MetricsRegistry } from './metrics.ts';
import { createOutboxPublisher } from './outbox-relay.ts';

/**
 * The relay publisher, isolated: the envelope contract, `jobId = <eventId>.<job>`
 * (BullMQ uniqueness makes a crash-replay add a no-op) and the fail-visible behaviour for
 * an event with no declared route.
 */
describe('outbox publisher', () => {
  const config = loadWorkerConfig();

  function makeQueue(): {
    queue: Queue;
    calls: { name: string; data: unknown; opts: Record<string, unknown> }[];
  } {
    const calls: { name: string; data: unknown; opts: Record<string, unknown> }[] = [];
    const queue = {
      async add(name: string, data: unknown, opts: Record<string, unknown>) {
        calls.push({ name, data, opts });
        return { id: opts['jobId'] };
      },
    } as unknown as Queue;
    return { queue, calls };
  }

  const event: OutboxEventRow = {
    id: '01900000-0000-7000-8000-00000000a001',
    tenantId: null,
    aggregateType: 'guest',
    aggregateId: 'guest-1',
    eventType: 'guest.imported',
    eventVersion: 1,
    payload: { guestId: 'g-1' },
    createdAt: new Date('2026-12-09T00:00:00.000Z'),
    attempts: 0,
  };

  it('adds one job per declared subscriber with the event id as the publish key', async () => {
    const { queue, calls } = makeQueue();
    const metrics = new MetricsRegistry();
    const publisher = createOutboxPublisher({
      config,
      queues: new Map([['localization', queue]]),
      metrics,
      logger: createNullLogger(),
    });

    await publisher.publish(event);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.name).toBe('localization.transliterate');
    expect(calls[0]?.opts['jobId']).toBe(`${event.id}.localization.transliterate`);
    expect(calls[0]?.opts['attempts']).toBe(3);
    const envelope = outboxJobEnvelopeSchema.parse(calls[0]?.data);
    expect(envelope.causationId).toBe(event.id);
    expect(envelope.idempotencyKey).toBe(event.id);
    expect(envelope.data.eventId).toBe(event.id);
    expect(envelope.data.eventType).toBe('guest.imported');
    expect(envelope.data.aggregateId).toBe('guest-1');
    expect(
      metrics.value('counter', 'worker_outbox_published_total', {
        eventType: 'guest.imported',
        queue: 'localization',
      }),
    ).toBe(1);
  });

  it('fails visibly for an event with no route: nothing is queued, the metric counts it', async () => {
    const { queue, calls } = makeQueue();
    const metrics = new MetricsRegistry();
    const publisher = createOutboxPublisher({
      config,
      queues: new Map([['localization', queue]]),
      metrics,
      logger: createNullLogger(),
    });

    await expect(publisher.publish({ ...event, eventType: 'mystery.event' })).rejects.toMatchObject(
      { code: 'INTERNAL' },
    );

    expect(calls).toHaveLength(0);
    expect(
      metrics.value('counter', 'worker_outbox_unrouted_total', { eventType: 'mystery.event' }),
    ).toBe(1);
  });

  it('produces a contract-valid envelope for a multi-subscriber event', async () => {
    const orders = makeQueue();
    const commissions = makeQueue();
    const growth = makeQueue();
    const publisher = createOutboxPublisher({
      config,
      queues: new Map([
        ['orders', orders.queue],
        ['commissions', commissions.queue],
        ['growth', growth.queue],
      ]),
      metrics: new MetricsRegistry(),
      logger: createNullLogger(),
    });

    await publisher.publish({
      ...event,
      aggregateType: 'order',
      aggregateId: 'order-1',
      eventType: 'order.paid',
      payload: { orderId: 'order-1' },
    });

    expect(orders.calls.map((call) => call.name)).toEqual(['orders.issue-invoice']);
    expect(commissions.calls.map((call) => call.name)).toEqual(['commissions.accrue']);
    expect(growth.calls.map((call) => call.name)).toEqual(['growth.reward-grant']);
    for (const call of [...orders.calls, ...commissions.calls, ...growth.calls]) {
      expect(() => outboxJobEnvelopeSchema.parse(call.data)).not.toThrow();
    }
  });
});
