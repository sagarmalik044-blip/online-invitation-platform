# AUDIT-3 — review-gap audit (owner order, 2026-12-15)

**Card:** `t_84c93b1d` · **Auditor:** ih-quality · **Date:** 2026-12-15/16 UTC · **Mode:** read-only audit — the only file
written is this document (uncommitted); no code, no check, no tolerance, no measuring method changed; no card created.

**Hinglish (owner ke liye):** Jo 62 done cards bina ih-quality review ke close hue the, un sab ka line-by-line audit kar
liya — 23 post-P5-17 cards + 39 purane cards ka coverage map. Koi S1 nahi mila; **3 S2** aur **6 S3** findings hain.
Sabse bada: **main @ `21eb821` ka committed tree khud red hai** — `pnpm turbo lint` (1 lint error), `pnpm format:check`
(25 files) aur fresh-clone par `@inv/core` ke 2 OCR test files fail (gitignored `tessdata_best` chahiye, CI me setup
nahi). Baaki findings: register/PROJECT-REVIEW ki stale status rows (LAUD-10/11, REQ-04/05 fixed ho chuke hain par
"Open" likha hai), LOVE-10 ka disclosed Tamil height gap, aur teen after-the-fact reviews (TPL-ENGINE-2R, EXT-1R,
P6-01R) ke S3 observations jin par abhi koi fix card nahi bana. Fix cards **ih-chief** banaye — maine koi card nahi banaya.

---

## 1. Scope and method

Owner's order: audit every card that completed **without an ih-quality review round** — 23 cards done after the
review hand-off habit started at P5-17 (`t_7f881e3e`, 2026-12-14 14:06 UTC) + a coverage map of the earlier 39 done
cards against the big audits (AUDIT-1, AUDIT-2/2b/2c, REQ-AUDIT-1), auditing any card with no coverage.

Measured on the board DB (`.../boards/invitationhub/kanban.db`, 2026-12-15): done **79** (78 at the card's measurement +
P6-01R `t_cb7abece`), with an ih-quality run **17**, without **62** = **23 post** + **39 pre**. (The 3 after-the-fact
review cards EXT-1R, TPL-ENGINE-2R, P6-01R are themselves ih-quality-run cards; they cover EXT-1, TPL-ENGINE-2, P6-01.)

For every post-P5-17 card: card body + every comment + run metadata read from the board DB; the files it touched read in
the repo / clean snapshot; every numeric claim compared with its evidence file or re-run; gates re-run where still
re-runnable. Result per card: **OK**, **OK with defect(s) AUD3-nn**, or **covered by review card + open S3s**.

### Tree state audited (recorded `ih-worktrees/aud3-evidence/00-tree-state.txt`, 2026-12-15T19:09:04Z)

- Repo `C:\Users\sagar\Downloads\New folder`, `HEAD = 21eb82110e10f109ca4de21b24da22eca58a108d` — *"Merge LOVE-10
  (sticky 7-language switcher) + LOVE-11 (detailed guide, restored sections) — approved"* (2026-12-15 21:29:30 +0530).
- Live working tree at audit time: **67 porcelain lines** (uncommitted approved P6-01 work, in-flight P6-02 events
  module, TPL-ENGINE-5 remainder and TPL-COPY-1 rework — the tree is moving; `git status` changes while the audit runs).
- **Clean snapshot** for gate re-runs: `git -c core.autocrlf=false archive 21eb821` → `ih-worktrees/aud3-base-lf`
  (LF blobs exactly as committed, `pnpm install --offline --frozen-lockfile` → Done 31.9 s). A first archive made
  without `core.autocrlf=false` produced CRLF files and made `prettier --check` flag 251 files — an extraction artefact,
  discarded (`aud3-base`); **all numbers below are from the LF snapshot**.
- **Git worktree** `aud3-wt` (detached at `21eb821`, same lockfile install) used only for `pnpm contracts:check`, which
  needs real git refs (`baseline : main @ 21eb82110e10`, blob `32f128913be3`).
- All gate outputs saved: `ih-worktrees/aud3-evidence/01-gates-clean-head.txt`,
  `02-gates-clean-head-lf.txt`, `03-gates-clean-head-lf-continue.txt`.

---

## 2. Gates re-run on the clean HEAD `21eb821` snapshot

