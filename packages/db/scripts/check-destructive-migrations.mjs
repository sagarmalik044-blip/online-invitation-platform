#!/usr/bin/env node
/**
 * Destructive-change detector for the Prisma migration history (P5-04).
 *
 * Migration history is a one-way door (ADR-021). Bible section 8 makes
 * expand/contract the rule: a destructive statement must never appear in a
 * migration that CI or a reviewer is about to apply.
 *
 * FAILS (exit 1, prints file:line and the reason) on, in any migration.sql:
 *   - DROP TABLE
 *   - DROP COLUMN           (ALTER TABLE ... DROP COLUMN ...)
 *   - DROP SCHEMA / DROP DATABASE
 *   - TRUNCATE, except the one form ADR-021 Amendment 2 Decision 2 exempts: a
 *     `CREATE [CONSTRAINT] TRIGGER … BEFORE … TRUNCATE … ON … EXECUTE FUNCTION …`
 *     statement, which INSTALLS a guard. A TRUNCATE token anywhere else — an AFTER
 *     trigger, a TRUNCATE statement, dynamic SQL in a function body — still fails
 *   - a grant of table TRUNCATE capability even when the word is absent (ADR-021
 *     Amendment 2, Decision 1): GRANT ALL [PRIVILEGES] on tables (the ON TABLE and the
 *     ON ALL TABLES IN SCHEMA forms, and GRANT's default table object class), an explicit
 *     GRANT ... TRUNCATE, and ALTER TABLE ... OWNER TO an application role
 *   - ALTER TABLE ... ALTER COLUMN ... TYPE   (or SET DATA TYPE)
 *     Every column type change is treated as unsafe: expand/contract means a new
 *     column, a backfill, a switch, then a later cleanup — never an in-place cast.
 *
 * Does not flag comments or string literals (a `-- DROP TABLE x` note or a
 * `'DROP COLUMN'` string is not executable). Dollar-quoted function bodies ARE
 * scanned, so dynamic SQL inside a function is not a hiding place.
 *
 * Usage:
 *   node scripts/check-destructive-migrations.mjs [--dir <migrations dir>]
 * Exit codes: 0 = clean, 1 = destructive statement found, 2 = input problem.
 */

import process from 'node:process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const packageRoot = resolve(here, '..');

