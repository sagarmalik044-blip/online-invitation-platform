#!/usr/bin/env node
/**
 * verify-schema-parity.mjs — proves packages/db/prisma/schema.prisma is a faithful
 * translation of docs/database/schema.draft.prisma.
 *
 * No dependencies, no database, no network. Run from the repository root:
 *
 *   node packages/db/scripts/verify-schema-parity.mjs
 *
 * Exit 0 = every check passed. Exit 1 = a mismatch, printed with the exact names.
 *
 * Checks
 *  1. Model count and model names: the 139 draft models appear in both files,
 *     and the final schema is exactly the draft plus the four Better Auth models
 *     ADR-021 point 2 defers to P5-08 (143 = 139 + 4).
 *  2. Every draft model's field list (name + type + attributes, minus the added
 *     @map) is identical, in the same order. No column dropped, none added.
 *  3. Every final field's database column name is the draft field name in
 *     snake_case: @map("...") where they differ, the bare name where they do not.
 *  4. Enum count, names and values identical.
 *  5. @@map(table) identical for every draft model, and each of the four
 *     generated Better Auth models maps to the table ADR-021 names.
 *  6. DATA_MODEL.md accounting: 143 catalogued tables = 139 modelled + the 4
 *     Better Auth tables, plus the 3 technical tables that DATA_MODEL.md itself
 *     puts outside the counted catalogue.
 *  7. Every table that the SQL guards file targets exists in the final schema
 *     (except invoice_number_counters, which the SQL creates itself).
 *
 * P5-08a: the four Better Auth models are generated from the library (Better Auth
 * CLI) and have no draft counterpart, so they are excluded from the draft
 * comparison and required, by name and by table, in their own right. The 139 draft
 * models are still verified field-by-field, unchanged.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..', '..');
const args = new Map(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--(draft|final)=(.+)$/);
    if (!m) {
      console.error(`unknown argument: ${a}`);
      process.exit(2);
    }
    return [m[1], m[2]];
  }),
);
const DRAFT = args.get('draft') ?? 'docs/database/schema.draft.prisma';
const FINAL = args.get('final') ?? 'packages/db/prisma/schema.prisma';
const DATA_MODEL = 'docs/database/DATA_MODEL.md';
const SQL = 'docs/database/sql/ledger_and_rls.draft.sql';

/**
 * The four Better Auth tables ADR-021 point 2 defers to P5-08, and the model each
 * one is represented by in the final schema. They are library-generated, so they
 * have no counterpart in the draft; check 1 excludes them from the draft
 * comparison and requires each one here, check 5 verifies its @@map.
 */
const BETTER_AUTH_MODELS = Object.freeze({
  AuthSession: 'auth_session',
  AuthAccount: 'auth_account',
  AuthVerification: 'auth_verification',
  AuthTwoFactor: 'auth_two_factor',
});
const betterAuthModelNames = new Set(Object.keys(BETTER_AUTH_MODELS));
const betterAuthTables = Object.values(BETTER_AUTH_MODELS);

const failures = [];
const notes = [];
function fail(msg) {
  failures.push(msg);
}

function read(rel) {
  return readFileSync(resolve(repoRoot, rel), 'utf8').replace(/\r\n/g, '\n');
}

/** Remove // comments that are outside double-quoted strings. */
function stripLineComment(line) {
  let inString = false;
  for (let i = 0; i < line.length - 1; i++) {
    const c = line[i];
    if (c === '"' && line[i - 1] !== '\\') inString = !inString;
    if (!inString && c === '/' && line[i + 1] === '/') return line.slice(0, i);
  }
  return line;
}