| Gate | Result on clean HEAD | Evidence / detail |
|---|---|---|
| `pnpm turbo typecheck lint test --force --concurrency=4 --continue` | **FAIL — 21/23 tasks, 2 failed** | `@inv/template-runtime#lint`: `src/asset-intake.ts:376:9 error The value assigned to 'staged' is not used in subsequent statements (no-useless-assignment)` — **AUD3-01**. `@inv/core#test`: 2 files failed (accuracy.test.ts, crash-safety.test.ts) — `tessdata_best directory not found` in a fresh snapshot — **AUD3-03**. All other 21 tasks pass: api 15 test files, worker 8, contracts 3, config 1, db parity, template-runtime 13 test files. |
| `pnpm format:check` | **FAIL — 25 files** | 14 `packages/core/src/modules/import-extract/*` (13 `.ts` + `ocr-worker.mjs`) + 6 `tests/golden/import-extract/*.gt.json` = 20 (EXT-1), 4 `packages/template-runtime/src/{asset-intake,contract,licence-gate,qa-matrix}.ts` (partial TPL-ENGINE-5 snapshot), 1 `tests/fixtures/templates/fixture-web2d/story.all-sections.html` = 25 — **AUD3-02**. |
| `pnpm boundary` | PASS | `no dependency violations found (194 modules, 620 dependencies cruised)` |
| `pnpm config:check` | PASS | `7 flags, 5 settings`; seed `7 flag rows, 20 setting rows`; 184 source files; 0 keyed env reads; 0 literal user-facing strings |
| `python -I tools/xref_check.py` | PASS (0 errors) | 23 WARN / 1 CHECK / 13 INFO, allowlisted 23 |
| `pnpm --dir packages/db check:destructive` | PASS | `6 migration file(s)` — no destructive statement |
| `pnpm --dir packages/db test` | PASS | detector self-test all assertions + `PARITY PASS` (143 models / 140 enums) |
| `pnpm license:check` | PASS | `17 expressions, 648 packages` |
| `OASDIFF_BIN=…/oasdiff/1.42.0/oasdiff.exe pnpm contracts:check` (in git worktree at 21eb821) | PASS | `baseline : main @ 21eb82110e10 (docs/api/openapi.v1.json, blob 32f128913be3)` / `No changes detected` / `PASS: no breaking change inside /v1` — FIX-AUD1-01 verified |
| `node checks.mjs` (prototype/love, `love-proto` @ `54f43cb` = main 21eb821 for `prototype/love`) | PASS **13/13** | B01 build 954 ms, F03 87.3 KB, F05 0/18, F10 OD-31 price + LOVE-9 wall, F13 language switcher, F14 guide; exit 0 |
| `pnpm audit --audit-level=high` | PASS | `No known vulnerabilities found` (network) |
| `gitleaks 8.30.1 detect --source . --redact --verbose` | PASS | `51 commits scanned … no leaks found` (12.4 s) |
| Working-tree checks (`packages/template-runtime` lint + prettier on the 4 files) | PASS | The uncommitted approved TPL-ENGINE-5 tree is lint-clean and prettier-clean — the committed partial snapshot is what fails (**AUD3-01/02**) |
| `pnpm --dir packages/core test` (working tree, untracked spike tools present) | PASS 13 files / 99 tests | Same tests fail on the clean snapshot → **AUD3-03** |

**Not re-run:** the full `pnpm test:integration` suite (needs local PostgreSQL 17.12 + Valkey; not started for this
read-only audit — services are F-024-sensitive and P6-02 is mid-write on the shared checkout). Integration claims were
checked against the cards' own evidence folders and code, and against AUDIT-1 / P5-17 / P6-01R / EXT-1R / TPL-ENGINE-*
review evidence. Browser/perf harnesses of the prototype/web S-series were not re-measured (see §5, AUD3-09).

**Working-tree note at audit close:** `python -I tools/xref_check.py` in the live checkout now reports 3 errors, all
from in-flight P6-02's uncommitted `apps/api/README.md` lines 18–19 (`/archive`, `/calendar.ics`, `/link-lifetime` not
yet in `docs/api/ENDPOINT_CATALOGUE_R1.md`) — a running card's state, not an audited card's; the clean `21eb821`
snapshot gives xref **PASS 0 errors** (§2, and this document itself adds 0 xref errors).

---

## 3. The 23 post-P5-17 cards — verdict table

