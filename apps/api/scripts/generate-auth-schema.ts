import { writeFileSync } from 'node:fs';
import process from 'node:process';
import { SystemClock } from '@inv/core';
import { generateSchema } from '@better-auth/cli/api';
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { magicLink, twoFactor } from 'better-auth/plugins';
import { authModelOptions } from '../src/auth/model.ts';

/**
 * `node scripts/generate-auth-schema.ts <output.prisma>` — the Better Auth CLI's Prisma
 * generator (ADR-021 point 2: "P5-08 generates them with the Better Auth CLI").
 *
 * The adapter object below is only what the CLI's Prisma generator reads: its `id` selects the
 * Prisma generator and `options.provider` selects PostgreSQL. No database is opened; the
 * generator is fed `getAuthTables(auth.options)` exactly as the CLI's own `generate` command
 * does, and writes Prisma models. The four `auth_*` models are then merged into
 * `packages/db/prisma/schema.prisma` by hand (relations to `users` are flattened to scalar
 * columns because the 139-model `User` model is parity-locked and may not gain back-relations).
 *
 * The pinned CLI is 1.5.0-beta.13: stable 1.4.21/1.4.22 import `getMigrations` from
 * `better-auth/db`, which better-auth >= 1.7 (runtime: 1.7.30) no longer exports (it moved to
 * `better-auth/db/migration`); 1.5.0-beta.13 imports the new path. The generated output is
 * therefore checked field-by-field against the runtime's own `getAuthTables` output (see the
 * card) before it is merged; any difference is reviewed, never copied blindly.
 */

const target = process.argv[2] ?? 'better-auth-generated.prisma';
const clock = new SystemClock();

const auth = betterAuth({
  ...authModelOptions({
    defaultTenantId: '01900000-0000-7000-8000-000000000001',
    now: () => clock.now(),
  }),
  database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
  secret: 'schema-generation-only-secret-0123456789',
  baseURL: 'http://localhost:8787',
  emailAndPassword: { enabled: true },
  // The staff realm's second factor arrives with its own card; the table is generated here so
  // ADR-021's four tables exist from this migration onward (the plugin is not enabled at
  // runtime, so no `two_factor_enabled` column is expected on `users`).
  plugins: [
    magicLink({ expiresIn: 600, storeToken: 'hashed', sendMagicLink: async () => undefined }),
    twoFactor(),
  ],
});

type GeneratorAdapter = Parameters<typeof generateSchema>[0]['adapter'];
const adapter = {
  id: 'prisma',
  options: { provider: 'postgresql' },
} as unknown as GeneratorAdapter;

const result = await generateSchema({
  adapter,
  options: auth.options as Parameters<typeof generateSchema>[0]['options'],
  file: target,
});
if (!result.code) {
  console.log('generator returned no changes');
  process.exit(0);
}
writeFileSync(target, result.code, 'utf8');
console.log(`wrote ${target} (${result.code.split('\n').length} lines)`);
