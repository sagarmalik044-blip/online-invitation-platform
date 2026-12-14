import { randomUUID } from 'node:crypto';
import { allocate, createCurrencyAllowList, money } from '@inv/core';
import fc from 'fast-check';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * P5-11 ledger property tests + the acceptance proofs that need a real server
 * (card t_7ba673e5). PostgreSQL 17.12, migration `20261213154912_ledger_core`.
 *
 * The properties are the card's three:
 *   1. random **balanced** sets sum to zero (built from `@inv/core`'s `allocate`, so the
 *      split arithmetic is the kernel money module, not a second implementation here);
 *   2. random **single-sided** sets are always refused by the deferred balance trigger;
 *   3. a reversing journal restores the exact prior account balance.
 *
 * Plus the acceptance items: an unbalanced journal is refused at COMMIT (not at INSERT),
 * UPDATE/DELETE fail by grant for `app_api` and by trigger for the owner, and a
 * host-tenant `app_api` session reads 0 ledger rows.
 *
 * Defaults match the machine's local stack (`ih_p505`, the database the rest of the
 * integration suite uses; the ledger-core migration applied, P5-04 seed loaded). Override with
 * DATABASE_URL / APP_API_DATABASE_URL.
 */

const DATABASE_URL = process.env['DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_API_URL =
  process.env['APP_API_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';

// CODE-1 / G-02: money() takes a currency code from a configured allow-list; there is no
// default currency in code. The ledger fixture accounts below are seeded in INR.
const inr = createCurrencyAllowList(['INR']).parse('INR');

const PLATFORM_ACCOUNT_CODES = [
  'GATEWAY_CLEARING',
  'PLATFORM_REVENUE:templates',
  'AFFILIATE_COMMISSION_EXPENSE',
] as const;

let owner: Pool;
let app: Pool;
let gatewayClearing: string;
let revenueTemplates: string;
let commissionExpense: string;

interface Line {
  accountId: string;
  direction: 'DEBIT' | 'CREDIT';
  amountMinor: bigint;
}

async function inTransaction<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const value = await fn(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Inserts one journal + its lines inside one transaction and commits. */
async function postJournal(
  pool: Pool,
  journalId: string,
  lines: readonly Line[],
  options: { type?: string; sourceType?: string; sourceId?: string; key?: string } = {},
): Promise<void> {
  await inTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO ledger_journals (id, type, source_type, source_id, idempotency_key, occurred_at)
       VALUES ($1, $2::"JournalType", $3, $4, $5, now())`,
      [
        journalId,
        options.type ?? 'ADJUSTMENT',
        options.sourceType ?? 'smoke',
        options.sourceId ?? randomUUID(),
        options.key ?? `p5-11:${journalId}`,
      ],
    );
    for (const line of lines) {
      await client.query(
        `INSERT INTO ledger_entries (id, journal_id, account_id, direction, amount_paise, currency)
         VALUES ($1, $2, $3, $4::"LedgerSide", $5, 'INR')`,
        [randomUUID(), journalId, line.accountId, line.direction, line.amountMinor.toString()],
      );
    }
  });
}

/** Inserts the journal and returns the error COMMIT raised (the INSERTs must succeed). */
async function commitExpectingRefusal(
  pool: Pool,
  journalId: string,
  lines: readonly Line[],
): Promise<{ code: string | undefined; message: string }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO ledger_journals (id, type, source_type, source_id, idempotency_key, occurred_at)
       VALUES ($1, 'ADJUSTMENT', 'smoke', $2, $3, now())`,
      [journalId, randomUUID(), `p5-11:${journalId}`],
    );
    for (const line of lines) {
      await client.query(
        `INSERT INTO ledger_entries (id, journal_id, account_id, direction, amount_paise, currency)
         VALUES ($1, $2, $3, $4::"LedgerSide", $5, 'INR')`,
        [randomUUID(), journalId, line.accountId, line.direction, line.amountMinor.toString()],
      );
    }
    // Only COMMIT may raise. An INSERT that fails here is a broken test fixture, not the
    // deferred refusal this test is about, so it must not be reported as a rejection.
    try {
      await client.query('COMMIT');
    } catch (error) {
      const pgError = error as { code?: string; message: string };
      return { code: pgError.code, message: pgError.message };
    }
    throw new Error('COMMIT of an unbalanced journal unexpectedly succeeded');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function journalTotals(journalId: string): Promise<{ lines: number; net: string }> {
  const { rows } = await owner.query<{ lines: number; net: string }>(
    `SELECT count(*)::int AS lines,
            coalesce(sum(CASE WHEN direction = 'DEBIT' THEN amount_paise ELSE -amount_paise END), 0)::text AS net
     FROM ledger_entries WHERE journal_id = $1`,
    [journalId],
  );
  return rows[0]!;
}

/** Signed balance of a credit-normal account: credits - debits. */
async function payableBalance(accountId: string): Promise<bigint> {
  const { rows } = await owner.query<{ balance: string }>(
    `SELECT coalesce(sum(CASE WHEN direction = 'CREDIT' THEN amount_paise ELSE -amount_paise END), 0)::text AS balance
     FROM ledger_entries WHERE account_id = $1`,
    [accountId],
  );
  return BigInt(rows[0]!.balance);
}

async function createInfluencerPayable(): Promise<string> {
  const accountId = randomUUID();
  await owner.query(
    `INSERT INTO ledger_accounts (id, code, owner_type, owner_id, currency, normal_side)
     VALUES ($1, 'INFLUENCER_PAYABLE', 'INFLUENCER', $2, 'INR', 'CREDIT')`,
    [accountId, randomUUID()],
  );
  return accountId;
}

beforeAll(async () => {
  owner = new Pool({ connectionString: DATABASE_URL, max: 2 });
  app = new Pool({ connectionString: APP_API_URL, max: 2 });

  // The chart of accounts is platform setup data; create the three PLATFORM accounts the
  // properties use. The identity guard is a trigger (a NULLS NOT DISTINCT unique index cannot
  // coexist with ADR-021's empty migrate-diff), so resolve by natural key before inserting.
  for (const code of PLATFORM_ACCOUNT_CODES) {
    const normalSide = code === 'PLATFORM_REVENUE:templates' ? 'CREDIT' : 'DEBIT';
    const existing = await owner.query<{ id: string }>(
      `SELECT id FROM ledger_accounts
       WHERE code = $1 AND owner_type = 'PLATFORM' AND owner_id IS NULL AND currency = 'INR'`,
      [code],
    );
    if (existing.rows.length > 0) continue;
    await owner.query(
      `INSERT INTO ledger_accounts (id, code, owner_type, owner_id, currency, normal_side)
       VALUES ($1, $2, 'PLATFORM', NULL, 'INR', $3::"LedgerSide")`,
      [randomUUID(), code, normalSide],
    );
  }
  const { rows } = await owner.query<{ code: string; id: string }>(
    `SELECT code, id FROM ledger_accounts WHERE owner_type = 'PLATFORM' AND owner_id IS NULL AND code = ANY($1)`,
    [[...PLATFORM_ACCOUNT_CODES]],
  );
  const byCode = new Map(rows.map((row) => [row.code, row.id]));
  gatewayClearing = byCode.get('GATEWAY_CLEARING')!;
  revenueTemplates = byCode.get('PLATFORM_REVENUE:templates')!;
  commissionExpense = byCode.get('AFFILIATE_COMMISSION_EXPENSE')!;
  if (!gatewayClearing || !revenueTemplates || !commissionExpense) {
    throw new Error(
      `ledger fixture accounts could not be resolved in ${DATABASE_URL}; ` +
        'apply migrations 001-003 and run the P5-04 seed first',
    );
  }
});

afterAll(async () => {
  await owner.end();
  await app.end();
});

describe('ledger property tests (fast-check) on real PostgreSQL 17', () => {
  it('random balanced sets built by money.allocate sum to zero and commit', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.bigInt({ min: 1n, max: 1_000_000_000n }),
        fc.array(fc.bigInt({ min: 1n, max: 10_000n }), { minLength: 1, maxLength: 4 }),
        fc.nat(),
        async (total, weights, pick) => {
          const journalId = randomUUID();
          // `allocate` may return a zero share (a weight small next to the total). The
          // ledger refuses a zero-amount entry (`amount_paise > 0`), so a posting service
          // drops zero lines; the sum is unchanged because a zero adds nothing.
          const parts = allocate(money(total, inr), weights, pick % weights.length).filter(
            (part) => part.amountMinor > 0n,
          );
          const sumOfParts = parts.reduce((sum, part) => sum + part.amountMinor, 0n);
          // The kernel's split cannot invent or lose a paisa; the DB then has to agree.
          expect(sumOfParts).toBe(total);
          expect(parts.length).toBeGreaterThan(0);

          const lines: Line[] = [
            { accountId: gatewayClearing, direction: 'DEBIT', amountMinor: total },
            ...parts.map((part) => ({
              accountId: revenueTemplates,
              direction: 'CREDIT' as const,
              amountMinor: part.amountMinor,
            })),
          ];
          await postJournal(app, journalId, lines);

          expect(await journalTotals(journalId)).toEqual({ lines: parts.length + 1, net: '0' });
        },
      ),
      { numRuns: 20 },
    );
  });

  it('random single-sided sets are always refused by the deferred trigger', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom<'DEBIT' | 'CREDIT'>('DEBIT', 'CREDIT'),
        fc.array(fc.bigInt({ min: 1n, max: 1_000_000n }), { minLength: 1, maxLength: 5 }),
        async (direction, amounts) => {
          const journalId = randomUUID();
          const lines: Line[] = amounts.map((amountMinor) => ({
            accountId: direction === 'DEBIT' ? gatewayClearing : revenueTemplates,
            direction,
            amountMinor,
          }));

          const error = await commitExpectingRefusal(app, journalId, lines);

          expect(error.code).toBe('23514');
          expect(error.message).toMatch(/balanced|at least 2 entries/);
          expect((await journalTotals(journalId)).lines).toBe(0);
        },
      ),
      { numRuns: 20 },
    );
  });

  it('a reversing journal restores the exact prior balance', async () => {
    await fc.assert(
      fc.asyncProperty(fc.bigInt({ min: 1n, max: 1_000_000_000n }), async (amount) => {
        const payable = await createInfluencerPayable();
        const prior = await payableBalance(payable);
        expect(prior).toBe(0n);

        const original = randomUUID();
        await postJournal(
          app,
          original,
          [
            { accountId: commissionExpense, direction: 'DEBIT', amountMinor: amount },
            { accountId: payable, direction: 'CREDIT', amountMinor: amount },
          ],
          { type: 'COMMISSION_ACCRUAL', sourceType: 'commission' },
        );
        expect(await payableBalance(payable)).toBe(amount);

        const reversal = randomUUID();
        await postJournal(
          app,
          reversal,
          [
            { accountId: payable, direction: 'DEBIT', amountMinor: amount },
            { accountId: commissionExpense, direction: 'CREDIT', amountMinor: amount },
          ],
          { type: 'COMMISSION_REVERSAL', sourceType: 'commission' },
        );
        // The correction is a second journal; nothing was edited (the append-only
        // triggers make an edit impossible), and the balance is exactly the prior one.
        expect(await payableBalance(payable)).toBe(prior);
        expect((await journalTotals(original)).lines).toBe(2);
        expect((await journalTotals(reversal)).lines).toBe(2);
      }),
      { numRuns: 10 },
    );
  });
});

