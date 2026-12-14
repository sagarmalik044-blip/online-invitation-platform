# CI/CD

| | |
|---|---|
| Owner | Agent 12 |
| Status | Draft v0.2 (T-029, 2026-11-10). GitHub Actions design implementing Bible §20 for the near-free stage (`INFRASTRUCTURE.md` §1-2). It assumes a GitHub repository exists (B-01). |
| Principles | Fast PR feedback (< 15 min p90); only affected packages are tested; **one multi-arch image (arm64 + amd64) per deployable**, promoted unchanged from staging to production; migrations separate from code deploys; every production change can be rolled back in ≤ 15 min (NFR-OP-01) |

## 1. Workflows

| Workflow | Trigger | Purpose |
|---|---|---|
| `ci.yml` | Pull request, push to a PR branch | Static checks, tests and build for affected packages; required checks |
| `preview.yml` | Pull request labelled `preview` | Optional: an ephemeral Compose stack for the PR on the staging host (§4) |
| `release.yml` | Merge to `main` | Build multi-arch images, sign, scan, then deploy to **staging** with expand migrations and a smoke test |
| `promote.yml` | Manual dispatch with a release tag (environment `production` needs reviewers) | Production deploy to the VM: pre-flight, restore point, expand migrations, blue/green switch with health checks, soak, post-deploy verification (§7) |
| `nightly.yml` | Schedule, 01:00 IST | Full E2E, payment suite on every gateway sandbox, authorization matrix, DAST, OpenTofu drift plan, dependency audit; reads the result of the nightly restore test from observability (the test itself runs in India on the VM, `docs/operations/BACKUP_AND_DR.md` §4) |
| `template-qa.yml` | `repository_dispatch` sent **by the platform** when a template package or version is submitted (§10) | System-run template QA matrix; posts the defect report back to the platform; failures block publishing (L-6, ADR-003) |
| `infra.yml` | Pull request touching `infra/` | `tofu fmt/validate/plan` for `prod`, `prod-rebuild-lightsail` and `staging`, conftest policies, cost note; apply on merge (staging) and on manual approval (prod) |

## 2. `ci.yml` stages

```
setup ─┬─ static ──────────────┐
       ├─ unit + property ─────┤
       ├─ integration ─────────┼─ build ─┬─ contract ────────┐
       ├─ migration-check ─────┤         ├─ component+visual ┼─ lighthouse + e2e smoke (in-runner stack)
       └─ security (SAST/SCA) ─┘         └─ image-build (amd64 + arm64, no push) ─ arm64 smoke
```

| Stage | Steps | Notes |
|---|---|---|
| setup | Checkout (depth for affected detection), Node 24, `pnpm install --frozen-lockfile`, Turborepo remote cache | Fails if the lockfile is out of date |
| static | `turbo lint typecheck`, `dependency-cruiser` boundary rules (module internals; `ai` must not import money modules; frontends must not import `packages/db` or `packages/core`), `gitleaks`, `prettier --check` | Required |
| unit + property | `turbo test:unit --filter=...[origin/main]`, coverage thresholds per package (`docs/testing/TEST_STRATEGY.md` §3) | Required |
| authz | Authorization matrix (`docs/testing/TEST_STRATEGY.md` §2): generated allow/deny table tests (role × action × ownership) plus IDOR probes | Required when any `policy.ts` changes (path filter); the full matrix also runs nightly |
| integration | Service containers `postgres:17` and `valkey/valkey:8`; migrations on an empty database, then `turbo test:integration` for affected packages | Required |
| migration-check | `prisma migrate diff` against `main`, applied to a scratch database seeded with the previous schema. A **destructive-change detector** (drop/rename column or table, type narrowing, NOT NULL without default) fails unless the PR carries the `migration:contract` label **and** an Agent 06 approval. | Required when `packages/db` changes |
| security | Semgrep (SAST, including a custom rule against `javascript:` URL sinks), OSV-Scanner (SCA), licence check | New high or critical findings fail the build |
| build | `turbo build` (web, admin, api, worker, packages) | Required |
| contract | Generate OpenAPI from zod; `openapi-diff` against `main`; a breaking change inside `/v1` fails | Required when `packages/contracts` or `apps/api` changes |
| component + visual | Playwright component tests; `toHaveScreenshot` against committed baselines | Diffs need an explicit baseline-update commit |
| image-build | `docker buildx` for web, admin, api and worker, **`linux/amd64` and `linux/arm64`** (no push on PR); Trivy scan of both | Required when a deployable changes |
| arm64 smoke | Start the arm64 images (native arm64 runner where the plan offers one, ?, otherwise QEMU) with `postgres:17` and `valkey:8` arm64 images; run migrations; check `/health`, `/ready`, one guest-view and one RSVP against seeded data | Required when a deployable or a native dependency changes. Catches missing arm64 binaries (sharp, Prisma engines, password hashing, ClamAV). |
| lighthouse + e2e smoke | The built images started with Docker Compose **inside the runner** (synthetic seed, provider stubs): Lighthouse CI budgets (`PERFORMANCE_AND_LOAD_TESTS.md` §6), Playwright smoke (sign in, create event, guest open, RSVP), axe | Required for UI-affecting PRs |

