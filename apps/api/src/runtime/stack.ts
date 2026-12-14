import {
  SystemClock,
  createFlagClient,
  createFlagProvider,
  createFlagVersionStore,
  type Clock,
  type FlagClient,
  type FlagEvaluationFailure,
} from '@inv/core';
import { createDbClient } from '@inv/db';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import type { ReadinessProbes } from './readiness.ts';
import { createSettingsReader, type SettingsReader } from './settings.ts';

/**
 * The real local/self-hosted stack behind the API: PostgreSQL, Valkey and the BullMQ queue.
 *
 * `serve.ts` and the integration test both build the app from this one function, so the
 * integration test exercises the wiring the process actually runs — not a parallel copy of it.
 * Nothing here calls a third party: readiness may only see these three (ENVIRONMENTS §4).
 */

/**
 * The queue readiness asks for its counts. Any BullMQ queue proves the subsystem answers
 * (`getJobCounts` on a never-used queue returns zeros and creates nothing but the queue's own
 * `meta` key); `notifications` is a declared R1 queue (Bible §11, L-30), so the probe is the
 * real thing rather than a synthetic name.
 */
const QUEUE_PROBE_NAME = 'notifications';

export type DependencySource = 'database' | 'cache' | 'queue';

export interface RuntimeStackOptions {
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
  /** PostgreSQL pool size for this process. */
  readonly poolMax?: number;
  /** Clock for the flag cache TTL (P5-10); `SystemClock` when omitted. */
  readonly clock?: Clock;
  /** Observability hook for failed flag evaluations (store down, unknown flag, bad rules). */
  readonly onFlagError?: (failure: FlagEvaluationFailure) => void;
  /**
   * Background dependency failures: an idle database connection the server terminated, a
   * cache/queue socket error. The process keeps running (readiness turns red); the event is
   * logged by the caller instead of being swallowed.
   */
  readonly onDependencyError?: (source: DependencySource, error: Error) => void;
}

export interface RuntimeStack {
  readonly probes: ReadinessProbes;
  readonly settings: SettingsReader;
  /**
   * The feature-flag client (P5-10): OpenFeature-compatible provider backed by
   * `flag_versions` with a 15 s in-process cache. Evaluation never throws; failures resolve
   * to the caller's declared safe value.
   */
  readonly flags: FlagClient;
  /**
   * The Valkey client (`P5-08b`). The auth rate limiter shares it: the limits are the
   * documented class limits and they must count against one store, not a per-process copy.
   * The owner of the stack closes it; nobody else may.
   */
  readonly cache: Redis;
  close(): Promise<void>;
}

export function createRuntimeStack(options: RuntimeStackOptions): RuntimeStack {
  const report = options.onDependencyError ?? (() => undefined);
  const clock = options.clock ?? new SystemClock();

  const db = createDbClient(options.databaseUrl, {
    max: options.poolMax ?? 10,
    onIdleError: (error) => {
      report('database', error);
    },
  });

  const flagProvider = createFlagProvider({
    store: createFlagVersionStore(db),
    clock,
    ...(options.onFlagError !== undefined ? { onError: options.onFlagError } : {}),
  });

  const cache = new Redis(options.valkeyUrl, {
    // A probe may arrive before the first connection is established: queue the command (the
    // default) instead of rejecting it, and let the readiness timeout bound a real outage.
    // `maxRetriesPerRequest: 1` keeps a down server's failure fast.
    maxRetriesPerRequest: 1,
    connectTimeout: 1_000,
  });
  cache.on('error', (error: Error) => {
    report('cache', error);
  });

  // BullMQ needs a connection that never gives up on a retry (`maxRetriesPerRequest: null`).
  const queueConnection = new Redis(options.valkeyUrl, { maxRetriesPerRequest: null });
  queueConnection.on('error', (error: Error) => {
    report('queue', error);
  });
  const queue = new Queue(QUEUE_PROBE_NAME, { connection: queueConnection });
  queue.on('error', (error: Error) => {
    report('queue', error);
  });

  const probes: ReadinessProbes = {
    database: async () => {
      await db.query('select 1');
    },
    cache: async () => {
      const reply = await cache.ping();
      if (reply !== 'PONG') throw new TypeError('unexpected PING reply from Valkey');
    },
    queue: async () => {
      await queue.getJobCounts('wait', 'active', 'delayed');
    },
  };

  return {
    probes,
    settings: createSettingsReader(db),
    flags: createFlagClient({ provider: flagProvider }),
    cache,
    async close() {
      await queue.close().catch(() => undefined);
      cache.disconnect();
      queueConnection.disconnect();
      await db.close();
    },
  };
}
