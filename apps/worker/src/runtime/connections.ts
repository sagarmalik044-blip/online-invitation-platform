import { fromPgPool } from '@inv/core';
import type { SqlPool } from '@inv/core';
import { Redis } from 'ioredis';
import { Pool } from 'pg';

/**
 * Connections for the worker process. One PostgreSQL pool (the product database only —
 * the analytics database is a separate instance per ADR-012 Amendment 1 and is never
 * opened by a product-queue job), one Redis connection for producers/queues, and one
 * dedicated connection per BullMQ Worker (a worker blocks on Redis to fetch jobs, so it
 * must not share a client with ordinary commands).
 *
 * The `pool.on('error')` handler is the P5-06 lesson: node-postgres emits `error` on
 * **idle** clients when the server restarts or an admin terminates the session, and an
 * unhandled `'error'` event kills the process. The worker stays up, the pool reconnects,
 * and the alertable symptom is queue lag — not a dead process.
 */

export interface WorkerConnectionsOptions {
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
  readonly poolMax?: number;
  readonly onDependencyError?: (source: 'database' | 'queue', error: Error) => void;
}

export interface WorkerConnections {
  readonly pgPool: Pool;
  readonly db: SqlPool;
  /** Shared by Queue objects (producers, metrics, DLQ queues). */
  readonly queueRedis: Redis;
  /** A fresh connection for a BullMQ Worker (blocking commands). */
  newWorkerRedis(): Redis;
  close(): Promise<void>;
}

export function createWorkerConnections(options: WorkerConnectionsOptions): WorkerConnections {
  const report = options.onDependencyError ?? (() => undefined);

  const pgPool = new Pool({ connectionString: options.databaseUrl, max: options.poolMax ?? 10 });
  pgPool.on('error', (error: Error) => {
    report('database', error);
  });

  const makeRedis = (label: string): Redis => {
    const client = new Redis(options.valkeyUrl, {
      // BullMQ requires this on every connection it uses; a down server must fail fast for
      // producers and retry forever only where BullMQ owns the retry loop.
      maxRetriesPerRequest: null,
      connectTimeout: 2_000,
    });
    client.on('error', (error: Error) => {
      void label;
      report('queue', error);
    });
    return client;
  };

  const queueRedis = makeRedis('queue');
  const workerClients: Redis[] = [];

  return {
    pgPool,
    db: fromPgPool(pgPool),
    queueRedis,
    newWorkerRedis(): Redis {
      const client = makeRedis('worker');
      workerClients.push(client);
      return client;
    },
    async close(): Promise<void> {
      for (const client of workerClients) {
        client.disconnect();
      }
      queueRedis.disconnect();
      await pgPool.end();
    },
  };
}
