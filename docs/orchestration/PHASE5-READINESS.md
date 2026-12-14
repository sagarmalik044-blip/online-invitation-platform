# Phase 5 readiness: toolchain, repository layout and test stack

| | |
|---|---|
| Owner | ih-architect (baseline keeper) · card `t_7bff5eb0` (P5-A) |
| Status | **Plan only.** Nothing in this file is a decision. A decision exists only in `docs/orchestration/OWNER_DECISIONS.md` or `docs/decisions/ADR-*`; this file quotes those and marks what is still open. |
| Written | 2026-12-08. Docs only: no product code, no installs, no commits, and `prototype/web` is not moved or edited. |
| Scope | The real product, Phase 5 (Bible §25.1 "Foundation"). Phases 1–4 (documents + the checked prototype) are unaffected. |
| Reading guide | **DECIDED** = an owner row or an ADR decides it, cited. **PROPOSED** = documented engineering default, reversible (Bible "How to read this document": PROPOSED = engineering default, reversible, documented). **UNDECIDED — owner** = the baseline is silent; the exact question is in §6 and must be answered by the owner through ih-chief. |

## 0. What was verified for this plan (evidence log)

All commands were run on 2026-12-08 in `C:\Users\sagar\Downloads\New folder`.

| Check | Command | Result |
|---|---|---|
| Repository state | `git rev-parse --short HEAD` | `70c89ea`; working tree has the known F-005/F-006 items only (24 ` D` under `.opencode/skills/`, untracked `CLAUDE.md`, `token-saving-mods/`, `.hermes.md`) |
| Cross-reference check | `python -I tools/xref_check.py` | **PASS, 0 errors** (5 pre-existing WARN in `.hermes.md` and `token-saving-mods/`, 13 INFO) |
| Local toolchain | `node --version`; `pnpm --version` | `v24.13.1`; `10.29.2` (matches PROJECT_STATE "Node 24.13.1, pnpm 10.29") |
| Prototype test assets | `ls prototype/web/scripts/qa` and `prototype/web/package.json` | `playwright-core 1.65.1`, `axe-core 4.14.1`, no Vitest/Jest/Testcontainers/k6; 44 `.mjs` QA scripts, 41 of them driving Playwright through `scripts/harness/lib/browser.mjs` |
| Package versions | `npm view <pkg> version` (batch, 2026-12-08) | see §2 |
| Binary versions | GitHub `releases/latest` API (2026-12-08) | see §2 |
| Workspace probe | pnpm 10.29.2, scratch dir in `$TMPDIR`: a root `pnpm-workspace.yaml` (`apps/*`) plus a nested package that is **not** a member; `pnpm run hi` inside it and `pnpm --dir proto/web run hi` from the root | both exit 0 → a root workspace does not stop `pnpm --dir prototype/web …` from resolving (probe ran a plain script, not a full install/build) |

Not done in this card, and not claimed: no build, no `checks.mjs` run, no scorecard re-measure. The last measured state is TEAM_MEMORY's S0 check (`pnpm --dir prototype/web build` PASS; `node scripts/qa/checks.mjs` 10/10; homepage first load 198.0 KB/200).

---

## 1. Layer → decision

The source column names the file and the row/section that decides. Where the deciding text is a Draft detail document rather than an ADR, the class says PROPOSED.

