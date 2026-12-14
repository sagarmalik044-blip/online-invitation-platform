import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { twoFactor } from 'better-auth/plugins';
import { buildAuthOptions } from '../src/auth/options.ts';

/**
 * The config the Better Auth CLI reads (P5-08a). Not shipped code: `node` never imports it.
 *
 *   pnpm --dir apps/api exec better-auth generate \
 *     --config scripts/better-auth.config.ts --output /path/to/generated.prisma --yes
 *
 * It is the **same** `buildAuthOptions` the API runs (`src/auth/options.ts`), plus the
 * two-factor plugin so `auth_two_factor` is generated from the library's own definition
 * (ADR-021 point 2 names it as the fourth deferred table).
 *
 * Why the Prisma adapter and not a `pg` Pool: the CLI's Kysely path introspects a **live**
 * database to write the schema, while the Prisma path derives it from the options alone
 * (measured: the Pool config failed with SQLSTATE `28000` on a server that has no `unused`
 * role). The placeholder client is never called — the generator only reads the provider —
 * and the runtime instance in `src/auth/server.ts` still talks to PostgreSQL through the pool.
 *
 * Why the plugin is here and not in the running options: enabling it in Better Auth also
 * adds `twoFactorEnabled` to the *user* model, i.e. a new column on `users` — and this card
 * lands exactly the four tables. `auth_two_factor` is created now (storage is deferred to
 * P5-08, and the table is empty), while the column on `users` arrives with the card that
 * turns TOTP on. Recorded on the card.
 */
const placeholderPrismaClient = {} as Parameters<typeof prismaAdapter>[0];

export const auth = betterAuth({
  ...buildAuthOptions({
    database: prismaAdapter(placeholderPrismaClient, { provider: 'postgresql' }),
    // Throwaway value: the CLI only needs *a* secret to construct the instance.
    secret: 'schema-generation-only-value-not-used-anywhere',
    baseUrl: 'http://127.0.0.1:3000',
    trustedOrigins: [],
    // The seeded PLATFORM tenant id is not known to the generator; any UUID parses.
    defaultTenantId: '00000000-0000-7000-8000-000000000000',
  }),
  plugins: [
    twoFactor({
      twoFactorTable: 'auth_two_factor',
      // Column names follow this schema's snake_case convention (DATA_MODEL §0). Without
      // this the adapter would query `userId`/`backupCodes` and miss the real columns.
      schema: {
        twoFactor: {
          modelName: 'auth_two_factor',
          fields: {
            userId: 'user_id',
            backupCodes: 'backup_codes',
            failedVerificationCount: 'failed_verification_count',
            lockedUntil: 'locked_until',
          },
        },
      },
    }),
  ],
});
