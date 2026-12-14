import process from 'node:process';
import { defineConfig } from 'prisma/config';

/**
 * Prisma 7 config for @inv/db (P5-04).
 *
 * The CLI only reads this file when `prisma` resolves from this package, so every
 * command runs from `packages/db` (or via `pnpm --dir packages/db exec prisma ...`).
 * From the repository root the same command prints nothing and exits 0 — the silent
 * trap ADR-021 records; never run migration checks from the root.
 *
 * The connection string is never stored here. `DATABASE_URL` is exported by the
 * caller/environment; if it is missing, commands that need a datasource fail loudly.
 * `SHADOW_DATABASE_URL` is required only by `migrate diff --from-migrations`.
 */
const url = process.env['DATABASE_URL'];
const shadowDatabaseUrl = process.env['SHADOW_DATABASE_URL'];

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    ...(url === undefined ? {} : { url }),
    // Required by `prisma migrate diff --from-migrations`: the CLI replays the
    // history into an empty shadow database. Throwaway local DB only; never a
    // shared database, and never the same database as DATABASE_URL.
    ...(shadowDatabaseUrl === undefined ? {} : { shadowDatabaseUrl }),
  },
});
