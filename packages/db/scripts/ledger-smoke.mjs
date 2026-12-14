#!/usr/bin/env node
/**
 * Ledger smoke / proof on the migrated P5-11 database (PostgreSQL 17.12).
 *
 * Proves, against a real server, the guarantees migration
 * `20261213154912_ledger_core` adds (card t_7ba673e5):
 *
 *   1. a balanced journal commits; an unbalanced journal is refused **at COMMIT**
 *      (the INSERTs themselves succeed inside the transaction);
 *   2. a journal with fewer than 2 entries, or with none, is refused;
 *   3. UPDATE / DELETE fail for the application role by grant (42501) and for the
 *      owner by trigger (23001); the app role also has no TRUNCATE privilege;
 *   4. the deferred balance guard really reads the journal (SECURITY DEFINER):
 *      replacing it with a plain function makes a balanced journal fail — the guard
 *      is proven by removal, not assumed;
 *   5. a host-tenant session as `app_api` reads 0 ledger rows; the finance switch
 *      (`app.staff_cross_tenant`) widens the same query; disabling RLS as the owner
 *      is the measured negative control;
 *   6. a reversing journal restores the exact prior balance.
 *
 * Both connection strings are required so the run names the roles it used:
 *
 *   DATABASE_URL=postgresql://app_dev@127.0.0.1:5432/ih_p511 \
 *   APP_API_DATABASE_URL=postgresql://app_api@127.0.0.1:5432/ih_p511 \
 *   node scripts/ledger-smoke.mjs
 *
 * `app_api` must be able to LOG IN in the throwaway environment (the migration creates
 * it NOLOGIN on purpose). Nothing here touches a shared or production database, and
 * every row is synthetic. Re-runnable: each run uses fresh ids and fresh per-run
 * influencer accounts, so balances are deltas.
 */

import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { Client } from 'pg';

let passes = 0;
let failures = 0;

function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passes += 1;
    console.log(`PASS  ${label}: ${JSON.stringify(actual)}`);
  } else {
    failures += 1;
    console.error(
      `FAIL  ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`,
    );
  }
}

/** Runs fn and returns the PostgreSQL error it raised (code + message), or null. */
async function caught(label, fn) {
  try {
    await fn();
    failures += 1;
    console.error(`FAIL  ${label}: no error raised`);
    return null;
  } catch (error) {
    const pgError = {
      code: error.code ?? 'NO_CODE',
      message: error.message,
      constraint: error.constraint,
    };
    console.log(`PASS  ${label}: refused -> [${pgError.code}] ${pgError.message}`);
    passes += 1;
    return pgError;
  }
}

async function begin(client) {
  await client.query('BEGIN');
}

async function rollbackQuietly(client) {
  await client.query('ROLLBACK').catch(() => {});
}

/**
 * Inserts one journal and its lines on `client` inside one transaction.
 * Returns { insertsOk } — the INSERT statements that succeeded before COMMIT.
 * `expectCommit` false expects COMMIT to raise and returns the error.
 */
async function postJournal(
  client,
  { journalId, lines, sourceType = 'order', sourceId, key, type = 'ORDER_CAPTURE' },
  expectCommit,
) {
  const inserts = [];
  await begin(client);
  try {
    await client.query(
      `INSERT INTO ledger_journals (id, type, source_type, source_id, idempotency_key, occurred_at)
       VALUES ($1, $2::"JournalType", $3, $4, $5, now())`,
      [journalId, type, sourceType, sourceId, key],
    );
    inserts.push('journal');
    for (const line of lines) {
      await client.query(
        `INSERT INTO ledger_entries (id, journal_id, account_id, direction, amount_paise, currency)
         VALUES ($1, $2, $3, $4::"LedgerSide", $5, $6)`,
        [
          line.id,
          journalId,
          line.accountId,
          line.direction,
          line.amountPaise,
          line.currency ?? 'INR',
        ],
      );
      inserts.push('entry');
    }
    if (expectCommit) {
      await client.query('COMMIT');
      return { insertsOk: inserts.length, error: null };
    }
    const error = await caught('commit of an invalid journal', () => client.query('COMMIT'));
    return { insertsOk: inserts.length, error };
  } catch (error) {
    await rollbackQuietly(client);
    throw error;
  }
}

