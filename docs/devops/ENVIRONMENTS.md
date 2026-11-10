# Environments

| | |
|---|---|
| Owner | Agent 12 |
| Status | Draft v0.2 (T-029, 2026-11-10; NFR-OP-02, ADR-013 Amendment 3) |
| Rule | Each environment has its own database, storage, secrets, provider keys and domains. Production data never leaves production. |

## 1. Stages and environment matrix

Three stages: **local** development, **staging on free tiers** (synthetic data only), and **near-free production** (real users and real money). CI (`test`) and optional PR previews support them.

| | local | test (CI) | preview (optional) | staging (free tiers) | production (near-free) |
|---|---|---|---|---|---|
| Purpose | Development by humans and agents | Automated checks | Review a PR in a browser | Release candidates, E2E, DAST, real-device runs, gateway sandboxes, rebuild rehearsal on the fallback path | Customers |
| `APP_ENV` | `local` | `test` | `preview` | `staging` | `production` |
| Compute | Native processes on Windows (§3) | GitHub runner, Compose in the runner | Compose project on the staging host | One VM from IaC (`envs/staging`): AWS Free-plan credits on Lightsail Mumbai (amd64) while they last, then on-demand for test windows (see note) | Oracle Always Free A1 VM (arm64), Docker Compose (`INFRASTRUCTURE.md` §2) |
| Database | Native Postgres 17 (§3) | `postgres:17` service container, fresh per job | `pr_<n>` database on the staging Postgres | Postgres 17 + analytics DB in Compose, pgBackRest to a staging bucket | Postgres 17 + analytics DB in Compose, pgBackRest to two India repos |
| Valkey | Memurai or Valkey in WSL2 | `valkey:8` service container | Staging Valkey, key prefix per PR | Valkey 8 in Compose | Valkey 8 in Compose, AOF, `noeviction` |
| Object storage | Filesystem adapter or MinIO | Filesystem adapter | Staging bucket, prefix per PR | R2 free tier, staging buckets | R2 production buckets + S3 Mumbai originals copy |
| Payments | Stub server (default) | Stubs | Sandbox keys | **Cashfree sandbox** (primary), **Razorpay test mode** (secondary), PayU test only if enabled; stubs for load | Cashfree **live**, Razorpay **live** (warm), PayU live only with a signed 0% quote |
| Payouts, UPI and PAN/bank verification | Stubs | Stubs | Stubs | Provider sandboxes | Live |
| Email | Capture inbox | Stub | Capture inbox | SES sandbox (verified recipients, 200/day) | SES production (Mumbai) |
| Sending | Tap-queue deep links (`wa.me`, Instagram, Messenger) open on the developer's device | n/a | Same | Same, with company test accounts | Same; the platform never sends from a host's personal accounts |
| Login | Email + Facebook test app | Stubs | Facebook test app | Email + Facebook app in development mode with test users | Email + Facebook (live app). Google sign-in and phone OTP: admin toggles, off |
| Turnstile | Cloudflare test sitekeys (always pass / always fail) | Test sitekeys | Test sitekeys | Real sitekeys (staging widget) | Real sitekeys |
| AI (transliteration, image classifier) | Stub (default) or a dev key | Stub + recorded fixtures | Dev key | Dev key, quota-capped; moderation test corpus only | Production key, zero-retention settings |
| CSAM hash matching | Stub | Stub | Stub | Provider test vectors only ⚖ | Live provider ⚖ |
| Data | Synthetic seed | Synthetic fixtures | Synthetic seed | Synthetic seed at scale (`PERFORMANCE_AND_LOAD_TESTS.md` §1) | Real |
| Domains | `localhost`, `*.localhost` | n/a | `pr-<n>-staging.invitationhub.store` | Flat hostnames (§2) | §2 |
| Access | Developer | CI | Team via Cloudflare Access | Team via Cloudflare Access, except the staging guest host (reachable from phones and link-preview crawlers) | Public; staff portal behind Access + MFA |
| Observability | Console + optional local OpenTelemetry | Test reports | Error tracking only | Full stack on the free tiers | Full stack + alerting + paging (`OBSERVABILITY.md`) |