| # | Layer | Decision | Class | Source |
|---|---|---|---|---|
| 1 | Runtime | Node.js 24 LTS, one language (TypeScript `strict`) across every deployable | DECIDED | ADR-001 concern table row "Runtime \| Node.js LTS \| 24.x"; ADR-001 rule 3; `DEVELOPMENT_STANDARDS.md` §4 |
| 2 | Frontend framework | Next.js 16 App Router, React 19, Tailwind CSS 4 | DECIDED | ADR-001 concern table; Bible §10; `FRONTEND_ARCHITECTURE.md` §1 |
| 3 | API framework | Hono + `@hono/zod-openapi` on `/v1`, REST, OpenAPI 3.1 generated from zod | DECIDED | ADR-001 concern table ("Hono + @hono/zod-openapi \| 4.x / 1.x"); Bible §9 |
| 4 | Contracts | zod schemas → OpenAPI → typed client used by both frontends; additive changes only inside `/v1` | DECIDED | Bible §9 "Contracts first"; ADR-001 |
| 5 | Database | PostgreSQL 17+, Prisma ORM 7, `prisma migrate` only, expand/contract | DECIDED | ADR-001 concern table; Bible §8; `CI_CD.md` §6 |
| 6 | Tenant isolation | Policy layer primary, Postgres RLS defence in depth, `SET LOCAL app.tenant_id` per transaction, **spike first** | DECIDED | ADR-005 §4 and Amendment 1; `KERNEL.md` §2 |
| 7 | Queue and cache | Redis-compatible store (Valkey 8) + BullMQ; transactional outbox → queue; DLQ everywhere | DECIDED | ADR-001 concern table; ADR-004 §4; ADR-013 Amendment 1; Bible §11 |
| 8 | Auth | Better Auth mounted in `apps/api`; customer realm email+password/ magic link + Facebook at launch; staff TOTP/passkey; phone OTP and Google as admin toggles | DECIDED | ADR-014 §1–2 and Amendment 2; L-15 |
| 9 | Payments | Cashfree primary, Razorpay secondary (warm), PayU optional; all behind `PaymentProvider`; one-click switch | DECIDED | OD-23; ADR-007 Amendment 3; Bible §14 |
| 10 | Payouts | Cashfree Payouts (RazorpayX fallback), AUTO/MANUAL, proof bundle | DECIDED | ADR-020 §4; Bible §14 |
| 11 | Edge cache / CDN / WAF | Cloudflare in front of every hostname; guest shell cached behind a small Worker at `/_shell/{slug}/v{n}` with KV version map (ADR-002 A5); Tunnel-only origin | DECIDED | OD-20; ADR-013 Amendment 3; ADR-002 Amendment 5; `INFRASTRUCTURE.md` §2–3 |
| 12 | Object storage | Cloudflare R2 (quarantine/originals/derivatives), signed URLs; nightly originals copy to S3 `ap-south-1` | DECIDED | ADR-010 §1; ADR-013 Amendment 3; `INFRASTRUCTURE.md` §3 |
| 13 | Deployment shape | One Oracle Always Free Ampere A1 (arm64) VM, Docker Compose, multi-arch images, Cloudflare Tunnel | DECIDED | OD-20 (final); ADR-013 Amendment 3; `INFRASTRUCTURE.md` §2 |
| 14 | Observability (protocol) | OpenTelemetry traces/metrics/logs, `X-Request-Id` end to end, OTLP exporter | DECIDED | ADR-013 concern table ("Observability"); Bible §18; `OBSERVABILITY.md` §1 |
| 15 | Observability (vendors, near-free) | Grafana Cloud Free (metrics/logs/traces) + Sentry Developer + Better Stack Free | PROPOSED | `INFRASTRUCTURE.md` §3; `OBSERVABILITY.md` §0 (reversible: OTel exporter config only) |
| 16 | On-call paging | Free tiers cannot be assumed to phone two people; fallback Better Stack Responder at $29/month | **UNDECIDED — owner** | `OBSERVABILITY.md` §0 ("If no free tier can phone both people, use Better Stack Responder ($29/month)"); go-live gate needs a tested page to both people. **Q-P5-4** |
| 17 | IaC | Terraform/OpenTofu, neutral module interfaces, remote state in S3 `ap-south-1` | DECIDED | ADR-013; Bible §18; `INFRASTRUCTURE.md` §7 |
| 18 | CI/CD | GitHub Actions pipeline as designed (install → lint → typecheck → boundary → unit → integration → build → contract → e2e → security → image), multi-arch images, GHCR, cosign | DECIDED (design) | Bible §20; `CI_CD.md` §1–2 (Draft v0.2); `DEVELOPMENT_STANDARDS.md` §14 |
| 19 | CI host account | Private GitHub repository with Actions, environments `staging`/`production`, GHCR | **Owner action** (account) | `CI_CD.md` §1 note ("assumes a GitHub repository exists (B-01)"); `SECURITY_CONTROLS.md` SC-91 (GitHub console); TEAM_MEMORY waiting list |
| 20 | Secrets | Doppler (dev/test/staging/production environments), never in images or repo | PROPOSED | ADR-013 concern table ("provider secrets + Doppler/Infisical"); `INFRASTRUCTURE.md` §3, §6 |
| 21 | Email | `EmailProvider` port; near-free pick Amazon SES Mumbai, Resend as fallback | PROPOSED (pick) / DECIDED (port) | Bible §7.1 ("email (Resend/SES)"); ADR-006; `INFRASTRUCTURE.md` §3 |
| 22 | AI gateway | Provider adapters, default Anthropic Claude, model IDs in config, zod structured output, human-in-the-loop | DECIDED | ADR-011 §1–9; Bible §12 |
| 23 | AI spending cap | No cap recorded; the project is waiting on "the model-API spending limit" | **UNDECIDED — owner** | TEAM_MEMORY "Waiting on the owner"; ADR-011 §8 requires quotas. **Q-P5-3** |
| 24 | PAN / bank / UPI verification provider | Only the `VerificationProvider` port is decided; **no vendor is named anywhere** | **UNDECIDED — owner** | ADR-020 §3 requires PAN validity + holder-name match + penny-drop/VPA; `SYSTEM_ARCHITECTURE.md` §3 "Provider ports" names the port, not the vendor. **Q-P5-1** |
| 25 | CSAM hash-list provider | Required (upload scan), provider unnamed, counsel pending ⚖ | **UNDECIDED — owner** | ADR-010 Amendment 2; ADR-009; Bible §23. **Q-P5-2** |
| 26 | Analytics | First-party pipeline, separate Postgres analytics DB, catalogue-governed events, no third-party product analytics in R1 | DECIDED | ADR-012 and Amendment 1–2; OD-19; Bible §15 |
| 27 | Feature management | In-house flags behind the OpenFeature interface; versioned business config separate | DECIDED | ADR-012 "Decision: feature management" §1–5; Bible §22 |
| 28 | 3D / motion | three.js + React Three Fiber + drei, GSAP/Motion, tier selection, budgets | DECIDED | ADR-001 concern table; ADR-015 §2–5; Bible §17 |
| 29 | Hostnames and link format | `invitationhub.store`, `invite.invitationhub.store/{event-slug}/{token}`, `admin.invitationhub.site`, `partners.invitationhub.site`, `/i/{token}` alias | DECIDED | OD-11, OD-11a; ADR-002 Amendment 4 |
| 30 | Domain registration | OD-11 fixes the names; **no file records that the domains are registered or where their nameservers point** | **Owner action + question** | OD-11; `HOSTING_COMPARISON.md` §9.8.1 risk 10 ("registrar auto-renew with two payment methods"); SC-91 lists "domain registrar". **Q-P5-5** |

