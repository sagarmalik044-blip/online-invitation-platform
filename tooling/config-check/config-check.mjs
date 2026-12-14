#!/usr/bin/env node
/**
 * `pnpm config:check` — the configuration guard (P5-03 scaffold; completed by P5-10).
 *
 * What it proves:
 *   1. every `process.env.KEY` / `process.env['KEY']` read in `apps/*\/src` and
 *      `packages/*\/src` names a key declared by the zod schema in `@inv/config`;
 *   2. `ENV_KEYS` (exported by the same module) and the schema shape cannot drift;
 *   3. the config registry (`packages/contracts/src/config-registry.ts`) is well formed:
 *      every flag key is unique, has an admin screen, and a kill switch's **declared safe
 *      value** is OFF (`false`);
 *   4. every registered flag and setting (login methods, supported-currency allow-list) has a
 *      matching seed row in `packages/db/scripts/seed.mjs` (same owner, type, default value
 *      and kill-switch flag), and every flag row in the seed is registered — "every seed
 *      default exists";
 *   5. every `flags.bool('key', …)` / `flags.variant('key', …)` call in product source passes
 *      a key declared in the registry (tests are exempt: they may probe an unknown key);
 *   6. no literal user-facing string: JSX text and `alt`/`title`/`placeholder`/`aria-label`
 *      literals in `.tsx`/`.jsx` product source, and `message`/`subject` string literals in
 *      notification code (DEVELOPMENT_STANDARDS §13). There is no UI or notification code in
 *      this repo yet, so this rule is green by construction today; it fails on a planted
 *      probe (proof pasted in the P5-10 card).
 *
 * Exit codes: 0 = PASS, 1 = violation, 2 = the inputs could not be read.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..', '..');

let ENV_KEYS;
let envSchema;
let FLAG_REGISTRY;
let SETTING_REGISTRY;
try {
  ({ ENV_KEYS, envSchema } = await import(
    new URL('../../packages/config/src/index.ts', import.meta.url)
  ));
  ({ FLAG_REGISTRY, SETTING_REGISTRY } = await import(
    new URL('../../packages/contracts/src/config-registry.ts', import.meta.url)
  ));
} catch (error) {
  console.error(`config:check cannot load the config inputs: ${error.message}`);
  process.exit(2);
}

const declared = new Set(ENV_KEYS);
const shapeKeys = new Set(Object.keys(envSchema.shape ?? {}));
const problems = [];

for (const key of declared) {
  if (!shapeKeys.has(key)) problems.push(`ENV_KEYS declares \`${key}\`, the zod schema does not`);
}
for (const key of shapeKeys) {
  if (!declared.has(key)) problems.push(`the zod schema declares \`${key}\`, ENV_KEYS does not`);
}

// --- The seed rows (packages/db/scripts/seed.mjs) ---------------------------------------
let seedText;
try {
  seedText = readFileSync(join(root, 'packages', 'db', 'scripts', 'seed.mjs'), 'utf8');
} catch (error) {
  console.error(`config:check cannot read packages/db/scripts/seed.mjs: ${error.message}`);
  process.exit(2);
}

function parseSeedValue(raw) {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw.startsWith("'") && raw.endsWith("'")) return raw.slice(1, -1);
  if (raw.startsWith('[') && raw.endsWith(']')) {
    // A JS array literal of strings as written in seed.mjs, e.g. ['INR', 'USD']
    // (the `money.supported_currencies` JSON setting, CODE-1).
    return JSON.parse(raw.replace(/'/g, '"'));
  }
  const numeric = Number(raw);
  return Number.isNaN(numeric) ? raw : numeric;
}

const seedFlags = new Map();
for (const match of seedText.matchAll(
  /\{\s*key:\s*'([^']+)',\s*owner:\s*'([^']+)',\s*value:\s*(true|false|'[^']*'|-?\d+(?:\.\d+)?),\s*kill:\s*(true|false)\s*\}/g,
)) {
  seedFlags.set(match[1], {
    owner: match[2],
    value: parseSeedValue(match[3]),
    kill: match[4] === 'true',
  });
}

const seedSettings = new Map();
for (const match of seedText.matchAll(
  /\{\s*key:\s*'([^']+)',\s*owner:\s*'([^']+)',\s*type:\s*'([A-Z]+)',\s*value:\s*(\[[^\]]*\]|true|false|'[^']*'|-?\d+(?:\.\d+)?),/g,
)) {
  seedSettings.set(match[1], {
    owner: match[2],
    valueType: match[3],
    value: parseSeedValue(match[4]),
  });
}

// --- The registry itself and its seed defaults ------------------------------------------
for (const flag of FLAG_REGISTRY) {
  const label = `flag \`${flag.key}\``;
  if (typeof flag.adminScreen !== 'string' || !flag.adminScreen.startsWith('/')) {
    problems.push(
      `${label} has no admin screen route (DEVELOPMENT_STANDARDS §13: registered without an admin screen)`,
    );
  }
  if (flag.killSwitch && flag.safeValue !== false) {
    problems.push(`${label} is a kill switch but its declared safe value is not OFF (false)`);
  }
  const seed = seedFlags.get(flag.key);
  if (seed === undefined) {
    problems.push(`${label} is registered but has no seed row in packages/db/scripts/seed.mjs`);
    continue;
  }
  if (seed.owner !== flag.ownerModule) {
    problems.push(
      `${label}: registry owner "${flag.ownerModule}" differs from the seed owner "${seed.owner}"`,
    );
  }
  if (!isDeepStrictEqual(seed.value, flag.defaultValue)) {
    problems.push(
      `${label}: registry default ${JSON.stringify(flag.defaultValue)} differs from the seed default ${JSON.stringify(seed.value)}`,
    );
  }
  if (seed.kill !== flag.killSwitch) {
    problems.push(
      `${label}: registry killSwitch=${String(flag.killSwitch)} differs from the seed kill=${String(seed.kill)}`,
    );
  }
  const expectedType =
    typeof seed.value === 'boolean'
      ? 'BOOLEAN'
      : typeof seed.value === 'number'
        ? 'NUMBER'
        : 'VARIANT';
  if (flag.type !== expectedType) {
    problems.push(
      `${label}: registry type ${flag.type} does not match the seed default (${expectedType})`,
    );
  }
}
for (const key of seedFlags.keys()) {
  if (!FLAG_REGISTRY.some((flag) => flag.key === key)) {
    problems.push(`seed flag \`${key}\` is not declared in the config registry`);
  }
}

for (const setting of SETTING_REGISTRY) {
  const label = `setting \`${setting.key}\``;
  if (typeof setting.adminScreen !== 'string' || !setting.adminScreen.startsWith('/')) {
    problems.push(`${label} has no admin screen route`);
  }
  const seed = seedSettings.get(setting.key);
  if (seed === undefined) {
    problems.push(`${label} is registered but has no seed row in packages/db/scripts/seed.mjs`);
    continue;
  }
  if (seed.owner !== setting.ownerModule) {
    problems.push(
      `${label}: registry owner "${setting.ownerModule}" differs from the seed owner "${seed.owner}"`,
    );
  }
  if (seed.valueType !== setting.valueType) {
    problems.push(
      `${label}: registry type ${setting.valueType} differs from the seed type ${seed.valueType}`,
    );
  }
  if (!isDeepStrictEqual(seed.value, setting.defaultValue)) {
    problems.push(
      `${label}: registry default ${JSON.stringify(setting.defaultValue)} differs from the seed default ${JSON.stringify(seed.value)}`,
    );
  }
}

const duplicateFlagKeys = FLAG_REGISTRY.map((flag) => flag.key).filter(
  (key, index, all) => all.indexOf(key) !== index,
);
for (const key of new Set(duplicateFlagKeys)) {
  problems.push(`flag \`${key}\` is declared twice in the config registry`);
}
const duplicateSettingKeys = SETTING_REGISTRY.map((setting) => setting.key).filter(
  (key, index, all) => all.indexOf(key) !== index,
);
for (const key of new Set(duplicateSettingKeys)) {
  problems.push(`setting \`${key}\` is declared twice in the config registry`);
}

// --- Scan the product source -------------------------------------------------------------
const ENV_READ_RE =
  /process\.env(?:\.([A-Za-z_][A-Za-z0-9_]*)|\[\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]\s*\])/g;
// `flags.bool('key', …)` / `flags.variant<T>('key', …)` — the KERNEL.md §11 call shape.
const FLAG_CALL_RE =
  /\b(?:flags|flagClient)\s*\.\s*(?:bool|variant)\s*(?:<[^>()\n]*>)?\s*\(\s*(['"])([A-Za-z0-9_.:-]+)\1/g;
// DEVELOPMENT_STANDARDS §13: no literal user-facing text.
const JSX_ATTR_RE =
  /\b(?:alt|title|placeholder|aria-label)\s*=\s*(['"])([^'"]*[A-Za-z]{2,}[^'"]*)\1/g;
const JSX_TEXT_RE = />([^<>{}()=;'"`]*[A-Za-z]{2,}[^<>{}()=;'"`]*)</g;
const NOTIFICATION_LITERAL_RE =
  /\b(?:message|subject)\s*:\s*(['"`])([^'"`\n]*[A-Za-z]{2,}[^'"`\n]*)\1/g;
const TEST_FILE_RE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const UI_FILE_RE = /\.(?:tsx|jsx)$/;

function isNotificationCode(rel) {
  return (
    /(?:^|\/)(?:notifications?|messages)\//.test(rel) ||
    /notification|message[-_]template/i.test(rel.split('/').pop() ?? '')
  );
}

function walk(dir, out) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (/\.(?:ts|mts|cts|js|mjs|cjs|tsx|jsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const files = [];
for (const group of ['apps', 'packages']) {
  for (const pkg of readdirSync(join(root, group), { withFileTypes: true })) {
    if (pkg.isDirectory()) walk(join(root, group, pkg.name, 'src'), files);
  }
}

const flagKeys = new Set(FLAG_REGISTRY.map((flag) => flag.key));
let reads = 0;
let flagCalls = 0;
let uiLiterals = 0;

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const rel = relative(root, file).split(sep).join('/');
  const isTest = TEST_FILE_RE.test(rel);

  for (const match of text.matchAll(ENV_READ_RE)) {
    const key = match[1] ?? match[2];
    reads += 1;
    if (!declared.has(key)) {
      problems.push(`${rel}: process.env.${key} is not declared in the env schema`);
    }
  }

  if (isTest) continue;

  for (const match of text.matchAll(FLAG_CALL_RE)) {
    const key = match[2];
    flagCalls += 1;
    if (!flagKeys.has(key)) {
      problems.push(`${rel}: flag key \`${key}\` is not declared in the config registry`);
    }
  }

  if (UI_FILE_RE.test(rel)) {
    for (const match of text.matchAll(JSX_ATTR_RE)) {
      uiLiterals += 1;
      problems.push(`${rel}: literal user-facing attribute "${match[2]}" (use a translation key)`);
    }
    for (const match of text.matchAll(JSX_TEXT_RE)) {
      uiLiterals += 1;
      problems.push(
        `${rel}: literal user-facing JSX text "${match[1].trim()}" (use a translation key)`,
      );
    }
  }

  if (isNotificationCode(rel)) {
    for (const match of text.matchAll(NOTIFICATION_LITERAL_RE)) {
      uiLiterals += 1;
      problems.push(
        `${rel}: literal user-facing string in notification code "${match[2]}" (use a translation key)`,
      );
    }
  }
}

console.log('config:check — config guard (P5-10)');
console.log(
  `  env schema : packages/config/src/index.ts — ${declared.size} keys: ${[...declared].sort().join(', ')}`,
);
console.log(
  `  registry   : packages/contracts/src/config-registry.ts — ${FLAG_REGISTRY.length} flags, ${SETTING_REGISTRY.length} settings`,
);
console.log(
  `  seed       : packages/db/scripts/seed.mjs — ${seedFlags.size} flag rows, ${seedSettings.size} setting rows`,
);
console.log(`  scanned    : ${files.length} source files under apps/*/src and packages/*/src`);
console.log(
  `  reads      : ${reads} keyed process.env read${reads === 1 ? '' : 's'}, ${flagCalls} flag call${flagCalls === 1 ? '' : 's'}, ${uiLiterals} literal user-facing string${uiLiterals === 1 ? '' : 's'}`,
);

if (problems.length) {
  console.error(
    `\nFAIL: ${problems.length} configuration problem${problems.length === 1 ? '' : 's'}`,
  );
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(
  '\nPASS: env reads declared, registry and seed agree, every flag key registered, no literal user-facing string',
);