**Note on staging compute.** Oracle Always Free gives 2 OCPU / 12 GB of A1 **per tenancy**, and production uses all of it. Staging therefore cannot also be free on Oracle. It runs on AWS Free-plan credits (Lightsail Mumbai, amd64), which also exercises the Lightsail rebuild path and the amd64 images. The Free plan closes after 6 months or when credits run out (HOSTING_COMPARISON §9.9.1); after that, staging is created from IaC only for test windows and destroyed afterwards. **Exact-shape tests** (load tests, restore timing) run on the production VM before go-live, and later on a temporary A1 VM of the same shape (`PERFORMANCE_AND_LOAD_TESTS.md` §1).

**Hard rules:**

1. No production backup is restored into local, test, preview or staging. Restore tests and drills use the isolated restore-test container or the recovery environment (`docs/operations/BACKUP_AND_DR.md`), always in India.
2. **Live payment keys exist only in production.** Each `PaymentProvider` adapter declares how to recognise sandbox credentials and endpoints (for example Razorpay `rzp_test_` / `rzp_live_`, Cashfree sandbox vs production base URL). Boot fails if a sandbox credential or endpoint is configured in production, or a live one elsewhere (§4).
3. Staging and preview hosts are `noindex` (header + robots) and blocked for AI crawlers; their emails go only to allow-listed recipients.
4. Production is built fresh from IaC. No data or secrets are carried over from staging (go-live gate, `docs/deployment/RELEASE_PROCESS.md` §9).

## 2. Domains

**Production** (ADR-002 Amendment 4):

| Host | Serves | Deployable | Cookies |
|---|---|---|---|
| `invitationhub.store` (`www.` redirects) | Website, marketplace, host login, dashboard, studio, checkout, promotional pages | web | Host session, `__Host-` prefix |
| `invite.invitationhub.store` | Guest invitations `/{event-slug}/{token}` and the short alias `/i/{token}`; RSVP, blessings, shagun, photo gallery, post-event promotional page | web | **None** |
| `admin.invitationhub.site` | Staff portal (Cloudflare Access + MFA) | admin | Staff session |
| `partners.invitationhub.site` | Influencer portal | admin | Partner session |
| `api.invitationhub.store` | Provider webhooks only | api | None |
| `media.invitationhub.store` | Signed photo delivery from R2 | R2 | None |
| `status.invitationhub.store` | Status page, hosted by Better Stack (off the VM) | n/a | None |

**Staging** uses flat hostnames so Cloudflare Universal SSL covers them (`*.invitationhub.store` covers one level only): `staging.invitationhub.store`, `invite-staging.invitationhub.store`, `api-staging.invitationhub.store`, `media-staging.invitationhub.store`, `admin-staging.invitationhub.site`, `partners-staging.invitationhub.site`. Production cookies are host-only (`__Host-`), so staging cannot read them.

**Local** uses `localhost` ports, or `web.localhost`, `invite.localhost`, `admin.localhost` and `api.localhost` to reproduce the host and cookie separation.

## 3. Local development on Windows without Docker

**Default for humans and agents (option L1): native services.**

| Need | Tool | Notes |
|---|---|---|
| PostgreSQL 17 | Native Windows installer, run as a service on `localhost:5432` | One role `app_dev` plus one superuser for the test harness. A second database `analytics_dev` stands in for the analytics instance. |
| Redis-compatible | Memurai Developer (Windows-native), or Valkey inside WSL2 | BullMQ needs `noeviction` |
| Object storage | Filesystem adapter (`STORAGE_DRIVER=fs`, root `./.data/storage`), or the MinIO Windows binary for S3 parity | The storage interface hides the driver |
| Providers | `pnpm dev:stubs` starts local stub servers (Cashfree, Razorpay, PayU, payouts, UPI and PAN verification, email capture, AI fixtures, image classifier) | Default in local |

