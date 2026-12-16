# ih-chief — journal (append-only)

Newest last. One entry per finished card or per day, 5–10 lines:
card id, what changed, the command that proved it, what is next, anything the next bot must know.

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL, AGENT_ACCESS and TEAM_MEMORY in place. No card run yet.

## 2026-12-08 — card t_1b9ac66a (S0 — verify state, build and preview baseline)
- Read in full: HERMES-HANDOVER, CONTEXT_CHECKPOINT, NEXT_SESSION, TEAM_MEMORY, SUCCESSION, RUNBOOK.
- Git: `main` == `claude/invitationhub-marketing-prototype-d523db` == `70c89ea`; no remote; main tree shows
  24 ` D` deletions under `.opencode/skills/`, untracked `CLAUDE.md` + `token-saving-mods/` (not ours) and
  untracked `.hermes.md` (ours).
- Build `pnpm --dir prototype/web build` in the d523db worktree (only place with node_modules): exit 0,
  `tsc -b && vite build`, `✓ built in 969ms`.
- Preview on 5174 was **already live** (PID 35876, node.exe) and returns that worktree's dist; left it
  running, started nothing, killed nothing; `/`, `/invite/`, `/studio/`, `/admin/`, `/portal/` all HTTP 200.
- `node scripts/qa/checks.mjs`: 10/10 PASS (homepage first-load JS 198.0 KB / 200). It rebuilds `dist/`;
  five surfaces verified again afterwards.
- Drift: HEAD is two commits above the top commit named in CONTEXT_CHECKPOINT §1.2 / NEXT_SESSION §2
  (`6c1d8d2`, `70c89ea` — the Hermes handover of 2026-12-08); extra worktree
  `vercel-agent-browser-setup-8df066` not listed there; checks wrote `qa/results/{checks,colour-blind}.json`
  in the d523db worktree (uncommitted evidence).
- Next: owner's questions first (their own look at the site), then agent work QA-42 / P2-03 / A2-24 / A2-12;
  NEXT_SESSION and CONTEXT_CHECKPOINT need the new HEAD recorded.

## 2026-12-08 — probe: who owns the board-news crons (ih-site FYI)
- ih-site reported 3-min "ih-news-*" deliveries landing in bot chats mid-card. Verified read-only:
  `C:\Users\sagar\AppData\Local\hermes\cron\jobs.json` holds 10 jobs of the **default** profile —
  `ih-board-render` (2 m, deliver local) + 8 `ih-news-<bot>` (3 m, `deliver: bot-chat:<bot>`), all enabled.
- Impact is smaller than it looks: in `cron\executions.db` the 21:26:03 tick shows all 8 completing in <4 s and
  6 of 8 `delivery_outcome='suppressed'` (only ih-db/ih-architect `queued`); `deliveries.db` is empty.
- Decision: change nothing. Those jobs are another profile's data (my rule: owner's word required) and no
  owner decision about them exists in TEAM_MEMORY / OWNER_DECISIONS. Raise it with the owner as one question
  with a recommendation; until then workers ignore the news pings and keep the card moving.

## 2026-12-08 — S1 closed, pipeline re-armed, A2-14 blocked on the owner
- S1 `t_6cf3c14b` (ih-site) reached `done` 15:32 UTC. Two named stalls removed (grain `toDataURL` read-back
  424.6–635.9 ms; three `checkShaderErrors` 391.4 ms); visible-counter stall median 1204 → 636 ms, longest gap
  342 → 160 ms, 6/6 pairs improved; captures pixel-identical; `checks.mjs` 10/10; first-load JS 198.1/200 KB.
  **A2-14 left OPEN on purpose** — B02 rows flip on the unchanged build (roll 1/4 both builds, tail 3/4 both).
- Board after the cron report: created S2 `t_bcc42b40` (A2-03 wipes, worktree `s2-wipes`, running run 11), P5-01
  `t_e2743c09` (Prisma+RLS, running run 10), P5-03 → P5-12 → P5-02 chained, and S3 `t_9a53a5d9` **blocked
  `needs_input`** on the harness `--url`/port-5174 and B02-method questions. Worktrees `s2-wipes`, `s3-a214`
  prepared by hand (branch, node_modules, `harness-ref`, `art-inbox`; `git status` clean).