async function readJournal(owner, journalId) {
  const { rows } = await owner.query(
    `SELECT count(*)::int AS lines,
            coalesce(sum(CASE WHEN direction = 'DEBIT' THEN amount_paise ELSE -amount_paise END), 0)::text AS net
     FROM ledger_entries WHERE journal_id = $1`,
    [journalId],
  );
  return { lines: rows[0].lines, net: rows[0].net };
}

async function accountBalance(owner, accountId) {
  const { rows } = await owner.query(
    `SELECT coalesce(sum(CASE WHEN direction = 'CREDIT' THEN amount_paise ELSE -amount_paise END), 0)::text AS balance
     FROM ledger_entries WHERE account_id = $1`,
    [accountId],
  );
  return rows[0].balance;
}

async function countLedgerEntries(client) {
  const { rows } = await client.query('SELECT count(*)::int AS n FROM ledger_entries');
  return rows[0].n;
}

async function main() {
  const ownerUrl = process.env.DATABASE_URL;
  const appUrl = process.env.APP_API_DATABASE_URL;
  if (!ownerUrl || !appUrl) {
    console.error(
      'DATABASE_URL (migration/owner role) and APP_API_DATABASE_URL (app_api) are required.',
    );
    process.exit(1);
  }

  const owner = new Client({ connectionString: ownerUrl });
  const app = new Client({ connectionString: appUrl });
  await owner.connect();
  await app.connect();

  let rlsDisabledForControl = false;

  try {
    // ---- 0. Identity and privileges ------------------------------------------------
    const server = await owner.query(`SELECT current_setting('server_version') AS v`);
    console.log(
      `server: PostgreSQL ${server.rows[0].v} | owner=${(await owner.query('SELECT current_user AS u')).rows[0].u} | app=${(await app.query('SELECT current_user AS u')).rows[0].u}`,
    );
    check('server is PostgreSQL 17', /^17\./.test(server.rows[0].v), true);

    const appRole = await app.query(
      `SELECT current_user AS role,
              (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS is_super,
              (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypasses_rls`,
    );
    check('app role is app_api', appRole.rows[0].role, 'app_api');
    check('app role is not superuser', appRole.rows[0].is_super, false);
    check('app role does not have BYPASSRLS', appRole.rows[0].bypasses_rls, false);

    const tables = ['ledger_accounts', 'ledger_journals', 'ledger_entries'];
    const ownership = await owner.query(
      `SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1) ORDER BY tablename`,
      [tables],
    );
    check(
      'app role owns no ledger table',
      ownership.rows.map((r) => r.tableowner !== 'app_api'),
      [true, true, true],
    );

    const privileges = await owner.query(
      `SELECT t AS table_name,
              has_table_privilege('app_api', t, 'SELECT') AS api_select,
              has_table_privilege('app_api', t, 'INSERT') AS api_insert,
              has_table_privilege('app_api', t, 'UPDATE') AS api_update,
              has_table_privilege('app_api', t, 'DELETE') AS api_delete,
              has_table_privilege('app_api', t, 'TRUNCATE') AS api_truncate,
              has_table_privilege('app_report', t, 'SELECT') AS report_select,
              has_table_privilege('app_report', t, 'UPDATE') AS report_update,
              has_table_privilege('app_worker', t, 'SELECT') AS worker_select
       FROM unnest($1::text[]) AS t ORDER BY t`,
      [tables],
    );
    check(
      'app_api: SELECT+INSERT only, no UPDATE/DELETE/TRUNCATE',
      privileges.rows.map((r) => [
        r.api_select,
        r.api_insert,
        r.api_update,
        r.api_delete,
        r.api_truncate,
      ]),
      [
        [true, true, false, false, false],
        [true, true, false, false, false],
        [true, true, false, false, false],
      ],
    );
    check(
      'app_report: SELECT, no UPDATE',
      privileges.rows.map((r) => [r.report_select, r.report_update]),
      [
        [true, false],
        [true, false],
        [true, false],
      ],
    );
    check(
      'app_worker: SELECT',
      privileges.rows.map((r) => r.worker_select),
      [true, true, true],
    );

    const rls = await owner.query(
      `SELECT c.relname AS table_name, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced,
              (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
       FROM pg_class c WHERE c.relname = ANY($1) AND c.relnamespace = 'public'::regnamespace ORDER BY c.relname`,
      [tables],
    );
    check(
      'RLS enabled on all three ledger tables',
      rls.rows.map((r) => r.enabled),
      [true, true, true],
    );
    check(
      'RLS is not FORCEd (the SECURITY DEFINER guard must read as the owner)',
      rls.rows.map((r) => r.forced),
      [false, false, false],
    );
    check(
      'three policies per ledger table (finance read, append, reporting read)',
      rls.rows.map((r) => r.policies),
      [3, 3, 3],
    );

    // ---- 1. Chart of accounts (synthetic; platform setup data) ---------------------
    const run = randomUUID();
    const influencerPayableOwner = randomUUID();

    // The identity guard is a trigger (a raw NULLS NOT DISTINCT index cannot coexist with
    // ADR-021's empty migrate-diff), so accounts are resolved by natural key before insert.
    async function ensureAccount(code, ownerType, ownerId, normalSide) {
      const existing = await owner.query(
        `SELECT id FROM ledger_accounts
         WHERE code = $1 AND owner_type = $2::"LedgerOwnerType"
           AND owner_id IS NOT DISTINCT FROM $3 AND currency = 'INR'`,
        [code, ownerType, ownerId],
      );
      if (existing.rows.length > 0) return existing.rows[0].id;
      const id = randomUUID();
      await owner.query(
        `INSERT INTO ledger_accounts (id, code, owner_type, owner_id, currency, normal_side)
         VALUES ($1, $2, $3::"LedgerOwnerType", $4, 'INR', $5::"LedgerSide")`,
        [id, code, ownerType, ownerId, normalSide],
      );
      return id;
    }

    const GATEWAY_CLEARING = await ensureAccount('GATEWAY_CLEARING', 'PLATFORM', null, 'DEBIT');
    const REVENUE_TEMPLATES = await ensureAccount(
      'PLATFORM_REVENUE:templates',
      'PLATFORM',
      null,
      'CREDIT',
    );
    const COMMISSION_EXPENSE = await ensureAccount(
      'AFFILIATE_COMMISSION_EXPENSE',
      'PLATFORM',
      null,
      'DEBIT',
    );
    const influencerPayable = await ensureAccount(
      'INFLUENCER_PAYABLE',
      'INFLUENCER',
      influencerPayableOwner,
      'CREDIT',
    );
    check(
      'chart of accounts present (the 4 accounts this run uses)',
      [GATEWAY_CLEARING, REVENUE_TEMPLATES, COMMISSION_EXPENSE, influencerPayable].every(Boolean),
      true,
    );

    // The identity guard fires for the application role too (it runs SECURITY DEFINER, so
    // the 0-row read policy does not blind it).
    const duplicateAccount = await caught('duplicate account identity', () =>
      app.query(
        `INSERT INTO ledger_accounts (id, code, owner_type, owner_id, currency, normal_side)
         VALUES ($1, 'GATEWAY_CLEARING', 'PLATFORM', NULL, 'INR', 'DEBIT')`,
        [randomUUID()],
      ),
    );
    check('duplicate account: unique_violation (23505)', duplicateAccount?.code, '23505');
    check(
      'duplicate account: still exactly one GATEWAY_CLEARING',
      (
        await owner.query(
          `SELECT count(*)::int AS n FROM ledger_accounts
         WHERE code = 'GATEWAY_CLEARING' AND owner_type = 'PLATFORM' AND owner_id IS NULL AND currency = 'INR'`,
        )
      ).rows[0].n,
      1,
    );

    // ---- 2. Balanced journal commits ----------------------------------------------
    const balancedId = randomUUID();
    const balanced = await postJournal(
      app,
      {
        journalId: balancedId,
        sourceId: randomUUID(),
        key: `ORDER_CAPTURE:balanced:${run}`,
        lines: [
          {
            id: randomUUID(),
            accountId: GATEWAY_CLEARING,
            direction: 'DEBIT',
            amountPaise: '100000',
          },
          {
            id: randomUUID(),
            accountId: REVENUE_TEMPLATES,
            direction: 'CREDIT',
            amountPaise: '100000',
          },
        ],
      },
      true,
    );
    check('balanced journal: both INSERTs accepted, COMMIT accepted', balanced.insertsOk, 3);
    check(
      'balanced journal: committed with Σ DEBIT = Σ CREDIT',
      await readJournal(owner, balancedId),
      { lines: 2, net: '0' },
    );

    // ---- 3. Unbalanced journal: refused at COMMIT, not at INSERT -------------------
    const unbalancedId = randomUUID();
    const unbalanced = await postJournal(
      app,
      {
        journalId: unbalancedId,
        sourceId: randomUUID(),
        key: `ORDER_CAPTURE:unbalanced:${run}`,
        lines: [
          {
            id: randomUUID(),
            accountId: GATEWAY_CLEARING,
            direction: 'DEBIT',
            amountPaise: '100000',
          },
          {
            id: randomUUID(),
            accountId: REVENUE_TEMPLATES,
            direction: 'CREDIT',
            amountPaise: '99999',
          },
        ],
      },
      false,
    );
    check(
      'unbalanced journal: INSERTs themselves accepted (rows built in the transaction)',
      unbalanced.insertsOk,
      3,
    );
    check('unbalanced journal: refused at COMMIT with 23514', unbalanced.error?.code, '23514');
    check(
      'unbalanced journal: nothing committed',
      (await readJournal(owner, unbalancedId)).lines,
      0,
    );

    // ---- 4. Fewer than 2 entries / no entries --------------------------------------
    const singleId = randomUUID();
    const single = await postJournal(
      app,
      {
        journalId: singleId,
        sourceId: randomUUID(),
        key: `ORDER_CAPTURE:single:${run}`,
        lines: [
          { id: randomUUID(), accountId: GATEWAY_CLEARING, direction: 'DEBIT', amountPaise: '5' },
        ],
      },
      false,
    );
    check('one-line journal: refused at COMMIT with 23514', single.error?.code, '23514');

    const emptyId = randomUUID();
    const empty = await postJournal(
      app,
      { journalId: emptyId, sourceId: randomUUID(), key: `ORDER_CAPTURE:empty:${run}`, lines: [] },
      false,
    );
    check('journal with no entries: refused at COMMIT with 23514', empty.error?.code, '23514');

    // ---- 5. Immediate guards ------------------------------------------------------
    const giftError = await caught('gift source refused by CHECK', () =>
      app.query(
        `INSERT INTO ledger_journals (id, type, source_type, source_id, idempotency_key, occurred_at)
         VALUES ($1, 'ADJUSTMENT', 'shagun', $2, $3, now())`,
        [randomUUID(), randomUUID(), `gift:${run}`],
      ),
    );
    check('gift source: check_violation', giftError?.code, '23514');

    const zeroError = await caught('amount_paise = 0 refused by CHECK', () =>
      app.query(
        `INSERT INTO ledger_entries (id, journal_id, account_id, direction, amount_paise, currency)
         VALUES ($1, $2, $3, 'DEBIT', 0, 'INR')`,
        [randomUUID(), balancedId, GATEWAY_CLEARING],
      ),
    );
    check('zero amount: check_violation', zeroError?.code, '23514');

    // ---- 6. Append-only: grant (app role) and trigger (owner) ---------------------
    const updateAsApp = await caught('UPDATE as app_api', () =>
      app.query('UPDATE ledger_entries SET amount_paise = amount_paise + 1 WHERE journal_id = $1', [
        balancedId,
      ]),
    );
    check('UPDATE as app_api: permission denied (42501)', updateAsApp?.code, '42501');

    const deleteAsApp = await caught('DELETE as app_api', () =>
      app.query('DELETE FROM ledger_entries WHERE journal_id = $1', [balancedId]),
    );
    check('DELETE as app_api: permission denied (42501)', deleteAsApp?.code, '42501');

    const truncateAsApp = await caught('TRUNCATE as app_api', () =>
      app.query('TRUNCATE ledger_entries'),
    );
    check('TRUNCATE as app_api: permission denied (42501)', truncateAsApp?.code, '42501');

    const updateAsOwner = await caught('UPDATE as the table owner', () =>
      owner.query(
        'UPDATE ledger_entries SET amount_paise = amount_paise + 1 WHERE journal_id = $1',
        [balancedId],
      ),
    );
    check('UPDATE as owner: append-only trigger (23001)', updateAsOwner?.code, '23001');

    const deleteAsOwner = await caught('DELETE as the table owner', () =>
      owner.query('DELETE FROM ledger_entries WHERE journal_id = $1', [balancedId]),
    );
    check('DELETE as owner: append-only trigger (23001)', deleteAsOwner?.code, '23001');

    // ---- 6b. Each guard proven by removal (a trigger never disabled proves nothing) ----
    // (a) Balance trigger: with the constraint triggers disabled an unbalanced journal
    //     COMMITS, so the refusals above are the trigger working, not the INSERT path.
    await owner.query('ALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_balanced');
    await owner.query('ALTER TABLE ledger_journals DISABLE TRIGGER ledger_journal_posted');
    const controlId = randomUUID();
    const control = await postJournal(
      app,
      {
        journalId: controlId,
        sourceId: randomUUID(),
        key: `ORDER_CAPTURE:control:${run}`,
        lines: [
          {
            id: randomUUID(),
            accountId: GATEWAY_CLEARING,
            direction: 'DEBIT',
            amountPaise: '100000',
          },
          {
            id: randomUUID(),
            accountId: REVENUE_TEMPLATES,
            direction: 'CREDIT',
            amountPaise: '99999',
          },
        ],
      },
      true,
    );
    check(
      'control: balance triggers disabled -> the unbalanced journal commits',
      control.error,
      null,
    );
    check(
      'control: the committed journal is really unbalanced (DEBIT - CREDIT = 1)',
      (await readJournal(owner, controlId)).net,
      '1',
    );
    await owner.query('ALTER TABLE ledger_entries ENABLE TRIGGER ledger_entries_balanced');
    await owner.query('ALTER TABLE ledger_journals ENABLE TRIGGER ledger_journal_posted');
    const refusedAgain = await postJournal(
      app,
      {
        journalId: randomUUID(),
        sourceId: randomUUID(),
        key: `ORDER_CAPTURE:control-restored:${run}`,
        lines: [
          {
            id: randomUUID(),
            accountId: GATEWAY_CLEARING,
            direction: 'DEBIT',
            amountPaise: '100000',
          },
          {
            id: randomUUID(),
            accountId: REVENUE_TEMPLATES,
            direction: 'CREDIT',
            amountPaise: '99999',
          },
        ],
      },
      false,
    );
    check(
      'control restored: an unbalanced journal is refused again (23514)',
      refusedAgain.error?.code,
      '23514',
    );

    // (b) Append-only: with the row triggers disabled the owner can remove the control
    //     journal; the deletion is also the cleanup, and the triggers come straight back.
    await owner.query('ALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_append_only');
    await owner.query('ALTER TABLE ledger_journals DISABLE TRIGGER ledger_journals_append_only');
    const deletedEntries = await owner.query('DELETE FROM ledger_entries WHERE journal_id = $1', [
      controlId,
    ]);
    const deletedJournal = await owner.query('DELETE FROM ledger_journals WHERE id = $1', [
      controlId,
    ]);
    check(
      'control: append-only triggers disabled -> owner DELETE works (entries, journal)',
      [deletedEntries.rowCount, deletedJournal.rowCount],
      [2, 1],
    );
    await owner.query('ALTER TABLE ledger_entries ENABLE TRIGGER ledger_entries_append_only');
    await owner.query('ALTER TABLE ledger_journals ENABLE TRIGGER ledger_journals_append_only');
    const deleteBack = await caught('DELETE as the owner, append-only trigger restored', () =>
      owner.query('DELETE FROM ledger_journals WHERE id = $1', [balancedId]),
    );
    check('control restored: DELETE is blocked again (23001)', deleteBack?.code, '23001');

    // ---- 7. Tenant isolation: 0 rows as app_api, widened by the finance switch ----
    const TENANTS = await owner.query(`SELECT slug, id FROM tenants ORDER BY slug`);
    const tenantIds = TENANTS.rows.map((r) => r.id);
    check(
      'seed tenants present',
      TENANTS.rows.map((r) => r.slug),
      ['dev-agency', 'platform'],
    );

    const visibleBefore = await countLedgerEntries(app);
    check('app_api without context: ledger_entries reads 0 rows', visibleBefore, 0);

    // Same query, two different tenant contexts: a host tenant never sees the books.
    const perTenant = [];
    for (const tenantId of tenantIds) {
      await begin(app);
      await app.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      perTenant.push(await countLedgerEntries(app));
      await app.query('COMMIT');
    }
    check('app_api in each host-tenant context: 0 rows', perTenant, [0, 0]);

    // The finance switch (staff realm, always audit-logged by the API) widens the same query.
    await begin(app);
    await app.query("SELECT set_config('app.tenant_id', $1, true)", [tenantIds[0]]);
    await app.query("SELECT set_config('app.staff_cross_tenant', 'on', true)");
    const visibleStaff = await countLedgerEntries(app);
    await app.query('COMMIT');
    check('app_api with the finance switch: sees every ledger row', visibleStaff > 0, true);

    const afterCommit = await app.query(
      `SELECT current_setting('app.tenant_id', true) AS tenant_setting,
              current_setting('app.staff_cross_tenant', true) AS staff_setting,
              (SELECT count(*)::int FROM ledger_entries) AS n`,
    );
    check(
      'after COMMIT: tenant/staff context gone and 0 rows again',
      [
        afterCommit.rows[0].tenant_setting,
        afterCommit.rows[0].staff_setting,
        afterCommit.rows[0].n,
      ],
      ['', '', 0],
    );

    // Negative control: with RLS disabled the same query returns rows, so the zeros
    // above are the policy working, not an empty table.
    await owner.query('ALTER TABLE ledger_entries DISABLE ROW LEVEL SECURITY');
    rlsDisabledForControl = true;
    check(
      'negative control: RLS disabled -> app_api sees the same rows',
      await countLedgerEntries(app),
      visibleStaff,
    );
    await owner.query('ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY');
    rlsDisabledForControl = false;
    check('control restored: app_api sees 0 rows again', await countLedgerEntries(app), 0);

    // ---- 8. The balance guard is real: without SECURITY DEFINER it cannot see rows --
    // Save the migration's own definition and restore it byte-for-byte afterwards, so this
    // probe cannot drift from the function the migration installed.
    const guardDef = (
      await owner.query(
        `SELECT pg_get_functiondef('assert_journal_balanced()'::regprocedure) AS def`,
      )
    ).rows[0].def;
    check('balance guard is SECURITY DEFINER', /\bSECURITY DEFINER\b/.test(guardDef), true);
    check(
      'balance guard: EXECUTE is not granted to PUBLIC (app_api)',
      (
        await owner.query(
          `SELECT has_function_privilege('app_api', 'assert_journal_balanced()', 'EXECUTE') AS allowed`,
        )
      ).rows[0].allowed,
      false,
    );
    await owner.query(guardDef.replace(' SECURITY DEFINER', ''));
    const noDefinerId = randomUUID();
    const noDefiner = await postJournal(
      app,
      {
        journalId: noDefinerId,
        sourceId: randomUUID(),
        key: `ORDER_CAPTURE:nodefiner:${run}`,
        lines: [
          { id: randomUUID(), accountId: GATEWAY_CLEARING, direction: 'DEBIT', amountPaise: '7' },
          { id: randomUUID(), accountId: REVENUE_TEMPLATES, direction: 'CREDIT', amountPaise: '7' },
        ],
      },
      false,
    );
    check(
      'guard without SECURITY DEFINER: a balanced journal is refused (it cannot see the lines)',
      noDefiner.error?.code,
      '23514',
    );
    await owner.query(guardDef);
    const restored = await postJournal(
      app,
      {
        journalId: noDefinerId,
        sourceId: randomUUID(),
        key: `ORDER_CAPTURE:nodefiner:${run}`,
        lines: [
          { id: randomUUID(), accountId: GATEWAY_CLEARING, direction: 'DEBIT', amountPaise: '7' },
          { id: randomUUID(), accountId: REVENUE_TEMPLATES, direction: 'CREDIT', amountPaise: '7' },
        ],
      },
      true,
    );
    check('guard restored: the same balanced journal now commits', restored.insertsOk, 3);

    // ---- 9. Reversal: a correction is a new journal; the balance returns -----------
    const before = await accountBalance(owner, influencerPayable);
    check('reversal: fresh influencer payable starts at 0', before, '0');

    const originalId = randomUUID();
    const original = await postJournal(
      app,
      {
        journalId: originalId,
        type: 'COMMISSION_ACCRUAL',
        sourceType: 'commission',
        sourceId: randomUUID(),
        key: `COMMISSION_ACCRUAL:${run}`,
        lines: [
          {
            id: randomUUID(),
            accountId: COMMISSION_EXPENSE,
            direction: 'DEBIT',
            amountPaise: '123456',
          },
          {
            id: randomUUID(),
            accountId: influencerPayable,
            direction: 'CREDIT',
            amountPaise: '123456',
          },
        ],
      },
      true,
    );
    check('reversal: original journal committed', original.insertsOk, 3);
    const afterOriginal = await accountBalance(owner, influencerPayable);
    check('reversal: payable after the original = 123456', afterOriginal, '123456');

    const reversalId = randomUUID();
    const reversal = await postJournal(
      app,
      {
        journalId: reversalId,
        type: 'COMMISSION_REVERSAL',
        sourceType: 'commission',
        sourceId: randomUUID(),
        key: `COMMISSION_REVERSAL:${run}`,
        lines: [
          {
            id: randomUUID(),
            accountId: influencerPayable,
            direction: 'DEBIT',
            amountPaise: '123456',
          },
          {
            id: randomUUID(),
            accountId: COMMISSION_EXPENSE,
            direction: 'CREDIT',
            amountPaise: '123456',
          },
        ],
      },
      true,
    );
    check('reversal: reversing journal committed', reversal.insertsOk, 3);
    const afterReversal = await accountBalance(owner, influencerPayable);
    check('reversal: payable back to the exact prior balance', afterReversal, before);

    const trial = await owner.query(
      `SELECT coalesce(sum(CASE WHEN direction = 'DEBIT' THEN amount_paise ELSE -amount_paise END), 0)::text AS net FROM ledger_entries`,
    );
    check('trial balance over the whole ledger is 0', trial.rows[0].net, '0');
  } finally {
    if (rlsDisabledForControl) {
      await owner.query('ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY').catch(() => {});
    }
    await owner.end().catch(() => {});
    await app.end().catch(() => {});
  }

  console.log(`\nledger smoke: ${passes} PASS, ${failures} FAIL`);
  if (failures > 0) process.exit(1);
}

main().catch((error) => {
  console.error(`ledger smoke FAILED: ${error.message}`);
  process.exit(1);
});
