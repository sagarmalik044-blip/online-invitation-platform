# TEAM MEMORY — InvitationHub

Every bot reads this file at session start and before every merge request.
`Now` is rewritten daily by ih-chief from the board and git. `Lasting facts` is append-only:
a wrong entry is never deleted, it is marked superseded with the date and the correct fact.
This file is a project file, not a chat summary: if it disagrees with the repo files, the files win.

## Now  (rewritten by ih-chief, last update 2026-12-08 by ih-chief)

- **Repo:** `C:\Users\sagar\Downloads\New folder` · branch `main` @ `70c89ea` ·
  `claude/invitationhub-marketing-prototype-d523db` at the same commit · **no remote**.
- **Bots:** ih-chief, ih-quality, ih-architect, ih-site, ih-qa (more when the work needs them).
- **Board:** `invitationhub` (Hermes Kanban), default workdir = the repo.
- **Where we are:** Phases 1–4 are a checked prototype. Scorecard **77.8 % (158/203), P0 24/33**,
  no NOT-RUN row. Marketing site, invitation `/invite/` (Rajmahal, INCOMPLETE by L-39), host studio,
  `/admin/`, `/portal/` all exist. **No server code yet.**
- **In progress:** none — the board was created on 2026-12-08 and starts with the state-verification card.
- **Blocked:** nothing yet.
- **Waiting on the owner:** the model-API spending limit; L-39 templates corrections + L-39a formats +
  art 21–23; P2-02 governor speed; measuring methods A2-13/A2-17/A2-10/P4-09 and notes P4-07/08/12;
  native speakers (6 languages); asset rows; BR-93; S-12; the gift income model; real phones
  (C07/B16/D06); the lawyer and the CA; Phase 5 accounts (Oracle Cloud, Cloudflare, Cashfree/Razorpay
  sandbox, private GitHub repo).
- **Do not start without the owner's word:** any commit or merge; any visible design change; any change
  to a check, tolerance or measuring method; any account, key or payment; anything destructive.

## Lasting facts  (append-only)

- **F-001 (2026-12-08)** Files beat memory. Chat, summaries and bot memory are never the source of truth;
  `CONTEXT_CHECKPOINT.md`, `MASTER_BUILD_BIBLE.md`, `OWNER_DECISIONS.md`, `docs/decisions/ADR-*` and the
  code are.
- **F-002 (2026-12-08)** The git-ignored things the checks need (`node_modules`, `harness-ref/`,
  `art-inbox/`) exist only in the worktree `.claude/worktrees/invitationhub-marketing-prototype-d523db`.
  Copy `harness-ref/` and `art-inbox/` into any other worktree that measures or processes art; never commit them.
- **F-003 (2026-12-08)** Team memory lives in the git worktree `C:\Users\sagar\Downloads\ih-memory`
  on branch `hermes/memory` of the same repo (outside the checkout so the main tree stays clean).
  Bots write journals there; only ih-chief rewrites `Now`.
- **F-004 (2026-12-08)** Every ih-* profile compresses at **75 %** (`compression.threshold: 0.75`), with
  `compression.checkpoint_required` left **false** on purpose: no bundled memory provider implements
  checkpoint API v2, so the fail-closed gate would block compression and stall a bot. The checkpoint is
  enforced by the protocol in `SUCCESSION.md`, not by the runtime flag.
- **F-005 (2026-12-08)** The repo's main tree carried unexpected deletions under `.opencode/skills/`
  when the team was set up, plus the two known non-project items (`CLAUDE.md` and `token-saving-mods/`).
  The team did not make the `.opencode` deletions and must not commit, restore or discard them; the owner
  was asked on 2026-12-08.
- **F-006 (2026-12-08)** `.hermes.md` at the repo root is written by the team and is **untracked** until
  the owner gives the commit word.
- **F-007 (2026-12-08)** The old line in `prototype/web/NEXT_SESSION.md` — "koi doosra agent, subagent ya
  workflow mat chalao" (2026-11-18) — belongs to the single-agent era. The owner's handover of 2026-12-08
  replaces it with this team; inside a card a bot still works alone (no nested subagents) unless the owner
  says otherwise.
