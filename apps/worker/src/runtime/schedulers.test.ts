import type { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { SystemClock, createIdGenerator } from '@inv/core';
import { describe, expect, it } from 'vitest';
import { loadWorkerConfig } from '../config/worker-config.ts';
import type { ScheduleDeclaration } from '../config/worker-config.ts';
import { JobHandlerRegistry } from './job-registry.ts';
import { createNullLogger } from './logger.ts';
import { MetricsRegistry } from './metrics.ts';
import { SchedulerManager } from './schedulers.ts';

/**
 * The scheduler manager's registration protocol, isolated from Redis: a follower never
 * upserts, the leader upserts each executable declaration **once per leadership term** (not
 * on every renewal tick), and a lost-then-re-acquired lock re-registers exactly once.
 */

const DECLARATION: ScheduleDeclaration = {
  id: 'seo.build-sitemaps',
  queue: 'seo',
  job: 'seo.build-sitemaps',
  pattern: null,
  everyMs: 1_000,
  timezone: 'UTC',
  data: { fixture: 'scheduler' },
  enabled: true,
};

interface UpsertCall {
  readonly id: string;
  readonly repeat: unknown;
  readonly name: string | undefined;
}

/** In-memory stand-in for the Redis leader key: SET NX PX, compare-and-pexpire, compare-and-del. */
class FakeLockRedis {
  lockValue: string | null = null;

  async set(
    _key: string,
    value: string,
    mode: string,
    _ttlMs: number,
    nx: string,
  ): Promise<'OK' | null> {
    if (mode !== 'PX' || nx !== 'NX') throw new TypeError('unexpected SET form');
    if (this.lockValue !== null) return null;
    this.lockValue = value;
    return 'OK';
  }

  async eval(script: string, _numKeys: number, _key: string, token: string): Promise<number> {
    if (script.includes('pexpire')) {
      return this.lockValue === token ? 1 : 0;
    }
    if (script.includes("redis.call('del', KEYS[1])")) {
      if (this.lockValue !== token) return 0;
      this.lockValue = null;
      return 1;
    }
    throw new TypeError('unexpected lock script');
  }
}

function makeQueue(calls: UpsertCall[]): Queue {
  return {
    async upsertJobScheduler(id: string, repeat: unknown, template: { name?: string }) {
      calls.push({ id, repeat, name: template.name });
      return { id };
    },
  } as unknown as Queue;
}

type Tickable = { tick(): Promise<void> };

function makeManager(lock: FakeLockRedis, calls: UpsertCall[]): SchedulerManager {
  const base = loadWorkerConfig();
  // Like the integration fixture: own the schedule list so the catalogue's declaration of
  // the same job does not also run.
  const config = { ...base, schedulers: { ...base.schedulers, declarations: [] } };
  const handlers = new JobHandlerRegistry();
  handlers.register('seo', 'seo.build-sitemaps', async () => undefined);
  const clock = new SystemClock();
  return new SchedulerManager({
    config,
    queues: new Map([['seo', makeQueue(calls)]]),
    redis: lock as unknown as Redis,
    handlers,
    clock,
    ids: createIdGenerator(clock),
    logger: createNullLogger(),
    metrics: new MetricsRegistry(),
    keyPrefix: 'unit-scheduler',
    extraDeclarations: [DECLARATION],
    tickIntervalMs: 3_600_000,
  });
}

async function tick(manager: SchedulerManager): Promise<void> {
  await (manager as unknown as Tickable).tick();
}

describe('SchedulerManager registration and leadership', () => {
  it('registers each executable declaration once per leadership term, not on every tick', async () => {
    const lock = new FakeLockRedis();
    const calls: UpsertCall[] = [];
    const manager = makeManager(lock, calls);

    await manager.start();
    expect(manager.currentStatus()).toMatchObject({ leader: true, registered: 1 });
    expect(calls.map((call) => call.id)).toEqual(['seo.build-sitemaps']);
    expect(calls[0]?.repeat).toEqual({ every: 1_000 });
    expect(calls[0]?.name).toBe('seo.build-sitemaps');

    for (let index = 0; index < 5; index += 1) {
      await tick(manager);
    }
    // Renewal ticks renew the lock only; the schedule is not re-upserted.
    expect(calls).toHaveLength(1);

    await manager.stop();
    expect(lock.lockValue).toBeNull();
  });

  it('a follower never upserts a scheduler and never releases the leader lock', async () => {
    const lock = new FakeLockRedis();
    lock.lockValue = 'another-replica-token';
    const calls: UpsertCall[] = [];
    const manager = makeManager(lock, calls);

    await manager.start();
    for (let index = 0; index < 5; index += 1) {
      await tick(manager);
    }
    expect(calls).toHaveLength(0);
    expect(manager.currentStatus()).toMatchObject({ leader: false, registered: 0 });

    await manager.stop();
    expect(lock.lockValue).toBe('another-replica-token');
  });

  it('re-registers once after leadership is lost and re-acquired', async () => {
    const lock = new FakeLockRedis();
    const calls: UpsertCall[] = [];
    const manager = makeManager(lock, calls);

    await manager.start();
    expect(calls).toHaveLength(1);
    expect(manager.currentStatus().leader).toBe(true);

    // Another replica owns the lock now (the old key expired): the renew script returns 0.
    lock.lockValue = 'new-leader-token';
    await tick(manager);
    expect(manager.currentStatus().leader).toBe(false);
    expect(calls).toHaveLength(1);

    // The lock is free again: acquire it and re-register exactly once, then renew only.
    lock.lockValue = null;
    await tick(manager);
    expect(manager.currentStatus().leader).toBe(true);
    expect(calls).toHaveLength(2);

    await tick(manager);
    expect(calls).toHaveLength(2);

    await manager.stop();
  });
});
