import { parseEnv } from '@inv/config';
import {
  SystemClock,
  createFlagClient,
  createFlagProvider,
  createFlagVersionStore,
  createIdGenerator,
  createSecretBox,
  fromPgPool,
  parseTokenKeyRing,
} from '@inv/core';
import type { Clock, FlagClient, IdGenerator, SecretBox, SqlPool } from '@inv/core';
import { Pool } from 'pg';
import type { ScheduleDeclaration, WorkerConfig } from '../config/worker-config.ts';
import { loadWorkerConfig } from '../config/worker-config.ts';
import { createWorkerConnections } from './connections.ts';
import type { WorkerConnections } from './connections.ts';
import { createJsonLogger } from './logger.ts';
import type { Logger } from './logger.ts';
import { MetricsRegistry } from './metrics.ts';
import { startMetricsServer } from './metrics-server.ts';
import type { MetricsServer } from './metrics-server.ts';
import {
  createOutboxPublisher,
  listenForOutboxNotifications,
  OutboxRelay,
} from './outbox-relay.ts';
import type { OutboxListener } from './outbox-relay.ts';
import { JobHandlerRegistry } from './job-registry.ts';
import { SchedulerManager } from './schedulers.ts';
import { WorkerHost } from './worker-host.ts';
import type { DrainResult } from './worker-host.ts';
import { WORKER_METRICS } from './metrics.ts';

/**
 * Process wiring, shared by `main.ts` and by the integration proof's child process, so the
 * proof runs the same runtime the product runs (not a parallel copy of it).
 *
 * Boot order: connections → queues/workers → relay → schedulers → metrics endpoint →
 * `worker.ready`. Shutdown order (SIGTERM, CI_CD §7 step 4): stop schedulers and the relay
 * (no new work), stop fetching, drain in-flight jobs within the configured budget, then
 * close metrics/queues/connections and exit.
 */

export interface WorkerRuntimeOptions {
  readonly config: WorkerConfig;
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
  /** Separate analytics database (ADR-012 Amendment 1); optional until an analytics handler exists. */
  readonly analyticsDatabaseUrl?: string;
  /** Loopback port of the Prometheus endpoint. */
  readonly metricsPort: number;
  /** BullMQ key prefix; defaults to `bull`. Tests pass a unique prefix. */
  readonly keyPrefix?: string;
  readonly handlers: JobHandlerRegistry;
  readonly logger?: Logger;
  readonly clock?: Clock;
  readonly ids?: IdGenerator;
  readonly metrics?: MetricsRegistry;
  readonly startRelay?: boolean;
  readonly startSchedulers?: boolean;
  readonly startOutboxListener?: boolean;
  readonly extraSchedules?: readonly ScheduleDeclaration[];
  readonly schedulerTickIntervalMs?: number;
  readonly onDependencyError?: (source: 'database' | 'queue', error: Error) => void;
}

export interface WorkerRuntime {
  readonly config: WorkerConfig;
  readonly host: WorkerHost;
  readonly relay: OutboxRelay | undefined;
  readonly schedulers: SchedulerManager | undefined;
  readonly metricsServer: MetricsServer;
  readonly metrics: MetricsRegistry;
  readonly connections: WorkerConnections;
  readonly handlers: JobHandlerRegistry;
  readonly logger: Logger;
  /**
   * The feature-flag client (P5-10): the same OpenFeature-compatible provider the API runs,
   * backed by `flag_versions` with a 15 s in-process cache. Jobs read flags only through this
   * client (KERNEL.md §11); a failed read resolves to the caller's declared safe value.
   */
  readonly flags: FlagClient;
  shutdown(reason: string): Promise<{ drain: DrainResult; durationMs: number }>;
}