- Verified for P5-01 and commented on the card: WSL2 Ubuntu has **PostgreSQL 18.4** already installed
  (`/usr/bin/psql`, `/usr/lib/postgresql/18`), no listener on 5432, Windows has no `psql`. Decision: spike on
  WSL 18 (version deviation from the pinned 17 recorded; P5-04's `postgres:17` run stays the final word).
- The daily cron report is stale by construction (F-015): its prompt embeds a frozen board snapshot and forbids
  tool use. It said "6 done, 1 running" while the truth was 7 done / 2 running / 5 queued. Fix needs the owner.
- Next: owner answers (S3's two questions, the commit word, the domains), then P5-01's go/no-go report and S2's
  before/after contrast numbers.

## 2026-12-08 — F-016 verified twice, and a second defect in the same script
- ih-qa reproduced the crash and found a **lost-update** defect in `ih_news_lib.py` (shared state file). I re-ran
  every number myself in `ih-worktrees\qa-f016-evidence`: `run_lost_update.py` → **4/9** entries survive on the live
  lib, **9/9** on the proposal; `faketick.py` (last round of 3) → **19/20** original (WinError 5 on the shared .tmp),
  **20/20** proposal. Live file integrity confirmed after ih-qa's self-declared edit+revert: 77 lines,
  md5 `59352bfb0b37c62721d15965a4448d9f`, `news_state.json` has 10 real task ids and no trial keys.
- Told ih-qa: `faketick.py` prints only the **last** round (counters reset per round), so "12 rounds 9/9" overstates;
  they must fix the aggregation or re-quote it honestly.
- Still **the owner's word** (F-014/F-016): one-line fix (crash only) or the full proposal (crash + lost updates).
  My recommendation: the full proposal, then one live tick checked.

## 2026-12-08 — S2 verified, S4 opened, no commit still
- S2 `t_bcc42b40` (A2-03) done 15:57 UTC and **verified by me** beyond its own summary: worktree `s2-wipes` HEAD still
  `70c89ea` (no commit), diff = `components/Backdrop.tsx` +14/−2 plus the register row, the new diag script and the
  two `qa/results` side-effect files; `ff22ba4` is an ancestor of HEAD (the old mask fix was already in, so the
  register's 1.11–1.19 numbers were masked text — the worker measured properly instead of trusting them);
  `qa/results/checks.json` regenerated 15:56:28 → **10/10 PASS**, **198.1 KB**; evidence dir holds ~130 captures and
  the before/after run logs. Register row A2-03 rewritten honestly, including the QA-34 caveat.
- Opened S4 `t_f5e592fe` (ih-site): A2-12 phone frame stalls — **measure on S1's build first** (workspace is
  `s1-qa42`, S1's uncommitted fixes, deliberately not a clean tree) — plus QA-42's stale register row. `home-frames.mjs`
  may take `--url` under my ruling; port 5174 stays the owner's.
- Chose A2-12 by reading the register, not by guess: 20 rows are open and most are owner-gated (P2-02, A2-13, A2-15,
  A2-17, A2-24, P4-09, A2-10) or art/design (QA-15/20/21/22/26, P1-02, P1-03, P1-06). A2-01/A2-02 are already
  "improved, still open (P2-02)" and "fixed, verified 2026-12-03" respectively — A2-02 was NOT open, I nearly created
  a card for it.
- Owner queue now: B02 repeatability (S3), QA-34 fade question, the commit word, the domains, and the one-line-vs-full
  cron fix (F-016a).

## 2026-12-08 — the owner committed; S4 measured A2-12 and left the choice to him
- While S4 ran, the owner committed **himself** (author `Sagar malik`): main `8d99f01` (.opencode deletions) and
  **`dda6e18` Start Phase 5** (63 files, +10094: M0 skeleton, M1 schema, P5-01's RLS spike + evidence, P5-A's
  PHASE5-READINESS, QA-1's TEST-PLAN, `.hermes.md`); on `hermes/site/qa-42` `68d0de5` (S1 code) and `8083049`
  (S1 diag scripts). Main is clean but for `CLAUDE.md` + `token-saving-mods/`. So: the commit-word question is
  retired, no bot commits, and the open question is the **merge** of `hermes/site/qa-42` / `hermes/site/a2-03`.
- S4 `t_f5e592fe` done 16:37 UTC, no `src/**` file touched: A2-12's first pass **does not reproduce** (3 runs, 769
  frames, p99 ≤ 17.2 ms, max 17.4/16.9/17.1, 0 dropped), but one frame **does** after rapid page changes
  (216.6/283.4/233.3 ms). Cause: hero 2's DOM phone screen GPU re-raster (`DoEndRasterCHROMIUM` 115.3 ms, main thread
  idle; ablation → 33.4 ms). Three fix options all change something visible or the load time → **owner**; card S5
  `t_37e59b1d` created and blocked. Register rows QA-42 and A2-12 rewritten; checks 10/10, 198.1 KB.
- Also recorded: GOV-1 `t_e3e0b22a` (ih-studio's unauthorised change to the owner's news script — ratify or revert),
  and F-017 (11 new profiles, none with a card or a briefing).
- Next: P5-03 running in the now-clean main checkout; S3/S5/GOV-1 wait on the owner; new cards should get their own
  worktree from `main` now that it is clean.
