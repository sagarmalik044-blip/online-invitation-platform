# TEST-PLAN — testing inventory and the 100 % gap list

Card: `t_ed5cf108` (QA-1) · bot: `ih-qa` · written: 2026-12-08 · status: **proposal only**

This file does three things:

1. inventories every check that exists today (what it measures, what it does **not** measure, its measured
   runtime where one is recorded, and its evidence path);
2. names every missing layer with the exact tool and version that would close it, what it would prove, its
   cost, and whether it replaces or adds to an existing check;
3. defines what "100 %" means for each of the 53 scorecard rows, and lists the rows where 100 % is
   impossible without an owner decision, with the decision id.

**Nothing here changes a check, a tolerance or a measuring method** (MASTER_PROMPT §10.3). Nothing was
installed, no check was removed, relaxed or re-tuned, and nothing was committed. The versions in §3 and
Appendix A were read from the public registries on 2026-12-08 (sources in Appendix A); they are proposals to
pin at install time, not installed packages.

---

## 0. Where the checks can run (read this before reproducing anything)

The **main checkout** `C:\Users\sagar\Downloads\New folder` has the code but **no `node_modules` and no
`dist/`**. The browser checks run in the worktree
`.claude/worktrees/invitationhub-marketing-prototype-d523db/prototype/web`, which holds `node_modules`,
`harness-ref/` (the reference's recordings) and `art-inbox/` (TEAM_MEMORY F-002).

Proof (2026-12-08):

- `ls -d prototype/web/node_modules` → *No such file or directory* (main checkout);
- `ls -d .claude/worktrees/invitationhub-marketing-prototype-d523db/prototype/web/node_modules`,
  `.../harness-ref`, `.../art-inbox` → all exist;
- `curl -s -o /dev/null -w '%{http_code}' http://localhost:5174/` → `200`; the server returns exactly the
  worktree's `dist/index.html` (sha256 `20a53a40…f89`, checked in this card);
- the freshest scored result in the worktree is `qa/results/checks.json`,
  `"generated": "2026-12-08T13:49:27.182Z"` (uncommitted); the main checkout's committed copy says
  `"generated": "2026-12-07T07:58:10.892Z"`.

So: **fresh numbers come from the d523db worktree; the main checkout carries the 2026-12-07 evidence.**
Never build while a run is going (`checks.mjs` runs `pnpm build` and replaces `dist/` under it).

---

## 1. Inventory — what exists today

### 1.1 Layers at a glance

| Layer | Today | Where | Verdict |
|---|---|---|---|
| Type check | `tsc -b` as part of `pnpm build` | `package.json` | exists (only through a full build) |
| Lint / format / module boundaries / secret scan | none | — | **none** |
| Unit tests | none (no `*.test.*`, no `*.spec.*`, no Vitest) | — | **none** |
| Property tests | none | — | **none** |
| Component tests | none | — | **none** |
| Integration (service + DB + queue) | none (no server code yet) | — | **none** (no server to test) |
| Contract (OpenAPI/zod) | none (no `zod`, no OpenAPI) | — | **none** |
| Authorization / RLS matrix | none (no DB yet; RLS is a draft ADR-005) | `docs/decisions/ADR-005*` | **none** |
| Migrations | none (Prisma is a Phase 5 spike) | `docs/database/MIGRATION_PLAN.md` (withdrawn), `docs/database/sql/` draft | **none** |
| E2E | 42-script CDP regression; 11 scripts under `scripts/qa` write `qa/results` (the harness's `compare.mjs` writes the compare results too); `playwright-core` 1.65.1, Chromium only | `scripts/qa/`, `scripts/qa/run/regression.sh` | **exists, custom** |
| Accessibility | `axe-core` 4.14.1 on 14 site pages × 2 profiles × 2 languages + 5 app pages; keyboard sweeps; skip link; canvas aria-hidden; pause control | `scripts/qa/a11y-check.mjs` | **exists** |
| Visual regression | screenshots are taken, but there is no baseline diff | `home-sweep`, `invite-shots`, `audit-visual`, `break/heroes` | **partial (captures only)** |
| Performance budgets | first-load JS ≤ 200 KB (198.0 KB measured), lazy 3D+assets ≤ 4096/1536 KB, frame p90 via harness and `home-frames` | `scripts/qa/checks.mjs`, `scripts/harness/`, `scripts/qa/home-frames.mjs` | **partial** (no Lighthouse, no INP/CLS/LCP, no RUM) |
| Load | none (no server) | — | **none** (Phase 5+) |
| Security | `pnpm audit` at install (L-40); nothing automated | — | **none** |
| CI | no `.github/`, no workflow; every run is manual | — | **none** |
| Coverage | none | — | **none** |

Commands behind this table: `find prototype -type f \( -name '*.test.*' -o -name '*.spec.*' \)` → empty;
`find prototype/web -maxdepth 1 -type f` → no eslint/prettier/vitest config; `ls -d ../../.github` → absent;
`package.json` → no `test` script, no `vitest`, no `zod`, no `k6`, no Lighthouse.

### 1.2 Scored scripts (they write `qa/results/*.json` and feed `scripts/scorecard.mjs`)

11 scripts under `scripts/qa` write `qa/results/*.json` (the harness's `compare.mjs` writes the compare results too); 19 result files are tracked in git.

| Script | Measures | Does **not** measure | Runtime (measured 2026-12-07 unless noted) | Evidence |
|---|---|---|---|---|
| `checks.mjs` | A01 rendered fonts (en, hi); A03 token contrast of every pair in `themes.json` + colour-blind sub-run; A08 source/content/alt/asset-name/manifest scan; F03 `pnpm build`, first-load JS, lazy+asset size, console clean (en, hi); F04 claims scan of content JSON | rendered-text symbol scan (A08 second half), rendered contrast, any interaction, any page but Home for fonts/console | not in `regression.sh`; last run 2026-12-08 13:48–13:49 UTC in d523db; no duration recorded | `qa/results/checks.json`, `qa/results/colour-blind.json` |
| `colour-blind.mjs` | A03 through protanopia/deuteranopia/tritanopia (Machado 2009, severity 1.0) on the same 550 token pairs | rendered/art backgrounds; non-token colours | runs inside `checks.mjs`; not timed separately | `qa/results/colour-blind.json` |
| `a11y-check.mjs` | F02 axe serious/critical on 14 marketing pages × desk/touch × en/hi + studio, invitation, portal, console, printable card; colour-contrast nodes re-read on screen after the section wipe; skip link; every canvas hidden; pause control; runs and reads `keyboard.mjs`, `market-keyboard.mjs`, `site.mjs` | screen readers, manual WCAG 2.2 criteria, axe on every occasion page, reduced-motion behaviour | **828 s** (header says "about 40 min"; the 2026-12-07 run measured 13.8 min) | `qa/results/a11y.json` + the three sub-script logs |
| `b13.mjs` | B13 card bend at speed and flattening; thread drawn-on, moving, retracting | every other motion behaviour | 27 s | `qa/results/b13.json` |
| `e01.mjs` | E01 Home section checklist (en, hi, static), 21 checks | the other pages | 43 s | `qa/results/e01.json` |
| `languages-check.mjs` | E08 key/placeholder parity, five further languages scaffolded and complete in invite+studio, review flags | translation quality (native review is manual) | 10 s | `qa/results/languages.json` |
| `market.mjs` | E02 marketplace + template detail behaviour, 45 checks | visual judgement of captures, performance | 87 s | `qa/results/market.json` |
| `register.mjs` | A10 manifest vs shipped files; C01 reference touch recording; C03 44 px/hover/tap; C04 layout 320–1920 px (Home 24 runs + 156 page loads); C05 throttled CPU + in-app UA; F01 tiers/WebGL failure/context loss (runs the auditor's `break/*` tests unchanged and reads their logs) | anything outside those rows; C04 edge judgement is its own re-read (P4-07 note) | `c05` part **280 s** (in `perf.sh`); the other parts are not individually timed in the repo | `qa/results/register-a10|c01|c03|c04|c05|f01.json` |
| `scene-check.mjs` | A04 materials; A07 wordmark geometry and opening captures; A09 gather-never-scatter (pointer sweep + source scan); B05 wipe origin/growth/reversibility; D01 four heroes/no overlap at 12 points per hero on desk-1x + four further viewports; D02/D03/D04/D05/D07 | "premium" judgement (D06 is owner), frame time (B15) | 315 s | `qa/results/scene.json` |
| `sharpness.mjs` | A05 no CSS blur, integer device pixels, Laplacian variance; A06 black point + bloom on/off | **the shipped `fan` look — it runs `?theme=atelier`**; anything but hero 1/intro; an earlier-build baseline (A2-17) | 22 s | `qa/results/sharpness.json`, `qa/metrics/sharpness.json` |
| `site.mjs` | E03–E07 pages en/hi × desk/touch, interactions, chunks, language switch, keyboard sweep (F02 partial evidence) | pages outside the site chunk; screen reader | 505 s | `qa/results/site.json` |
| `scripts/harness/{measure,analyze,compare}.mjs` | B01–B15 and C02 reference-match metrics (desktop 69 rows, touch 9 rows) against the recorded reference, tolerances from MASTER_PROMPT §4.4 | behaviours without a probe; anything on a non-Chromium engine; the reference's code (by design) | `measure-desk` 294 s, `measure-touch` 53 s, `analyze` 5+1 s, `compare` 0 s | `qa/compare-desk-1x.md`, `qa/compare-touch.md`, `qa/results/compare-*.json`, `qa/metrics/` |
| `scripts/scorecard.mjs` | Aggregates `qa/register.json` + every `qa/results/*.json` into `SCORECARD.md`; OWNER rows never counted | nothing (it is a generator, not a check) | not timed in this card | `SCORECARD.md` |

### 1.3 Behaviour/E2E scripts in the regression (logs and captures, not scored)

`scripts/qa/run/regression.sh` runs 42 scripts in a fixed order, one browser at a time, production preview on
5174, no build during the run. Measured on 2026-12-07: **42 scripts, 4033 s = 67.2 min** (the runner header
says "about 2 h"; the measured run is the number of record).

| Script | Measures | Does **not** measure | s | Evidence |
|---|---|---|---|---|
| `keyboard.mjs` | Tab sweep of Home, every stop visible/in view/ringed | screen reader; other pages | 154 | out-dir log/captures |
| `market-layout.mjs` | Templates pages gutters/overflow/clipping at several sizes | Home; other pages | 294 | captures |
| `market-keyboard.mjs` | Tab through templates list + a template page; phone filter sheet focus | screen reader | 54 | log |
| `market-contrast.mjs` | Every preview text line against the card's paper, 21 designs (skips the live-demo template) | the invitation itself (covered by `invite-contrast`) | 77 | log |
| `portal-check.mjs` | Partners' portal prototype behaviours (sign-up, attribution, payout gates) | real auth, KYC, payouts | 39 | captures/log |
| `admin-check.mjs` | Staff console prototype (publish gates, pricing, flags, refunds, risk, gateways, audit CSV) | real RBAC/authz, server-side enforcement | 6 | captures/log |
| `studio-check.mjs` | Host studio end to end (edit, autosave, undo, import, send queue, replies, links, phone) | server persistence, real messaging | 33 | captures/log |
| `features-check.mjs` | Invite/studio gap-list features (story, music, calendar, shagun declaration, photos, shared link, reminders…) | native apps; real WhatsApp/Instagram/Messenger | 41 | log |
| `invite-check.mjs` | Invitation behaviour (doors by keyboard, locked until open, scratch date, gallery, reply, per-guest functions) | visual quality; other languages | 14 | log |
| `invite-contrast.mjs` (×2) | Every invitation text box against rendered art background, en (`?g=k7x2qa`) and hi (`?g=p3fd8w`) | other variations/states | 41 + 47 | logs |
| `photos-check.mjs` | Host buys guest photos end to end (test payment, zip content/CRC, expiring link, later photos, reported photo excluded) | real gateway/storage | 25 | captures/log |
| `qr-check.mjs` | Every QR decoded with `jsqr` and matched to its target; lazy loading; sheet | print/scan on paper | 27 | log |
| `xlsx-check.mjs` | Excel import variants and undo rules | every real Excel producer | 10 | log |
| `buy-check.mjs` | Template purchase flow (sign-in, checkout, no double charge, watermark until purchase) | real payment | 18 | captures/log |
| `data-check.mjs` | Account export/delete/grace period; guest erase | server retention job | 26 | captures/log |
| `lang-check.mjs` | Five further languages in invitation+studio (Tamil override, publish, guest link in Tamil) | native quality | 24 | log |
| `formats-check.mjs` | Printable card (A5, one page, QR back to the guest), 3D layer after tap, WebM recording | production video/PDF rendering | 48 | captures/log |
| `music-check.mjs` | CC0 track served/played/muted; generated preset unchanged | licensing audit beyond the manifest | 17 | log |
| `inapp-check.mjs` | In-app browsers by UA emulation (WhatsApp, Instagram, Facebook, Messenger, Telegram, web view) | real in-app browsers (C07 is owner) | 175 | log |
| `hero-titles.mjs` | Hero title lines clipped by their masks at 320–1920 px, en+hi | other text | 395 | log |
| `header-wipe.mjs` | Header colours against the pixels under them (QA-35), Hindi line widths (QA-32), footer | the whole page | 122 | captures/log |
| `looks.mjs` | Theme switching by address/menu/reload | visual judgement | 21 | log |
| `touch-targets.mjs` | Controls under 44 px on Home and templates pages at rest | other pages | 62 | log |
| `home-sweep.mjs` (×7) | Walk Home at 0.75-screen steps: overflow, console, alt/named controls/duplicate ids, one capture per section, on every tier | image diff (captures not compared) | 35–49 each | captures |
| `home-frames.mjs` (×4) | First/second-pass frame times below the journey on desk/touch/3d-low/2d | above the journey (harness covers it); **writes no result file** | 34–37 each | out-dir log only |

### 1.4 Manual, diagnostic and break scripts (not a gate)

| Script | Measures | Does not | Evidence |
|---|---|---|---|
| `audit-visual.mjs` | Re-captures fixed views for A2-02/04/05/09/18/19/20 | is not a scored check | captures |
| `contrast-rendered.mjs` | Rendered contrast with the `color(srgb …)` correction + "which element is on top" | wipe-masked text is still measured (screenshots needed) | log |
| `header-fit.mjs` | Header logo/controls fit at 15 widths × 2 languages | any other element | console + captures |
| `hero-frame-sizes.mjs` | Hero-one name inside its frame on short/landscape screens | other heroes | captures |
| `invite-shots.mjs` | Invitation captures after a full scroll, en/hi, console errors | assertions (it captures) | captures |
| `menu-sizes.mjs` | Last menu card reachable on short screens | other devices | captures |
| `static-how.mjs` | "How it works" on the static tier | the rest of the page | captures |
| `trace-wheel.mjs` | Chrome trace of a wheel run, 40 longest events | pass/fail | console |
| `scripts/qa/break/*` (18 files) | The independent auditor's break tests: contrast, layout, keys, throttle, context loss, menu stress/repro/short, worst-case content, reduced motion, rendered scan, heroes, misc, crop/sheet helpers | are not scored except where `register.mjs` reads their JSONL (`layout`, `throttle`, `ctxloss`); captures go to `%TEMP%\ih-audit-captures` | `ih-audit-captures/` |
| `scripts/qa/diag/*` (6 scripts) | Governor at 6x, governor quiet check, P2-02 DPR-2, CPU profile at 6x, axe detail/in-view | are diagnostics, not checks (README says so) | console + captures |

### 1.5 The harness (reference-match measurement)

| File | Role |
|---|---|
| `scripts/harness/lib/browser.mjs` | Finds installed Chrome/Edge, launches with the real GPU; profiles `desk-2x` (1440×900 DPR 2), `desk-1x` (1280×800 DPR 1), `touch` (375×812 DPR 3, touch, coarse, Android UA) |
| `lib/sampler.js` | In-page recorder: element boxes, transforms, opacity, colours, scroll, inputs, per frame |
| `lib/fit.mjs` | Step responses, exponential fits, motion segments, easing labels |
| `sites.mjs` | Probe sets per site/behaviour; analogous elements share a probe id |
| `explore.mjs` | Page map: fixed layers, canvases, ids, visible text, pointer followers |
| `measure.mjs` | Suites `load, scroll, hero, pointer, menu, list, reveal, route, frames, end, touch`; raw recordings go to `--out` **outside the repo** |
| `analyze.mjs` | Raw recordings → `qa/metrics/` |
| `compare.mjs` | Metrics vs MASTER_PROMPT §4.4 tolerances; `INTENTIONAL` map holds the owner-decided differences (B02 loader reveal L-31 rule 4; Space L-37); writes `qa/compare-*.md` and `qa/results/compare-*.json` |
| `dump.mjs` | Prints a raw time series to audit what `analyze` reads |

Runtime (2026-12-07 `perf.log`): register c05 280 s, measure-desk 294 s, measure-touch 53 s, analyze 5+1 s,
compare 0+0 s, sharpness 22 s → **655 s = 10.9 min** for the whole timing-sensitive run.

### 1.6 Evidence map

| Evidence | Written by | Notes |
|---|---|---|
| `qa/results/checks.json` | `checks.mjs` | latest run 2026-12-08T13:49Z (worktree, uncommitted); main checkout 2026-12-07T07:58Z |
| `qa/results/colour-blind.json` | `colour-blind.mjs` | 2026-12-08T13:48Z in the worktree |
| `qa/results/a11y.json` | `a11y-check.mjs` | the committed file is the post-P4-11 run, 11/11 PASS, generated 2026-12-07T09:26Z; the earlier full-regression run was 7/11 (NEXT_SESSION §2) |
| `qa/results/{b13,e01,languages,market,scene,sharpness,site}.json` | their scripts | 2026-12-07 |
| `qa/results/register-*.json` | `register.mjs` | 6 parts |
| `qa/results/compare-*.json`, `qa/compare-*.md` | harness | reference recordings live in `harness-ref/` (git-ignored) |
| `qa/results/owner.json` | owner answers | only C06 (L-33) today |
| `qa/metrics/*.json` | `analyze.mjs`, `sharpness.mjs` | derived numbers; sharpness.json is the recorded baseline |
| Out-dir `summary.txt` + `logs/*.log` + captures | `regression.sh`, script out dirs | 2026-12-07 run is still at `%TEMP%\claude\04ae1988…\scratchpad\regression\` — **temporary, not durable** |
| `%TEMP%\ih-audit-captures\` | `register.mjs`, `break/*` | temporary by design, never in the repo |

---

## 2. What is missing, layer by layer — the gap table

Every item **adds** to the current checks. None removes, relaxes or re-tunes an existing check. Where a new
tool would one day replace a script, the old script stays until a parity audit proves equal or better
coverage, and removing a check is a change of method → owner (MASTER_PROMPT §10.3).

Versions are as published on 2026-12-08 (Appendix A); pin them in the lockfile at install.

| ID | Layer | Missing today | Tool + version | What it would prove | Cost (estimate) | Replaces / adds |
|---|---|---|---|---|---|---|
| G-01 | Static | No lint, format, module boundaries or secret scan | ESLint 10.16.0, Prettier 3.10.2, dependency-cruiser 18.9.0, gitleaks 8.30.1 | no dead/unsafe patterns, import boundaries (frontends must not import `packages/db`/`core`; `ai` must not import money), no secret in the tree | ~30–60 s per run | adds |
| G-02 | Unit | No unit tests at all; pure logic (scroll math, ease/fit, `translit.ts`, `store.ts`, `model.ts` `upgradeEvent`, `zip.ts`, `xlsx.ts`) is tested only through a browser | Vitest 5.1.2 + `@vitest/coverage-v8` 5.1.2 | every pure function and policy branch, fast, no browser | ~5–20 s once written | adds |
| G-03 | Property | No property tests | fast-check 4.11.0 (with Vitest) | money sums, rounding, token encoding, dates, zip names hold for all inputs | ~5 s | adds |
| G-04 | Component | No component tests | `@testing-library/react` 16.3.3 + jsdom 31.0.1 (with Vitest) | component render, roles, long/Indic/emoji content without a full page | ~10–30 s | adds |
| G-05 | Integration | No service + repository + Postgres + Valkey tests (no server code yet) | Vitest 5.1.2 + Testcontainers 12.2.2 with `postgres:17`, `valkey/valkey:8` | RLS policies, outbox relay, idempotent consumers, retention jobs | ~2–5 min (containers) | adds; Phase 5 |
| G-06 | Authorization / RLS | No allow/deny matrix, no IDOR probes | Vitest table tests + SQL role assertions on Postgres 17 (Testcontainers) | role × action × ownership, cross-tenant and cross-event denial | ~30–60 s | adds; Phase 5 |
| G-07 | Contract | No `zod`, no OpenAPI, no schema diff | zod 4.6.7, openapi-diff 0.24.1 | no breaking change inside `/v1`; typed client matches the API | ~30 s | adds; Phase 5 |
| G-08 | Migrations | No migration tests; expand/contract is a written plan only | Prisma 7.10.1 (`prisma migrate diff`), destructive-change detector, staging rehearsal | migrations apply to a seeded previous schema; destructive changes need approval; rollback plan holds | ~1–2 min + rehearsal | adds; Phase 5 |
| G-09 | E2E runner | Custom CDP scripts: no traces/videos, no retries/quarantine, no sharding, no cross-engine | `@playwright/test` 1.65.1 (matches installed `playwright-core` 1.65.1); WebKit/Firefox builds (size statement to the owner first, MASTER_PROMPT §9) | the same journeys with first-class artifacts, retry-once policy and three engines | existing CDP regression 67.2 min measured; Playwright sharded ~20–30 min est.; smoke set ~5–8 min est. | adds (old scripts stay) |
| G-10 | Real engines / devices | Chromium only + UA emulation; no Safari/Firefox/real phone | Playwright WebKit 1.65.1, Firefox 1.65.1; physical device lab (owner, C07) | WebKit/Firefox behaviour, real in-app browsers, 120 Hz | E2E subset ~10–15 min est.; device run owner | adds |
| G-11 | A11y depth | axe + keyboard only; no screen-reader pass, no axe inside the E2E suite | `@axe-core/playwright` 4.14.1; NVDA/TalkBack/VoiceOver (manual) | WCAG 2.2 AA beyond what axe can see; every E2E page checked | axe +~10 % of E2E; manual per release | adds |
| G-12 | Visual regression | Captures exist but nothing diffs them | pixelmatch 8.0.0 + pngjs 7.0.0 (already installed) or Playwright `toHaveScreenshot` with committed baselines | no unreviewed visual change on key pages/templates at 3 widths | ~3–8 min est. | adds |
| G-13 | Performance budgets | Bundle budgets + frame time only; no Lighthouse, no LCP/TBT/CLS, no INP field data | Lighthouse 13.7.0 / `@lhci/cli` 0.16.1; web-vitals 6.2.3 for RUM | per-route lab budgets and field INP/LCP/CLS | ~1–2 min per route est. | adds |
| G-14 | Load | Nothing; no server yet | k6 v2.4.0 (Grafana Cloud k6 or OSS on a Mumbai VM) | LT-NF/LT-01..07 profiles, measured ceiling, exactly-once under burst | full LT-NF ~1–2 h est.; NF-1 ~10–15 min est. | adds; release gate |
| G-15 | Security | `pnpm audit` manually at install; no SAST/SCA/DAST/container scan | Semgrep 1.188.0, OSV-Scanner 2.7.1, gitleaks 8.30.1, Trivy 0.77.0, OWASP ZAP 2.17.1; external pen test (human engagement, no software version) | no new high/critical, no secret, no vulnerable image, no high DAST finding | SAST/SCA ~2–5 min; Trivy 1–3 min/image; ZAP baseline ~10–20 min est. | adds |
| G-16 | CI | No `.github/`; every run is manual and can be forgotten | GitHub Actions (service; `ubuntu-24.04` runner), Node 24.13.1, pnpm 10.29.2 | every PR/push runs the gates; results attached to the commit | PR target < 15 min p90 (CI_CD §1) | adds |
| G-17 | Coverage | No coverage at all | Vitest coverage v8 (5.1.2), thresholds from TEST_STRATEGY §3 (money/rules ≥ 95 % branch; core ≥ 80 % lines; template-runtime ≥ 85 %; policies 100 % of decision branches) | untested code becomes visible and blocks a merge | inside unit run | adds |
| G-18 | Test data / FR coverage | Fixtures inline in scripts; no synthetic seed factory, no FR→test map | Vitest seed factories + `tests/fixtures/` + `tests/reports/fr-coverage.json` (TEST_STRATEGY §5–6) | every FR acceptance criterion has a test; synthetic data only; no production data | small per suite | adds; Phase 5 |
| G-19 | Flakiness policy | B02/B04/B07/B08 flip between runs; runs are re-run by hand (never to pick a pass) | Playwright retry-once for E2E, Vitest no retry, `@quarantine` tag + ticket (TEST_STRATEGY §7) | a flaky check is a defect with an owner and a deadline | no extra runtime | adds |
| G-20 | Evidence durability | Raw captures/logs live in OS temp; only JSON results are committed | run manifest written by the existing runners (Node 24.13.1) into a retention folder outside the repo (e.g. `ih-qa-evidence/<date>/`) | every green row can be re-opened later; no evidence pruned by the OS | negligible | adds |
| G-21 | Prototype row gaps (close the 53) | A08 rendered scan not scored; A03 rendered contrast not aggregated; B15 below-journey frames not scored; sharpness runs the wrong theme; C01 recording incomplete | existing scripts (`break/scan.mjs`, `contrast-rendered.mjs`, `home-frames.mjs`, `sharpness.mjs`, `register.mjs`) — wiring + evidence, no new dependency | the scorecard row reads *all* of its acceptance evidence, not a part | minutes | adds; A05/A06/C01 parts need the owner |

**Not gap rows, on purpose:** the 42-script regression, the harness, `axe-core`, the break tests and every
tolerance stay as they are. A "100 %" that is bought by deleting a check is not accepted.

---

## 3. What "100 %" means

### 3.1 Global definition (checkable)

"100 % quality" is met only when **all** of these are true at the same time:

1. **All 53 scorecard rows are resolved:** 47 objective rows `PASS` (no `PARTIAL`, `FAIL`, `BLOCKED`,
   `NOT-RUN`), and the 6 OWNER rows answered by the owner (`OWNER-PASS`), never self-certified.
2. **The scorecard's own release gate is met:** every P0 row passes, weighted pass rate 203/203 (100 %;
   the gate threshold is ≥ 99.9 %), and **no S1/S2 defect is open** (`DEFECT-REGISTER.md`).
3. **Every PASS is reproducible:** a named command, on a stated tree and profile, writes a machine-readable
   result under `qa/results/` (or `qa/metrics/` for harness numbers), and the raw capture/log path is named
   for every visual claim.
4. **Timing rows are stable:** B02/B04/B07/B08 are the known flippers. 100 % means three consecutive runs
   inside tolerance (or an owner-approved statistical rule), never a single selected run. Re-running to pick
   a passing run stays forbidden.
5. **The templates section is never called finished** while L-39 stands; a green E02 means "the marketplace
   behaves as checked", not "the templates are accepted".
6. **Owner-only rows stay owner-only.** No bot may mark A02, B16, C07, D06, F05 or any future OWNER row as
   passed.

### 3.2 Per scorecard row

Status = `SCORECARD.md` generated 2026-12-07 from `qa/register.json` + `qa/results/` (158/203, P0 24/33).
"100 % means" is the row's full acceptance, not the currently passing subset.

| Row | Status | 100 % means | Reproduce | Evidence path | Owner gate |
|---|---|---|---|---|---|
| A01 P0 | PASS | Rendered fonts on Home en+hi: display/body Bricolage Grotesque, accents Instrument Serif, Devanagari Noto Sans Devanagari, no system fallback | `node scripts/qa/checks.mjs` | `qa/results/checks.json` | no |
| A02 P0 | OWNER-PENDING | The owner accepts the colour system as premium, with the contact sheet and the live URL; L-34b records "final karo" but `owner.json` holds no A02 result | `node scripts/palette/contact-sheet.mjs` + owner answer | `qa/results/owner.json` (missing A02) | **L-34 / L-34a / L-34b** |
| A03 P0 | PASS | 0 failing token pairs in every theme/world (body 4.5:1, large/boundary 3:1); 550/550 in all three colour-blind visions; rendered contrast 0 findings on Home, template previews and invitation art; axe 0 serious/critical (contrast included) on studio, console, portal | `checks.mjs` + `contrast-rendered.mjs` + `market-contrast.mjs` + `invite-contrast.mjs` + `a11y-check.mjs` | `checks.json`, `colour-blind.json`, logs | no |
| A04 P0 | PASS | Per tier: 0 emissive materials, environment set, every metal `envMapIntensity > 0`; renders show reflections (captures looked at) | `node scripts/qa/scene-check.mjs <out>` | `qa/results/scene.json` | no |
| A05 P0 | BLOCKED | No CSS blur; 0 fractional text offsets; Laplacian not below the sharpest earlier build; 1:1 crops; **measured on the shipped `fan` look** | `node scripts/qa/sharpness.mjs` | `sharpness.json`, `qa/metrics/sharpness.json` | **A2-17** |
| A06 P0 | FAIL | Black point ≤ 24/255; bloom gain on the darkest 90 % ≤ noise + 1 avg and + 6 at p99; the brightest 1 % gain more; on the shipped look | `sharpness.mjs` (`__ihMeasure.bloom`) | `sharpness.json` | **P4-09** |
| A07 P0 | PASS | Wordmark extruded, bevelled (≥ 2 segments), ≥ half wall triangles smooth; 13 letters; opening finishes at fixed time; 6 captures; logo in header | `scene-check.mjs` | `scene.json` | no |
| A08 P0 | PASS | 0 hits in source, content, alt text, asset names and manifest **and** 0 hits in rendered text (Home, Templates, About, en+hi) | `checks.mjs` (+ `break/scan.mjs` today manual) | `checks.json` | no |
| A09 P0 | PASS | A pointer sweep never spreads objects > 5 %; source scan finds no repulsion/impulse/fall | `scene-check.mjs` | `scene.json` | no |
| A10 P0 | PARTIAL | Every shipped asset in the manifest with source/licence/size; every stand-in replaced by the owner's art (21–23) or accepted in writing | `node scripts/qa/register.mjs <out> a10` | `register-a10.json` | **L-39 + art 21–23** |
| B01 P0 | PASS | S1–S4 inside tolerance; Space INTENTIONAL (L-37) | `bash scripts/qa/run/perf.sh <web> <out> <ref>` | `qa/compare-desk-1x.md`, `compare-*.json` | no (L-37 recorded) |
| B02 P0 | FAIL | Counter roll, last 3 %, curve inside tolerance; loader reveal INTENTIONAL (L-31 rule 4); cold-load stall QA-42 fixed first | `perf.sh` (timing alone) | `qa/compare-desk-1x.md` | no |
| B03 P0 | PASS | C1–C4 travel/parallax/frame | `perf.sh` | `compare-desk-1x.md` | no |
| B04 P0 | FAIL | U1–U5 inside tolerance; U5 needs the method decision or a settled-window measurement | `perf.sh` | `compare-desk-1x.md` | **A2-15** |
| B05 P0 | PASS | Wipe origin = pointer (±2 px), radius never shrinks, ≥ 10 progress points, reversible | `scene-check.mjs` | `scene.json` | no |
| B06 P0 | PASS | T1–T3 duration/stagger/curve | `perf.sh` | `compare-desk-1x.md` | no |
| B07 P1 | PASS | L1–L3 inside tolerance (flips between runs; must pass in one whole run) | `perf.sh` | `compare-desk-1x.md` | no |
| B08 P1 | PASS | Menu rows 6/6 (stagger is frame-quantised, A2-16 not a defect) | `perf.sh` | `compare-desk-1x.md` | no |
| B09 P0 | FAIL | Cover start/close/reveal inside tolerance + canvas kept; pixel method A2-13 needs the owner | `perf.sh` | `compare-desk-1x.md` | **A2-13** |
| B10 P1 | PASS | Header shift ≤ 4 px; header colours at every wipe (QA-35, 400 frames) | `perf.sh` + `header-wipe.mjs` | `compare-desk-1x.md`, log | no |
| B11 P0 | PASS | Keep-scrolling parity on wheel/keyboard/touch | `perf.sh` | `compare-desk-1x.md` | no |
| B12 P2 | PASS | Indicator fade in/out timings | `perf.sh` | `compare-desk-1x.md` | no |
| B13 P1 | PASS | Card bend + thread: 8/8 objective | `node scripts/qa/b13.mjs` | `b13.json` | no |
| B14 P1 | PASS | Wheel cap and settle | `perf.sh` | `compare-desk-1x.md` | no |
| B15 P0 | PASS | p90 ≤ 17.5 ms, late ≤ 5 %, stalls 0 across journey/menu/route **and** Home below the journey | `perf.sh` + `home-frames.mjs` | `compare-desk-1x.md` (+ `home-frames` log, not yet scored) | no |
| B16 P0 | OWNER-PENDING | The owner judges smoothness in their own Chrome | owner review | `owner.json` | **B16** |
| C01 P0 | PARTIAL | Every M group measured on the reference, including carousel snap and wipe origin | `register.mjs c01` + a new reference recording | `register-c01.json`, `qa/metrics/ref-touch.json` | **NEXT_SESSION §3 step 5 (harness change)** |
| C02 P0 | FAIL | M1–M6 inside tolerance; M1 currently compares exact `rgb()` values (A2-10) | `perf.sh` touch | `qa/compare-touch.md` | **A2-10** |
| C03 P0 | PASS | 44 px at rest, no tap flash, hover only under `(hover: hover)` | `register.mjs c03` + `touch-targets.mjs` | `register-c03.json` | no |
| C04 P0 | PASS | Home at 12 sizes en+hi (24 runs) + every further page (156 loads): no sideways scroll, no text past an edge, no clipping, header whole | `register.mjs c04` | `register-c04.json` | no |
| C05 P0 | FAIL | 3d-low at 4x within one frame; 6x runs 2d or within one frame; in-app gets 2d; phone 6x still fails | `register.mjs c05` inside `perf.sh` | `register-c05.json` | **P2-02** |
| C06 P0 | OWNER-PASS | Written conflict note + owner answer | recorded decision | `owner.json` | done (L-33) |
| C07 P1 | OWNER-PENDING | Owner runs `DEVICE-TEST-SCRIPT.md` on a mid Android, iPhone Safari, Firefox, 120 Hz | owner | `owner.json` | **C07** |
| D01 P0 | PASS | ≥ 4 heroes, distinct cameras/colour worlds, copy in DOM, 0 overlaps at 12 points per hero on desk-1x + four further viewports (390×844, 844×390, 1024×768, 568×320) | `scene-check.mjs` | `scene.json` | no |
| D02 P0 | PASS | Hero 1 name inside screen, ≥ 40 % width, at device DPR | `scene-check.mjs` | `scene.json` | no |
| D03 P0 | PASS | Six story beats reached and captured with objects on screen | `scene-check.mjs` | `scene.json` | no |
| D04 P1 | PASS | Rings/pearls on screen, 0 overlaps at 12 points | `scene-check.mjs` | `scene.json` | no |
| D05 P1 | PASS | 7 occasions, 7 worlds, every label linked to its template row | `scene-check.mjs` | `scene.json` | no |
| D06 P0 | OWNER-PENDING | The owner judges the heroes against the contact sheet | owner review | `owner.json` | **D06** |
| D07 P0 | PASS | Continuity rule across every flight (no pop/cut) | `scene-check.mjs` | `scene.json` | no |
| E01 P0 | PASS | 21 checks: every Home section, en/hi, static tier, no errors | `node scripts/qa/e01.mjs` | `e01.json` | no |
| E02 P0 | PASS | Marketplace behaviour 45/45 + layout/keyboard/contrast; ***the templates section itself is INCOMPLETE (L-39)*** | `market.mjs`, `market-layout.mjs`, `market-keyboard.mjs`, `market-contrast.mjs` | `market.json`, logs | **L-39 / L-39a** |
| E03 P1 | PASS | About + How it works pages, en/hi/desk/touch | `site.mjs` | `site.json` | no |
| E04 P1 | PASS | Playground interactions | `site.mjs` | `site.json` | no |
| E05 P1 | PASS | Contact/Start/Partners UI, nothing sent | `site.mjs` | `site.json` | no |
| E06 P1 | PASS | Pricing/FAQ, no invented numbers, FAQPage data | `site.mjs` | `site.json` | no |
| E07 P2 | PASS | Category/occasion pages | `site.mjs` | `site.json` | no |
| E08 P1 | PASS | en+hi key parity; 5 further languages scaffolded and complete in invite+studio; all flagged for review | `languages-check.mjs`, `lang-check.mjs` | `languages.json`, log | native speakers (owner resource, G-AC8) |
| F01 P0 | PASS | 5 tiers same content; WebGL failure → 2d; context loss → 2d, restore once | `register.mjs f01` | `register-f01.json` | no |
| F02 P0 | PASS | axe 0 serious/critical on 14 pages ×2×2 + 5 app pages; skip link; canvas aria-hidden; pause control; keyboard sweeps | `a11y-check.mjs` | `a11y.json` | no |
| F03 P0 | PASS | `tsc -b` + build; console clean; 198.0/200 KB; 2436/4096 KB | `checks.mjs` | `checks.json` | no |
| F04 P0 | PASS | 0 unexplained claims/number hits | `checks.mjs` | `checks.json` | no |
| F05 P2 | OWNER-PENDING | Production notes: Next.js client islands; plain three.js vs React Three Fiber | a short note + owner decision | `owner.json` | **F05 (no id recorded yet)** |

### 3.3 Rows where 100 % is impossible without an owner decision

| Row(s) | Why 100 % is blocked | Decision id | What the owner must say |
|---|---|---|---|
| A02 | The colour system is approved (L-34b), but A02 is an OWNER row and no owner result exists in `qa/results/owner.json`; "extraordinary premium" is the owner's call | L-34, L-34a, L-34b | A02 pass (with the contact sheet / live URL), or what to change |
| A05 | The Laplacian row needs a baseline from an earlier build, and the script measures the `atelier` look, not the shipped `fan` look; changing scope/baseline is a measuring-method change | A2-17 (§10.3) | approve the baseline + the scope (or provide a capture of the sharpest earlier build) |
| A06 | The new bloom sub-check's first result is FAIL; two owner questions are recorded (is the glow round the letters "restrained"; may the check measure the brightest pixels' noise too) | P4-09 (§10.3) | answer both; a visible change or an accepted result |
| A10 | Stand-ins 21–23 await the owner's art; the manifest can never be complete without it | L-39; REMAINING-WORK §1 row 4 | deliver art 21, 22, 23 (or accept the stand-ins in writing) |
| B04 | U5 is a screenshot metric at ~100 ms resolution near the 15 % edge; slowing the scene did not move it | A2-15 (§10.3) | change the method, or accept the recorded difference |
| B09 | The pixel-uniformity cover method misreads both sites; a method change is the owner's | A2-13 (§10.3) | approve a new measuring method (or a code change to land full cover at `coverSec`) |
| B16 | Smoothness feel in the owner's own Chrome | B16 | owner review |
| C01 | Adding carousel snap + touch wipe origin to the reference recording is a harness change | NEXT_SESSION §3 step 5 | approve the added recording |
| C02 | M1 compares exact `rgb()` colours; ours computes `color-mix()`; the row cannot pass by code alone | A2-10 (§10.3) | list it as an owner-decided difference (L-34b colours) or approve a method change |
| C05 | Phone 3d-low at 6x needs four governor steps, two fit; the fix choice is the owner's | P2-02 | (a) faster governor within the spec, or (b) start 2x screens at DPR 1.5 |
| C07 | Real devices (mid Android, iPhone Safari, Firefox, 120 Hz) | C07 | run `DEVICE-TEST-SCRIPT.md` and report |
| D06 | Heroes feel expensive | D06 | owner review against the contact sheet |
| E02 | The templates section is INCOMPLETE by owner decision; the marketplace checks pass but the section cannot be called done | L-39; L-39a (formats, release, contents, 3D level) | the corrections + the L-39a answers |
| F05 | A production note + a decision (Next.js islands; three.js vs R3F) — **no decision id exists in `OWNER_DECISIONS.md` for this yet** | F05 (no id) | record the decision and the note |
| E08 | The row passes structurally, but "complete" in each language needs native speakers | G-AC8 (docs), no OWNER_DECISIONS row | name the six reviewers (owner resource, not a code change) |
| Release gate | Open S1/S2 defects still block it (`DEFECT-REGISTER.md`; e.g. A2-01 S1, P2-02 S2, A2-12 S2, QA-15 S2, QA-20–22 S2, QA-26 S2, P1-02 S2) | DEFECT-REGISTER ids | close or accept each |

`C06` is already answered (L-33) and is the model for how an OWNER row is closed.

Note on ids: A2-13, A2-15, A2-17, A2-10 and P4-09 are defect-register ids whose fix is a **measuring-method
question**; none has an `OWNER_DECISIONS.md` row yet. They are the owner's under MASTER_PROMPT §10.3 and are
listed as the questions to ask in `NEXT_SESSION.md` §3 step 5. F05 and the C01 recording change have no id at
all yet; that is itself a finding.

---

## 4. Run order and hygiene (unchanged; new checks must obey it)

1. **One browser run at a time.** Never two browsers on one GPU; never a build during a run (`checks.mjs`
   builds and replaces `dist/`; the preview on 5174 reads `dist/`).
2. **Timing runs alone:** `bash scripts/qa/run/perf.sh <prototype/web> <out> <ref dir>` (655 s measured on
   2026-12-07), then `checks.mjs` (builds), then `regression.sh` (4033 s measured), then register parts when
   touched, then `scorecard.mjs`, then `python -I tools/xref_check.py` (0 errors).
3. **Read `summary.txt` line by line.** Every `FAIL` line is a finding; an exit 0 with FAIL lines is not a
   pass (the 2026-12-07 a11y run exited 0 with 4 FAIL lines).
4. **Never re-run to pick a passing run.** B02/B04/B07/B08 flip; report the run as measured. A flaky check
   is a defect (G-19).
5. **Evidence outside the repo**, under an out dir; only derived numbers in `qa/metrics/` and results in
   `qa/results/`. Add the run manifest (G-20) so a green row can be re-opened after the temp folder is gone.
6. **No threshold, tolerance or method change without the owner** (§10.3); any such change is listed in the
   gate report.
7. **New layers do not replace old evidence** until a parity audit shows equal or better coverage; even then,
   removing a check needs the owner.

---

## 5. Suggested order to close the gaps (proposal, not a decision)

1. **Now (cheap, closes row-level holes, no owner):** G-21 wiring — make `home-frames` write a B15 result,
   run the rendered A08 scan (`break/scan.mjs`) into a result, aggregate the rendered contrast scripts under
   A03, and add the run manifest (G-20). G-01 static checks and G-02 unit tests for the pure logic.
2. **Now (prototype quality):** G-12 visual baselines, G-13 Lighthouse CI on the prototype routes, G-19
   flakiness policy.
3. **Phase 5 foundation:** G-16 CI first (nothing else stays green without it), then G-05/G-06/G-07/G-08
   with the first server code, G-15 SAST/SCA in CI, G-17 coverage, G-18 fixtures/FR map.
4. **Before go-live:** G-14 k6 LT-NF on the exact VM, G-15 DAST/pen test, G-10 real devices, G-11 manual
   screen-reader passes.

G-16 is blocked on the owner's own accounts (private GitHub repo / B-01; Phase 5 accounts, REMAINING-WORK §1
row 8) — never created by a bot.

---

## 6. What this card did not do

- **No check was run in this card** (no new timing is claimed; all runtimes in this file are from the
  2026-12-07 `summary.txt`/`perf.log` or the timestamps in the result files).
- **Nothing was installed.** Every tool version is a registry/release reading from 2026-12-08, not an
  installed package.
- **No check, tolerance or measuring method was changed**; no script was edited; nothing was committed.
- Scripts not covered by `regression.sh`/`perf.sh` have **no measured runtime in the repo**
  (`checks.mjs`, the `register` parts other than c05, `audit-visual`, `contrast-rendered`, `header-fit`,
  `hero-frame-sizes`, `invite-shots`, `menu-sizes`, `static-how`, `trace-wheel`, the `diag/*` scripts and the
  standalone `break/*` scripts). This is an evidence gap, listed here rather than guessed.
- The product layers (Phases 5–10) have **no server code**; their tool choices are proposals aligned with
  `docs/testing/TEST_STRATEGY.md` and `docs/devops/CI_CD.md`, to be pinned when the layer is built.

---

## Appendix A — tool versions and where they were read (2026-12-08)

Registry reads via `curl https://registry.npmjs.org/<pkg>/latest`; release reads via the GitHub releases
API. These are the versions named in §2; pin them in the lockfile when the owner approves the install.

| Tool | Version | Source |
|---|---|---|
| Vitest / `@vitest/coverage-v8` | 5.1.2 | registry.npmjs.org |
| fast-check | 4.11.0 | registry.npmjs.org |
| `@testing-library/react` | 16.3.3 | registry.npmjs.org |
| jsdom | 31.0.1 | registry.npmjs.org |
| `@playwright/test` | 1.65.1 (installed core: 1.65.1; latest is 1.65.2) | registry.npmjs.org |
| `@axe-core/playwright` | 4.14.1 (axe-core 4.14.1 already installed) | registry.npmjs.org |
| zod | 4.6.7 | registry.npmjs.org |
| openapi-diff | 0.24.1 | registry.npmjs.org |
| Testcontainers | 12.2.2 | registry.npmjs.org |
| Prisma | 7.10.1 (docs say Prisma 7; 8.0.0-rc is the registry `latest`) | registry.npmjs.org |
| pixelmatch | 8.0.0 (pngjs 7.0.0 already installed) | registry.npmjs.org |
| Lighthouse / `@lhci/cli` | 13.7.0 / 0.16.1 | registry.npmjs.org |
| web-vitals | 6.2.3 | registry.npmjs.org |
| ESLint / Prettier / dependency-cruiser | 10.16.0 / 3.10.2 / 18.9.0 | registry.npmjs.org |
| gitleaks | 8.30.1 | github.com/gitleaks/gitleaks releases |
| Semgrep | 1.188.0 | github.com/semgrep/semgrep releases |
| OSV-Scanner | 2.7.1 | github.com/google/osv-scanner releases |
| Trivy | 0.77.0 | github.com/aquasecurity/trivy releases |
| k6 | 2.4.0 | github.com/grafana/k6 releases |
| OWASP ZAP | 2.17.1 | github.com/zaproxy/zaproxy releases |
| Node | 24.13.1 (installed here; CI_CD says Node 24) | `node --version` |
| pnpm | 10.29.2 (installed here) | `pnpm --version` |
| Postgres / Valkey | `postgres:17`, `valkey/valkey:8` | `docs/testing/TEST_STRATEGY.md` §2, CI_CD §2 |
| GitHub Actions runner | ubuntu-24.04 | CI_CD design; not installed (no repo/remote yet) |

## Appendix B — measured runtimes of record (2026-12-07)

From `%TEMP%\claude\04ae1988a56b98df\732c00a0-d752-4623-97d1-4d74d50b8f5c\scratchpad\regression\summary.txt`
(42 scripts, 4033 s = 67.2 min) and `perf.log` (8 steps, 655 s = 10.9 min). Seconds as the runner recorded
them.

| Script | s | Script | s |
|---|---|---|---|
| b13 | 27 | e01 | 43 |
| keyboard | 154 | market | 87 |
| market-layout | 294 | market-keyboard | 54 |
| market-contrast | 77 | site | 505 |
| portal | 39 | admin | 6 |
| studio | 33 | features | 41 |
| invite | 14 | invite-contrast-en | 41 |
| invite-contrast-hi | 47 | photos | 25 |
| qr | 27 | xlsx | 10 |
| buy | 18 | data | 26 |
| lang | 24 | languages | 10 |
| formats | 48 | music | 17 |
| inapp | 175 | scene | 315 |
| a11y | 828 | hero-titles | 395 |
| header-wipe | 122 | looks | 21 |
| touch-targets | 62 | sweep-desk-en | 44 |
| sweep-desk-hi | 45 | sweep-desk-3dlow | 44 |
| sweep-desk-2d | 42 | sweep-desk-static | 35 |
| sweep-touch-en | 49 | sweep-touch-hi | 49 |
| frames-desk | 35 | frames-touch | 37 |
| frames-3dlow | 34 | frames-2d | 34 |

| perf step | s |
|---|---|
| register c05 | 280 |
| measure-desk | 294 |
| measure-touch | 53 |
| analyze-desk | 5 |
| analyze-touch | 1 |
| compare-desk | 0 |
| compare-touch | 0 |
| sharpness | 22 |