Engineering defaults that the baseline fixes but that do not change a decision (record them at scaffold, not as ADRs):

- **Hono major.** ADR-001 says 4.x; npm carries **5.0.0** today. Pin 4.x in the scaffold; a 5.x move is an ADR-001 amendment (change control), never a silent version bump. `@hono/zod-openapi` 1.6.4 is inside the ADR's 1.x.
- **Prisma version.** `@prisma/client` 7.10.1 is the stable 7.x; the `prisma` CLI on npm is `8.0.0-rc.41` (a release candidate). Pin **7.10.1** (the version T-036 already validated the draft schema on) and wait for 8.0 stable.
- **TypeScript.** No version in ADR-001. The prototype pins 6.0.3; npm latest is 7.0.2. Match the prototype (6.0.3) at scaffold and record the pin; upgrades come through Renovate (ADR-001 last line).
- **Node/pnpm.** 24.13.1 / 10.29.2 are the verified local versions; pin both in the repo (`engines`, `packageManager`).

---

## 2. Test stack per layer, with tool and version

Versions are **what the registries returned on 2026-12-08** (`npm view <pkg> version`; GitHub `releases/latest`). ADR-001 says "Versions are pinned in lockfiles at Phase 5 and upgraded through Renovate pull requests", so these are the pins to write at scaffold, not a permanent choice.

| Layer (Bible §19 / `TEST_STRATEGY.md` §2) | Tool and version (2026-12-08) | Gate it feeds | Exists in `prototype/web/scripts/qa` today? |
|---|---|---|---|
| Static, types, boundaries | TypeScript **6.0.3** (`tsc --noEmit`), ESLint **10.16.0**, Prettier **3.10.2**, dependency-cruiser **18.9.0**, gitleaks **8.30.1** | every PR | **Partly**: `tsc -b` inside the build (`checks.mjs` F03); a faith-neutral symbol scan (A08) and a content/claims scan (F04); no ESLint, no dependency-cruiser, no secret scan |
| Unit | Vitest **5.1.2**, `@vitest/coverage-v8` **5.1.2** | every PR | **No** (the prototype has no unit tests) |
| Property (money, tokens, state machines) | fast-check **4.11.0** with Vitest **5.1.2** | every PR | **No** |
| Integration (module + Postgres + Valkey, outbox, RLS) | Vitest **5.1.2** + `@testcontainers/postgresql` **12.2.2**, images `postgres:17`, `valkey/valkey:8`; native Postgres 17 + Memurai/WSL2 Valkey locally (no Docker on this machine, `ENVIRONMENTS.md` §3) | every PR (affected modules) | **No** (no server, no DB in the prototype) |
| Contract | zod **4.6.7** + `@hono/zod-openapi` **1.6.4** generating OpenAPI; `openapi-diff` **0.24.1** against `main`; typed-client compile test | every PR touching contracts or API | **No** |
| Component (UI primitives, template-runtime) | Vitest **5.1.2** + `@testing-library/react` **16.3.3** | every PR touching UI | **No** |
| E2E (UJ-01..12, mobile emulation, WebKit) | `@playwright/test` **1.65.2** | pre-merge smoke; full nightly + per release | **Partly**: 41 of the 44 QA scripts drive `playwright-core` **1.65.1** (`site.mjs`, `market.mjs`, `buy-check.mjs`, `studio-check.mjs`, `admin-check.mjs`, `portal-check.mjs`, `invite-check.mjs`, `photos-check.mjs`, `qr-check.mjs`, `xlsx-check.mjs`, `music-check.mjs`, `inapp-check.mjs`, `scene-check.mjs`, `languages-check.mjs` among them), but there is **no test runner and no UJ suite**; the scripts are the design reference, not reusable code (ADR-017) |
| Accessibility | `@axe-core/playwright` **4.14.1** (axe-core **4.14.1**) | every PR (gated routes); manual screen-reader passes per release | **Exists as scripts**: `a11y-check.mjs`, `contrast-rendered.mjs`, `invite-contrast.mjs`, `market-contrast.mjs`, `colour-blind.mjs` (axe **4.14.1**) |
| Visual regression | Playwright `toHaveScreenshot` **1.65.2**, committed baselines | every PR touching UI | **Partly**: screenshot capture and framing checks (`invite-shots.mjs`, `audit-visual.mjs`, `home-sweep.mjs`, `home-frames.mjs`, `hero-frame-sizes.mjs`, `menu-sizes.mjs`, `header-fit.mjs`), but **no committed baselines and no diff gate** |
| Load (LT-NF now, LT-01..06 later) | k6 **v2.4.0** (Grafana k6, OSS binary or Cloud free tier) | release candidates; before go-live and capacity claims | **No for HTTP load**: the prototype measures frame pacing (`scripts/harness/measure.mjs`, `sharpness.mjs`, `home-frames.mjs`) — useful method, wrong layer |
| DB / RLS / authorization matrix | Vitest **5.1.2** table tests on `postgres:17` with the real policies; generated role × action × ownership matrix (own / other tenant / other event) + IDOR probes | every PR touching `policy.ts`; full matrix nightly | **No** |
| Migration | Prisma CLI **7.10.1** (`prisma validate`, `prisma migrate diff`, `migrate deploy`), custom destructive-change detector in `ci.yml` | every PR touching `packages/db` | **No** (the draft schema is validated by hand today; `schema.draft.prisma`) |
| Security | Semgrep **1.188.0** (SAST), OSV-Scanner **2.7.1** (SCA), Trivy **0.77.0** (both architectures), OWASP ZAP **2.17.1** (DAST on staging), gitleaks **8.30.1**, Syft **1.57.2** (SBOM) + cosign **3.1.6** (signing) | PR (SAST/SCA), nightly (DAST), before go-live (pen test, port scan) | **Partly, different purpose**: licence and asset checks (`register.mjs` A10, `ASSET-MANIFEST.md`) and the content scans; no SAST/SCA/DAST |
| Performance budgets (lab) | `@lhci/cli` **0.16.1** (Lighthouse CI, mobile emulation, per-route budgets) | every PR touching UI | **Partly**: the first-load JS budget is measured inside `checks.mjs` (F03, 198.0 KB / 200 KB, TEAM_MEMORY S0); a full Lighthouse runner is new |
| Template QA (system-run, L-6/ADR-003 A1) | Playwright **1.65.2** render harness + `@lhci/cli` **0.16.1** + asset-size and licence checks | every template submission (publishing gate) | **Pattern exists**: the prototype's market/studio/invite scripts and asset manifest checks are the working method; the product harness is new code |
| Recovery | pgBackRest **2.60.1** restore test + ledger invariant query | nightly, monthly, quarterly | **No** |