**Integration tests without Docker.** The test harness checks for Docker first:

- If Docker is present, it uses Testcontainers.
- If not, it connects with `TEST_DATABASE_ADMIN_URL` to the native Postgres and creates a database `t_<random>` per test file. It runs migrations and drops the database afterwards.
- Valkey tests use a random key prefix and DB index.
- CI always uses containers, so local and CI behaviour must be identical. A CI-only failure is treated as a harness bug.

**Option L2: hosted dev database.** A free-tier hosted Postgres database per developer or worktree, with synthetic data only. Useful for agents running in parallel worktrees (no port clashes). No offline work.

**Option L3: WSL2 + Docker Engine**, for developers who want container parity. It enables Testcontainers and the production Compose file locally (amd64 images). Optional.

**Architecture.** Development machines and CI unit/integration runs are amd64; production is arm64. The arm64 smoke in CI (`CI_CD.md` §2) and staging rehearsals on both architectures cover the difference.

**Parallel agent worktrees** (Bible §20):

- Each worktree uses its own database name (`app_dev_<worktree>`) and Valkey key prefix, set by `pnpm dev:init` from the worktree name.
- Ports are offset per worktree (`PORT_BASE`).

## 4. Configuration and validation

- **One schema per deployable** in `packages/config/env/` (zod). It parses `process.env` at startup and **fails closed**: the process exits with a redacted list of missing or invalid keys.
- Environment variables hold **infrastructure** settings only. Business settings (link lifetime, prices, toggles, languages, gateways' active state, soft-limit thresholds, AI-crawler toggle, payout mode, defaults) are **data** managed in the admin portal (owner rule R-1).
- **Checks enforced at boot:**

| Check | Rule |
|---|---|
| `APP_ENV` | Required and one of the five values; no implicit default |
| Sandbox / demo modes | `PAYMENTS_MODE=sandbox` and any stub driver are **rejected when `APP_ENV=production`** |
| Gateway credentials | Each adapter's sandbox/live detection must match the environment (rule 2 in §1) |
| Secrets | Minimum entropy and length (≥ 32 random bytes for session and encryption keys); placeholders such as `replace-me` and `changeme` rejected; token-encryption keys decode to exactly 32 bytes and carry a `kid` |
| URLs | Absolute `https://` outside local; origins agree with each other (web, guest host, admin, partners, api, media) |
| Turnstile | Test sitekeys rejected in staging and production |
| Feature-flag store | Reachable at boot, or a last-known-good snapshot present |
| Deploy target | `DEPLOY_TARGET` is `oracle-a1`, `lightsail` or `local`; recorded in the boot log and metrics |

- **Boot log:** a redacted configuration summary with environment, versions, architecture, enabled integrations (names only) and flag snapshot version. It never prints values.
- **`/health` and `/ready`:**
  - Liveness (`/health`) reports process-only status.
  - Readiness (`/ready`) checks the database, Valkey and the queue, but does not call third parties. Deploys and the load balancer (from NF+2) use it.
  - Both are public but reveal no integration modes. Detailed status is only on an authenticated internal endpoint.
- **`.env.example` per app:** lists every key with a description and **no real or placeholder secrets**. Local secrets come from `pnpm dev:init`, which generates random values.

## 5. Promotion of configuration

- Configuration that is not secret lives in the repo per environment (`infra/envs/*/app-config.yaml`) and is reviewed like code.
- Secrets live only in Doppler (`dev`, `staging`, `production`, `ci` environments), and changes are audited there.
- Feature flags and business configuration (prices, commissions, gateway routing, thresholds) are **data**, managed in the admin portal per environment. They are never copied from staging to production automatically. Exports or imports are explicit and audited (ADR-012).
