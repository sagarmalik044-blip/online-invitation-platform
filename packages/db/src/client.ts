import { Pool } from 'pg';

/**
 * Baseline query layer for `packages/db` (P5-12 harness).
 *
 * The product ORM is Prisma 7 (ADR-001; the client is generated from
 * `prisma/schema.prisma` by P5-04, together with the first migrations). This card does not
 * run `prisma generate`: the generator's configured output (`../src/generated/prisma`)
 * lands 13 MB of generated TypeScript inside `packages/db/src`, which the P5-03
 * `config:check` and dependency-cruiser scans then read as product source (141 boundary
 * violations, undeclared DATABASE_URL reads). Excluding build output from those gates is a
 * change to what they measure, so it is left to P5-04/ih-devops; until then the integration
 * layer talks to the real PostgreSQL through this thin pool, and P5-04 replaces it with the
 * generated Prisma client behind the same `DbClient` shape.
 */
export interface DbQueryResult<T> {
  rows: T[];
  rowCount: number | null;
}

export interface DbClient {
  query<T>(text: string, values?: unknown[]): Promise<DbQueryResult<T>>;
  close(): Promise<void>;
}

export interface DbClientOptions {
  /** Pool size; the P5-01 spike proved transaction-local settings survive pool reuse. */
  max?: number;
  /**
   * Called when an **idle** pooled connection fails — the server was restarted, an admin
   * terminated the session, or a failover moved the primary. node-postgres emits this on the
   * pool as an `'error'` event, and an unhandled `'error'` event would kill the process
   * (measured on P5-06: stopping PostgreSQL took the API down). The pool drops the broken
   * client and the next query opens a fresh one; readiness reports the dependency down
   * meanwhile. The callback exists so the failure is observed, never swallowed.
   */
  onIdleError?: (error: Error) => void;
}

/**
 * One client per process. The connection string is passed in by the caller; it is never
 * read from a committed file and never logged.
 */
export function createDbClient(connectionString: string, options: DbClientOptions = {}): DbClient {
  const pool = new Pool({ connectionString, max: options.max ?? 10 });

  // A database restart must never take the process down: the pool discards the broken idle
  // client, `/health` keeps answering and `/health/ready` turns red until the server is back.
  pool.on('error', (error: Error) => {
    options.onIdleError?.(error);
  });

  return {
    async query<T>(text: string, values: unknown[] = []): Promise<DbQueryResult<T>> {
      const result = await pool.query(text, values);
      return { rows: result.rows as T[], rowCount: result.rowCount };
    },
    async close(): Promise<void> {
      await pool.end();
    },
  };
}