**Test layers that the prototype proves and the product must keep.** The prototype's QA is a *measurement* culture, not a unit-test culture: `checks.mjs` (A01/A03/A08/F03/F04, 10 checks), the motion harness (`scripts/harness/measure.mjs`, `compare.mjs`, `analyze.mjs`), and per-area scripts. When the product is built, port the *method* (budget numbers, contrast checks, in-app-browser profiles, frame sampler) — not the code (ADR-017). `scripts/qa/run/perf.sh` and `scripts/qa/run/regression.sh` document the run discipline (one browser at a time) that the product's CI must reproduce in workers.

Coverage targets are already fixed and are not restated here: money/rules ≥ 95 % branch with property tests, other modules ≥ 80 % lines with 100 % of `policy.ts` branches, template-runtime ≥ 85 % lines, decision-branch 100 % for `risk`, `trust-safety`, gateway routing and payout verification (`TEST_STRATEGY.md` §3).

---

## 3. Monorepo layout that keeps the prototype working

The baseline layout is `ADR-001` + `DEVELOPMENT_STANDARDS.md` §1. The prototype stays exactly where it is (`prototype/web`, own `package.json` + `pnpm-lock.yaml`); the product is a **new** tree at the repository root (Bible §25.1: "the new monorepo scaffold, fresh code, no migration").

```
/                      root: package.json, pnpm-workspace.yaml, turbo.json, tsconfig.base.json, .npmrc
  apps/
    web/               Next.js 16: marketing, marketplace, dashboard, studio, guest runtime (host-routed)
    admin/             Next.js 16: staff realm (/admin) and partner realm (/partner), one build
    api/               Hono /v1, Better Auth, policy, packages/core modules
    worker/            BullMQ consumers, outbox relay, schedulers
  packages/
    core/              kernel/ + modules/<module>/ (index, contracts, events, policy, service, repo, tests)
    db/                prisma/schema.prisma, migrations/, seeds/, rls/
    contracts/         zod schemas, error registry, event contracts, OpenAPI build, typed client
    ui/                design tokens + accessible primitives
    template-runtime/  schema, validator, renderer, section registry
    analytics-client/  consent-aware event SDK
    config/            tsconfig/eslint/prettier/tailwind presets, dependency-cruiser, config-registry
  infra/               OpenTofu modules + envs (oci_a1, lightsail, cloudflare, compose), policies
  tests/               e2e (Playwright), contract, load (k6), fixtures, spikes/
  prototype/           UNCHANGED — Phase 4 design reference (L-39: incomplete)
```

Rules that keep the prototype safe:

1. `pnpm-workspace.yaml` lists `apps/*`, `packages/*`, `tests` and nothing else. `prototype/` is deliberately not a workspace member.
2. The scaffold card must prove, before it merges, that the prototype is untouched and still green: `git status --short prototype/` shows no change made by the product work; in the `.claude/worktrees/invitationhub-marketing-prototype-d523db` worktree (the only one with `node_modules`, TEAM_MEMORY F-002) `pnpm --dir prototype/web build` PASS and `node scripts/qa/checks.mjs` 10/10. Note: at the time of writing, `prototype/web/qa/TEST-PLAN.md` is untracked and belongs to card `t_ed5cf108` (ih-qa), not to this plan; a concurrent card's file must not be read as a product change or as damage.
3. The root `.gitignore` continues to ignore `node_modules`, builds and `.env`; product and prototype must not share a lockfile.
4. Root `package.json` scripts never `cd` into `prototype/`; the prototype keeps its own scripts (`dev`, `build`, `preview`).
5. Evidence for the workspace rule: the pnpm 10.29.2 probe in §0 (a nested non-member package still runs from inside, and via `pnpm --dir` from the workspace root). The scaffold card repeats that probe on the real tree with a real build.

