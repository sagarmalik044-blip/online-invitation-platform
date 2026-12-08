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
