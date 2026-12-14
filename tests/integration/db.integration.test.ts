import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbClient, type DbClient } from '@inv/db';

// Integration layer: Vitest against a real local PostgreSQL 17.12 (the P5-01 spike's
// install; port 5432, trust auth on loopback, throwaway). The query goes through
// packages/db — the test never opens its own database connection.
//
// Default URL: local throwaway database `ih_test`, role `app_dev` (no password; trust
// auth). Override with DATABASE_URL. The start command is in tests/README.md.
const databaseUrl = process.env['DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_test';
const probeTable = '_qa_p5_12_probe';

let db: DbClient;

beforeAll(() => {
  db = createDbClient(databaseUrl, { max: 2 });
});

afterAll(async () => {
  await db.close();
});

describe('packages/db against a real PostgreSQL', () => {
  it('names the server it is actually talking to', async () => {
    const { rows } = await db.query<{
      version: string;
      current_database: string;
      current_user: string;
    }>(
      'SELECT version() AS version, current_database() AS current_database, current_user AS current_user',
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.version).toMatch(/^PostgreSQL 17\./);
    expect(rows[0]?.current_database).toBe('ih_test');
    expect(rows[0]?.current_user).toBe('app_dev');
  });

  it('round-trips a row through a table it creates and drops (synthetic data)', async () => {
    await db.query(`DROP TABLE IF EXISTS ${probeTable}`);
    await db.query(
      `CREATE TABLE ${probeTable} (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), label text NOT NULL, n integer NOT NULL)`,
    );
    try {
      const inserted = await db.query<{ label: string; n: number }>(
        `INSERT INTO ${probeTable} (label, n) VALUES ($1, $2) RETURNING label, n`,
        ['p5-12', 42],
      );
      expect(inserted.rows).toEqual([{ label: 'p5-12', n: 42 }]);

      const selected = await db.query<{ label: string; n: number }>(
        `SELECT label, n FROM ${probeTable}`,
      );
      expect(selected.rows).toEqual([{ label: 'p5-12', n: 42 }]);

      const counted = await db.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM ${probeTable}`,
      );
      expect(counted.rows[0]?.count).toBe('1');
    } finally {
      await db.query(`DROP TABLE IF EXISTS ${probeTable}`);
    }

    const leftover = await db.query<{ present: boolean }>(
      `SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = $1
      ) AS present`,
      [probeTable],
    );
    expect(leftover.rows[0]?.present).toBe(false);
  });
});