---

## 4. Accounts and keys: what the owner must create, and what can be spiked without them

### 4.1 Owner accounts (accounts, keys and money are always the owner's — `REMAINING-WORK.md` §1 row 8)

| # | Account / key | Required by | Unblocks | Notes |
|---|---|---|---|---|
| A1 | Private GitHub repository (+ owner/org, branch protection, environments `staging`/`production`) | `CI_CD.md` §1; SC-91 | CI (P5-13), GHCR images, deploy secrets | The local git repo has **no remote** today |
| A2 | Oracle Cloud tenancy upgraded to **Pay-As-You-Go**, home region Mumbai or Hyderabad, budget alert at ₹1 | OD-20 (final); ADR-013 A3; `HOSTING_COMPARISON.md` §9.10.6 item 1 | P5-14/P5-15/P5-16 (VM, pgBackRest repo1) | Home region is fixed at signup |
| A3 | Cloudflare account with **both zones** (`invitationhub.store` Pro, `invitationhub.site` Free), Tunnel, Turnstile, R2 buckets | OD-20; ADR-002 A4/A5; `INFRASTRUCTURE.md` §3 | P5-02 edge measurements, P5-14, all DNS | Also confirm domain registration (§6 Q-P5-5) |
| A4 | Second AWS account (separate from anything personal) for S3 `ap-south-1` backup repo2 and SES Mumbai | ADR-013 A3 safeguard 2; `INFRASTRUCTURE.md` §3, §6; SC-91 "AWS (backup account)" | P5-16 (two-repository backup), email | Covered by the approved ≈ ₹3k budget (≈ $1 repo2 + ≈ $2 SES, `HOSTING_COMPARISON.md` §9.10.5) |
| A5 | OCI Object Storage bucket + scoped key (repo1) | `INFRASTRUCTURE.md` §6 | P5-16 | Comes with A2 |
| A6 | Doppler account (free) | `INFRASTRUCTURE.md` §3, §6 | all environments | 3 users, 4 environments |
| A7 | Grafana Cloud Free, Sentry Developer, Better Stack Free | `OBSERVABILITY.md` §0 | P5-15 | Free tiers, 14-day retention |
| A8 | Cashfree merchant account (KYC) with sandbox keys; Razorpay account in test mode | OD-23; ADR-007; `ENVIRONMENTS.md` §1 | payment cards (Phase 6); Phase 5 builds against stubs | Live keys only in production |
| A9 | Facebook developer app (Facebook Login; development mode for staging) | L-15; ADR-014 A2; `ENVIRONMENTS.md` §1 | login card in Phase 6 | App review before launch |
| A10 | Anthropic API key + agreed monthly cap | ADR-011 §1, §8 | AI import/transliteration (Phase 6) and its eval harness | Cap is open — Q-P5-3 |
| A11 | PAN/bank/UPI verification provider account | ADR-020 §3 | influencer verification (Phase 6) | Vendor open — Q-P5-1 |
| A12 | CSAM hash-list provider account | ADR-010 A2; ADR-009 | gallery launch gate | Vendor open + counsel ⚖ — Q-P5-2 |
| A13 | Google Search Console + Bing Webmaster | Bible §16 | SEO (Phase 8–9) | Not needed for Phase 5 |
| A14 | Device lab: one of each class D1–D8 (buy or borrow) | `DEVICE_AND_BROWSER_MATRIX.md` §1 | Phase 8 real-device gate | Not needed for Phase 5 |

Explicitly **not** needed for R1: the platform WhatsApp Business API and SMS/DLT (OD-14; `ADR-006` §3–4), a video service (OD-13 photos-only, L-39a open), and a third gateway (PayU only with a signed 0 % quote, OD-23).

**Gap found against TEAM_MEMORY.** The recorded waiting list names Oracle Cloud, Cloudflare, Cashfree/Razorpay sandbox and a private GitHub repo. It does **not** name A4 (AWS backup account), A6–A7 (Doppler, Grafana/Sentry/Better Stack), A9 (Facebook app), A10 (AI key/cap), A11–A12 (verification and CSAM providers) or the domain-registration check. ih-chief should add them; SC-91 already assumes most of these consoles exist.

### 4.2 What can be spiked locally without any account

| Spike / build | Works with | Needs an account only for |
|---|---|---|
| Prisma 7 + RLS (P5-01) | Native Postgres 17 on Windows (`ENVIRONMENTS.md` §3); migrations + `SET LOCAL` + policy tests | nothing |
| Kernel, outbox, queue (P5-05/P5-07) | Native Postgres + Memurai or Valkey in WSL2; BullMQ | nothing |
| API/contracts/auth email+password (P5-06/P5-08) | Local Node, native Postgres/Valkey; Facebook login stubbed | Facebook app for the real OAuth path |
| Policy matrix, flags, ledger (P5-09/P5-10/P5-11) | Local everything | nothing |
| Payment adapters | `pnpm dev:stubs` (Cashfree, Razorpay, PayU, payout, UPI/PAN, email capture, AI fixtures — `ENVIRONMENTS.md` §3) | sandbox keys for the real test-mode run |
| Guest-shell mapping logic (P5-02) | Workers emulator locally; unit tests for the mapping and KV semantics | real cache/stale-if-error/CPU numbers (Cloudflare zone) |
| CI workflow files | The same commands run locally; `act` not installed | the actual gate (GitHub) |
| Observability wiring | OTel with console exporter | hosted dashboards/alerts |
| Backup/restore harness | `pg_dump`/restore into a scratch database | the timed drill on the VM and repo1/repo2 |

