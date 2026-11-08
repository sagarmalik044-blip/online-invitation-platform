# Test Strategy

| | |
|---|---|
| Owner | Agent 11 (QA & Automation). Agent 12 owns test infrastructure in CI. |
| Status | Draft v0.1, written against Bible v0.9 and ADR-001/004/013/015/016 |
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
| E2E | Journeys UJ-01..05, 09..12, 14 against a deployed preview or staging | Playwright (Chromium, WebKit, mobile emulation) | Pre-merge smoke set; full suite nightly and per release | 11 |
| Payment | Razorpay test mode: checkout, webhook replay, duplicate delivery, out-of-order events, amount/currency mismatch, refund, reconciliation fixtures | Playwright + Vitest + recorded webhook fixtures | Nightly + release gate | 08 / 11 |
| Template QA | Render matrix per template version (ADR-003): devices, languages, missing/long data, slow network, low tier, 3D fallback | Playwright render harness + Lighthouse | On every template publish (publishing gate) | 11 / 04 |
| Accessibility | WCAG 2.2 AA: axe on every E2E page, keyboard-only path, screen-reader passes (TalkBack, VoiceOver, NVDA) per release | @axe-core/playwright, manual | Axe per PR; manual per release | 11 |
| Performance | Lighthouse CI budgets per route; RUM in staging; k6 load profiles LT-01..06 | Lighthouse CI, k6 | Lighthouse per PR; k6 per release candidate and before capacity claims | 12 / 11 |
| Real device | WhatsApp / Instagram / Facebook / Telegram in-app browsers, link-preview cards, UPI intent | Physical device lab (`DEVICE_AND_BROWSER_MATRIX.md`) | Per release; required for R1 exit | 11 |
| Security | SAST (Semgrep), SCA (npm audit / OSV), container scan (Trivy), DAST (OWASP ZAP baseline on staging), penetration test before R1 launch | CI + external | PR (SAST/SCA), nightly (DAST), pre-launch (pen test) | 10 / 12 |
| Resilience | Kill DB primary, cache, queue, a provider; verify degradation behaviour (Bible §7.4) and recovery | k6 + scripted chaos in staging | Per release candidate; LT-06 | 12 |
| Recovery | PITR restore drill, backup verification | Runbooks (`docs/operations/`) | Quarterly; before R1 exit | 12 |

## 3. Coverage targets

| Area | Target | Notes |
|---|---|---|
| Money and rules modules (payments, orders, promotions, ledger, gifts, media-sales, commissions, payouts, kernel `money`) | ≥ 95% branch + property tests on all money math | Stricter than NFR-MT-03 (≥ 90% lines). The stricter number applies; reconciliation requested from Agent 00. |
| Other domain modules (`packages/core`) | ≥ 80% lines, 100% of `policy.ts` decision branches | NFR-MT-03 floor is 70%; policies need full branch coverage because authorization defects are release blockers |
| `packages/template-runtime` | ≥ 85% lines; every registered section has long-name, short-name, missing-value, Devanagari and RTL fixtures | |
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
- Phone numbers come from reserved or test ranges. Names come from a generated mixed-script corpus: Latin, Devanagari, Tamil, Bengali, Gujarati, emoji, 1-character, 80-character.
- No production snapshot is ever restored into dev, test or staging. A restore drill restores production into an **isolated, access-restricted recovery environment** that is destroyed afterwards (`docs/operations/BACKUP_AND_DR.md`).
- Payment tests use provider test mode and test keys only. Test card and UPI identifiers come from the provider's documentation.
- The current Katha seed (`prisma/seed.ts`) has fixed passwords and a fixed guest token (S-20). The new seed generates credentials per environment and never runs in production.

## 6. Mapping FR acceptance criteria to test types

| Kind of acceptance criterion | Primary test type | Secondary |
|---|---|---|
| Business rule (price, discount, commission, eligibility, limits) | Unit + property | Integration (persisted snapshot) |
| Data integrity (dedupe, uniqueness, version pinning, ledger balance) | Integration | Nightly invariant checks in staging |
| Permission ("only host can…", "staff action is audited") | Authorization matrix | E2E denial path |
| API behaviour (status, error code, pagination, idempotency) | Contract + integration | |
| UI behaviour (preview updates, filter, review grid) | Component + E2E | Visual regression |
| Guest experience in WebViews, link previews, UPI intent | Real device | E2E with mobile emulation as pre-check |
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
| Local | Unit, component, integration (dev branch DB or local Postgres) |
| CI ephemeral (`test`) | Static, unit, integration (Testcontainers), contract, component, visual |
| PR preview | E2E smoke against preview web/admin + shared `test` API (or a full preview stack when the PR touches api) |
| Staging | Full E2E, payment (test mode), DAST, k6 load, resilience, real-device runs, template QA |
| Recovery environment | Restore drills only |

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
2. Payment suite in test mode: pass. Reconciliation fixture run: zero unexplained mismatches.
3. Acceptance matrix rows for the release (`ACCEPTANCE_MATRIX_R1.md`): all pass, with evidence links.
4. Real-device matrix: all mandatory cells pass.
5. k6 profiles relevant to the change: pass against NFR targets.
6. DAST baseline: no high findings. A pen test is required before the R1 public launch.
7. Migration rehearsal on a staging copy (expand step), with a rollback plan documented.
8. Quarantined tests ≤ 2%. No untested P1 FR.
9. Release readiness checklist signed (`docs/deployment/RELEASE_PROCESS.md` §4).

## 10. Baseline today (existing Katha code)

- 62 Vitest unit tests across 9 files, all passing (2026-11-08). They cover `lib/` helpers only.
- No API route, authorization, payment-flow, E2E assertion or visual-regression tests exist. The `scripts/qa-*.mjs` Playwright scripts take screenshots but assert nothing.
- **Before the ADR-016 step 3 upgrade (Next 14 → 16):**
  - Convert the key `qa-*.mjs` flows into Playwright tests with assertions and `toHaveScreenshot` baselines. Without that, the upgrade has no regression net.
  - Add route-level tests for the hotfix bundle (F-1, S-2, S-3, C-8).
