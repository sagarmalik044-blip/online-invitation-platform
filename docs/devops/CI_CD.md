# CI/CD

| | |
|---|---|
| Owner | Agent 12 |
| Status | Draft v0.1, an intended GitHub Actions design implementing Bible §20. It assumes a GitHub repository is created after B-01 (git initialised). |
| Principles | Fast PR feedback (< 15 min p90); only affected packages are tested; the same artefact is promoted from staging to production; migrations are separate from code deploys; every production change can be rolled back in ≤ 15 min (NFR-OP-01) |

## 1. Workflows

| Workflow | Trigger | Purpose |
|---|---|---|
| `ci.yml` | Pull request, push to a PR branch | Static checks, tests and build for affected packages; required checks |
| `preview.yml` | Pull request opened or updated | PR preview of web and admin (+ api when labelled `preview:full`) with an ephemeral seeded database |
| `release.yml` | Merge to `main` | Build, sign and scan images, then deploy to **staging** with migrations (expand) and a smoke test |
| `promote.yml` | Manual dispatch with a release tag (environment `production` needs reviewers) | Production migration (expand), canary, full rollout, post-deploy verification |
| `nightly.yml` | Schedule, 02:00 IST | Full E2E, payment suite, authorization matrix, DAST, Terraform drift plan, dependency audit, backup verification |
| `template-qa.yml` | Template package submitted (admin workflow event via `repository_dispatch` or API job) | Template QA render matrix + Lighthouse (publishing gate, ADR-003) |
| `infra.yml` | Pull request touching `infra/` | `tofu fmt/validate/plan`, policy checks (conftest), cost estimate; apply on merge (staging) and on manual approval (prod) |

## 2. `ci.yml` stages

```
setup ─┬─ static ──────────────┐
       ├─ unit + property ─────┤
       ├─ integration ─────────┼─ build ─┬─ contract ────────┐
       ├─ migration-check ─────┤         ├─ component+visual ┼─ (preview) lighthouse + e2e smoke
       └─ security (SAST/SCA) ─┘         └─ image-build (api/worker, no push)
```

| Stage | Steps | Notes |
|---|---|---|
| setup | Checkout (depth for affected detection), Node 24, `pnpm install --frozen-lockfile`, Turborepo remote cache | Fails if the lockfile is out of date |
| static | `turbo lint typecheck`, `dependency-cruiser` boundary rules (module internals; `ai` must not import money modules; frontends must not import `packages/db` or `packages/core`), `gitleaks`, `prettier --check` | Required |
| unit + property | `turbo test:unit --filter=...[origin/main]`, coverage thresholds per package (`docs/testing/TEST_STRATEGY.md` §3) | Required |
| integration | GitHub service containers: `postgres:17`, `valkey/valkey:8`; run migrations on an empty database, then `turbo test:integration` for affected packages | Required. Testcontainers are available on Linux runners. |
| migration-check | `prisma migrate diff` against `main`, applied to a scratch database seeded with the previous schema. A **destructive-change detector** (drop/rename column or table, type narrowing, NOT NULL without default) fails unless the PR carries the `migration:contract` label **and** an Agent 06 approval. | Required when `packages/db` changes |
| security | Semgrep (SAST rules incl. a custom rule against `javascript:` URL sinks), OSV-Scanner (SCA), licence check | New high or critical findings fail the build |
| build | `turbo build` (Next.js apps, api, worker, packages) | Required |
| contract | Generate OpenAPI from zod; `openapi-diff` against `main`'s spec; a breaking change inside `/v1` fails the check | Required when `packages/contracts` or `apps/api` changes |
| component + visual | Playwright component tests; `toHaveScreenshot` against committed baselines | Diffs need explicit approval (baseline update commit) |
| image-build | `docker buildx` for api and worker (no push on PR); Trivy scan of the image | Required when api or worker changes |
| lighthouse + e2e smoke | On the preview URL: Lighthouse CI budgets (`PERFORMANCE_AND_LOAD_TESTS.md` §6), Playwright smoke (sign in, create event, guest open, RSVP), axe | Required for UI-affecting PRs |

**Required checks for merge to `main`:**

- static, unit + property, integration, build;
- migration-check, contract, security, visual, lighthouse + e2e smoke (each when its area is affected);
- one approval from the owning agent, plus cross-cutting reviewers per CODEOWNERS: 02 contracts, 06 migrations, 08 money, 10 security-sensitive paths.

## 3. Caching

| Cache | Mechanism |
|---|---|
| pnpm store | `actions/setup-node` pnpm cache keyed by lockfile hash |
| Turborepo | Remote cache (Vercel remote cache, or a self-hosted cache backed by object storage), signed artefacts |
| Playwright browsers | Cache keyed by Playwright version |
| Docker layers | `type=gha` buildx cache |
| Prisma engines / client | Generated per build; cached with the pnpm store |

## 4. Preview environments