Local constraint to remember: **Docker is not installed** on this machine (ADR-013 context; PROJECT_STATE). Integration tests therefore use native Postgres 17 and Memurai/WSL2 Valkey locally and Testcontainers only in CI (`ENVIRONMENTS.md` §3).

---

## 5. Phase 5 work packages, in dependency order

Bible §25.1 fixes the order of the first two: "**First ticket: Prisma 7 + RLS spike** (ADR-005 A1). Then the new monorepo scaffold (fresh code, no migration) …". The exit is "Hello module through CI to staging; empty-DB restore drill passes". Each package below is one card, with the runnable acceptance check that closes it. Owners are team bots (TEAM_MEMORY roster).

| ID | Card (one card each) | Owner bot | Depends on | Acceptance check (runnable) |
|---|---|---|---|---|
| P5-01 | **Prisma 7 + RLS spike** (ADR-005 A1) — throwaway project under `tests/spikes/prisma-rls/`, not product code | ih-db | none | Report with pasted output: (1) Prisma **7.10.1** client opens a transaction and sets `app.tenant_id`/`app.actor_id` via `SET LOCAL`; (2) a cross-tenant `findMany` **and** a raw `SELECT` without a WHERE return 0 rows; (3) no tenant bleed after the connection returns to the pool; (4) go/no-go for ADR-005 §4 recorded (fallback path in ADR-005 A1 if no-go). Timebox 2 days |
| P5-02 | **Guest-shell edge-cache spike** (ADR-002 A5) — `tests/spikes/guest-shell/` | ih-devops | none (Cloudflare zone for the edge numbers: A3) | Worker maps `/{slug}/{token}` → `/_shell/{slug}/v{n}` from KV; tests show the token is never a cache key and never logged, and `Cookie` is stripped; with the origin forced to 5xx the cached shell is served (`stale-if-error`) — numbers recorded; CPU/wall inside Workers limits (A5 point 4 answered). Report + measurement, not a claim |
| P5-03 | **Monorepo scaffold** — root workspace, empty apps/packages, Turbo, tsconfig/eslint/dependency-cruiser presets, `config:check` stub | ih-devops (layout signed by ih-architect) | P5-01; P5-02 optional | `pnpm install --frozen-lockfile` clean; `pnpm turbo typecheck lint test` green on the skeleton; one deliberately forbidden import fails dependency-cruiser; **prototype proof**: `git status --short prototype/` empty, and in the d523db worktree `pnpm --dir prototype/web build` PASS + `node scripts/qa/checks.mjs` 10/10 |
| P5-04 | **Database schema v0**† — foundation tables only (tenants, workspaces, memberships, users + Better Auth tables, platform_settings, feature_flags/flag_versions, audit_log, outbox, idempotency_keys, processed_events), migrations, seeds | ih-db | P5-03 | `prisma migrate deploy` on an empty `postgres:17` passes; `prisma validate` passes on CLI 7.10.1; `prisma migrate diff` is empty against the schema; the destructive-change detector fails a `DROP COLUMN` migration (proof in CI) |
| P5-05 | **Kernel** — ids (UUIDv7), context, Result/AppError + error registry, clock, money, idempotency store, outbox, state-machine helper | ih-api | P5-04 | Property test: `money.allocate` sums to gross over 10 000 random cases (fast-check); lint bans `new Date()` in modules; idempotency replay returns the stored response and a reused key with a different body gets `409`; integration: outbox row and state change commit in one transaction, the relay publishes exactly once, a duplicate consumer is a no-op, an unpublished row older than 60 s raises the AL-06 metric |
| P5-06 | **API skeleton + contracts** — Hono `/v1`, zod 4 → OpenAPI 3.1, typed client generation, error mapping, `X-Request-Id`, `/health`, `/ready` | ih-api | P5-04, P5-05 | `openapi-diff` runs against `main` and passes on an additive change, fails a breaking one; error body matches Bible §9 `{error:{code,message,details?,requestId}}`; `/health` is process-only, `/ready` checks DB/Valkey/queue and nothing external (`ENVIRONMENTS.md` §4) |
| P5-07 | **Worker skeleton** — BullMQ queues, outbox relay, DLQ, graceful shutdown, schedulers | ih-devops | P5-05 | One job round-trips through outbox → queue → consumer; a poison job lands in the DLQ with a metric and an alert; shutdown drains in ≤ 60 s (`CI_CD.md` §7 step 4); re-running a consumer does not double-apply |
| P5-08 | **Auth**‡ — Better Auth in `apps/api`, customer realm email+password (argon2id) and magic link, session revoke, `__Host-` cookie | ih-api | P5-06 | E2E signup → login → protected call → logout passes; cookie flags asserted (`__Host-`, HttpOnly, Secure, SameSite=Lax, no `Domain`); revoke-all kills the session; login/OTP rate limits fail closed when Valkey is down; generic errors do not reveal account existence; phone OTP and Google absent (L-15) |
| P5-09 | **Policy engine + authorization matrix** | ih-api (verified by ih-quality) | P5-08 | A generated matrix test enumerates role × action × ownership (own / other tenant / other event) and runs in CI when a `policy.ts` changes; a deliberately wrong rule fails it; a stub proves `events.suspend` is denied to every `system`/job actor (L-18) |
| P5-10 | **Flags + config registry** — OpenFeature-compatible client, `flag_versions` cache, `pnpm config:check` | ih-api | P5-04 | Flag evaluation falls back to the declared safe value when evaluation fails; `config:check` fails on an unregistered key and on a literal user-facing string (proof: one failing run pasted); every seed default exists |
| P5-11 | **Ledger core** — double-entry tables, deferred balance trigger, append-only grants, reversing journals, property tests | ih-db (+ ih-api review) | P5-04, P5-05 | A journal with Σ DR ≠ Σ CR is refused by the trigger; `UPDATE`/`DELETE` on entries fail by grant and by trigger; the only correction path is a reversing journal; property tests pass on splits and rounding (`kernel/money`) |
| P5-12 | **Test harness baseline** — Vitest projects (unit/integration), Playwright UJ smoke skeleton, axe, visual baselines, Lighthouse CI, k6 script stub, template-QA harness skeleton | ih-qa | P5-03 | Each layer runs once and writes a report: `vitest run` unit+integration (real Postgres), one Playwright smoke (create event → guest open → RSVP against the skeleton), axe with 0 serious/critical, one visual baseline diff, Lighthouse CI on one route, one 30 s k6 run against the local stack; all wired as `pnpm test:*` scripts |
| P5-13 | **CI pipeline + security gates** — `ci.yml` stages, multi-arch image build, Trivy, cosign, gitleaks, Semgrep, OSV, contract diff | ih-devops | P5-03, P5-12, **A1** | Required checks green on a PR; a planted secret fails gitleaks; a breaking contract change fails; a high-severity dependency finding fails; arm64 + amd64 images build and the arm64 smoke answers `/health`, one guest-view and one RSVP (`CI_CD.md` §2 "arm64 smoke") |
| P5-14 | **Environments + IaC skeleton** — OpenTofu modules (`dns_edge`, `tunnel`, `vm_host`, `compose_stack`, `postgres_selfhost`, `backup_repos`, `object_storage`, `secrets`), `envs/staging`, `envs/prod` | ih-devops | P5-13, **A1–A3, A6** | `tofu fmt -check`, `validate`, `plan` clean for staging and prod; the plan shows **no inbound ports** and a Tunnel-only origin; a staging deploy of the image from P5-13 succeeds and `/ready` passes; no secret appears in plan output |
| P5-15 | **Observability baseline** — OTel collector, exporter, dashboards and alert rules as code | ih-devops | P5-14, **A7** | One request produces a trace spanning web → api → db with the same `trace_id`; metrics exist for `/ready`, queue depth, outbox lag; dashboards load from code; one alert rule fires on a synthetic condition and pages the free-tier route |
| P5-16 | **Backup + restore drill** — pgBackRest `repo1` (OCI) + `repo2` (S3 Mumbai, separate account), nightly restore test, ledger invariants | ih-devops | P5-14, **A2, A4, A5** | `archive_timeout = 30s` set; an **empty-DB restore** completes inside the drilled RTO and the measured RPO is ≤ 60 s (OD-25); ledger invariants run after the restore; the drill is written to `docs/operations/DRILL_LOG.md` with timings |
| P5-17 | **"Hello module" through CI to staging** (Phase 5 exit) — one real module end to end (contract, policy, repo, tests, migration) | ih-api (+ ih-devops deploy) | P5-06…P5-16 | The module passes every gate (static, unit, integration, contract, authz, visual if UI, security); deployed to staging; staging smoke passes; the restore drill from P5-16 is green; ih-quality records the Phase 5 exit in the card |

