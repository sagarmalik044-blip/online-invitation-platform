# TEAM MEMORY — InvitationHub

Every bot reads this file at session start and before every merge request.
`Now` is rewritten daily by ih-chief from the board and git. `Lasting facts` is append-only:
a wrong entry is never deleted, it is marked superseded with the date and the correct fact.
This file is a project file, not a chat summary: if it disagrees with the repo files, the files win.

## Now  (rewritten by ih-chief, last update 2026-12-08 13:49 UTC, card t_1b9ac66a)

- **Repo:** `C:\Users\sagar\Downloads\New folder` · branch `main` @ `70c89ea` ·
  `claude/invitationhub-marketing-prototype-d523db` at the same commit (`70c89ea`) · **no remote**.
- **Bots (9):** ih-chief (orchestrator) · ih-quality (gate) · ih-architect (baseline) · ih-site (marketing/3D) ·
  ih-qa (checks) · ih-db (data layer) · ih-api (backend) · ih-devops (build/release) · ih-templates (invitation art).
  Each has a SOUL, an `AGENT_ACCESS/` file and its own journal; all compress at 75 %.
- **Board:** `invitationhub` (Hermes Kanban), default workdir = the repo.
- **S0 state check, 2026-12-08 (card t_1b9ac66a), all measured fresh:**
  - `pnpm --dir prototype/web build` → **PASS**, exit 0 (`tsc -b && vite build`, `✓ built in 969ms`),
    run in the d523db worktree (the main checkout has no `node_modules`).
  - `node scripts/qa/checks.mjs` → **10/10 PASS**, exit 0; homepage first-load JavaScript **198.0 KB / 200**;
    it rebuilt `dist/` as designed.
  - **Preview: already live and left running — PID 35876**, `http://localhost:5174/` (`node.exe`, listens on
    `[::1]:5174`). `/`, `/invite/`, `/studio/`, `/admin/`, `/portal/` all **HTTP 200** before and after the
    checks build; the server returns exactly the worktree's `prototype/web/dist/index.html`
    (sha256 `20a53a40…f89`). This run did **not** start it (it is the predecessor's preview) and must not
    kill or restart it (HANDOVER §2: never stop a process you did not start, never take its port).
- **Where we are:** Phases 1–4 are a checked prototype. Scorecard **77.8 % (158/203), P0 24/33**
  (from `SCORECARD.md`; **not** re-measured on 2026-12-08), no NOT-RUN row. Marketing site, invitation
  `/invite/` (Rajmahal, INCOMPLETE by L-39), host studio, `/admin/`, `/portal/` all exist.
  **No server code yet.**
- **Drift found 2026-12-08 (vs `CONTEXT_CHECKPOINT.md` §1.2 and `NEXT_SESSION.md` §2):**
  - HEAD is two commits above the commit both files call the top one ("Record the merge of the Phases 1 to 4
    work into main", `55936be`): `6c1d8d2` "Add the handover of the project to Hermes Agent" and `70c89ea`
    "Rewrite the Hermes handover's team talk and memory…" (both 2026-12-08). The two documents need that
    recorded; the files themselves are otherwise accurate.
  - Main checkout is not "clean": 24 ` D` deletions under `.opencode/skills/` and untracked `CLAUDE.md` +
    `token-saving-mods/` (not ours — F-005, owner was asked) and untracked `.hermes.md` (ours — F-006).
  - An extra worktree `vercel-agent-browser-setup-8df066` exists; `NEXT_SESSION.md` §2 does not list it.
  - Running the required check modified `prototype/web/qa/results/checks.json` and `colour-blind.json` in
    the d523db worktree only (evidence of the run; uncommitted; main checkout untouched).
- **In progress:** none.
- **Blocked:** nothing yet.
- **Waiting on the owner:** the model-API spending limit; L-39 templates corrections + L-39a formats +
  art 21–23; P2-02 governor speed; measuring methods A2-13/A2-17/A2-10/P4-09 and notes P4-07/08/12;
  native speakers (6 languages); asset rows; BR-93; S-12; the gift income model; real phones
  (C07/B16/D06); the lawyer and the CA; Phase 5 accounts (Oracle Cloud, Cloudflare, Cashfree/Razorpay
  sandbox, private GitHub repo).
- **Do not start without the owner's word:** any commit or merge; any visible design change; any change
  to a check, tolerance or measuring method; any account, key or payment; anything destructive.

## Lasting facts  (append-only)

- **F-010 (2026-12-08, owner)** Cost is not the optimisation target. The bots work as long as the quality
  needs; the scorecard must reach **100 %** on evidence from real testing tools, never by weakening a check.
  Spend is reported (daily figure, weekly summary) but no cap is imposed by the team; only the owner caps it.
- **F-011 (2026-12-08, owner)** Skills, connectors and plugins are to be used **when the work needs them**,
  from authorised sources, without asking each time — but never installed speculatively, and never a
  `HERMES_*` env var or a hand-edited config for something a supported command already does.
- **F-012 (2026-12-08, owner)** The `.opencode/skills/` deletions in the working tree are the owner's own.
  They may be committed, but **only in a commit the owner asked for**. Every commit still needs his word first.
- **F-013 (2026-12-08)** Kanban worktrees cannot live outside the repo (`worktree:<path>` must be inside a
  git repo). Worktrees are created by hand with `git worktree add` outside the checkout and the card is
  given `--workspace dir:<that path>`; `prototype/web/node_modules`, `harness-ref/` and `art-inbox/` are
  prepared there before the card starts.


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
- **F-008 (2026-12-08)** The team starts with 9 profiles, all cloned from `default`, all on `deepseek-flash`,
  all with `compression.threshold: 0.75`. Only ih-chief, ih-quality and ih-architect carry the `kanban`
  toolset; workers get `kanban_*` only when dispatched.
- **F-009 (2026-12-08)** One gateway (default profile, PID-level multiplexer) runs the dispatcher for every
  profile. Never start `hermes kanban daemon` or a second dispatcher.
- **F-007 (2026-12-08)** The old line in `prototype/web/NEXT_SESSION.md` — "koi doosra agent, subagent ya
  workflow mat chalao" (2026-11-18) — belongs to the single-agent era. The owner's handover of 2026-12-08
  replaces it with this team; inside a card a bot still works alone (no nested subagents) unless the owner
  says otherwise.
