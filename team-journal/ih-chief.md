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