† **P5-04, partly superseded by ADR-021** (ruling recorded 2026-12-08 on card `t_fd21439f`, asked for by ih-db on `t_6d82ebc2`). This row was written when the tree held only `schema.draft.prisma`; M1's `dda6e18` put the full 139-model schema in `packages/db/prisma/`. The first migration therefore carries the **whole draft schema**, not a foundation-only subset, and the **four Better Auth tables are deferred to P5-08** (they have no models yet and the parity guard rejects hand-written ones). Reason for not taking the foundation-only route: it needs a second hand-maintained subset schema and leaves `prisma migrate diff --from-migrations … --to-schema` non-empty for the whole phase, which would switch off the only automatic drift detector. The row's other acceptance items stand; `--to-schema-datamodel` no longer exists in CLI 7.10.1 (use `--to-schema`) and the diff must run where a `prisma.config.ts` loads, otherwise it prints nothing and exits 0.

‡ **P5-08 grants.** P5-08b measured that `app_api` had no privilege on the four `auth_*` tables; its E2E is green only because the test applies a fixture grant in its scratch database. The recorded ruling is **ADR-021 Amendment 1** (card `t_6c4da6fb`, AR-2): migration 003 grants `auth_session`, `auth_account` and `auth_verification` to `app_api` only, `auth_two_factor` waits for the staff-MFA card, and the four tables carry **no RLS** (stated exception). The P5-08 acceptance above therefore counts as green on the production privilege path only after migration 003 is applied and the E2E is re-run without its fixture.

Sequence: **P5-01 and P5-02 first** (Bible §25.1 and §25.3), then P5-03; then two lanes — data/API (P5-04 → P5-05 → P5-06 → P5-08 → P5-09, with P5-10/P5-11 parallel from P5-04/05) and infrastructure (P5-12 → P5-13 → P5-14 → P5-15/P5-16) — converging at P5-17. P5-13 and P5-14 cannot start without A1; P5-14/P5-16 need A2–A5.