function parseSchema(text) {
  const models = new Map();
  const enums = new Map();
  const lines = text.split('\n');
  // Pass 1: collect every model and enum name, so a back-relation that names a
  // model defined later in the file is still recognised as a relation.
  const modelNames = new Set();
  const enumNames = new Set();
  for (const raw of lines) {
    const line = stripLineComment(raw).trim();
    const m = line.match(/^model\s+(\w+)\s*\{$/);
    const e = line.match(/^enum\s+(\w+)\s*\{$/);
    if (m) modelNames.add(m[1]);
    if (e) enumNames.add(e[1]);
  }
  let current = null;
  let kind = null;
  for (const raw of lines) {
    const line = stripLineComment(raw).trim();
    if (!line) continue;
    const model = line.match(/^model\s+(\w+)\s*\{$/);
    const en = line.match(/^enum\s+(\w+)\s*\{$/);
    if (model) {
      kind = 'model';
      current = { name: model[1], fields: [], attrs: [] };
      models.set(model[1], current);
      continue;
    }
    if (en) {
      kind = 'enum';
      current = { name: en[1], values: [] };
      enums.set(en[1], current);
      continue;
    }
    if (line === '}') {
      kind = null;
      current = null;
      continue;
    }
    if (!current) continue;
    if (kind === 'enum') {
      current.values.push(line.split(/\s+/)[0]);
      continue;
    }
    if (line.startsWith('@@')) {
      current.attrs.push(line);
      continue;
    }
    const m = line.match(/^([A-Za-z_]\w*)\s+([A-Za-z_][\w]*(?:\[\])?\??)\s*(.*)$/);
    if (!m) continue;
    const name = m[1];
    const type = m[2];
    const rest = m[3].trim();
    const base = type.replace('[]', '').replace('?', '');
    const relation = /@relation\(/.test(rest) || (modelNames.has(base) && !enumNames.has(base));
    current.fields.push({ name, type, rest, relation });
  }
  return { models, enums };
}

const snakeCase = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

const draftText = read(DRAFT);
const finalText = read(FINAL);
const draft = parseSchema(draftText);
const final = parseSchema(finalText);

// ---- 1. models (draft models exact; the four library-generated models required in
// their own right — P5-08a)
const draftModelled = [...draft.models.keys()];
const finalModelled = [...final.models.keys()].filter((n) => !betterAuthModelNames.has(n));
if (draftModelled.length !== finalModelled.length) {
  fail(
    `model count differs: draft ${draftModelled.length}, final ${finalModelled.length} excluding the four Better Auth models`,
  );
}
if (final.models.size !== draft.models.size + betterAuthModelNames.size) {
  fail(
    `final model count ${final.models.size}, expected ${draft.models.size} draft + ${betterAuthModelNames.size} Better Auth = ${draft.models.size + betterAuthModelNames.size}`,
  );
}
for (const name of draft.models.keys())
  if (!final.models.has(name)) fail(`missing model in final: ${name}`);
for (const name of finalModelled)
  if (!draft.models.has(name)) fail(`extra model in final: ${name}`);
for (const [name, table] of Object.entries(BETTER_AUTH_MODELS))
  if (!final.models.has(name))
    fail(`missing Better Auth model in final: ${name} (expected table ${table})`);

// ---- 2/3. fields, order, types, attributes, @map
let mappedCount = 0;
for (const [modelName, d] of draft.models) {
  const f = final.models.get(modelName);
  if (!f) continue;
  if (d.fields.length !== f.fields.length) {
    fail(`${modelName}: field count draft ${d.fields.length} vs final ${f.fields.length}`);
    continue;
  }
  for (let i = 0; i < d.fields.length; i++) {
    const df = d.fields[i];
    const ff = f.fields[i];
    if (df.name !== ff.name || df.type !== ff.type) {
      fail(
        `${modelName}: field #${i + 1} draft ${df.name} ${df.type} vs final ${ff.name} ${ff.type}`,
      );
      continue;
    }
    const expectedRest = df.rest.replace(/\s+/g, ' ').trim();
    const finalRestNoMap = ff.rest
      .replace(/\s*@map\("[^"]+"\)/, '')
      .replace(/\s+/g, ' ')
      .trim();
    const draftRestNorm = expectedRest.replace(/\s+/g, ' ').trim();
    if (finalRestNoMap !== draftRestNorm) {
      fail(
        `${modelName}.${df.name}: attributes changed: draft [${draftRestNorm}] vs final [${finalRestNoMap}]`,
      );
    }
    if (df.relation) {
      if (/@map\("/.test(ff.rest)) fail(`${modelName}.${df.name}: @map on a relation field`);
      continue;
    }
    const expected = snakeCase(df.name);
    const m = ff.rest.match(/@map\("([^"]+)"\)/);
    const actual = m ? m[1] : df.name;
    if (actual !== expected)
      fail(`${modelName}.${df.name}: column ${actual}, expected ${expected}`);
    if (m) mappedCount++;
  }
  // column-name uniqueness per table
  const cols = f.fields
    .filter((x) => !x.relation)
    .map((x) => {
      const m = x.rest.match(/@map\("([^"]+)"\)/);
      return m ? m[1] : x.name;
    });
  const dup = cols.filter((c, i) => cols.indexOf(c) !== i);
  if (dup.length) fail(`${modelName}: duplicate column names ${[...new Set(dup)].join(', ')}`);
}

// ---- 4. enums
if (draft.enums.size !== final.enums.size)
  fail(`enum count differs: draft ${draft.enums.size}, final ${final.enums.size}`);
for (const [name, d] of draft.enums) {
  const f = final.enums.get(name);
  if (!f) {
    fail(`missing enum in final: ${name}`);
    continue;
  }
  if (d.values.join(',') !== f.values.join(',')) fail(`enum ${name} values differ`);
}
for (const name of final.enums.keys())
  if (!draft.enums.has(name)) fail(`extra enum in final: ${name}`);

// ---- 5. @@map
const finalTableToModel = new Map();
for (const [name, m] of final.models) {
  const mapAttr = m.attrs.find((a) => a.startsWith('@@map('));
  const table = mapAttr ? mapAttr.match(/@@map\("([^"]+)"\)/)[1] : null;
  if (betterAuthModelNames.has(name)) {
    // Library-generated model: no draft counterpart; it must map to the table
    // ADR-021 names (P5-08a).
    const expectedTable = BETTER_AUTH_MODELS[name];
    if (table !== expectedTable)
      fail(`${name}: @@map ${table}, expected ${expectedTable} (ADR-021 point 2)`);
    else finalTableToModel.set(table, name);
    continue;
  }
  const draftAttr = draft.models.get(name)?.attrs.find((a) => a.startsWith('@@map('));
  const draftTable = draftAttr ? draftAttr.match(/@@map\("([^"]+)"\)/)[1] : null;
  if (table !== draftTable) fail(`${name}: @@map draft ${draftTable} vs final ${table}`);
  if (!table) fail(`${name}: no @@map`);
  else finalTableToModel.set(table, name);
}

// ---- 6. DATA_MODEL accounting
const dmText = read(DATA_MODEL);
const dmTables = new Set();
for (const line of dmText.split('\n')) {
  if (!line.startsWith('| `')) continue;
  const first = line.split('|')[1] ?? '';
  for (const m of first.matchAll(/`([a-z0-9_*]+)`/g)) dmTables.add(m[1]);
}
const betterAuth = betterAuthTables;
const technicalOutsideCatalogue = [
  'invoice_number_counters',
  'audit_log_fin',
  'attribution_touches',
];
const notTables = ['rollup_*_daily', 'rsvp']; // a derived family and a module label in §6
for (const t of betterAuth)
  if (!dmTables.has(t)) fail(`DATA_MODEL.md lost the Better Auth table ${t}`);
for (const t of technicalOutsideCatalogue)
  if (!dmTables.has(t)) fail(`DATA_MODEL.md lost the technical table ${t}`);
const catalogued = [...dmTables].filter(
  (t) => !technicalOutsideCatalogue.includes(t) && !notTables.includes(t),
);
if (catalogued.length !== 143)
  fail(`DATA_MODEL catalogue count ${catalogued.length}, expected 143`);
const modelledInDataModel = catalogued.filter((t) => !betterAuth.includes(t));
if (modelledInDataModel.length !== 139)
  fail(`DATA_MODEL says 139 modelled tables, counted ${modelledInDataModel.length}`);
for (const t of modelledInDataModel) {
  if (!finalTableToModel.has(t)) fail(`DATA_MODEL table ${t} has no model in the final schema`);
}
for (const t of finalTableToModel.keys()) {
  if (!catalogued.includes(t)) fail(`final schema table ${t} is not in the DATA_MODEL catalogue`);
}
for (const [name, table] of Object.entries(BETTER_AUTH_MODELS)) {
  if (finalTableToModel.get(table) !== name)
    fail(`Better Auth table ${table} must be modelled by ${name} in the final schema`);
}

// ---- 7. SQL guard targets exist
const sqlText = read(SQL);
const sqlTables = new Set();
for (const m of sqlText.matchAll(/ALTER TABLE\s+([a-z_]+)/g)) sqlTables.add(m[1]);
for (const m of sqlText.matchAll(/CREATE (?:UNIQUE )?INDEX\s+\w+\s+ON\s+([a-z_]+)/g))
  sqlTables.add(m[1]);
for (const m of sqlText.matchAll(/UPDATE\s+([a-z_]+)\s*\n?\s*SET/g)) sqlTables.add(m[1]);
sqlTables.delete('invoice_number_counters');
for (const t of sqlTables) {
  if (!finalTableToModel.has(t))
    fail(`SQL guards target table ${t}, which is not in the final schema`);
}
notes.push(`SQL guard tables checked: ${sqlTables.size}`);

// ---- report
console.log('InvitationHub schema parity check (no database, no dependencies)');
console.log(`  draft : ${DRAFT} - ${draft.models.size} models, ${draft.enums.size} enums`);
console.log(`  final : ${FINAL} - ${final.models.size} models, ${final.enums.size} enums`);
console.log(
  `  fields: ${[...draft.models.values()].reduce((n, m) => n + m.fields.length, 0)} compared (names, types, attributes, order)`,
);
console.log(`  @map  : ${mappedCount} columns mapped to snake_case, all verified`);
console.log(
  `  DATA_MODEL: ${catalogued.length} catalogued = ${modelledInDataModel.length} modelled + ${betterAuth.length} Better Auth (generated, required by name + @@map)`,
);
for (const n of notes) console.log(`  note  : ${n}`);
if (failures.length) {
  console.error(`\nPARITY FAIL - ${failures.length} problem(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('\nPARITY PASS');
