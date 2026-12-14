#!/usr/bin/env node
/**
 * Test for scripts/check-destructive-migrations.mjs (P5-04).
 *
 * The guard is only real if it fails when a destructive statement is present:
 * this test plants each destructive class in a temporary migrations directory
 * and requires exit 1 with the reason, then removes it and requires exit 0.
 * It also proves comments and string literals are not false positives.
 *
 * ADR-021 Amendment 2 (Decision 1) adds the TRUNCATE-capability classes: a planted
 * fixture per class — GRANT ALL on a table (ON TABLE, ON ALL TABLES IN SCHEMA, the default
 * object class), an explicit GRANT … TRUNCATE and ALTER TABLE … OWNER TO an application
 * role — must exit 1, while named-verb grants, REVOKE and non-table object classes stay 0.
 * Decision 2 exempts exactly one form from the TRUNCATE word rule: a
 * `CREATE [CONSTRAINT] TRIGGER … BEFORE … TRUNCATE … EXECUTE FUNCTION …` guard exits 0,
 * while an AFTER TRUNCATE trigger, a TRUNCATE statement next to a guard, a TRUNCATE inside
 * a function body, `CREATE OR REPLACE TRIGGER …` and `EXECUTE PROCEDURE` still exit 1.
 *
 * Runs with no database. Wired into `packages/db` `test`, so it runs in
 * `pnpm turbo typecheck lint test`.
 */

import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const detector = resolve(here, 'check-destructive-migrations.mjs');
const root = mkdtempSync(join(tmpdir(), 'ih-db-destructive-guard-'));
let failures = 0;

function run(dir) {
  return spawnSync(process.execPath, [detector, '--dir', dir], {
    encoding: 'utf8',
    env: { ...process.env },
  });
}

function expectExit(label, dir, expected, reasonPattern) {
  const result = run(dir);
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const exitOk = result.status === expected;
  const reasonOk = reasonPattern ? reasonPattern.test(output) : true;
  if (exitOk && reasonOk) {
    console.log(`PASS  ${label} (exit ${result.status})`);
    return;
  }
  failures += 1;
  console.error(`FAIL  ${label}: exit ${result.status}, expected ${expected}`);
  if (!reasonOk) console.error(`      output did not match ${reasonPattern}: ${output.trim()}`);
  else console.error(output.trim());
}

function migration(name, sql) {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'migration.sql'), sql, 'utf8');
  return dir;
}