Not in Phase 5: any R1 feature module (Phase 6, WP-1..WP-15 of Bible §25.2), the template section (INCOMPLETE, L-39), and any change to `prototype/web`.

---

## 6. UNDECIDED — the exact questions for the owner

Each question is one question, answerable in one line, and names what it blocks. Until answered, the cards that depend on it stay blocked (`kind=needs_input`); nothing is assumed.

| ID | Question (EN) | Hinglish (for the owner) | Blocks | Baseline that makes it undecided |
|---|---|---|---|---|
| Q-P5-1 | Which PAN / bank / UPI name-verification provider should we contract (for example Cashfree Verification, Razorpay, Signzy or Karza), and will you open its account? ADR-020 §3 requires PAN validity, a holder-name match and a penny-drop/VPA check, but no file names a vendor — only the `VerificationProvider` port. | PAN + bank/UPI naam-verification ke liye kaunsa provider aur uska account? Baseline me sirf port hai, vendor ka naam kahin nahi. | influencer verification and payouts (Phase 6, WP-12) | ADR-020 §3; `SYSTEM_ARCHITECTURE.md` §3 provider ports |
| Q-P5-2 | Which CSAM hash-matching provider should we use (for example the Cloudflare CSAM Scanning Tool, Microsoft PhotoDNA or Thorn), with counsel's sign-off ⚖? The upload scan is a launch requirement; no provider is named. | CSAM hash-matching provider kaunsa, aur lawyer ki approval? Photo upload scan launch ke liye zaroori hai. | gallery launch gate (Phase 6, WP-11) | ADR-010 Amendment 2; ADR-009; Bible §23 |
| Q-P5-3 | What is the monthly cap on model-API spend, and whose key is it (Anthropic Claude default per ADR-011 §1)? The team is currently waiting on the spending limit. | AI (Claude) ke API ka monthly cap kitna aur key kiska? | AI import/transliteration cards, their eval harness | ADR-011 §8; TEAM_MEMORY "Waiting on the owner" |
| Q-P5-4 | Paging: free tiers cannot be assumed to phone two people. Approve Better Stack Responder at $29/month (about ₹2.8k, on top of the ≈ ₹3k stack), or accept push/email paging only? The go-live gate requires a tested page to both on-call people. | On-call paging: $29/month Better Stack approve karein, ya sirf push/email? Go-live gate me dono logon tak tested page chahiye. | go-live gate (Phase 9–10), not the scaffold | `OBSERVABILITY.md` §0 (offers the paid fallback but records no decision) |
| Q-P5-5 | Are `invitationhub.store` and `invitationhub.site` already registered, at which registrar, and are the nameservers ready to move to Cloudflare? OD-11 fixes the names, but no file records a registered domain, and Cloudflare can only serve names it hosts. | Dono domains (invitationhub.store / .site) khareede ja chuke hain? Registrar kaun, nameserver Cloudflare par shift karne hain? | DNS, certificates, staging hostnames, everything public | OD-11; `HOSTING_COMPARISON.md` §9.8.1 risk 10; SC-91 |

### 6.1 Document conflicts found (not decisions — ih-architect should correct them in a separate card)

1. **`INFRASTRUCTURE.md` §2 is stale against ADR-002 Amendment 5.** It lists "cache scope" as still open ("Either allow CDN caching of the guest-agnostic shell under the guest URL, or bring the ADR-002 edge resolver forward"). Amendment 5 (dated the same day, later) *is* that resolver: Worker + `/_shell/{slug}/v{n}` + KV, which is what `FRONTEND_ARCHITECTURE.md` §3 also describes. The text should point at A5. **The second item stays open** and is real: serve-stale with an unreachable origin is unconfirmed (`?`) and is measured by P5-02 and LT-NF-6.
2. **`ADR-001` Hono 4.x vs npm Hono 5.0.0.** Pin 4.x; a 5.x move is an ADR-001 amendment.
3. **`prisma` CLI 8.0.0-rc.41 on npm.** Not to be used; pin 7.10.1 (matches @prisma/client 7.10.1 and T-036's validation).
4. **TEAM_MEMORY's Phase 5 account list is incomplete** (§4.1 gap note). ih-chief owns that file.
5. **Bible §19 says `python tools/xref_check.py`; this session ran `python -I tools/xref_check.py`** (isolated mode, as the role card requires). Same result: PASS, 0 errors — worth aligning one line so the gate is reproducible.

---

## 7. Assumptions and limits of this plan

- Versions are registry snapshots of 2026-12-08, not installed or built; they are the pins to write in lockfiles at P5-03/13. ADR-001 keeps upgrades on Renovate.
- The plan does not re-measure the prototype; the scorecard figure (77.8 %, 158/203, P0 24/33) is from TEAM_MEMORY/`SCORECARD.md` and is not re-claimed here.
- "Built ≠ verified": every acceptance check above is a command to run, not a result. None of these cards exists yet.
- The plan assumes the team bots in TEAM_MEMORY (ih-db, ih-api, ih-devops, ih-qa, ih-quality, ih-architect, ih-site, ih-templates, ih-chief) and that ih-chief creates the cards; this card creates none.
- `prototype/web` is not moved, not edited and not part of the product build.
