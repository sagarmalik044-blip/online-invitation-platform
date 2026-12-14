import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '.claude/**',
      'prototype/**',
      'docs/**',
      'token-saving-mods/**',
      'tools/**',
      // P5-01's throwaway spike: its own package + lockfile, generated Prisma client,
      // and deliberately not a workspace member (PHASE5-READINESS §5). Product code never
      // imports it; the product's own lint gates start at apps/, packages/ and tooling/.
      'tests/spikes/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Node globals for the .mjs/.cjs scripts (spike excluded above): console, process, module,
    // URL, setTimeout, ... Without this, `no-undef` flags every Node script in the repo.
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  {
    // P5-05 kernel gates (KERNEL.md §8; card items 1, 3 and 4).
    //
    // - `new Date()` / `Date.now()` are banned in product code: time comes from the
    //   injected Clock (`ctx.clock.now()`), so tests can freeze or advance it and a replay
    //   is deterministic. The probe that proves this rule fires is in the P5-05 card.
    // - `Math.random()` is never an id source; ids come from `createIdGenerator` (crypto).
    // - `throw new Error(...)` is banned in module/handler code: every reported failure is
    //   an `AppError` built from the registry (packages/contracts/src/errors.ts). TypeError
    //   for programmer errors is not caught by this selector.
    //
    // Tests are exempt because a test *must* be able to state a literal instant.
    files: ['packages/core/src/**/*.ts', 'apps/api/src/**/*.ts', 'apps/worker/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message:
            'Use the injected Clock (ctx.clock.now()) — `new Date()` is banned in product code (KERNEL.md §8, P5-05).',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message:
            'Use the injected Clock (ctx.clock.now()) — `Date.now()` is banned in product code (KERNEL.md §8, P5-05).',
        },
        {
          selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message:
            'Ids come from createIdGenerator() (UUIDv7, crypto) — `Math.random()` is never an id source (P5-05).',
        },
        {
          selector: "ThrowStatement > NewExpression[callee.name='Error']",
          message:
            'Report failures as an AppError from the error registry (packages/contracts/src/errors.ts) — `throw new Error()` is banned in module code (P5-05).',
        },
      ],
    },
  },
  {
    // The one place the wall clock is read (SystemClock). `Date` is allowed here only;
    // `Math.random()` and `throw new Error()` stay banned.
    files: ['packages/core/src/kernel/clock.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message:
            'Ids come from createIdGenerator() (UUIDv7, crypto) — `Math.random()` is never an id source (P5-05).',
        },
        {
          selector: "ThrowStatement > NewExpression[callee.name='Error']",
          message:
            'Report failures as an AppError from the error registry (packages/contracts/src/errors.ts) — `throw new Error()` is banned in module code (P5-05).',
        },
      ],
    },
  },
);