function parseArgs(argv) {
  let dir = join(packageRoot, 'prisma', 'migrations');
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dir') {
      const value = argv[i + 1];
      if (!value) {
        console.error('--dir needs a value');
        process.exit(2);
      }
      dir = resolve(value);
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log('usage: node scripts/check-destructive-migrations.mjs [--dir <migrations dir>]');
      process.exit(0);
    } else {
      console.error(`unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return dir;
}

/** Finds every migration.sql below dir, sorted deterministically. */
function findMigrations(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    console.error(`cannot read migrations directory ${dir}: ${error.message}`);
    process.exit(2);
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) findMigrations(full, out);
    else if (entry.isFile() && entry.name === 'migration.sql') out.push(full);
  }
  return out;
}

/**
 * Mask what PostgreSQL does not execute as SQL keywords: line comments,
 * nested block comments, single-quoted strings and double-quoted identifiers
 * become spaces (newlines kept so offsets still give the right line number).
 * Dollar-quoted bodies stay visible; a semicolon inside them does not split.
 */
function maskSql(text) {
  const chars = text.split('');
  const out = text.split('');
  let mode = 'code';
  let blockDepth = 0;
  let dollarTag = null;
  const blank = (i) => {
    if (out[i] !== '\n' && out[i] !== '\r') out[i] = ' ';
  };
  for (let i = 0; i < chars.length; i += 1) {
    const c = chars[i];
    const next = chars[i + 1];
    if (mode === 'code') {
      if (c === '-' && next === '-') {
        mode = 'line';
        blank(i);
        blank(i + 1);
        i += 1;
      } else if (c === '/' && next === '*') {
        mode = 'block';
        blockDepth = 1;
        blank(i);
        blank(i + 1);
        i += 1;
      } else if (c === "'") {
        mode = 'single';
        blank(i);
      } else if (c === '"') {
        mode = 'double';
        blank(i);
      } else if (c === '$') {
        const match = text.slice(i).match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
        if (match) {
          dollarTag = match[0];
          mode = 'dollar';
          for (let k = 0; k < dollarTag.length; k += 1) blank(i + k);
          i += dollarTag.length - 1;
        }
      } else if (c === ';') {
        out[i] = '\u0000;\u0000'; // unambiguous split marker
      }
      continue;
    }
    if (mode === 'line') {
      blank(i);
      if (c === '\n') mode = 'code';
      continue;
    }
    if (mode === 'block') {
      blank(i);
      if (c === '/' && next === '*') {
        blockDepth += 1;
        blank(i + 1);
        i += 1;
      } else if (c === '*' && next === '/') {
        blockDepth -= 1;
        blank(i + 1);
        i += 1;
        if (blockDepth === 0) mode = 'code';
      }
      continue;
    }
    if (mode === 'single') {
      blank(i);
      if (c === "'" && next === "'") {
        blank(i + 1);
        i += 1;
      } else if (c === "'") {
        mode = 'code';
      }
      continue;
    }
    if (mode === 'double') {
      blank(i);
      if (c === '"' && next === '"') {
        blank(i + 1);
        i += 1;
      } else if (c === '"') {
        mode = 'code';
      }
      continue;
    }
    if (mode === 'dollar') {
      // keep body characters; blank only the closing tag so splitting ignores it
      if (c === '$' && text.startsWith(dollarTag, i)) {
        for (let k = 0; k < dollarTag.length; k += 1) blank(i + k);
        i += dollarTag.length - 1;
        dollarTag = null;
        mode = 'code';
      }
    }
  }
  return out.join('');
}

/**
 * Object classes that GRANT can name and that carry NO table TRUNCATE privilege, so a
 * `GRANT ALL` on one of them is not destructive. Every other `GRANT ALL … ON …` target is a
 * table: `TABLE`, `ALL TABLES IN SCHEMA`, or a table name with the default object class.
 */
const NON_TABLE_GRANT_TARGET = [
  String.raw`ALL\s+(?:SEQUENCES|FUNCTIONS|PROCEDURES|ROUTINES)\s+IN\s+SCHEMA\b`,
  String.raw`SEQUENCE\b`,
  String.raw`SCHEMA\b`,
  String.raw`DATABASE\b`,
  String.raw`DOMAIN\b`,
  String.raw`FUNCTION\b`,
  String.raw`PROCEDURE\b`,
  String.raw`ROUTINE\b`,
  String.raw`LANGUAGE\b`,
  String.raw`TYPE\b`,
  String.raw`SERVER\b`,
  String.raw`FOREIGN\s+DATA\s+WRAPPER\b`,
  String.raw`TABLESPACE\b`,
  String.raw`LARGE\s+OBJECT\b`,
  String.raw`PARAMETER\b`,
  String.raw`PUBLICATION\b`,
  String.raw`SUBSCRIPTION\b`,
  String.raw`EVENT\s+TRIGGER\b`,
].join('|');

const RULES = [
  { name: 'DROP TABLE', re: /\bDROP\s+TABLE\b/ },
  { name: 'DROP COLUMN', re: /\bDROP\s+COLUMN\b/ },
  { name: 'DROP SCHEMA', re: /\bDROP\s+SCHEMA\b/ },
  { name: 'DROP DATABASE', re: /\bDROP\s+DATABASE\b/ },
  {
    // ADR-021 Amendment 2, Decision 1: table privileges include TRUNCATE, so `GRANT ALL`
    // on a table confers it although the word is absent. `ON TABLE`, `ON ALL TABLES IN
    // SCHEMA` and GRANT's default table class (`ON <table>`) all count; non-table object
    // classes are listed above and skipped.
    name: 'GRANT ALL on a table (confers TRUNCATE)',
    re: new RegExp(
      String.raw`\bGRANT\s+ALL(?:\s+PRIVILEGES)?\s+ON\s+(?:TABLE\b|ALL\s+TABLES\s+IN\s+SCHEMA\b|(?!` +
        NON_TABLE_GRANT_TARGET +
        String.raw`))`,
      'i',
    ),
  },
  {
    // The same capability granted by name. The generic TRUNCATE rule below would also catch
    // it; this rule fires first so the finding names the class.
    name: 'GRANT ... TRUNCATE (confers TRUNCATE)',
    re: /\bGRANT\b[\s\S]*?\bTRUNCATE\b/i,
  },
  {
    // Ownership includes TRUNCATE (ADR-021 Amendment 2, Decision 1). The application roles
    // are named; a quoted role name is masked by maskSql(), so a masked target fails closed.
    name: 'OWNER TO an application role (confers TRUNCATE)',
    re: /\bALTER\s+TABLE\b[\s\S]*?\bOWNER\s+TO\s+(?:app_(?:api|worker|report|staff|ledger)\b|$)/i,
  },
  { name: 'TRUNCATE', re: /\bTRUNCATE\b/ },
  // (the TRUNCATE rule above is exempted only by isBeforeTruncateGuard() below, see the loop)
  {
    name: 'ALTER COLUMN TYPE',
    re: /\bALTER\s+TABLE\b[\s\S]*?\bALTER\s+COLUMN\b[\s\S]*?\b(?:SET\s+DATA\s+)?TYPE\b/,
  },
];