**Required checks for merge to `main`:**

- static, unit + property, integration, build, authz (when a `policy.ts` changes);
- migration-check, contract, security, visual, image-build, arm64 smoke, lighthouse + e2e smoke (each when its area is affected);
- one approval from the owning agent, plus cross-cutting reviewers per CODEOWNERS: 02 contracts, 06 migrations, 08 money, 10 security-sensitive paths, 12 `infra/` and compose files.

## 3. Caching

| Cache | Mechanism |
|---|---|
| pnpm store | `actions/setup-node` pnpm cache keyed by lockfile hash |
| Turborepo | Self-hosted remote cache backed by object storage (R2), signed artefacts |
| Playwright browsers | Cache keyed by Playwright version |
| Docker layers | `type=gha` buildx cache, one scope per architecture |
| Prisma engines / client | Generated per build with `binaryTargets` for `debian-openssl-3.0.x` and `linux-arm64-openssl-3.0.x`; cached with the pnpm store |

**CI minutes.** Private repositories get about 2,000 Linux minutes a month (HOSTING_COMPARISON §9.9.1). Multi-arch builds under QEMU, E2E and template QA consume them fast; monthly usage is reviewed and builds are scoped to affected deployables.

## 4. Preview environments

- **Default:** no hosted preview. The PR's images run in the CI runner with Compose and synthetic data (§2), which is free and deterministic.
- **On request (`preview` label):** `preview.yml` starts the PR's images as a separate Compose project on the **staging** host, with its own database `pr_<n>` on the staging Postgres, a key prefix in Valkey and a hostname `pr-<n>-staging.invitationhub.store` behind Cloudflare Access. At most 2 previews run at once. They are destroyed when the PR closes, or after 72 hours.
- **Providers:** previews use provider **sandbox/test keys** only. Webhooks reach previews through a relay keyed by preview ID.
- **Data:** synthetic only (`docs/testing/TEST_STRATEGY.md` §5).

## 5. Image build, sign, scan (multi-arch)

On `release.yml`:

