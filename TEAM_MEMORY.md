# TEAM MEMORY — InvitationHub

Every bot reads this file at session start and before every merge request.
`Now` is rewritten daily by ih-chief from the board and git. `Lasting facts` is append-only:
a wrong entry is never deleted, it is marked superseded with the date and the correct fact.
This file is a project file, not a chat summary: if it disagrees with the repo files, the files win.

## Now  (rewritten by ih-chief, last update 2026-12-08 14:57 UTC, bot-chat probe)

- **Repo:** `C:\Users\sagar\Downloads\New folder` · branch `main` @ `70c89ea` ·
  `claude/invitationhub-marketing-prototype-d523db` at the same commit (`70c89ea`) · **no remote**.
- **Bots (20, full roster — the handover's 3 orchestrators + 17 specialists):**
  *Orchestrators:* ih-chief (plan, board, owner voice, creates/retires bots) · ih-quality (gate, review, regression)
  · ih-architect (Bible/ADR/contracts).
  *Specialists:* ih-site (marketing/3D) · ih-templates (invitation art) · ih-studio (host studio) · ih-console
  (staff console + partners) · ih-api (backend) · ih-db (Prisma/RLS) · ih-payments (gateways/ledger) · ih-security
  (auth/threat model) · ih-privacy (DPDP/legal ⚖) · ih-media (R2/compression/scan) · ih-messaging (chat/email/analytics)
  · ih-ai (adapters/card-scan) · ih-devops (CI/CD, Oracle VM) · ih-qa (checks/harness) · ih-a11y (axe/languages)
  · ih-design (references/design system) · ih-docs (PROGRESS/NEXT_SESSION).
  Every bot: own SOUL, `AGENT_ACCESS/`, journal, `compression.threshold: 0.75`; only the three orchestrators hold the
  `kanban` toolset; workers get `kanban_*` when dispatched.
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
- **Board on 2026-12-08 15:36 UTC (ih-chief):** **running** P5-01 `t_e2743c09` (ih-db, Prisma 7 + RLS spike) and
  S2 `t_bcc42b40` (ih-site, A2-03 wipes, worktree `ih-worktrees\s2-wipes`). **blocked `needs_input`:** S3
  `t_9a53a5d9` (A2-14 closeout — harness URL + B02 method, owner). **Queued, dependency-chained:** P5-03
  `t_d9d61c4e` (after P5-01) → P5-12 `t_aa94c942` (test harness, after P5-03) → P5-02 `t_733cb906` (edge spike,
  after P5-12). Done today (**7**, all with command evidence, **none committed**): S0, P5-A, P5-B, QA-1, M0, M1, S1.
- **S1 done 15:32 UTC (QA-42 / A2-14):** two named stalls removed — grain `canvas.toDataURL` read-back
  424.6–635.9 ms (`willReadFrequently`) and three's `checkShaderErrors` 391.4 ms (`debug.checkShaderErrors=false`,
  shader errors now covered by `scene-check`/captures); letters built 2 per frame, one `compileAsync`, per-hero render
  slices. Measured 6 interleaved cold-load traces per build: visible-counter stall median **1204 → 636 ms**, longest
  gap **342 → 160 ms**, 6/6 pairs improved; captures **pixel-identical** (max diff 0, 8 moments 3d-high + 3 at 3d-low);
  `checks.mjs` 10/10; first-load JS **198.1/200 KB**. Evidence `C:\Users\sagar\Downloads\ih-worktrees\s1-qa42-evidence\`.
  **A2-14 stays OPEN**: B02 rows flip on the unchanged build (roll 1/4 pass before and after; tail 3/4 both; curve RMSE
  0.062–0.126 after vs 0.068–0.080 before, tolerance 0.06). Worktree `s1-qa42` (branch `hermes/site/qa-42`) holds the
  uncommitted fixes; its diag scripts are new files under `prototype/web/scripts/qa/diag/`.
- **One writer per workspace:** the main checkout holds M0/M1/P5-A/QA-1 output as *untracked* files, so
  Phase 5 cards are chained one at a time in it instead of running in parallel worktrees. That serialisation
  ends when the owner gives the commit word (see `Waiting on the owner`) — then each card gets its own worktree.
- **P5-02 order deviation (deliberate, recorded):** PHASE5-READINESS §5 lists P5-02 before P5-03; it now runs
  after P5-12 because its real edge numbers need the owner's Cloudflare zone (A3) and because of the shared
  checkout above. Reversible when A3 exists.
- **Blocked:** nothing yet.
- **Waiting on the owner:** the model-API spending limit; L-39 templates corrections + L-39a formats +
  art 21–23; P2-02 governor speed; measuring methods A2-13/A2-17/A2-10/P4-09 and notes P4-07/08/12;
  native speakers (6 languages); asset rows; BR-93; S-12; the gift income model; real phones
  (C07/B16/D06); the lawyer and the CA; Phase 5 accounts (Oracle Cloud, Cloudflare, Cashfree/Razorpay
  sandbox, private GitHub repo); the 10 `ih-news-*` / `ih-board-render` cron jobs of the **default** profile
  (every 3 min into each bot chat) — verified 2026-12-08, mostly `suppressed`, left untouched, decision pending;
  **its one-line temp-file race fix** (F-016, verified; kills a tick whenever two jobs start in the same second);
  **S3's two questions:** may `perf.sh`/`register.mjs`/`scene-check.mjs`/`home-frames.mjs` accept a `--url` instead of
  the hard-coded port 5174 (the owner's own preview), and may the B02 measurement be made repeatable (the rows flip
  on an unchanged build, so today no row has an answer)? Both asked 2026-12-08 on card `t_9a53a5d9`;
  **the domains** `invitationhub.store` / `invitationhub.site` — bought, which registrar, nameservers moving to
  Cloudflare? (P5-A's Q-P5-5; blocks staging, DNS, and P5-02's real edge numbers);
  **the commit word for the Phase 5 foundation** (P5-A's `docs/orchestration/PHASE5-READINESS.md`, QA-1's
  `prototype/web/qa/TEST-PLAN.md`, M0's monorepo skeleton, M1's `packages/db/prisma/schema.prisma` — untracked
  in the main checkout, nothing committed), asked by ih-chief 2026-12-08 15:10 UTC.
- **Do not start without the owner's word:** any commit or merge; any visible design change; any change
  to a check, tolerance or measuring method; any account, key or payment; anything destructive.

## Lasting facts  (append-only)

- **F-015 (2026-12-08, owner)** The owner wants the **full roster up front** (3 orchestrators + 17 specialists),
  not a "start small" trickle — and the bots must keep **all their powers**: no artificial restrictions added to a
  SOUL (no "answer without tools", no narrowed mandate). Control comes from the board, the file claims and the
  review gate, not from stripping a bot's capabilities.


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


- **F-014 (2026-12-08, ih-chief, verified)** The board-news cron jobs (`ih-board-render` every 2 min, eight
  `ih-news-<bot>` every 3 min, `deliver: bot-chat:<bot>`) live in the **default** profile's
  `C:\Users\sagar\AppData\Local\hermes\cron\jobs.json`, not in any ih-* profile. No bot changes, pauses or
  deletes them; only the owner can. A worker that receives one keeps its card moving and does not answer it.
- **F-015 (2026-12-08, ih-chief, verified)** The daily owner report is a cron job `ih-chief-daily-report`
  (id `cadebf039b94`, `30 20 * * *`, `deliver: bot-chat:ih-chief`) whose **prompt embeds a frozen board snapshot**
  ("Ye board snapshot hai …") and ends with "KOI tool mat chalao". It is stored in the **default** profile's
  `cron\jobs.json`, not in any ih-* profile, so only the owner can change it. Consequence: its report is stale by
  construction — on 2026-12-08 it said "6 done, 1 running" while the board had 7 done, 2 running and 5 queued.
  **Never take board state from that report; read the board.** Fix (one line, needs the owner's word): run
  `hermes kanban ls` and read `TEAM_MEMORY.md` instead of the frozen snapshot.
- **F-016 (2026-12-08, ih-chief, verified from `executions.db` + the script)** The board-news cron script
  `C:\Users\sagar\AppData\Local\hermes\scripts\ih_news_lib.py` has a **temp-file race**: `save_state()` uses the
  shared path `cache\invitationhub\news_state.json.tmp` (line 27) and is called at line 70 **before** the print at
  71–73, so when two of the nine per-bot jobs start in the same second on Windows one dies with
  `PermissionError [Errno 13]` and its whole tick output is lost. Measured: tick `2026-12-08T22:14:03+06:30` killed
  **two** jobs, `d63ddf363184` (ih-site, run `90ddcb76`) **and** `141a568e006f` (ih-qa, run `e7195c7a`); both are open
  rows in `cron\cron_incidents` (`state='detected'`). No data loss — the state write also failed, so the next
  successful tick re-reports; `news_state.json` was written again at 15:45:03 UTC. Fix is one line
  (`tmp = "%s.%s.tmp" % (STATE, os.getpid())`) and it belongs to the **owner** (shared tooling, outside every bot's
  file claim, same rule as F-014). ih-site found it and correctly did not touch it.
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
