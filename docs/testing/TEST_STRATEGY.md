# Test Strategy

| | |
|---|---|
| Owner | Agent 11 (QA & Automation). Agent 12 owns test infrastructure in CI. |
| Status | Draft v0.2 (T-029, 2026-11-10), written against Bible v0.9, ADR-001/004/013 (Amendment 3)/015 and the owner decisions in `docs/orchestration/OWNER_DECISIONS.md` |
| Rule | No module is complete without documented test results (Bible §19, Definition of Done) |

## 1. Principles

1. **Tests prove acceptance criteria.** Every FR acceptance criterion in `docs/product/FUNCTIONAL_REQUIREMENTS.md` maps to at least one automated test, or to a documented manual or real-device check (§6).
2. **Test where the logic lives.** Business rules live in `packages/core`, so most tests run there, quickly and without a browser. Browser tests cover journeys, not rules.
3. **Failure paths count as much as happy paths.** Each module tests its denial (authorization), invalid-input, dependency-down, duplicate and out-of-order cases.
4. **Synthetic data only.** Production data never leaves production (§5).
5. **A flaky test is a defect.** It is quarantined within 24 hours and fixed or deleted within 5 working days (§7).

## 2. Test layers

| Layer | Scope | Tooling | Runs in | Owner |
|---|---|---|---|---|
| Static | Types, lint, module boundaries (`dependency-cruiser`, including "ai must not import money modules"), secret scan | `tsc --noEmit`, ESLint, dependency-cruiser, gitleaks | Every PR | 12 |
| Unit | Pure functions, policies, state machines, money math, template-schema validation, personalization escaping | Vitest | Every PR | Module owner |
| Property | Money splits (Σ shares = gross), discount stacking bounds, rounding, token encoding, state-machine transitions | Vitest + fast-check | Every PR | 08 (money), 05 |
| Integration | Module service + repository + Postgres + Redis; outbox write/relay; RLS policies; idempotent consumers | Vitest + Testcontainers (Postgres 17, Valkey) in CI; dev branch DB locally (see `docs/devops/ENVIRONMENTS.md`) | Every PR (affected modules) | Module owner |
| Contract | OpenAPI schema compatibility (no breaking change inside `/v1`), typed-client consumer tests, webhook payload fixtures per provider | openapi-diff, Vitest | Every PR touching `packages/contracts` | 02 / 05 |
| Authorization matrix | Generated allow/deny matrix: role × action × resource ownership (own / other tenant / other event), plus IDOR probes | Vitest table tests | Every PR touching a `policy.ts`; full run nightly | 10 / 11 |
| Component | `packages/ui` and `packages/template-runtime` components: rendering, a11y roles, long/short/Indic/emoji content | Vitest + Testing Library, Playwright component tests | Every PR | 04 |
| Visual regression | Key pages and every pilot template at 360/768/1440 widths | Playwright `toHaveScreenshot` (committed baselines) | Every PR touching UI | 04 / 11 |
| E2E | Journeys UJ-01..12 against the in-runner stack or staging | Playwright (Chromium, WebKit, mobile emulation) | Pre-merge smoke set; full suite nightly and per release | 11 |
| Payment | Every gateway's test mode (Cashfree sandbox, Razorpay test mode, PayU test only if enabled): checkout, webhook replay, duplicate delivery, out-of-order events, amount/currency mismatch, refund on the original gateway, reconciliation fixtures; **one-click switch, automatic failover and kill switch**; payout sandbox for AUTO/MANUAL payouts, proof bundles and fee deduction | Playwright + Vitest + recorded webhook fixtures + gateway stubs with fault injection | Nightly + release gate | 08 / 11 |
| Template QA (**system-run**) | Started automatically by the platform for every submitted template package or version, never by a person (L-6, `docs/devops/CI_CD.md` §10). Matrix: device profiles and WhatsApp, Instagram, Facebook and Telegram in-app browser profiles; the 7 launch languages; long, short, missing and transliterated names; slow network; every ceremony-function combination (all-on, each single function, pairwise), checking that excluded sections and assets are never sent; reduced motion and 2D/3D fallback; size and speed budgets; music licence check; axe. Output: a **defect report** (cell, screenshot, rule, severity) stored with the version; any blocking defect prevents publishing (server-side gate). | Playwright render harness + Lighthouse + asset-size and licence checks | On every template submission (publishing gate); sampled regression over published templates when `packages/template-runtime` changes | 11 / 04 |
| Accessibility | WCAG 2.2 AA: axe on every E2E page, keyboard-only path, screen-reader passes (TalkBack, VoiceOver, NVDA) per release | @axe-core/playwright, manual | Axe per PR; manual per release | 11 |
| Multi-arch | Production is arm64 (Oracle A1); the Lightsail fallback and staging are amd64. Every image is built and Trivy-scanned for both; the arm64 images boot against `postgres:17` and `valkey:8` arm64, run migrations and answer `/health`, `/ready`, a guest-view and an RSVP; native modules (sharp, Prisma engines, password hashing, ClamAV) are checked for arm64 binaries | `docker buildx`, native arm64 runner or QEMU | Every PR touching a deployable or a native dependency; every release | 12 / 11 |
| Performance | Lighthouse CI budgets per route; RUM; k6 profile **LT-NF on the exact near-free VM shape** and LT-01..06 from M1-HA (`PERFORMANCE_AND_LOAD_TESTS.md`) | Lighthouse CI, k6 | Lighthouse per PR; k6 per release candidate, before each wedding season and before capacity claims | 12 / 11 |
| Real device | WhatsApp, Instagram, **Facebook**, Messenger and Telegram in-app browsers; link-preview cards; shagun UPI QR/copy/intent; Turnstile and Facebook Login inside WebViews; language switcher; music and mute | Physical device lab (`DEVICE_AND_BROWSER_MATRIX.md`) | Per release; required for R1 exit | 11 |
| Security | SAST (Semgrep), SCA (npm audit / OSV), container scan (Trivy, both architectures), DAST (OWASP ZAP baseline on staging), external port scan of the production VM (no open ports), penetration test before go-live | CI + external | PR (SAST/SCA), nightly (DAST), pre-launch (pen test, port scan) | 10 / 12 |
| Trust and safety | Upload scan rejects (licensed moderation test corpus), CSAM path with the hash-list provider's **test vectors only** (never real material), report-and-hide default and its admin toggle, IT Rules timers, soft limits, risk scoring that never stops an event by itself, admin-only stop | Vitest + Playwright + stubs | Every PR touching `trust-safety`, `risk`, `media`; release gate | 10 / 11 |
| Resilience | Restart Postgres or Valkey, stop consumers, kill the whole VM and rebuild (RB-11), gateway failover, provider outages; verify degradation behaviour (Bible §7.4) and recovery | k6 + scripted chaos on staging and the exact-shape VM | Per release candidate; LT-06 / NF-6 | 12 |
| Recovery | **Nightly automated restore test** on the VM (pgBackRest, alternating repositories); monthly off-VM restore on Lightsail; quarterly PITR and rebuild drills (`docs/operations/BACKUP_AND_DR.md` §4) | pgBackRest, runbooks | Nightly; monthly; quarterly; before go-live | 12 |