1. **Build per architecture.** `docker buildx build --platform linux/amd64` and `--platform linux/arm64` for web, admin, api and worker, on native runners where available, otherwise QEMU. Base: `node:24-bookworm-slim` (multi-arch). Multi-stage, non-root user, `HEALTHCHECK`.
2. **Merge** the per-arch digests into one manifest list (`docker buildx imagetools create`). Production (arm64) and the Lightsail fallback (amd64) pull the same tag.
3. **SBOM** per architecture with Syft (SPDX JSON), attached to the image.
4. **Sign** the manifest list and each per-arch image with Sigstore cosign (keyless, GitHub OIDC). The deploy script verifies the signature before rollout.
5. **Scan** both architectures with Trivy. Critical CVEs with a fix available block the release (NFR-SE-08). Exceptions are recorded with an expiry in `docs/security/CVE_EXCEPTIONS.md`.
6. **Third-party images** (Postgres 17, Valkey 8, Caddy or nginx, cloudflared, ClamAV, OpenTelemetry collector, pgBackRest) are pinned by multi-arch digest in the compose files and updated by a weekly Renovate PR. Each must publish an arm64 variant (ClamAV arm64: ?).
7. **Push** to GHCR tagged with the git SHA and the release tag. The same digest is promoted to production.

## 6. Migration step (separate from code)

Migrations never run at container start.

1. **Expand** (additive) migrations run as a one-off `migrate` container **before** the code deploy:
   - `prisma migrate deploy` with the dedicated `migrator` role;
   - `SET lock_timeout = '5s'` and a statement timeout;
   - large backfills run as idempotent, batched worker jobs, not in the migration.
2. The new code is deployed. It works with both the old and the new schema.
3. **Contract** (destructive) migrations ship in a **later** release, only after:
   - the old code is fully retired;
   - the backfill is verified;
   - a fresh restore point is recorded (§7 step 2);
   - Agent 06 has approved.
4. Production migrations are rehearsed first on staging restored from the staging pgBackRest repository. Duration and locks are recorded in the release notes.

## 7. Production rollout to the VM (`promote.yml`)

CI reaches the VM only through Cloudflare Access (service token, `production` environment reviewers). The `deploy` user's forced command runs `deploy.sh`, which accepts only a signed image digest.

1. **Pre-flight** (any failure stops the release):
   - release checklist signed (`docs/deployment/RELEASE_PROCESS.md` §4);
   - cosign signatures verified for every image;
   - error-budget check (no release while a fast-burn alert is active, unless it is a hotfix);
   - **backup freshness:** last archived WAL < 2 min old on both repositories, and last nightly restore test green;
   - not inside a change freeze (peak auspicious dates) and not inside the 02:30-05:00 IST restore-test window;
   - VM headroom: available memory ≥ 1.5 GB, disk < 70%.
2. **Restore point:** `SELECT pg_create_restore_point('release-<tag>')`, then `pg_switch_wal()` so it is archived; the label goes in the release note.
3. **Expand migrations** (§6).
4. **Worker:** pause BullMQ consumers, wait for active jobs (graceful shutdown ≤ 60 s; jobs are idempotent), replace the container with the new image, resume. The worker never runs two versions at once (CPU and memory budget).
5. **api, then web, then admin, one at a time (blue/green on the VM):**
   1. Start the new colour next to the running one.
   2. Wait for `/ready` to pass 3 times in a row (timeout 120 s). On failure the deploy aborts; the old colour was never touched.
   3. Smoke the new colour on the loopback: guest-view and RSVP on a synthetic canary event, a quote, the admin login page.
   4. **Canary:** Caddy (or nginx) sends 10% of traffic to the new colour for 10 min with weighted upstreams, then 100%. If the proxy cannot weight traffic, switch directly and rely on the soak.
   5. Keep the old colour running for 15 min (instant rollback), then stop it. The last 3 image digests stay on the VM.
6. **Feature exposure:** new user-facing behaviour stays behind flags and is ramped separately (ADR-012), so deploy ≠ release.
7. **Soak and post-deploy verification:** the rollback triggers (§8) stay armed for 60 min. External synthetic checks (Better Stack, Grafana synthetics) run immediately and every 5 min for 1 hour: guest open, RSVP, quote, admin login with the MFA test identity.

The same `deploy.sh` and compose files deploy to the Lightsail fallback (amd64) and to NF+2 (two VMs, one at a time, with the Cloudflare LB draining the VM being deployed).

## 8. Automatic rollback triggers