/**
 * ADR-021 Amendment 2, Decision 2 exempts exactly ONE form from the generic TRUNCATE word
 * rule: the statement that *installs* protection —
 *   `CREATE [CONSTRAINT] TRIGGER … BEFORE … TRUNCATE … ON … EXECUTE FUNCTION …`
 * Every other executable appearance of the word still fails, and the TRUNCATE-capability
 * rules above still apply to the same statement. Fail closed on anything that merely
 * resembles the form: the statement must begin with CREATE [CONSTRAINT] TRIGGER, contain
 * exactly one TRUNCATE token (no second one hidden later in the statement), have it after
 * BEFORE and before ON, and reach EXECUTE FUNCTION after ON. `CREATE OR REPLACE TRIGGER`
 * and the legacy `EXECUTE PROCEDURE` spelling are not the form the ADR names, so they fail.
 */
const BEFORE_TRUNCATE_GUARD_RE =
  /^\s*CREATE\s+(?:CONSTRAINT\s+)?TRIGGER\b[\s\S]*?\bBEFORE\b[\s\S]*?\bTRUNCATE\b[\s\S]*?\bON\b[\s\S]*?\bEXECUTE\s+FUNCTION\b[\s\S]*$/i;

function isBeforeTruncateGuard(statement) {
  const occurrences = statement.match(/\bTRUNCATE\b/gi) ?? [];
  return occurrences.length === 1 && BEFORE_TRUNCATE_GUARD_RE.test(statement);
}

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (text[i] === '\n') line += 1;
  return line;
}

const dir = parseArgs(process.argv.slice(2));
const files = findMigrations(dir);
const findings = [];

for (const file of files) {
  const sql = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const masked = maskSql(sql);
  let cursor = 0;
  for (const statement of masked.split('\u0000;\u0000')) {
    const offset = masked.indexOf(statement, cursor);
    cursor = offset + statement.length;
    if (!statement.trim()) continue;
    for (const rule of RULES) {
      const match = rule.re.exec(statement);
      if (!match) continue;
      if (rule.name === 'TRUNCATE' && isBeforeTruncateGuard(statement)) continue;
      const matchOffset = offset + match.index;
      const line = lineAt(masked, matchOffset);
      const excerpt = sql
        .slice(matchOffset, matchOffset + 160)
        .replace(/\s+/g, ' ')
        .trim();
      findings.push({
        file: relative(process.cwd(), file).split('\\').join('/'),
        line,
        rule: rule.name,
        excerpt,
      });
      break; // one finding per statement is enough
    }
  }
}

console.log(`destructive-change detector: ${files.length} migration file(s) under ${dir}`);
if (findings.length > 0) {
  console.error(`\nFAIL - ${findings.length} destructive statement(s):`);
  for (const finding of findings) {
    console.error(`  ${finding.file}:${finding.line}: ${finding.rule} - ${finding.excerpt}`);
  }
  console.error(
    '\nMigration history is a one-way door (ADR-021); Bible section 8 requires expand/contract.',
  );
  process.exit(1);
}
console.log('PASS - no destructive statement in the migration history');