## 3. Coverage targets

| Area | Target | Notes |
|---|---|---|
| Money and rules modules (payments, orders, promotions, ledger, gifts, media-sales, commissions, payouts, kernel `money`) | ≥ 95% branch + property tests on all money math | Matches NFR-MT-03 (money and rules code ≥ 95% branch); everything else ≥ 70% line coverage, raised per package below. |
| Other domain modules (`packages/core`) | ≥ 80% lines, 100% of `policy.ts` decision branches | NFR-MT-03 floor is 70%; policies need full branch coverage because authorization defects are release blockers |
| `packages/template-runtime` | ≥ 85% lines; every registered section has long-name, short-name, missing-value, fixtures in the scripts of all 7 launch languages, RTL, and included/excluded-function fixtures | |
| `risk`, `trust-safety`, gateway routing, payout verification | 100% of decision branches | A wrong branch here blocks a genuine host, stops an event, or pays money |
| Frontend apps | No numeric line target. Each journey step has E2E coverage, and each component has an a11y test. | Coverage on UI code is a weak signal |

Coverage alone never passes a gate. A reviewer checks that the failure-path tests in §4 exist.

## 4. Required failure-path tests per module

Every module test suite must include:

- **Authorization:** allow for the owner; deny for an unauthenticated user, a user in another workspace, another tenant, and a guest token for another event.
- **Validation:** boundary values, wrong types, oversized payloads, injection strings (`<script>`, `javascript:`, CSV formulas `=+-@`), Indic and emoji text.
- **Idempotency:** the same idempotency key twice gives one effect. The same webhook event ID twice gives one effect.
- **Concurrency:** two concurrent requests against a limit (coupon usage, guest cap, payout request) never exceed it.
- **Dependency failure:** provider timeout or 5xx means the job is retried, then dead-lettered with an alert. Nothing fails silently.
- **State machine:** every disallowed transition is rejected and audited.

## 5. Test data policy

- Only synthetic data, made by seed factories in `packages/db/seeds/` (owned by Agent 06) and fixture builders in `tests/fixtures/`.
- Phone numbers come from reserved or test ranges. Names come from a generated mixed-script corpus covering the 7 launch languages (Latin, Devanagari, Gujarati, Bengali, Tamil, Telugu), emoji, 1-character and 80-character names, plus Latin names with expected transliterations.
- No production backup is ever restored into dev, test or staging. Restore tests and drills restore production only into the isolated restore container on the VM or the recovery environment, always in India, destroyed afterwards (`docs/operations/BACKUP_AND_DR.md`). They never run on CI runners.
- Payment and payout tests use provider test mode and test keys only. Test card, UPI, PAN and bank identifiers come from the provider's documentation.
- Moderation tests use a licensed test corpus; CSAM tests use only the hash-list provider's test vectors.
- Seeds generate credentials per environment and never run in production. No fixed passwords or tokens.

