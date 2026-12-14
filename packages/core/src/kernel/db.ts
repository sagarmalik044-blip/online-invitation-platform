/**
 * The kernel's database seam (P5-05).
 *
 * The kernel must run inside the caller's transaction (idempotency reservation, outbox
 * append, state change are one unit) without importing a driver: `packages/db` owns the
 * connection (today the P5-12 thin `pg` client; P5-06 replaces it behind the same shape).
 * These interfaces are the *structural* shape of node-postgres' `Pool` / `PoolClient`, so
 * `fromPgPool(pool)` works without `packages/core` depending on `pg`.
 */

export interface SqlQueryResult<T> {
  readonly rows: T[];
  readonly rowCount: number | null;
}

export interface SqlQueryable {
  query<T = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<SqlQueryResult<T>>;
}

export interface SqlSession extends SqlQueryable {
  release(): void;
}

export interface SqlPool extends SqlQueryable {
  connect(): Promise<SqlSession>;
}

/** The structural subset of `pg.QueryResult` the adapter needs. */
export interface PgResultLike {
  readonly rows: unknown[];
  readonly rowCount: number | null;
}

/** The structural subset of `pg.PoolClient` / `pg.Client` the adapter needs. */
export interface PgClientLike {
  query(text: string, values?: unknown[]): Promise<PgResultLike>;
  release(): void;
}

/** The structural subset of `pg.Pool` the adapter needs. */
export interface PgPoolLike {
  query(text: string, values?: unknown[]): Promise<PgResultLike>;
  connect(): Promise<PgClientLike>;
}

/**
 * Adapt a node-postgres pool. Kept here (not in `packages/db`) so the mapping is one
 * tested function instead of one per caller.
 */
export function fromPgPool(pool: PgPoolLike): SqlPool {
  const wrapQuery =
    (client: PgPoolLike | PgClientLike) =>
    async <T>(text: string, values?: readonly unknown[]): Promise<SqlQueryResult<T>> => {
      const result = await client.query(text, values === undefined ? undefined : [...values]);
      return { rows: result.rows as T[], rowCount: result.rowCount };
    };

  return {
    query: wrapQuery(pool),
    async connect(): Promise<SqlSession> {
      const client = await pool.connect();
      return {
        query: wrapQuery(client),
        release: () => {
          client.release();
        },
      };
    },
  };
}