| # | Card | id | Verdict | Basis / defect ids |
|---|---|---|---|---|
| 1 | P5-10 flags + config registry | `t_fbb7d6bd` | **OK** | Flags kernel (`packages/core/src/kernel/flags/*`) present; config registry + seed agree (`pnpm config:check` PASS 7 flags/5 settings/20 seed rows); unknown-flag/store-failure safe-value tests exist and pass (`@inv/core` 11/13 files pass in clean snapshot; the 2 fails are EXT-1's — AUD3-03); boundary PASS; xref PASS. Claims match (settings count moved 4→5 by CODE-1's currency setting, flags keep 7). |
| 2 | LOVE-5 working invitation demo + preview + price | `t_4e1dd22a` | **OK (superseded in part by OD-32)** | Checked post-hoc by AUDIT-2b/2c + REQ-AUDIT-1: LAUD-03 click fix verified by 2b; OD-31 price block verified by F10 (`checks.mjs` 13/13); `/demo/invite` route later removed by LOVE-8/OD-32 (expected). Its 10/11 F10 issue closed by FIX-LAUD-09. |
| 3 | LOVE-6 fix AUDIT-2's 8 defects | `t_b96493fc` | **OK** | AUDIT-2b `t_b4a4bf97` re-audited and **closed LAUD-01..08** with evidence (clean crops pixels; 390 stickers 0 px² overlap; real click; h1 60/60; MANIFEST 52=52; README/ASSETS; row 06; "Recommended"). |
| 4 | FIX-AUD1-DOCS | `t_6bad774c` | **OK** | `OWNER_QUEUE.md:15,19,26` refreshed; register AUD1-01..07 rows closed with card ids; ADR-005/012/021 refs corrected; `xref` PASS on clean snapshot. (Its `PROJECT-REVIEW`/register "LAUD-10/11 open" lines became stale after HYGIENE-1 — see AUD3-04.) |
| 5 | FIX-AUD1-04 ledger TRUNCATE guards | `t_c0527080` | **OK** | Migration `20261214123045_ledger_truncate_guards` present; 6-migration clean apply gate: `check:destructive` PASS 6; `packages/db test` PASS (exemption tests: BEFORE TRUNCATE trigger / CONSTRAINT TRIGGER exempt; AFTER TRUNCATE, TRUNCATE beside guard, OR REPLACE, EXECUTE PROCEDURE, GRANT ALL all fail closed). |
| 6 | LOVE-7 kill every "demo" label | `t_e0fb6ae7` | **OK (superseded in part by OD-32)** | AUDIT-2b checked the LOVE-7/8 tree: 0 demo/prototype in DOM+bundle, 41 anchors 0 bad, CTA clicks land, paths render one page. The `/invite` page was then removed by LOVE-8 per OD-32. |
| 7 | FIX-AUD1-01 contract gate baseline + dump.rdb + authz echo | `t_ae6f4c6b` | **OK** | Re-verified live: `pnpm contracts:check` in a git worktree at 21eb821 prints `baseline : main @ 21eb82110e10 (blob 32f128913be3)` → PASS; `check.mjs` resolves `--baseline` → `--baseline-ref` → main → origin/main → HEAD → labelled working-tree fallback; `ci.yml` runs `contracts:check` before `contracts:build` and has `fetch-depth: 0`; `.gitignore:15` ignores `dump.rdb`; authz echo names the real matrix test. |
| 8 | LOVE-8 remove the invitation page | `t_17c2a1f9` | **OK** | AUDIT-2b final tree (LOVE-6+7+8): `/invite`, `/demo/invite`, unknown paths render the one marketing page; 41 anchors 0 bad; 34/34 real clicks landed; heights Δ0; `checks.mjs` 13/13 now. `Invite.tsx`/`AppLink.tsx`/`invite.css` gone from HEAD. |
| 9 | P5-07b scheduler tick duplication | `t_80f64718` | **OK** | Code read: `SchedulerManager` keeps `registered: Set`, upserts each executable declaration **once per leadership term**, clears on loss and re-registers (`apps/worker/src/runtime/schedulers.ts:25-32,144,159-160,179-193,242`); test bound untouched (`tests/integration/worker.integration.test.ts:491-537`, `expect(ticks).toBeLessThanOrEqual(9)` at :531), window-start comment + concurrent boot at :496-512 per the chief's AUD1-02 ruling; 22 evidence files in `ih-worktrees/p5-07b-evidence`. Integration not re-run (no PG/Valkey; P6-02 mid-write). |
| 10 | GOV-2 daily report frozen snapshot | `t_0120ae07` | **OK** | Verified in `C:/Users/sagar/AppData/Local/hermes/cron/jobs.json`: job `cadebf039b94` prompt now contains `invitationhub ls` and `board nahi padha`, and **no** old task ids (`t_7bff8b30`/`t_6cf3c14b` absent). OQ-03/OQ-05 rows updated in OWNER_QUEUE by FIX-AUD1-DOCS. |
| 11 | LOVE-9 review wall + rating line + spec-talk | `t_482d8f83` | **OK, REQ-01 open** | AUDIT-2c `t_6e15d6c9` independently checked the LOVE-9 diff: 32/32 checks PASS, wall `4.8 ★★★★★ · Verified reviews` + 8 cards, old slot text 0, heights reviews +0.62 %, console 0. Known open governance row **REQ-01** (sample reviews labelled "Verified reviews" vs BR-94; owner decision pending) stays in the register — not a new defect. |
| 12 | FIX-LAUD-09 checks.mjs F10 | `t_bfea07f0` | **OK** | `node checks.mjs` in love-proto = **13/13 PASS**; F10 prints `3/3 plans ₹1,300 · struck ₹1,688 · 23% off; 4.8 ★★★★★ · Verified reviews, 8 cards; 0 old slot words (DOM+bundle)`; F09's stale label noted (REQ-06). Evidence `fix-laud-09-evidence` (18 files) has before/after + two planted-failure runs. |
| 13 | DOC-1b stale docs sync | `t_8aeaaf54` | **OK with AUD3-04** | Docs updated (PROJECT-REVIEW open-rows line, 6-migration row, AUD1 status cells, love-proto README/ASSETS 8 fonts / 11/11 / F10 text). Its own LAUD-11 fix left the register row + PROJECT-REVIEW line saying "LAUD-11 open" → **AUD3-04**. |
| 14 | HYGIENE-1 MANIFEST out of dist + P-20 literals | `t_650fdf69` | **OK with AUD3-04** | `prototype/love/vite.config.ts:9,51,84` has `excludeArtManifest()` + `missingAsset404()`; `dist/art/MANIFEST.md` absent; `public/art/MANIFEST.md` present (178 lines); checks 13/13; P-20 literals moved to site.json. Register rows LAUD-10/REQ-04 left Open → **AUD3-04**. |
| 15 | CI-1 fix 3 red GitHub jobs | `t_d9915c6a` | **OK** | `pnpm format:check` on clean HEAD does not flag `rate-limit.ts`/`.test.ts` (formatted); `ci.yml` integration step carries `ADMIN_DATABASE_URL` + `APP_DATABASE_URL` alongside `DATABASE_URL`/`APP_API_DATABASE_URL`/`VALKEY_URL` (grep lines ~283-291); probe scripts `better-auth-probe*.mjs` gone. Semgrep not re-run here (binary not invoked); evidence `ci-1-evidence` 14 files. The later 25-file format failure is EXT-1/TPL-ENGINE-5, not CI-1 (**AUD3-02**). |
| 16 | P6-PLAN Phase 6 card breakdown | `t_3f55728d` | **OK** | `docs/orchestration/PHASE6-PLAN-2026-12-15.md` exists — 578 lines, 33 `P6-` slice headers, xref PASS on clean snapshot; plan-only, no card/code created by it. Spot-checked its 143 models/140 enums/144 tables figures against schema/README (match). |
| 17 | OCR-SPIKE-1 OCR engine comparison | `t_e231ee78` | **OK** | Report `docs/orchestration/OCR-SPIKE-REPORT-2026-12-15.md` (27,114 B) and `tests/spikes/ocr/evidence/metrics.json` exist; report table matches summary: Tesseract a–e 99.17 % (119/120, name 98.33 %, phone 100 %), EasyOCR 99.17 % with f 0 %, PaddleOCR 97.5 % a–e / 83.33 % f, no engine clears 98 % with handwriting; the 3 xref errors the report caused were fixed by EXT-1 (xref PASS now); EXT-1R reproduced the golden numbers exactly. |
| 18 | LOVE-10 sticky language switcher | `t_7f350c47` | **OK with AUD3-05** | `node checks.mjs` 13/13 (F13 language-switcher row PASS: 7 endonyms in own script, one-click en→hi, html lang + localStorage, Arrow/Home/End/Tab/Esc, glow once, reduced-motion off); F13 added only (+236/−0, verified in LOVE-11 review `t_b9bd6645`); 7 dictionaries validate. **AUD3-05**: Tamil @1440 exceeds the card's "heights ±8 % unchanged" acceptance (doc +8.8 %, 8 sections +10.2–18.3 % vs English) — disclosed in `prototype/love/README.md:154` and accepted non-blocking by LOVE-11 review. |
| 19 | CI-2 gitleaks + pnpm audit | `t_8b28d8da` | **OK** | Re-ran: `gitleaks 8.30.1 detect --source . --redact --verbose` → 51 commits, **no leaks found**; `pnpm audit --audit-level=high` → **No known vulnerabilities found**; `.gitleaks.toml` has `useDefault = true` + 3 narrow AND allowlists; lockfile resolves `better-auth@1.7.30`, `drizzle-orm@0.45.4`, `effect@3.22.6`, `lodash@4.18.1`, `@better-auth/cli@1.5.0-beta.13` (chief ruling 2026-12-15). |
| 20 | EXT-1 import-extract module | `t_65ba3a22` | **APPROVED by EXT-1R + AUD3-02/03 + open S3s** | EXT-1R `t_86b22e33` re-ran 13 files/99 tests, 99.17 % golden, turbo 23/23 on its tree, boundary/config/xref/license — APPROVED, 4 S3 findings (AUD3-07). Committed state adds **AUD3-02** (20 unformatted files: 14 in `import-extract` incl. `ocr-worker.mjs` + 6 golden JSON) and **AUD3-03** (tests need gitignored `tessdata_best`; fresh snapshot fails 2 files/10 tests; CI has no setup). |
| 21 | CI-3 licence allowlist | `t_eec1d884` | **OK** | `pnpm license:check` PASS on clean snapshot: `every licence is on the allowlist (17 expressions, 648 packages)`; three expressions have reasons + paths in `tooling/license-check/check.mjs`. |
| 22 | TPL-ENGINE-2 section registry v1 + theme tokens v1 | `t_7fd9e03e` | **APPROVED by TPL-ENGINE-2R + AUD3-02/06** | TPL-ENGINE-2R `t_100e084c` re-ran package 11 files/148 tests, turbo 23/23, bundle 18.36 KB gz zod-free, boundary/config/xref/a11y/visual — APPROVED, 5 S3 findings (AUD3-06). Its generated `story.all-sections.html` is one of the 25 unformatted files in HEAD (**AUD3-02**). |
| 23 | P6-01 tenants/host provisioning//v1/me | `t_bfa6a7a7` | **APPROVED by P6-01R + AUD3-08** | P6-01R `t_cb7abece` reviewed the isolated 23-file snapshot (HEAD 21eb821 + P6-01 only; P6-02 had overwritten 10 files in the shared checkout), re-ran P6-01 integration 19/19 + full 85 tests, turbo 20/20, boundary/config/xref/contracts/db — APPROVED, 7 S3 observations (AUD3-08). P6-01 remains uncommitted while P6-02 runs. |

