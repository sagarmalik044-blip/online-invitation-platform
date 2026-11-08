# Environments

| | |
|---|---|
| Owner | Agent 12 |
| Status | Draft v0.1 (NFR-OP-02, ADR-013) |
| Rule | Each environment has its own database, storage, secrets, provider keys and domains. Production data never leaves production. |

## 1. Environment matrix

| | local | test (CI) | preview (per PR) | staging | production |
|---|---|---|---|---|---|
| Purpose | Development by humans and agents | Automated checks | Review a PR in a browser | Release candidates, E2E, load, DAST, real-device runs, template QA | Customers |
| `APP_ENV` | `local` | `test` | `preview` | `staging` | `production` |
| Database | Native Postgres 17 or a personal dev branch (§3) | Service container, fresh per job | Ephemeral DB branch, seeded | Dedicated managed instance, sized like prod for load windows | Managed Postgres (Mumbai), PITR, pooler |
| Redis/Valkey | Native (Memurai/Valkey via WSL) or a small dev instance | Service container | Shared preview instance with key prefix per PR | Dedicated | Dedicated, persistent, `noeviction` |
| Object storage | Local filesystem adapter or MinIO | Local filesystem adapter | Shared preview bucket with prefix per PR | Dedicated buckets | Dedicated buckets + versioning + replication |
| Payments | Stub server (default) or Razorpay **test** keys | Stub | Razorpay **test** keys | Razorpay **test** keys (+ stub for load) | Razorpay **live** keys |
| WhatsApp / SMS / email | Stub / log sink | Stub | Stub; email to a capture inbox | Sandbox numbers; email to an allow-listed domain only | Live |
| AI provider | Stub (default) or a dev key with a low quota | Stub + recorded fixtures | Dev key, low quota | Dev key, quota-capped | Production key, zero-retention settings |
| Data | Synthetic seed | Synthetic fixtures | Synthetic seed | Synthetic seed at scale (`PERFORMANCE_AND_LOAD_TESTS.md` §1) | Real |
| Domains | `localhost:300x` | n/a | `pr-<n>.preview.<domain>` (noindex) | `*.staging.<domain>` (noindex; guest domain public for device tests) | `www`, `admin`, `partners`, `api`, `<guest-domain>`, `media` |
| Access | Developer | CI | Team (staff identity) | Team; staff portal behind Cloudflare Access; the guest domain must stay reachable from phones and WhatsApp crawlers | Public; staff portal behind Access + MFA |
| Observability | Console + local OpenTelemetry (optional) | Test reports | Error tracking only | Full stack | Full stack + alerting + on-call |

**Hard rules:**

1. No production snapshot is restored into local, test, preview or staging. Restore drills use an isolated recovery environment (`docs/operations/BACKUP_AND_DR.md`).
2. **Live payment keys exist only in production.** Config validation rejects `rzp_live_` keys outside production and `rzp_test_` keys inside it (§4).
3. Staging and preview domains are `noindex` (header + robots), and their emails are restricted to allow-listed recipients.

## 2. Current state (existing Katha code)

- A single `.env` holds local values, with `DEMO_MODE=true` and SQLite `prisma/dev.db`.
- There is no `.gitignore` (S-20). B-01 adds one before git is initialised, covering `.env*` (except `.env.example`), `*.db`, `.next/`, `node_modules/`, `*.tsbuildinfo`, `qa/` artefacts and `test-results/`.
- `docker-compose.yml` and `Dockerfile` exist, but **Docker is not installed on the development machine**. They remain useful for CI and production images.

## 3. Local development on Windows without Docker

**Default for humans and agents (option L1): native services.**

| Need | Tool | Notes |
|---|---|---|
| PostgreSQL 17 | Native Windows installer, run as a service on `localhost:5432` | One role `app_dev` plus one superuser for the test harness |
| Redis-compatible | Memurai Developer (Windows-native, Redis-compatible), or Valkey inside WSL2 | BullMQ needs `noeviction` |
| Object storage | Filesystem adapter (`STORAGE_DRIVER=fs`, root `./.data/storage`), or the MinIO Windows binary for S3 parity | The storage interface hides the driver |
| Providers | `pnpm dev:stubs` starts local stub servers (Razorpay, WhatsApp, email capture, AI fixtures) | Default in local |

**Integration tests without Docker.** The test harness checks for Docker first:

- If Docker is present, it uses Testcontainers.
- If not, it connects with `TEST_DATABASE_ADMIN_URL` to the native Postgres and creates a database `t_<random>` per test file. It runs migrations and drops the database afterwards.
- Redis tests use a random key prefix and DB index.
- CI always uses containers, so local and CI behaviour must be identical. A CI-only failure is treated as a harness bug.

**Option L2: managed dev resources.** A personal database branch (Supabase branching or equivalent) and a small dev Redis instance. Good for agents running in parallel worktrees, because each worktree gets its own branch database and there are no port clashes. The cost is tiny at dev scale. There is no offline work.

**Option L3: WSL2 + Docker Engine** inside the Linux distro, for developers who want container parity. It enables Testcontainers and `docker compose` locally. It is optional, not required.

**Parallel agent worktrees** (Bible §20):

- Each worktree uses its own database name (`app_dev_<worktree>`) and Redis key prefix, set by `pnpm dev:init` from the worktree name.
- Ports are offset per worktree (`PORT_BASE`).

## 4. Configuration and validation

- **One schema per deployable** in `packages/config/env/` (zod). It parses `process.env` at startup and **fails closed**: the process exits with a redacted list of missing or invalid keys.
- **Checks enforced at boot:**

| Check | Rule |
|---|---|
| `APP_ENV` | Required and one of the five values; there is no implicit default (fix for S-2: demo mode had defaulted on) |
| Sandbox / demo modes | `PAYMENTS_MODE=sandbox` and any stub driver are **rejected when `APP_ENV=production`** |
| Payment keys | Prefix must match the environment (`rzp_live_` only in production) |
| Secrets | Minimum entropy and length (≥ 32 random bytes for session and encryption keys); placeholders such as `replace-me` and `changeme` rejected (fix for S-9); token-encryption keys must decode to exactly 32 bytes and carry a `kid` |
| URLs | Must be absolute `https://` outside local; origin values must agree with each other (web, admin, api, guest domain) |
| Feature-flag store | Reachable at boot (or a last-known-good snapshot present) |

- **Boot log:** a redacted configuration summary with environment, versions, enabled integrations (names only) and flag snapshot version. It never prints values.
- **`/health` and `/ready`:**
  - Liveness (`/health`) reports process-only status.
  - Readiness (`/ready`) checks the database, Redis and queue, but does not call third parties.
  - Both are public but reveal no integration modes (fix for S-16). Detailed status is only on an authenticated internal endpoint.
- **`.env.example` per app:** lists every key with a description and **no real or placeholder secrets**. Local secrets come from `pnpm dev:init`, which generates random values.

## 5. Promotion of configuration

- Configuration that is not secret lives in the repo per environment (`infra/envs/*/app-config.yaml`) and is reviewed like code.
- Secrets live only in the secrets manager, and changes are audited there.
- Feature flags and business configuration (prices, commissions) are **data**, managed in the admin portal per environment. They are never copied from staging to production automatically. Exports or imports are explicit and audited (ADR-012).