## 6. Mapping FR acceptance criteria to test types

| Kind of acceptance criterion | Primary test type | Secondary |
|---|---|---|
| Business rule (price, discount, commission, eligibility, limits) | Unit + property | Integration (persisted snapshot) |
| Data integrity (dedupe, uniqueness, version pinning, ledger balance) | Integration | Nightly invariant checks in staging |
| Permission ("only host can…", "staff action is audited") | Authorization matrix | E2E denial path |
| API behaviour (status, error code, pagination, idempotency) | Contract + integration | |
| UI behaviour (preview updates, filter, review grid) | Component + E2E | Visual regression |
| Guest experience in WebViews, link previews, shagun UPI, Turnstile | Real device | E2E with mobile emulation as pre-check |
| Template quality (layout, languages, functions, budgets, licences) | System-run template QA (defect report) | Real-device spot checks on pilot templates |
| Admin setting that applies live (link lifetime, report-and-hide, AI-crawler toggle, thresholds) | Integration (read at request time) | E2E change-then-observe |
| Performance target (NFR-LT, NFR-PF, NFR-FT) | Lighthouse CI / k6 / device frame-time trace | RUM |
| Privacy (deletion, retention, export) | Integration (retention job) + E2E (request flow) | Audit-log assertion |

Every FR ID carries a test tag (`@FR-INV-05`) so `tests/reports/fr-coverage.json` can list untested FRs. A release candidate with an untested P1 FR fails the release gate.

## 7. Flaky-test policy

- A test that fails and then passes on retry is marked flaky by the CI reporter. CI retries **once** for E2E and never for unit or integration tests.
- A flaky test is quarantined (tagged `@quarantine`, still run, excluded from the gate) within 24 hours, and a ticket is opened in `TASK_REGISTRY.md`.
- Quarantined tests are fixed or deleted within 5 working days. More than 2% quarantined tests blocks the next release.
- No `sleep`-based waits. Use Playwright auto-waiting, explicit event and polling helpers, and deterministic clocks (`vi.useFakeTimers`, an injected kernel clock).

## 8. Environments used by tests

| Environment | Used for |
|---|---|
| Local | Unit, component, integration (native Postgres 17 or a hosted dev database) |
| CI ephemeral (`test`) | Static, unit, integration (Testcontainers), contract, component, visual, multi-arch image build and arm64 smoke, E2E smoke and Lighthouse on the in-runner stack, system template QA |
| PR preview (optional) | Manual review on the staging host |
| Staging (free tiers, amd64) | Full E2E, payment suites on every gateway sandbox, DAST, resilience, real-device runs, rebuild rehearsal on the Lightsail path |
| Exact-shape VM (production VM before go-live; a temporary A1 VM after) | LT-NF load tests, timed restore and rebuild |
| Restore container / recovery environment (India) | Nightly restore test and restore drills only |

## 9. Quality gates

**Per pull request (required checks):**

1. Typecheck, lint, boundary check, secret scan: pass.
2. Unit, property and integration tests for affected modules: pass; coverage not reduced below target.
3. Contract diff: no breaking change inside `/v1`.
4. Authorization matrix for changed policies: pass.
5. Visual regression: no unreviewed diffs.
6. Axe: no new serious or critical violations.
7. Lighthouse CI on affected routes: within budget (`PERFORMANCE_AND_LOAD_TESTS.md` §6).
8. SAST and SCA: no new high or critical findings.
9. Owning-agent review, plus cross-cutting reviewers (02 contracts, 06 migrations, 08 money, 10 security).

**Per release candidate:**

1. Full E2E suite on staging: pass.
2. Payment suite in every gateway's test mode, including switch, failover and kill switch: pass. Reconciliation fixture run: zero unexplained mismatches.
3. Acceptance matrix rows for the release (`ACCEPTANCE_MATRIX_R1.md`): all pass, with evidence links.
4. Real-device matrix: all mandatory cells pass.
5. k6 profiles relevant to the change: pass against NFR targets on the exact VM shape.
6. DAST baseline: no high findings. A pen test is required before go-live (`docs/deployment/RELEASE_PROCESS.md` §9).
7. Migration rehearsal on a staging copy (expand step), with a rollback plan documented.
8. Quarantined tests ≤ 2%. No untested P1 FR.
9. Release readiness checklist signed (`docs/deployment/RELEASE_PROCESS.md` §4).
10. Both image architectures scanned; arm64 smoke green.
11. System template QA green for every template version the release changes or ships.

## 10. Baseline

New build: no existing tests or code are carried over (ADR-017).