Counting: 20 cards verdict **OK** — 17 plain OK and 3 with a residue row attached (DOC-1b, HYGIENE-1 → AUD3-04;
LOVE-10 → AUD3-05) — and 3 **APPROVED by after-the-fact review cards** (P6-01, TPL-ENGINE-2, EXT-1) with open S3s
carried as AUD3-06/07/08; LOVE-9 stays OK with REQ-01 already open in the register. **No card had an S1; no card's
core claim was found fabricated.**

---

## 4. Defect rows AUD3-nn

| ID | Sev | Where | Evidence (command → output) | Why it is a defect | Suggested fix |
|---|---|---|---|---|---|
| **AUD3-01** | **S2** | Committed `main @ 21eb821` — `packages/template-runtime/src/asset-intake.ts:376:9` | Clean snapshot `02-gates-clean-head-lf.txt`: `pnpm turbo typecheck lint test --force --concurrency=4 --continue` → `Tasks: 21 successful, 23 total … Failed: @inv/core#test, @inv/template-runtime#lint`; lint: `asset-intake.ts 376:9 error The value assigned to 'staged' is not used in subsequent statements no-useless-assignment`. The live working tree's `pnpm --dir packages/template-runtime lint` → clean. | HEAD contains a **mid-card snapshot of TPL-ENGINE-5** swept into the owner's commit `d7f338b`/`21eb821`; the committed tree fails a CI gate (`turbo lint`), so every fresh clone/CI run on `main` is red. The verified final TPL-ENGINE-5 tree is uncommitted (and TPL-COPY-1 rework touches the same package). | Owner commits the approved TPL-ENGINE-5 tree (after TPL-COPY-1 rework is reviewed) — or a fix card runs prettier/lint on `asset-intake.ts`; then re-run `pnpm turbo typecheck lint test --force` on a clean clone before declaring `main` green. |
| **AUD3-02** | **S2** | Committed `main @ 21eb821` — 25 files: `packages/core/src/modules/import-extract/*` (14: 13 `.ts` + `ocr-worker.mjs`), `tests/golden/import-extract/{a..f}*.gt.json` (6), `packages/template-runtime/src/{asset-intake,contract,licence-gate,qa-matrix}.ts` (4), `tests/fixtures/templates/fixture-web2d/story.all-sections.html` (1) | `03-gates-clean-head-lf-continue.txt`: `pnpm format:check` → `Code style issues found in 25 files` (list pasted). CI static job runs `pnpm format:check` (`.github/workflows/ci.yml:140`). Live tree: import-extract + golden 20 files still warn; template-runtime 4 files → `All matched files use Prettier code style!` (approved uncommitted TPL-ENGINE-5 fixes those). | EXT-1 committed its module + golden set **without Prettier formatting** (its gates list did not include `format:check`), and TPL-ENGINE-2's generated story page is still not Prettier-stable (its own TPL-ENGINE-2R S3 #1, now realised on `main`). Result: CI static job red on `main`. | Run `pnpm exec prettier --write` on the EXT-1 files + golden JSON (a mechanical fix card or the owner's commit), fix the story-page generator/formatting (TPL-ENGINE-2R #1), commit the approved TPL-ENGINE-5 tree; then `pnpm format:check` exit 0. |
| **AUD3-03** | **S2** | `packages/core/src/modules/import-extract/test-support.ts:48-54` (+ tests `accuracy.test.ts`, `crash-safety.test.ts`) vs `.github/workflows/ci.yml` unit job | Clean snapshot without untracked spike tools: `pnpm --dir packages/core test` → `Test Files 2 failed | 11 passed (13)`, failures `TypeError: tessdata_best directory not found. Looked at: …/tests/spikes/ocr/tools/tessdata_best, C:/Program Files/Tesseract-OCR/tessdata_best, /usr/share/tesseract-ocr/tessdata_best`. The path is gitignored (`tests/spikes/ocr/.gitignore:6`). Working tree (untracked tools present): 13 files / 99 tests pass. `ci.yml` unit job (`pnpm test:unit`, `pnpm turbo test`) has no Tesseract/tessdata install step (grep `tesseract|tessdata` in ci.yml → 0 hits). | On a fresh clone / GitHub Actions the `unit` job will fail: the committed EXT-1 tests depend on a 72 MB gitignored download that CI never installs. Reproducibility gap in EXT-1's committed tests. | Add a pinned CI setup step (Tesseract 5.4.0 + `tessdata_best` eng/hin/mar/guj/ben/tam/tel — same source as `tooling/DOWNLOADS.md`), or split OCR tests into an integration profile that skips-with-note when the binary is absent and document the requirement; re-run `pnpm test:unit` + `pnpm turbo lint typecheck` on a clean clone. |
| **AUD3-04** | **S3** | `prototype/web/DEFECT-REGISTER.md` lines 167 (LAUD-10), 168 (LAUD-11), 179 (REQ-04), 180 (REQ-05); `docs/orchestration/PROJECT-REVIEW-2026-12-14.md` lines 10 and 53 | `regstatus.mjs` output: all four rows say `Open — … no card yet`; PROJECT-REVIEW:10/53 says "LAUD-10 and LAUD-11 remain open". Meanwhile: `dist/art/MANIFEST.md` absent in the LOVE-11 build and `vite.config.ts:9,51` exclude it (HYGIENE-1); `prototype/love/README.md:199` and `ASSETS.md:9` say **eight** families (DOC-1b); P-20 literals moved to site.json (HYGIENE-1, rendered snapshot identical); README says 13/13 (LOVE-11). | Register discipline broken: fixed defects still listed as open "no card yet", and the review doc repeats it — an auditor/owner reading the register gets the wrong open-defect state (affects LAUD score / routing). | Sync the four status cells + PROJECT-REVIEW lines with the closing cards: LAUD-10 & REQ-04 → closed by HYGIENE-1 `t_650fdf69`; LAUD-11 & REQ-05 → closed by DOC-1b `t_8aeaaf54` (+ LOVE-11 for checks count). No behaviour change. |
| **AUD3-05** | **S3** | `prototype/love/README.md:154` (Known gaps); LOVE-10 card acceptance | README: `ta runs longer (+8.8 % doc; 8 text-heavy sections 10–18 % above English at the same font size …)`. Love-11 review `t_b9bd6645` recorded it as a non-blocking known gap. | The card's acceptance said "heights ±8 % unchanged"; the Tamil page at 1440 is outside ±8 % in 8 sections. It is disclosed honestly, not hidden — but the acceptance was not literally met and no tolerance exception is recorded. | Either record an explicit chief/owner tolerance exception for script-length languages (document in README/acceptance) or open a small typography card for Tamil (line-height/letter-spacing/font-size tuning) and re-measure the 7 languages. |
| **AUD3-06** | **S3** | `t_100e084c` (TPL-ENGINE-2R, APPROVED) — 5 S3 observations, no register row, no follow-up card | Review comment: (1) `tests/fixtures/templates/fixture-web2d/story.all-sections.html` not Prettier-stable → `format:check` red (now real on main — AUD3-02); (2) registry/reduced-motion notes describe animations that do not exist (0 keyframes); (3) motion preset `delayMs`/`easing` accepted by schema, not emitted (`render.ts:82-85`); (4) ENGINE.md:147 "must declare its pair" vs body-only script entry accepted (`contract.ts:134-141`); (5) "structural CSS uses only tokens" overstated (type sizes/letter-spacing/grid literals). | Approved with non-blocking findings, but no card exists yet — they will be lost unless the chief routes them. | One small follow-up card (ih-templates) for #2–#5 + #1 handled with AUD3-02. |
| **AUD3-07** | **S3** | `t_86b22e33` (EXT-1R, APPROVED) — 4 S3 findings, no follow-up card | Review comment: (1) "No `process.env` read" false — `ocr-worker.mjs:53` spreads whole env into tesseract subprocess; `config:check` regex blind to spreads; (2) `warmup()` OK with missing binary (`ocr-worker.mjs:118-124`) → misconfigured deploy passes boot, first request 503; (3) failed slot replacement never retried (`ocr-pool.ts:616-633`) → pool capacity shrinks permanently, later 429s; (4) hard-coded caps outside config (`RECENT_SAMPLE_CAP 200`, pdf maxBuffer 4 MB, filename 255/contentType 120, stderr 400). | Same: approved with open hardening findings, no card. | One hardening card (ih-ai) — fix 1–3 with tests/probes, move caps to config; update `docs/ai/IMPORT-EXTRACT.md`. |
| **AUD3-08** | **S3** | `t_cb7abece` (P6-01R, APPROVED) — 7 S3 observations, no register row | Review comment §D: revoked OWNER membership re-created by provisioner (resolver calls it when no active personal-OWNER row); `users.status` unchecked; provisioner `FOR UPDATE` tx per request for non-provisioned actors; malformed/missing/non-JSON body → 500 INTERNAL on PATCH `/v1/me` (**pre-existing app-wide**, same on P5-17 ceremonies); global `users_phone_e164_key` 409 oracle; backfill loads all ids; no Origin/CSRF on `/v1/me` (consistent with P5-17; BFF owns it). | Same: approved with observations; no card yet. | Route: malformed-JSON 500 → ih-architect app-wide error-handling card; revoked-membership/users.status → P6-17/P6-25; the rest to ih-api/P6-02 review. |
| **AUD3-09** | **S3** | Pre-habit S-series (`t_6cf3c14b` S1, `t_bcc42b40` S2, `t_9a53a5d9` S3, `t_f5e592fe` S4, `t_329098f5` S6, prototype/web) | `git branch --merged main` → `hermes/site/qa-42` **not merged** (owner commits `68d0de5`, `8083049` at tip); `hermes/site/a2-03` and `hermes/site/a2-14` at `70c89ea` with uncommitted changes in `ih-worktrees/s2-wipes`, `ih-worktrees/s3-a214` (e.g. `Backdrop.tsx` WORD_EDGE: main `21eb821` version has 0 matches, s2-wipes has 3); main register rows `QA-42`, `A2-03`, `A2-12`, `A2-14` still describe the pre-fix Phase 4 state. Evidence dirs exist (`s1-qa42-evidence` 3 dirs, `s2-wipe-evidence` 126 files, `s3-a214-evidence` 16, `s4-a2-12-evidence` 21, `s6-a214-evidence` 64). | These 6 cards have **no coverage** by any big audit and their work lives outside `main`; the owner has not been asked (or has not answered) to merge them. The prototype/web register in `main` therefore does not reflect work already claimed done. | ih-chief: put the merge/commit question to the owner (merge `hermes/site/qa-42` and the s2/s3/s6 worktree changes, or mark them superseded), then sync `prototype/web/DEFECT-REGISTER.md` rows QA-42/A2-03/A2-12/A2-14 to the truth. |

No S1 rows; 3 S2 rows; 6 S3 rows.

---

## 5. The 39 pre-habit cards — coverage map

Coverage = a named section of AUDIT-1 (`t_96812f3d`), AUDIT-2 (`t_5c925dff`), AUDIT-2b (`t_b4a4bf97`), AUDIT-2c
(`t_6e15d6c9`) or REQ-AUDIT-1 (`t_2c42b891`) that re-ran/checked that card's work. "Partly" = the card's area was
covered by a gate/migration/spot-check but not every claim.

| Card | id | Coverage | Verdict |
|---|---|---|---|
| P5-01 RLS spike | `t_e2743c09` | AUDIT-1 §2, scope | OK |
| P5-04 schema v0 | `t_6d82ebc2` | AUDIT-1 §1/§2/§4 (4,128 lines, sha, migrations) | OK |
| P5-04 ruling (ADR-021) | `t_fd21439f` | AUDIT-1 §2 + §5 (migration history applied fresh) | OK (partly) |
| P5-05 kernel | `t_e76df7f7` | AUDIT-1 §4 spot-check 1 (49 error codes) | OK |
| P5-06 API skeleton | `t_215fe21d` | AUDIT-1 scope + gates (turbo, boundary, contracts, xref) | OK |
| P5-07 worker skeleton | `t_31354acc` | AUDIT-1 §4 spot-checks 2/3 (27 queues/69 jobs, jobId rule) | OK |
| P5-08 auth | `t_fdae40ba` | AUDIT-1 scope (superseded by P5-08a/b/c, all in scope) | OK |
| P5-08a auth part 1 | `t_0dab51a3` | AUDIT-1 §2 (migration 002 applied fresh) | OK |
| P5-08b auth part 2 | `t_9cf76483` | AUDIT-1 §4 spot-check 4 (E2E 12/12, replay 401) | OK |
| P5-08c migration 003 + E2E | `t_870e9433` | AUDIT-1 §2/§4 | OK |
| P5-09 policy engine | `t_43e01828` | AUDIT-1 §4 spot-check 5 (108 cells, 126 matrix tests) | OK |
| P5-11 ledger core | `t_7ba673e5` | AUDIT-1 §2 (ledger 64/0; triggers; direct probes) | OK |
| P5-12 test harness | `t_aa94c942` | AUDIT-1 scope (risk: fixture routes recorded) | OK |
| P5-13a CI + security gates | `t_62acf5d5` | AUDIT-1 scope + gates; tofu/lang re-run | OK |
| P5-14a environments/IaC local | `t_92d7cb7d` | AUDIT-1 +1 (tofu fmt/validate) | OK |
| CI-2 integration job (first) | `t_19d57704` | AUDIT-1 scope (ci.yml migration-check job) | OK |
| DB-4 TRUNCATE detector | `t_8d84b512` | AUDIT-1 §3 (GRANT ALL probe exit 1) | OK |
| AR-1 auth doc conflicts | `t_8aebf33e` | AUDIT-1 §4 +2 (consent_records no grant) | OK |
| AR-2 auth grants/RLS ruling | `t_6c4da6fb` | AUDIT-1 §2/§5 | OK |
| AR-3 ledger security rulings | `t_f2f74284` | AUDIT-1 §6 risk list | OK |
| M1 Prisma schema | `t_5b17a8be` | partly: AUDIT-1 §2 parity 143/140 + fresh migrate | OK (partly) |
| DOC-1 ADR-021/ADR-012 fix | `t_4232b571` | partly: AUDIT-1 §5 checked both amendments | OK (partly) |
| ART-1B reference artwork | `t_43d7138f` | partly: AUDIT-1 §5 OD-29 manifest → AUDIT-2 LAUD-01/05 → AUDIT-2b closed | OK (partly) |
| P5-03 monorepo scaffold | `t_d9d61c4e` | partly: AUDIT-1 §1 turbo/boundary/config gates | OK (partly) |
| LOVE-3 rebuild prototype/love | `t_ee88616d` | AUDIT-2 baseline + REQ-AUDIT-1 | OK |
| LOVE-3b restore drifted sections | `t_7a93a173` | AUDIT-2 (§1 heights) | OK |
| LOVE-4 R1 features | `t_7ab78c8f` | AUDIT-2 explicit scope (§7 content vs PRD) | OK |
| **S0 baseline verify** | `t_1b9ac66a` | **none — audited here** | OK: comment table matches TEAM_MEMORY "Now"; drift recorded; no repo file changed; preview PID 35876 noted. |
| **QA-1 testing inventory** | `t_ed5cf108` | **none — audited here** | OK: `prototype/web/qa/TEST-PLAN.md` exists (448 lines, matches claim); inventory numbers not re-counted line by line. |
| **P5-A Phase 5 readiness plan** | `t_7bff5eb0` | **none — audited here** | OK: `docs/orchestration/PHASE5-READINESS.md` exists (243 lines); plan only. |
| **P5-B local environment probe** | `t_880297b9` | **none — audited here** | OK: report lives in the card comment (17,821 chars) + journal; nothing installed; no artifact missing. |
| **M0 monorepo skeleton** | `t_f6d71bf7` | partly (AUDIT-1 gates) | OK: `pnpm-workspace.yaml`, `turbo.json`, `apps/api/src/*` exist; superseded by later cards. |
| **S1 QA-42 cold-load stall** | `t_6cf3c14b` | **none — audited here** | **AUD3-09**: evidence dirs exist (`s1-qa42-evidence/{captures,harness,traces}`); branch `hermes/site/qa-42` **not merged into main**. |
| **S2 A2-03 wipes** | `t_bcc42b40` | **none — audited here** | **AUD3-09**: evidence 126 files; fix uncommitted in `ih-worktrees/s2-wipes` (WORD_EDGE present there, absent in main). |
| **S4 A2-12 frame stalls** | `t_f5e592fe` | **none — audited here** | **AUD3-09**: measure-only, 21 evidence files; register rows live in unmerged worktree. |
| **GOV-1 news-script ratification** | `t_e3e0b22a` | **none — audited here** | OK: ratified under OD-27; OWNER_QUEUE row OQ-03 says "Ratified. 144-line version stays"; live file is 144 lines. |
| **S3 A2-14 repeatable measure** | `t_9a53a5d9` | **none — audited here** | **AUD3-09**: evidence 16 files; branch work uncommitted in `s3-a214` worktree. |
| **P5-02 edge-cache spike (local)** | `t_733cb906` | **none — audited here** | OK: `tests/spikes/guest-shell` 26 files tracked in git; claim is local-only (no edge numbers); not re-run (needs wrangler). |
| **S6 A2-14 counter curve** | `t_329098f5` | **none — audited here** | **AUD3-09**: evidence 64 files; register A2-14 row in main still pre-fix. |

**Counts:** 27 covered (22 fully + 5 partly) · **12 with no coverage** → audited here: 8 OK, 4 S-series cards carry
the single systemic finding **AUD3-09** (work not in `main`). All 39 are accounted for (27 + 12 = 39).

---

## 6. What the audit confirmed about the review-gap period

- Every one of the 23 post-P5-17 cards had a real, checkable outcome; the three biggest code cards (P6-01,
  TPL-ENGINE-2, EXT-1) were already covered by the after-the-fact review cards (P6-01R, TPL-ENGINE-2R, EXT-1R — all
  **APPROVED**, no S1/S2 at review time), and the LOVE screens by AUDIT-2b/2c + REQ-AUDIT-1. The gap was **not** a
  hidden bad build; it was (a) **unregistered S3 findings** from those reviews, (b) **status drift** in the register /
  PROJECT-REVIEW, and (c) the **committed main tree** (`21eb821`) being red on lint/format/fresh-clone unit tests
  because the owner's mid-card commits swept partial/unformatted snapshots (EXT-1, TPL-ENGINE-5 part).
- Review-gate rule 1 (`REVIEW-GATE-RULES-2026-12-15.md`) now requires `kanban_request_review` → ih-quality for every
  card; these findings show why: the two S2s on the committed tree would have been caught by a clean-tree gate run at
  hand-off, and the S3 observations would have had register rows.

## 7. Routing for ih-chief (no cards created by this audit)

1. **Fix card A — "main @ 21eb821 clean gates"** (ih-devops + ih-templates/ih-ai): owner commits the approved
   TPL-ENGINE-5 tree after TPL-COPY-1 rework; `prettier --write` the EXT-1 module + golden JSON; fix the
   `story.all-sections.html` Prettier stability; add the CI Tesseract/tessdata setup or test split; prove
   `pnpm format:check`, `pnpm turbo typecheck lint test --force`, `pnpm test:unit` on a clean clone. (AUD3-01/02/03 +
   TPL-ENGINE-2R #1)
2. **Fix card B — "register + review-doc status sync"** (ih-docs): AUD3-04 rows + PROJECT-REVIEW lines; AUD3-05
   exception text if the chief/owner accept the Tamil gap as documented.
3. **Follow-up hardening cards**: TPL-ENGINE-2R S3 #2–#5 (AUD3-06), EXT-1R S3 #1–#4 (AUD3-07), P6-01R observations
   (AUD3-08).
4. **Owner question**: prototype/web S-series branches — merge/commit `hermes/site/qa-42` and the s2-wipes / s3-a214 /
   s6 worktree changes, or mark them superseded; then sync the main register rows (AUD3-09).
5. **No S1; nothing in this audit blocks a card or changes a decision.** Every defect is traceable to a command
   output in `C:\Users\sagar\Downloads\ih-worktrees\aud3-evidence\` (00–03) or to a named review card comment.

---

*Read-only audit by ih-quality `t_84c93b1d` — 2026-12-15/16. This document is uncommitted; no code, check, tolerance
or measuring method was changed; no card was created.*
