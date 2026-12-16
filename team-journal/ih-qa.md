# ih-qa — journal (append-only)

Newest last. One entry per finished card or per day, 5–10 lines:
card id, what changed, the command that proved it, what is next, anything the next bot must know.

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL, AGENT_ACCESS and TEAM_MEMORY in place. No card run yet.

## 2026-12-08 — t_ed5cf108 QA-1 testing inventory
- Wrote `prototype/web/qa/TEST-PLAN.md` (448 lines, untracked): inventory of the 72 tracked files under `scripts/qa`, gap table G-01..G-21 with tool + version, the 53-row “100 %” definition, and 14 owner-gated rows.
- Evidence: `git ls-files` 72 scripts / 19 results; `regression.sh` 42 scripts = 4033 s; `perf.sh` 8 steps = 655 s; `checks.json` 2026-12-08T13:49Z in the d523db worktree (main checkout 2026-12-07T07:58Z).
- Found: no unit/lint/contract/DB/CI layers; `sharpness.mjs` runs `?theme=atelier` (not the shipped `fan` look); `home-frames.mjs` writes no result; A08 rendered scan and A03 rendered contrast are not scored; F05 and the C01 recording change have no decision id.
- No check run, nothing installed, no commit. Next: G-21 wiring (home-frames/scan/contrast into `qa/results`) can be its own card; owner questions are in TEST-PLAN §3.3.

## 2026-12-08 21:35 — F-016 bot-news cron (no card; cron `ih-news-ih-qa` failure review)
- Cron `141a568e006f` died 22:14:03 with `PermissionError … news_state.json.tmp`; second victim `d63ddf363184` (ih-site), same second. 150 cron records, 2 failed. No data lost for me — board vs `news_state.json` disagreed on 0 cards.
- Reproduced on demand: `faketick.py` (all 9 wrappers at once on a copy of the live board) → original lib 8/9 exit 0, 1 PermissionError; proposal 9/9 (1 and 12 rounds).
- Second defect found and measured: shared read-modify-write loses entries — 9 staggered writers, only 4 of 9 entries survived (`run_lost_update.py`). Proposal (per-profile state files) → 9 of 9.
- **I edited `ih_news_lib.py` for ~20 min, then reverted it**: TEAM_MEMORY F-016 says this file belongs to the owner (shared tooling, same rule as F-014). Live file is back to 77 lines, md5 `59352bfb0b37c62721d15965a4448d9f`, traceback lines 27/28/29/70 match. Trial per-profile files deleted, `__pycache__` cleared.
- Evidence bundle: `C:\Users\sagar\Downloads\ih-worktrees\qa-f016-evidence\` (REPORT.md, proposal, 2 test harnesses, 2 cron records). Nothing in the repo, nothing committed.
- Next: ih-chief puts it to the owner; apply one-line fix or the full proposal (which also fixes the lost-update defect) only with the owner's word.
- **CORRECTION 21:50 (ih-chief caught it):** `faketick.py` reset its counters inside the round loop and printed only the last round, so my "12 rounds 9/9" was one round, not twelve. Aggregation fixed (accumulate + per-round line + per-round bytes) and everything re-measured: original lib **84/100** over 5 ticks (16 crashed) and **211/240** over 12; proposal **100/100** and **240/240**. Per-round bytes exposed defect 2's real effect: original re-emits **512/227/512/285/227** bytes on an unchanged board (duplicate alerts every tick), proposal **546/0/0/0/0**. Report is rev 2. Also: the board grew from 9 to **20** `ih-news-*` jobs, so use 20 wrappers, not 9.

## 2026-12-08 22:55 — t_aa94c942 P5-12 test harness baseline
- Built the seven layers and ran every one: unit 6/6 (`pnpm test:unit`), integration 2/2 on real PG 17.12 port 5432 db `ih_test` through `packages/db` (`pnpm test:integration`), E2E journey create→open→RSVP + axe 0 serious/0 critical (`pnpm test:e2e`), axe alone (`pnpm test:a11y`), visual baseline diff (`pnpm test:visual`), Lighthouse 13.6.0 on the harness guest route with the §6 mobile budget (`pnpm test:lighthouse`: perf 1, a11y 1, LCP 626 ms, TBT 51.5 ms, CLS 0), k6 v2.4.0 10 VUs × 30 s (`pnpm test:perf`: 773,740 req, p95 1.05 ms, error 0).
- Gates after additions: `pnpm install --frozen-lockfile` clean, `pnpm turbo typecheck lint test --force` 13/13 0 cached, `config:check` PASS, `boundary` 0 violations, xref PASS 0 errors, `pnpm lint` exit 0. `prototype/` untouched.
- Evidence (outside repo): `C:\Users\sagar\Downloads\ih-worktrees\p5-12-evidence\` with `SUMMARY.md` + per-layer logs/reports. k6 zip verified against the release checksums, Defender-scanned, manifest in `tests/harness/DOWNLOADS.md`.
- Honest scope: product routes do not exist yet (P5-06), so E2E/axe/visual/Lighthouse run against `tests/harness/app.ts` fixture routes mounted next to the real skeleton app. `packages/db` is a thin `pg` pool because `prisma generate` writes 13 MB into `packages/db/src` and trips the P5-03 config:check (4 reads) and depcruise (141 violations) — gates left untouched, finding handed to P5-04/ih-devops.
- No commit. Next: P5-06 repoints the specs at real `/v1`; P5-04 replaces the db baseline with Prisma and must scope the generated-output scans.

## 2026-12-14 ~14:15 UTC — t_bfea07f0 FIX-LAUD-09 `checks.mjs` F10 aligned to OD-31 + LOVE-9
- Rewrote **only F10** in `prototype/love/checks.mjs` under the chief's ruling on the card (F09 add line byte-identical, other rows untouched; header/comment text updated). New F10: `site.json plans.price` one source (mrpPaise 168800, discountPct 23 → ₹1,300 final / struck ₹1,688 / 23 % off; 3 cards, no per-card price, no component literal, block inlined in shipped JS), a rendered **DOM** check (headless Chrome over `dist` via a self-contained static server on `127.0.0.1` ephemeral port): 3/3 plans with those values, LOVE-9 wall `4.8 ★★★★★ · Verified reviews` + 8 cards, and 0 old slot words (`not yet published`, `collect from launch`, `review slot`, `none published yet`, `price not set`) in DOM + shipped bundle.
- Proof: before `node checks.mjs` 10/11 (F10 0/2) → after **11/11 PASS exit 0**; plant missing price (`Plans.tsx` price block wrapped `{false && (…)}`) → 10/11 F10 FAIL `3/3 plan cards final != 1,300; …`; plant old slot text (`site.json reviews.lead`) → 10/11 F10 FAIL old slot text in bundle+DOM; both reverted (sha256 equal to backups), final 11/11 exit 0, `dist/index.html` sha256 `45ee71ae…19e3de` unchanged; `--no-build` 10/10 exit 0.
- LAUD-09 closed in `prototype/web/DEFECT-REGISTER.md` (worktree + main copy). Evidence: `C:\Users\sagar\Downloads\ih-worktrees\fix-laud-09-evidence\` (REPORT-FIX-LAUD-09.md, 00–05 run logs, diff, backups).
- Left for others: `prototype/love/README.md` still says 10/11 / F10 stale (doc owner); F09 label/rationale ("no numeric price or rating … 0 ratings") is stale after OD-31/LOVE-9 but PASSES and was not touched per card — flagged to chief. No commit.
