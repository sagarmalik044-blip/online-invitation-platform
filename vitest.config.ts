import { defineConfig } from 'vitest/config';

// Two projects, two commands:
//   pnpm test:unit        -> unit      (no database, no browser)
//   pnpm test:integration -> integration (real local PostgreSQL through packages/db)
// Package-level `vitest run` (turbo test) keeps its own default include; this file is the
// root runner only.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/integration/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 30_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
