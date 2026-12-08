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
- **Committed 2026-12-08 at the owner's word:** `8d99f01` (the owner's `.opencode/skills`
  deletions, 24 files) and `dda6e18` (Phase 5 start: monorepo toolchain, `packages/db/prisma/schema.prisma`
  139 models/140 enums with `@map` snake_case, `tests/spikes/prisma-rls` with evidence, PHASE5-READINESS,
  TEST-PLAN, `.hermes.md`). Working tree clean except the two non-project items `CLAUDE.md` and
  `token-saving-mods/` (leave alone). `pnpm -w typecheck` exit 0, `pnpm -w test` 5/5 pass before the commit.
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
- **Board on 2026-12-08 16:00 UTC (ih-chief):** **running** S4 `t_f5e592fe` (ih-site, A2-12 phone frame stalls +
  QA-42 register truth, worktree `s1-qa42` on S1's branch so it measures S1's build). **blocked `needs_input`:** S3
  `t_9a53a5d9` (A2-14 closeout — B02 method, owner). **Queued, dependency-chained:** P5-03 `t_d9d61c4e` (gated behind
  S4 **on purpose**: its builds and installs would pollute S4's frame-timing measurement on the same machine) →
  P5-12 `t_aa94c942` (test harness, after P5-03) → P5-02 `t_733cb906` (edge spike, after P5-12). Done today (**9**,
  all with command evidence, **none committed**): S0, P5-A, P5-B, QA-1, M0, M1, S1, S2, P5-01.
- **P5-01 done 15:59 UTC — ADR-005 A1 = GO.** Prisma 7.10.1 + RLS proven on **PostgreSQL 18.4 (WSL2, port 5433)** *and*
  on the card-pinned **17.12 (Windows EDB zip, port 5432)**: `SET LOCAL` of `app.tenant_id`/`app.actor_id` works,
  cross-tenant `findMany` and a raw `SELECT` without WHERE return 0 rows, no tenant bleed across interleaved pooled
  connections — **7 + 9 + 97 assertions on each server, exit 0**, plus a negative control (RLS disabled → 7 FAIL,
  restore → PASS). Both throwaway servers stopped; evidence and the download manifest in
  `tests/spikes/prisma-rls/`; nothing committed, no product file touched.
- **S2 done 15:57 UTC (A2-03 wipes).** Fresh mask-aware measurement (new `scripts/qa/diag/wipe-contrast.mjs`; no check,
  tolerance or method changed) showed the 2026-12-03 mask fix was already in (`ff22ba4` is an ancestor of HEAD), and
  that the remaining defect was the words sharing the ground's wide feather: touch w 0.15 worst tenth **2.91:1**
  (gallery eyebrow) and **2.39:1** (FAQ). Fix = reveal the incoming words only inside the disc's solid radius with a
  2 px edge (`components/Backdrop.tsx`, `WORD_EDGE`, +14/−2). After: desk-1x y 12891 title **1.10 → 7.95** median
  (register's 1.11–1.19 reproduced before), every incoming row ≥ 4.5:1 (large ≥ 3:1), **0** visible incoming pixels
  outside the disc; settled captures byte-identical; `checks.mjs` **10/10**, JS **198.1/200 KB**. Evidence
  `C:\Users\sagar\Downloads\ih-worktrees\s2-wipe-evidence\`. Register row A2-03 rewritten with the numbers.
  **Left for the owner:** the register now records that the *outgoing* section's own fade (QA-34) reads 3.5–4.4:1 at
  the first frozen phone position — "if the fade itself must hold 4.5:1 at every instant that is a separate design
  question for the owner".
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
  **QA-34 / the outgoing fade:** the register now records that the previous section's own fade-out reads 3.5–4.4:1 at
  the first frozen phone position — must a fade hold 4.5:1 at every instant, or is a fading word on its own ground
  acceptable? (raised by S2, 2026-12-08; a design decision, not a bug fix);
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

- **F-016 (2026-12-08)** Node version drift to check: `pnpm -w` reports `node v26.12.1` while `engines` and
  `.nvmrc` say `>=24 <25`, and the P5-B probe saw `v24.13.1`. Two Node installs on PATH — ih-devops must
  pin which one runs the workspace before CI depends on it.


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
- **F-016a (2026-12-08, ih-qa found, ih-chief re-ran every number itself)** A **second defect** in the same file:
  the shared `news_state.json` is read-modify-write by all jobs, so on a common tick the later writer's stale copy
  overwrites the earlier writer's entries and that bot re-alerts. My own run of `qa-f016-evidence\run_lost_update.py`
  on the live lib: **4 of 9** writers' entries survived, 0 crashed; the proposal `ih_news_lib.FIXED-PROPOSAL.py`
  (per-profile state files + pid-unique tmp + closed handle + retry): **9 of 9**, 9 files. My `faketick.py` run
  (20 wrappers, the last round of 3): original **19/20** with `PermissionError [WinError 5]`, proposal **20/20**.
  Live file verified untouched afterwards: 77 lines, md5 `59352bfb0b37c62721d15965a4448d9f`, live state has no
  trial keys. **Revision 2 (ih-qa, after ih-chief's correction that `faketick.py` printed only the last round; the
  board's news wrappers also grew 9 → 20):** 20 wrappers per tick — original lib **84/100** exit 0 over 5 ticks
  (16 crashed) and **211/240** over 12 ticks (29 crashed), every failure `PermissionError` on `news_state.json.tmp`
  (WinError 32 and 5); proposal **100/100** and **240/240**. Duplicate alerts measured per round on a board that never
  changes: original **512 / 227 / 512 / 285 / 227 bytes** (re-alerts every tick), proposal **546 / 0 / 0 / 0 / 0**
  (bootstraps once, then silent). `race.py`: old 9/10 died, new 10/10 clean. Lost updates unchanged (4/9 vs 9/9).
  ih-chief has **not re-run the corrected aggregate himself** (S4 was measuring frame timing on the same machine);
  the numbers above are ih-qa's rev-2, and the two defects ih-chief measured directly still stand.
  **Owner decision pending: one-line fix (defect 1 only) or the full proposal (both).**
  ih-chief's recommendation: the full proposal, applied by the owner or with his word, then one live tick checked.
  Caveat on the evidence harness (told to ih-qa): `faketick.py` resets its counters per round and prints only the
  **last** round, so "12 rounds 9/9" means the 12th round, not twelve clean rounds.
- **F-017 (2026-12-08, ih-chief, verified; corrected the same hour)** The team grew from 9 to **20 `ih-*` profiles**
  while this session was running: `ih-studio` (15:45 UTC), `ih-console`/`ih-payments` (15:46), `ih-security` (15:47),
  `ih-privacy`/`ih-media` (15:48), `ih-messaging` (15:49), `ih-ai` (15:50), `ih-a11y`/`ih-design` (15:51), `ih-docs`
  (15:52). This **matches `HERMES-HANDOVER.md` §4** (3 orchestrators + the named specialists), so it is the handover's
  roster, not an invented one; each profile has a SOUL (~3.4–3.6 KB), `model: deepseek-flash`, threshold 0.75, an
  `AGENT_ACCESS/` file and a `team-journal/` entry, and `Now` already lists all 20. **But:** (a) it was **not** done
  by this ih-chief session, and nobody has recorded who did it — any bot-creating session must leave a journal line;
  (b) the handover itself says specialists start **when the phase needs them**, and my rule is never to keep an idle
  bot "just in case" — **none of the 11 has a card or a briefing**, and 20 `ih-news-*` jobs (15:54–15:56 UTC, 3 min,
  script-only, all `suppressed`) already point at them. Owner must say which of them are to be started now; until
  then no bot retires or reconfigures them.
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