export async function startWorkerRuntime(options: WorkerRuntimeOptions): Promise<WorkerRuntime> {
  const clock = options.clock ?? new SystemClock();
  const ids = options.ids ?? createIdGenerator(clock);
  const logger = options.logger ?? createJsonLogger(clock);
  const metrics = options.metrics ?? new MetricsRegistry();

  const connections = createWorkerConnections({
    databaseUrl: options.databaseUrl,
    valkeyUrl: options.valkeyUrl,
    ...(options.onDependencyError !== undefined
      ? { onDependencyError: options.onDependencyError }
      : {}),
  });

  // P5-10: the flag client (OpenFeature-compatible provider over `flag_versions`, 15 s
  // in-process cache). Failure is observable through the log line and the metric; the caller
  // already received its declared safe value.
  const flags = createFlagClient({
    provider: createFlagProvider({
      store: createFlagVersionStore(connections.db),
      clock,
      onError: (failure) => {
        logger.warn('flags.evaluation_failed', {
          flag_key: failure.flagKey,
          error_code: failure.errorCode,
        });
        metrics.counter(WORKER_METRICS.flagEvaluationFailed, 1, {
          flag_key: failure.flagKey,
          error_code: failure.errorCode,
        });
      },
    }),
  });

  // ADR-012 Amendment 1: the analytics database is a separate instance. It is opened only
  // when configured and is passed only to jobs on `analyticsQueues` (see WorkerHost).
  let analyticsPool: Pool | undefined;
  let analyticsDb: SqlPool | null = null;
  if (options.analyticsDatabaseUrl !== undefined) {
    analyticsPool = new Pool({ connectionString: options.analyticsDatabaseUrl, max: 4 });
    analyticsPool.on('error', (error: Error) => {
      options.onDependencyError?.('database', error);
    });
    analyticsDb = fromPgPool(analyticsPool);
  }

  const host = new WorkerHost({
    config: options.config,
    db: connections.db,
    ...(analyticsDb !== null ? { analyticsDb } : {}),
    queueRedis: connections.queueRedis,
    newWorkerRedis: () => connections.newWorkerRedis(),
    clock,
    ids,
    logger,
    metrics,
    handlers: options.handlers,
    flags,
    ...(options.keyPrefix !== undefined ? { keyPrefix: options.keyPrefix } : {}),
  });
  host.openQueues();

  const publisher = createOutboxPublisher({
    config: options.config,
    queues: host.queues,
    metrics,
    logger,
  });

  const relay =
    options.startRelay === false
      ? undefined
      : new OutboxRelay({
          config: options.config,
          db: connections.db,
          clock,
          ids,
          metrics,
          logger,
          publisher,
        });

  const schedulers =
    options.startSchedulers === false
      ? undefined
      : new SchedulerManager({
          config: options.config,
          queues: host.queues,
          redis: connections.queueRedis,
          handlers: options.handlers,
          clock,
          ids,
          logger,
          metrics,
          keyPrefix: options.keyPrefix ?? 'bull',
          ...(options.extraSchedules !== undefined
            ? { extraDeclarations: options.extraSchedules }
            : {}),
          ...(options.schedulerTickIntervalMs !== undefined
            ? { tickIntervalMs: options.schedulerTickIntervalMs }
            : {}),
        });

  await host.start();
  await relay?.start();
  await schedulers?.start();

  const listener: OutboxListener | undefined =
    options.startOutboxListener === false
      ? undefined
      : await listenForOutboxNotifications({
          databaseUrl: options.databaseUrl,
          logger,
          onNotification: () => relay?.notify(),
        });

  const metricsServer = await startMetricsServer({
    registry: metrics,
    port: options.metricsPort,
    logger,
  });

  logger.info('worker.ready', {
    pid: process.pid,
    metrics_port: metricsServer.port,
    key_prefix: options.keyPrefix ?? 'bull',
    handlers: options.handlers.size,
    queues_with_workers: host.activeQueues().join(','),
  });

  let shuttingDown = false;

  const shutdown = async (reason: string): Promise<{ drain: DrainResult; durationMs: number }> => {
    if (shuttingDown) {
      return { drain: { forced: false, durationMs: 0, activeAtStart: 0 }, durationMs: 0 };
    }
    shuttingDown = true;
    const startedAt = performance.now();
    metrics.counter(WORKER_METRICS.shutdownStarted, 1, { reason });

    // No new work first: schedulers, then the relay, then stop fetching.
    await schedulers?.stop();
    await relay?.stop();
    await listener?.close();

    const drain = await host.drain(options.config.shutdown.drainTimeoutMs);
    if (drain.forced) {
      metrics.counter(WORKER_METRICS.shutdownForced, 1, { reason });
    }

    await metricsServer.close();
    await host.close();
    await connections.close();
    if (analyticsPool !== undefined) {
      await analyticsPool.end().catch(() => undefined);
    }

    const durationMs = Math.round(performance.now() - startedAt);
    metrics.gauge(WORKER_METRICS.shutdownSeconds, durationMs / 1000, { reason });
    logger.info('worker.shutdown', {
      reason,
      duration_ms: durationMs,
      drain_ms: drain.durationMs,
      active_at_start: drain.activeAtStart,
      forced: drain.forced,
    });
    return { drain, durationMs };
  };

  return {
    config: options.config,
    host,
    relay,
    schedulers,
    metricsServer,
    metrics,
    connections,
    handlers: options.handlers,
    logger,
    flags,
    shutdown,
  };
}

/** Load the process environment and the data config the way both entry points do. */
export function loadRuntimeEnvironment(source: Record<string, string | undefined> = process.env): {
  databaseUrl: string;
  valkeyUrl: string;
  analyticsDatabaseUrl: string | undefined;
  metricsPort: number;
  config: WorkerConfig;
  /**
   * The token key ring (P6-06, ADR-002 §1) built from TOKEN_ENCRYPTION_KEYS +
   * TOKEN_ENCRYPTION_ACTIVE_KID, or null when neither is configured. Exactly one of the two
   * set, or a malformed ring, fails the boot (fail closed) — the same rule as the API.
   */
  tokenSecretBox: SecretBox | null;
} {
  const env = parseEnv(source);
  if (env.DATABASE_URL === undefined) {
    throw new TypeError('DATABASE_URL is required (ENVIRONMENTS §4: fail closed)');
  }
  if (env.VALKEY_URL === undefined) {
    throw new TypeError('VALKEY_URL is required (ENVIRONMENTS §4: fail closed)');
  }
  const keys = env.TOKEN_ENCRYPTION_KEYS;
  const activeKid = env.TOKEN_ENCRYPTION_ACTIVE_KID;
  if ((keys === undefined) !== (activeKid === undefined)) {
    throw new TypeError(
      'TOKEN_ENCRYPTION_KEYS and TOKEN_ENCRYPTION_ACTIVE_KID must be set together',
    );
  }
  const tokenSecretBox =
    keys === undefined || activeKid === undefined
      ? null
      : createSecretBox(parseTokenKeyRing({ keysJson: keys, activeKid }));
  return {
    databaseUrl: env.DATABASE_URL,
    valkeyUrl: env.VALKEY_URL,
    analyticsDatabaseUrl: env.ANALYTICS_DATABASE_URL,
    metricsPort: env.WORKER_METRICS_PORT,
    config: loadWorkerConfig(),
    tokenSecretBox,
  };
}