try {
  migration(
    '20260101000000_ok',
    `-- A comment mentioning DROP TABLE "users" and DROP COLUMN must not fail.
CREATE TABLE "ok_table" ("id" UUID NOT NULL, PRIMARY KEY ("id"));
ALTER TABLE "ok_table" ADD COLUMN "note" TEXT;
SELECT 'TRUNCATE is only a string here, not a statement';
CREATE OR REPLACE FUNCTION ok_fn() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'append-only';
END $$;
`,
  );
  expectExit('benign migration (comments/strings/dollar body) is clean', root, 0);

  const dropColumn = migration(
    '20260101000001_bad_drop_column',
    'ALTER TABLE "users" DROP COLUMN "phone_e164";\n',
  );
  expectExit('planted DROP COLUMN fails with the reason', root, 1, /DROP COLUMN/);
  rmSync(dropColumn, { recursive: true, force: true });
  expectExit('removed DROP COLUMN is green again', root, 0);

  const dropTable = migration('20260101000002_bad_drop_table', 'DROP TABLE "users";\n');
  expectExit('planted DROP TABLE fails with the reason', root, 1, /DROP TABLE/);
  rmSync(dropTable, { recursive: true, force: true });

  const typeChange = migration(
    '20260101000003_bad_type',
    'ALTER TABLE "users" ALTER COLUMN "email" TYPE varchar(255);\n',
  );
  expectExit('planted ALTER COLUMN TYPE fails with the reason', root, 1, /ALTER COLUMN TYPE/);
  rmSync(typeChange, { recursive: true, force: true });

  const truncate = migration('20260101000004_bad_truncate', 'TRUNCATE TABLE "users";\n');
  expectExit('planted TRUNCATE fails with the reason', root, 1, /TRUNCATE/);
  rmSync(truncate, { recursive: true, force: true });

  // ADR-021 Amendment 2, Decision 2: the one exempt form — a BEFORE TRUNCATE trigger guard.
  const beforeTruncateGuards = migration(
    '20260101000012_ok_before_truncate_guards',
    `CREATE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER ledger_journals_no_truncate
  BEFORE TRUNCATE ON ledger_journals
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
`,
  );
  expectExit('BEFORE TRUNCATE guard triggers are exempt (Decision 2)', root, 0);
  rmSync(beforeTruncateGuards, { recursive: true, force: true });

  const constraintGuard = migration(
    '20260101000013_ok_constraint_before_truncate',
    `CREATE CONSTRAINT TRIGGER guard_multi
  BEFORE INSERT OR TRUNCATE ON "ledger_entries"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
`,
  );
  expectExit('CREATE CONSTRAINT TRIGGER … BEFORE … TRUNCATE … EXECUTE FUNCTION is exempt', root, 0);
  rmSync(constraintGuard, { recursive: true, force: true });

  // …and the exemption is no wider than that exact form (Decision 2, "every other
  // executable appearance of the word still fails").
  const afterTruncate = migration(
    '20260101000014_bad_after_truncate',
    `CREATE TRIGGER ledger_entries_audit
  AFTER TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
`,
  );
  expectExit('AFTER TRUNCATE trigger still fails', root, 1, /TRUNCATE/);
  rmSync(afterTruncate, { recursive: true, force: true });

  const guardPlusRealTruncate = migration(
    '20260101000015_bad_guard_plus_truncate',
    `CREATE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
TRUNCATE TABLE "ledger_entries";
`,
  );
  expectExit('a TRUNCATE statement beside an exempt guard still fails', root, 1, /TRUNCATE/);
  rmSync(guardPlusRealTruncate, { recursive: true, force: true });

  const truncateInFunctionBody = migration(
    '20260101000016_bad_truncate_in_function_body',
    `CREATE OR REPLACE FUNCTION wipe_ledger() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  TRUNCATE ledger_entries;
END $$;
`,
  );
  expectExit('TRUNCATE inside a dollar-quoted function body still fails', root, 1, /TRUNCATE/);
  rmSync(truncateInFunctionBody, { recursive: true, force: true });

  const orReplaceGuard = migration(
    '20260101000017_bad_or_replace_trigger',
    `CREATE OR REPLACE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
`,
  );
  expectExit(
    'CREATE OR REPLACE TRIGGER is not the ADR-named form (fail closed)',
    root,
    1,
    /TRUNCATE/,
  );
  rmSync(orReplaceGuard, { recursive: true, force: true });

  const procedureGuard = migration(
    '20260101000018_bad_execute_procedure',
    `CREATE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE PROCEDURE forbid_update_delete();
`,
  );
  expectExit(
    'EXECUTE PROCEDURE is not the ADR-named EXECUTE FUNCTION form (fail closed)',
    root,
    1,
    /TRUNCATE/,
  );
  rmSync(procedureGuard, { recursive: true, force: true });

  // ADR-021 Amendment 2, Decision 1: a statement that CONFERS table TRUNCATE capability is
  // destructive even when the word is absent. One planted fixture per class.
  const grantAllTable = migration(
    '20260101000006_bad_grant_all_table',
    'GRANT ALL ON TABLE "ledger_entries" TO app_api;\n',
  );
  expectExit(
    'planted GRANT ALL ON TABLE fails (confers TRUNCATE)',
    root,
    1,
    /GRANT ALL on a table/,
  );
  rmSync(grantAllTable, { recursive: true, force: true });
  expectExit('removed GRANT ALL ON TABLE is green again', root, 0);

  const grantAllPrivileges = migration(
    '20260101000007_bad_grant_all_privileges',
    'GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO app_worker;\n',
  );
  expectExit(
    'planted GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA fails (confers TRUNCATE)',
    root,
    1,
    /GRANT ALL on a table/,
  );
  rmSync(grantAllPrivileges, { recursive: true, force: true });

  const grantAllDefaultClass = migration(
    '20260101000008_bad_grant_all_default_class',
    'GRANT ALL ON "ledger_entries" TO app_api;\n',
  );
  expectExit(
    'planted GRANT ALL without the TABLE keyword fails (default object class)',
    root,
    1,
    /GRANT ALL on a table/,
  );
  rmSync(grantAllDefaultClass, { recursive: true, force: true });

  const grantTruncate = migration(
    '20260101000009_bad_grant_truncate',
    'GRANT TRUNCATE ON TABLE "ledger_entries" TO app_api;\n',
  );
  expectExit('planted GRANT ... TRUNCATE fails with the reason', root, 1, /GRANT \.\.\. TRUNCATE/);
  rmSync(grantTruncate, { recursive: true, force: true });

  const ownerTo = migration(
    '20260101000010_bad_owner_to',
    'ALTER TABLE "ledger_entries" OWNER TO app_api;\n',
  );
  expectExit('planted OWNER TO an application role fails', root, 1, /OWNER TO an application role/);
  rmSync(ownerTo, { recursive: true, force: true });

  // The capability rule must not fire on grants that confer no TRUNCATE privilege, and it
  // must not block a least-privilege migration that narrows access.
  const preciseGrants = migration(
    '20260101000011_ok_specific_verbs',
    `GRANT SELECT, INSERT ON TABLE "ledger_entries" TO app_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_worker;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM app_report;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO app_api;
GRANT ALL ON SCHEMA public TO app_report;
`,
  );
  expectExit('named verbs, REVOKE and non-table object classes are not TRUNCATE-capable', root, 0);
  rmSync(preciseGrants, { recursive: true, force: true });

  const hiddenInDollar = migration(
    '20260101000005_bad_dynamic',
    `DO $$ BEGIN EXECUTE 'DROP TABLE "users"'; END $$;\n`,
  );
  expectExit(
    'dynamic SQL inside a dollar-quoted function body is scanned (fail closed)',
    root,
    1,
    /DROP TABLE/,
  );
  rmSync(hiddenInDollar, { recursive: true, force: true });

  expectExit('empty migrations directory is clean', root, 0);

  console.log(
    `\ndestructive-guard test: ${failures === 0 ? 'all assertions passed' : `${failures} FAILED`}`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  rmSync(root, { recursive: true, force: true });
  if (failures > 0) process.exitCode = 1;
}