- **web and admin:** a Vercel preview per PR (or an OpenNext preview).
- **Database:** an ephemeral database branch per PR (Supabase branching or the equivalent) seeded with synthetic fixtures. It is destroyed when the PR closes, and has no production data (`TEST_STRATEGY.md` §5).
- **api (default):** previews point at the shared `test` API.
- **api (`preview:full`):** an api + worker preview revision (container platform revision with a traffic tag) is deployed against the branch database.
- **Providers:** previews use provider **test keys** only. Webhook URLs for previews point at a webhook relay keyed by preview ID.
- **Teardown:** a nightly job deletes orphaned previews older than 72 hours.

## 5. Image build, sign, scan

On `release.yml`:

1. `docker buildx build` for api and worker. Base: `node:24-bookworm-slim`. Multi-stage, non-root user, `HEALTHCHECK`.
2. SBOM with Syft (SPDX JSON), attached to the image.
3. Sign with Sigstore cosign (keyless, GitHub OIDC). The deploy step verifies the signature before rollout.
4. Trivy scan. Critical CVEs with a fix available block the release (NFR-SE-08). Exceptions are recorded with an expiry in `docs/security/CVE_EXCEPTIONS.md`.
5. Push to the registry (GHCR or the cloud registry) tagged with the git SHA and the release tag. The same digest is promoted to production.

## 6. Migration step (separate from code)

Migrations never run at container start. The current Katha entrypoint runs `prisma db push` on boot, which is removed in the migration (Bible §8, ADR-016).

1. **Expand** (additive) migrations run as their own job **before** the code deploy:
   - `prisma migrate deploy` with a dedicated `migrator` database role;
   - a lock timeout (`SET lock_timeout = '5s'`) and a statement timeout;
   - large backfills run as idempotent, batched worker jobs, not in the migration.
2. The new code is deployed. It works with both the old and new schema.
3. **Contract** (destructive) migrations ship in a **later** release, only after:
   - the old code is fully retired;
   - backfill is verified;
   - a fresh PITR restore point is noted;
   - Agent 06 has approved.
4. Production migrations are rehearsed first on a staging copy restored from staging PITR. Duration and locks are recorded in the release notes.

## 7. Production rollout (`promote.yml`)

1. **Pre-flight:** release checklist signed (`docs/deployment/RELEASE_PROCESS.md` §4); image signatures verified; an error-budget check (no release if the fast-burn alert is active, unless it is a hotfix).
2. Expand migrations (§6).
3. **worker:** deploy the new revision with consumers draining (graceful shutdown ≤ 60 s; jobs are idempotent).
4. **api canary:** the new revision takes 10% of traffic (or 1 of N instances) for 15 min. Automated analysis compares it against the stable revision (§8).
5. **api full rollout:** 50%, then 100%, with 5 min holds.
6. **web/admin:** promote the already-built preview or production deployment (atomic switch, instant rollback available).
7. **Feature exposure:** new user-facing behaviour stays behind flags and is ramped separately (ADR-012), so deploy ≠ release.
8. **Post-deploy verification:** synthetic checks run immediately and every 5 min for 1 hour (guest open, RSVP, quote, checkout in test mode via an internal test merchant account if available, admin login with MFA test identity).

## 8. Automatic rollback triggers

During the canary and for 60 min after full rollout, any one of these triggers an automatic traffic shift back to the previous revision and pages on-call:

| Signal | Threshold |
|---|---|
| 5xx rate on the canary vs stable | > 1% absolute and > 2× stable, for 5 min |
| `guest-view` error rate | > 0.5% for 5 min |
| p95 latency vs stable (guest-view, RSVP, quote) | > 2× stable for 10 min |
| SLO fast burn (any NFR-AV surface) | burn rate > 14.4 over 5 min and 1 h windows |
| Payment order-creation failures | > 5% for 5 min, or success rate drop > 20% vs the same hour over 7 days |
| Webhook processing failures | > 1% for 5 min, or webhook lag > 60 s |
| Worker DLQ growth | > 50 new messages in 10 min on any queue |
| Health check | 2 consecutive failures on > 20% of new instances |

**Rollback mechanics:**

- Container platform: route traffic back to the previous revision.
- Vercel or OpenNext: instant rollback to the previous deployment.
- Database: expand-only migrations make code rollback safe. Migrations are never rolled back automatically.
- A bad contract migration follows runbook RB-10 (`docs/operations/RUNBOOKS.md`).

## 9. Environment protection

| Environment | Who deploys | Gate |
|---|---|---|
| test (CI) | CI | none |
| preview | CI | none |
| staging | CI on merge to `main` | All required checks green |
| production | `promote.yml` | Required reviewers: Agent 00 (orchestrator approval) + the business-owner delegate for releases flagged `customer-visible`; Agent 10 for security-gated changes; change freeze windows on peak auspicious dates (configurable calendar) |

CI authenticates to clouds via OIDC with environment-scoped roles. There are no long-lived deploy keys.