describe('ledger guards (acceptance) on real PostgreSQL 17', () => {
  it('refuses an unbalanced journal at COMMIT, not at INSERT', async () => {
    const journalId = randomUUID();
    // The helper asserts that every INSERT is accepted; only COMMIT raises.
    const error = await commitExpectingRefusal(app, journalId, [
      { accountId: gatewayClearing, direction: 'DEBIT', amountMinor: 100_000n },
      { accountId: revenueTemplates, direction: 'CREDIT', amountMinor: 99_999n },
    ]);

    expect(error.code).toBe('23514');
    expect(error.message).toContain('not balanced');
    expect((await journalTotals(journalId)).lines).toBe(0);
  });

  it('refuses a journal with fewer than two entries at COMMIT', async () => {
    const journalId = randomUUID();
    const error = await commitExpectingRefusal(app, journalId, [
      { accountId: gatewayClearing, direction: 'DEBIT', amountMinor: 1n },
    ]);

    expect(error.code).toBe('23514');
    expect(error.message).toContain('at least 2 entries');
  });

  it('fails UPDATE and DELETE by grant for app_api and by trigger for the owner', async () => {
    const journalId = randomUUID();
    await postJournal(app, journalId, [
      { accountId: gatewayClearing, direction: 'DEBIT', amountMinor: 500n },
      { accountId: revenueTemplates, direction: 'CREDIT', amountMinor: 500n },
    ]);

    await expect(
      app.query(`UPDATE ledger_entries SET amount_paise = amount_paise + 1 WHERE journal_id = $1`, [
        journalId,
      ]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      app.query(`DELETE FROM ledger_entries WHERE journal_id = $1`, [journalId]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      owner.query(
        `UPDATE ledger_entries SET amount_paise = amount_paise + 1 WHERE journal_id = $1`,
        [journalId],
      ),
    ).rejects.toMatchObject({ code: '23001' });
    await expect(
      owner.query(`DELETE FROM ledger_entries WHERE journal_id = $1`, [journalId]),
    ).rejects.toMatchObject({ code: '23001' });

    // Append-only means the row is still exactly as posted.
    expect(await journalTotals(journalId)).toEqual({ lines: 2, net: '0' });
  });

  it('reads 0 ledger rows as app_api in a host-tenant context; the finance switch widens it', async () => {
    const journalId = randomUUID();
    await postJournal(app, journalId, [
      { accountId: gatewayClearing, direction: 'DEBIT', amountMinor: 1n },
      { accountId: revenueTemplates, direction: 'CREDIT', amountMinor: 1n },
    ]);

    const { rows: tenants } = await owner.query<{ id: string; slug: string }>(
      `SELECT id, slug FROM tenants ORDER BY slug`,
    );
    expect(tenants.map((tenant) => tenant.slug)).toEqual(['dev-agency', 'platform']);

    for (const tenant of tenants) {
      const visible = await inTransaction(app, async (client) => {
        await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenant.id]);
        const result = await client.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM ledger_entries`,
        );
        return result.rows[0]!.n;
      });
      expect(visible).toBe(0);
    }

    const staffView = await inTransaction(app, async (client) => {
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenants[0]!.id]);
      await client.query("SELECT set_config('app.staff_cross_tenant', 'on', true)");
      const result = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ledger_entries`,
      );
      return result.rows[0]!.n;
    });
    expect(staffView).toBeGreaterThan(0);

    const afterCommit = await app.query<{ n: number; tenant: string }>(
      `SELECT (SELECT count(*)::int FROM ledger_entries) AS n,
              current_setting('app.tenant_id', true) AS tenant`,
    );
    expect(afterCommit.rows[0]!.tenant).toBe('');
    expect(afterCommit.rows[0]!.n).toBe(0);
  });

  it('refuses a gift/shaqun source journal (OD-04)', async () => {
    await expect(
      app.query(
        `INSERT INTO ledger_journals (id, type, source_type, source_id, idempotency_key, occurred_at)
         VALUES ($1, 'ADJUSTMENT', 'shagun', $2, $3, now())`,
        [randomUUID(), randomUUID(), `p5-11:gift:${randomUUID()}`],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });
});