During the canary and for 60 min after full rollout, any one of these switches the proxy back to the previous colour (or restarts the previous digest) and pages on-call:

| Signal | Threshold |
|---|---|
| 5xx rate, new vs previous colour | > 1% absolute and > 2× previous, for 5 min |
| `guest-view` error rate | > 0.5% for 5 min |
| p95 latency (guest-view, RSVP, quote) | > 2× the pre-deploy baseline for 10 min |
| SLO fast burn (any surface) | burn rate > 14.4 over 5 min and 1 h windows |
| Payment order-creation failures | > 5% for 5 min, or success rate drop > 20% vs the same hour over 7 days |
| Webhook processing failures | > 1% for 5 min, or webhook lag > 60 s |
| Worker DLQ growth | > 50 new messages in 10 min on any queue |
| Health check | `/ready` fails twice in a row on the new colour |
| VM | Available memory < 10% or an OOM kill during the deploy |

**Rollback mechanics:**

- api, web, admin: proxy upstream back to the previous colour (≤ 2 min while it is still running; ≤ 5 min from the previous digest on disk).
- worker: drain, then start the previous digest.
- Database: expand-only migrations make code rollback safe. Migrations are never rolled back automatically.
- A bad contract migration follows runbook RB-10 (`docs/operations/RUNBOOKS.md`).

## 9. Environment protection

| Environment | Who deploys | Gate |
|---|---|---|
| test (CI) | CI | none |
| preview (optional) | CI, on the `preview` label | none |
| staging | CI on merge to `main` | All required checks green |
| production | `promote.yml` | Required reviewers: Agent 00 (orchestrator approval) + the business-owner delegate for releases flagged `customer-visible`; Agent 10 for security-gated changes; change freeze on peak auspicious dates (configurable calendar) |
| infra `prod` | `infra.yml` apply | Plan reviewed by Agent 12 + owner approval for provider or stage changes (R-4) |

CI authenticates to clouds through OIDC where supported, otherwise through scoped, rotated tokens held in protected GitHub environments.

## 10. System-run template QA (`template-qa.yml`)

- **Trigger:** the platform sends a `repository_dispatch` when a template package or new version is submitted in the admin portal, and when a release changes `packages/template-runtime` (regression run over all published templates, sampled by category). No person starts it.
- **Isolation:** the run uses the template package and synthetic sample data only, never customer data, so it may run on GitHub-hosted runners.
- **Matrix:** device profiles and in-app browser user agents (WhatsApp, Instagram, Facebook, Telegram), the 7 launch languages, long, short, missing and transliterated names, slow network, every ceremony-function combination the template declares (all-on, each single function, pairwise), reduced motion, 2D/3D fallback, size and speed budgets, music licence check, accessibility (`docs/testing/TEST_STRATEGY.md` §2).
- **Output:** a defect report (cell, screenshot, rule, severity) posted to the platform through a signed callback on `api.invitationhub.store`. Any blocking defect keeps the version unpublishable; the server-side publish gate checks the report.
- **Capacity:** about 10 CI minutes per template run (?); above the included minutes, a self-hosted runner on a temporary VM is used.

## 11. Implementation status (`ci.yml`, P5-13a, 2026-12-08)

`.github/workflows/ci.yml` exists and mirrors §2's stage list. **It has never run**: the
repository has no GitHub remote (A1, OQ-11), so "required checks green on a PR" remains the
owner's half of P5-13. Per stage, the table records what was executed on the build machine and
what needs the repository or Docker. Full command lines and exit codes are in card `t_62acf5d5`.

| §2 stage | Job | Commands wired | Locally executed? |
|---|---|---|---|
| setup | `setup` | `pnpm install --frozen-lockfile`, Node 24.13.1, pnpm 10.29.2 | **yes**, exit 0 |
| static | `static` | `pnpm turbo lint typecheck`, `pnpm boundary`, `pnpm config:check`, `pnpm format:check`, `python -I tools/xref_check.py`, gitleaks 8.30.1 | **yes** — turbo 10/10 (0 cached), boundary/config/prettier/xref exit 0; gitleaks clean, exit 1 on a planted token |
| unit + property | `unit` | `pnpm test:unit`; `pnpm turbo test --filter=...[origin/<base>]` | **yes** — 3 files / 6 tests; turbo test 8/8 |
| authz | `authz` | placeholder: api suite when a `policy.ts` changes | **no** — matrix is P5-09; `policy.ts` does not exist |
| integration | `integration` | `pnpm test:integration` with `postgres:17` + `valkey/valkey:8` services | **yes** on local PostgreSQL 17.12 — 1 file / 2 tests |
| migration-check | `migration-check` | `prisma validate`, destructive detector + self-test, parity, `migrate diff` must be empty | **yes** — detector exit 1 on a planted `DROP COLUMN`, then exit 0; diff "No difference detected." |
| security | `security` | Semgrep 1.188.0; OSV-Scanner 2.7.1 (SARIF inventory); `pnpm audit --audit-level=high`; `pnpm license:check` | **yes** — Semgrep clean + exit 1 on a planted `eval()`; OSV and audit exit 1 with 2 real findings; licence PASS + exit 1 on a GPL fixture |
| build | `build` | `pnpm turbo build` | **yes** (0 tasks: no package has a build script yet) |
| contract | `contract` | contract-consumer typecheck + contract/api tests; `openapi-diff` named gap | **yes** for the type gate — breaking `commit`→`sha` made typecheck exit 2 |
| component + visual | `component-visual` | `pnpm test:visual` | **not re-run** — one browser run at a time (S6 held the lane); P5-12 ran it once |
| image-build | `image-build` | `docker buildx` amd64 + arm64, no push | **no** — Docker not installed (P5-B); no Dockerfile yet |
| arm64 smoke | `arm64-smoke` | QEMU arm64 containers; `/health`, `/ready`, guest-view, RSVP | **no** — needs Docker; guest/RSVP routes are P5-06 |
| lighthouse + e2e | `lighthouse-e2e` | `pnpm test:e2e`, `test:a11y`, `test:lighthouse` | **not re-run** — same browser lane; P5-12 ran each once |

Named gaps (configured ≠ passing):

- `openapi-diff` **0.24.1** and the OpenAPI generator arrive with **P5-06**; the contract job prints a TODO and never pretends to pass.
- The generated authorization matrix is **P5-09**; `authz` runs the api suite when a `policy.ts` changes.
- The custom Semgrep rule against `javascript:` URL sinks (§2, security) is **not written**.
- OSV-Scanner 2.7.1 has no severity-threshold flag: `pnpm audit --audit-level=high` enforces §2's "high or critical" threshold, and OSV's SARIF is the lockfile-wide inventory. "New vs `main`" needs the repository (A1).
- Action refs are major tags; pinning them to commit SHAs needs the remote to resolve them.
- Required checks, branch protection and the `staging`/`production` environments are GitHub settings, not YAML — the owner's half.

Known SCA findings at wiring time (2026-12-08) — both **dev-only transitive**, both fixable:

| Package | Verdict | Fixed version | Path |
|---|---|---|---|
| `effect` 3.20.0 | **high**, CVSS 8.7 — GHSA-7589-6fvf-x4pw (ReDoS in Schema.TemplateLiteral) | ≥ 3.22.1 | `packages/db > prisma@7.10.1 > @prisma/config > effect` |
| `glob` 7.2.3 | moderate, CVSS 6.3 — GHSA-c6wh-w8c3-cv3g | 14.0.6 | `@lhci/cli > chrome-launcher@0.13.4 > rimraf@3.0.2 > glob` |

Until they are upgraded (ADR-001 routes dependency upgrades through Renovate), the security job
is **red** on `pnpm audit --audit-level=high`. That is the gate doing its job; no check was
weakened to hide them.

