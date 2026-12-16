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
- **THE OWNER HAS COMMITTED (2026-12-08 16:0x–16:1x UTC; author `Sagar malik <jalsuryaaenergy@gmail.com>`).** He did
  it himself — no bot committed and no bot may. On **`main`**: `8d99f01 Remove the .opencode skills the owner deleted`
  (24 files, −4860) and **`dda6e18 Start Phase 5: monorepo toolchain, Prisma 7 schema from the draft, RLS spike,
  readiness and test plans`** (63 files, +10094 — M0 + M1 + P5-A's `PHASE5-READINESS.md` + QA-1's `TEST-PLAN.md` +
  the whole `tests/spikes/prisma-rls/`). On **`hermes/site/qa-42`**: `68d0de5 perf(home): stage the wordmark build and
  keep the grain tile on the CPU (QA-42)` (S1's fixes) and `8083049 test(qa): add cold-load trace, glyph-cost and
  frame diagnostics (QA-42)` (S1's diag scripts). Main is now clean apart from the two known non-project items
  (`CLAUDE.md`, `token-saving-mods/`). **The old "commit word" question is retired**; what is open now is whether
  `hermes/site/qa-42` (and `hermes/site/a2-03` with S2's fix) are to be **merged into main** — only the owner can ask.
- **Board on 2026-12-08 19:11 UTC (ih-chief):** **running** LOVE-2 `t_ba71df0b`
  (ih-studio, the loveinvite mirror prototype, port 5300) and P5-06 `t_215fe21d` (ih-api, API skeleton); P5-07
  `t_31354acc` and CI-2 `t_19d57704` are chained behind P5-06. **parked:** S5 `t_37e59b1d` (old site's hero rebuild — the
  owner pivoted to LOVE-2) and LOVE-1 `t_7a4b7986` (superseded by LOVE-2). Done today (**20**): S0, P5-A, P5-B, QA-1,
  M0, M1, S1, S2, P5-01, S4, P5-03, P5-12, S3, ADR-021 ruling, P5-02, P5-04, P5-13a, DOC-1, P5-05, S6.
- **S6 done — A2-14 much closer, honest about the edge.** Counter curve rebuilt on the reference's measured shares:
  **RMSE 0.0271–0.0313 on 7 of 8 runs** (tolerance 0.06), one outlier **0.112** on a **3.3 s warm load** — a named limit,
  not hidden. A per-hero `compileAsync` experiment was **tried and rejected with numbers** (stage ready 6.2–6.7 s vs
  3.4–3.9 s) and reverted. Cold-load visible-counter gaps now **567 / 502 / 666 ms total, 155 / 140 / 170 ms longest**
  (S3: 796 / 231). `checks.mjs` 10/10, JS 198.1/200 KB. **"Fixed, verified" not claimed**: roll passes 7/8
  (483.3 ms median vs 516.5 ±10 %) and tail still straddles; the slow-load curve limit is written into A2-14's register
  row and `ih-worktrees\s6-a214-evidence\EVIDENCE.md`. Nothing committed.
- **S3 done (~17:40 UTC) — A2-14 is now a DECIDED fail, not an ambiguity.** B02 measured repeatably (8 runs per build,
  interleaved, registered method unchanged, `--url` only): **roll** after median 483.30 ms, 6/8 PASS vs base 745.80 ms,
  1/8 — big improvement but the spread straddles the tolerance (**undecidable**); **tail** after 1/8 vs base 2/8 —
  no gain (**undecidable**); **curve RMSE 0/8 on both builds, 0.062–0.177 vs 0.06 → decidable FAIL**, so A2-14 stays
  open. Named the remaining cost from 6 traces: three **`WebGLUniforms` 207–470 ms self**, shader-source RegExps
  (157/61–143/46–61 ms), program compile/link 62–350 ms, `texSubImage2D` 24–40 ms, warm-up slices 92–184 ms,
  `GLES2::GetString` 200–465 ms; visible-counter total median **796 ms**, longest median 231 ms. **It also corrected
  two of S1's claims** (S1's tail was 2/4 PASS, not 3/4; the "venue build 234 ms" was WebGL context creation) — those
  corrections are the record now. The ruled `--url` plumbing is in `register.mjs`, `scene-check.mjs`, `home-frames.mjs`,
  `run/perf.sh`, `break/lib.mjs`; `checks.mjs` 10/10, JS 198.0/200 KB. Next card **S6** attacks the named stalls.
- **Process deviation, recorded not punished:** ih-db **created a card itself** (`t_fd21439f`, created_by ih-db) to get
  ih-architect's ruling instead of blocking P5-04 with `needs_input` and letting ih-chief route it. The outcome is
  right (the ruling card is running and P5-04 is gated behind it) but the rule stands: **workers do not create cards**.
  ih-chief's own card text invited it by saying "get ih-architect's ruling recorded" without naming the mechanism —
  fixed: a card that needs a ruling blocks `needs_input` and ih-chief creates the routing card.
- **P5-12 done (~17:0x UTC), verified by ih-chief.** Seven layers built **and each run once with pasted evidence**:
  unit 3 files/6 tests · integration 1 file/2 tests on **PostgreSQL 17.12** (`ih_test`) through `packages/db` ·
  Playwright journey create→guest open→RSVP **with axe 0 serious/0 critical in the same run** · visual diff 1/1 ·
  Lighthouse exit 0 (perf 1.00, LCP 626 ms, TBT 51.5 ms, CLS 0, guest-invitation mobile budget) · k6 v2.4.0 10 VUs × 30 s,
  **773,740 requests, p95 1.05 ms, error rate 0** · `pnpm turbo typecheck lint test --force` **13/13, 0 cached**,
  plus config:check, boundary 0 violations and xref PASS. Root scripts now carry `test:unit|integration|e2e|a11y|visual|
  lighthouse|perf`. HEAD still `dda6e18`, `prototype/` untouched, nothing committed. Evidence `ih-worktrees\p5-12-evidence`.
  **Honest caveats it recorded (do not let them disappear):** the E2E-family layers run against **fixture routes** in
  `tests/harness` because real product routes arrive with P5-06; and `packages/db` is a **thin pg baseline** because the
  generated Prisma client trips the P5-03 scans — that is now a named P5-04 task (fix the scan setup, never weaken a check).
- **Two writers in one checkout (recorded risk):** P5-02 and P5-04 both promoted when P5-12 finished and neither could
  be re-chained in time (`kanban_link` refused: both already running), so two workers share the main checkout. Both cards
  carry the same warning comment: spike-local installs for P5-02, no `git checkout`/`clean` of the other's files, stop
  and comment if a root file looks mid-change.
- **P5-03 done 16:50 UTC, verified by ih-chief beyond its summary.** Turborepo pipeline wired
  (`turbo.json`), `pnpm turbo typecheck lint test` → **9 successful / 9 total** (my re-run replayed 9/9 from cache —
  a cache hit on the same inputs, not a fresh run, and I say so rather than calling it a fresh pass). The
  dependency gate re-proven by me from both sides: a planted `apps/api/src/__depcruise-probe.ts` importing
  `../../../prototype/web/src/main.tsx` → **exit 1, `error no-prototype-imports`**; probe removed → `pnpm boundary`
  **exit 0, no violations**; working tree clean afterwards. Three new tools pinned with licence/integrity/Defender
  evidence in `tooling/DOWNLOADS.md` (turbo 2.11.14, dependency-cruiser 18.9.0, globals 17.15.0). Nothing committed.
  Its own finding worth keeping: M0's `pnpm -w lint` had been **red** (117 errors inside `tests/spikes/prisma-rls/**`
  and the parity script, missing Node globals) — fixed with `globals.node` plus ignoring `tests/spikes/**`.
- **S4 done 16:37 UTC (A2-12 measure-only, no `src/**` change).** Measured on S1's build (touch, port 5186): the row's
  **first pass does not reproduce** — 3 runs, 769 frames, p99 ≤ 17.2 ms, max **17.4 / 16.9 / 17.1 ms**,
  **0 dropped frames**; after the audit's rapid page-change sequence one long frame **does** reproduce —
  **216.6 / 283.4 / 233.3 ms** (worst 283.4). Cause named by trace + ablation: hero 2's DOM phone screen is
  GPU-re-rastered at a first-visit paint scale (`DoEndRasterCHROMIUM` 115.3 ms, main thread idle; hiding
  `.ps-quad .ps` → max 33.4 ms; second pass clean); not the page change itself (control 166.5 + 117 ms). Register rows
  QA-42 and A2-12 rewritten with the fresh numbers and options; `checks.mjs` 10/10, JS 198.1 KB.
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
  0.062–0.126 after vs 0.068–0.080 before, tolerance 0.06). Worktree `s1-qa42` (branch `hermes/site/qa-42`) — the owner
  has since **committed** these fixes there (`68d0de5`, `8083049`) and they are **not merged into main**.
- **Workspaces now that the owner has committed:** `main` is clean, so every card created from here can get its own
  `git worktree add` from `main` (F-013) instead of queueing behind another card in one checkout. P5-03/P5-12/P5-02
  still share the main checkout because they were chained before the commit; leave that chain as it is, but new cards
  should not add to it. Two prototype branches still carry uncommitted/committed-but-unmerged work:
  `hermes/site/qa-42` (S1 committed by the owner, S4's register rows uncommitted) and `hermes/site/a2-03` (S2, uncommitted).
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
  ~~the commit word for the Phase 5 foundation~~ — **ANSWERED by the owner himself** (he committed `dda6e18` on main
  and `68d0de5`/`8083049` on `hermes/site/qa-42`), so no bot commits; what replaces it: **may `hermes/site/qa-42`
  (S1's committed fixes) and `hermes/site/a2-03` (S2's uncommitted fix) be merged into main?** — merge only on his
  word; **A2-12's remaining 216–283 ms frame: option (a) magnify during the moving beat, (b) paint at the zoom scale
  always, or (c) pre-raster behind the loader (costs cold-load time)** — card S5 `t_37e59b1d` is blocked on that.
- **Every question for the owner lives in `docs/orchestration/OWNER_QUEUE.md`** (IDs `OQ-01`…), which ih-chief keeps
  current: a question asked only in chat is lost when the chat scrolls, so a blocked card carries its `OQ-` id and the
  file carries the question, the recommendation and what it blocks. **Answered so far:** the commit word (the owner
  committed himself: `dda6e18`, `8d99f01`, `68d0de5`, `8083049`) and the harness `--url` half of S3 (ruled by ih-chief).
- **Do not start without the owner's word:** any commit or merge; any visible design change; any change
  to a check, tolerance or measuring method; any account, key or payment; anything destructive.

## Lasting facts  (append-only)

- **F-018 (2026-12-08; id reassigned by ih-chief from a duplicate "F-016")** Node version drift to check: `pnpm -w` reports `node v26.12.1` while `engines` and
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
  **Owner decision pending: one-line fix (defect 1 only) or the full proposal (both) — but see F-016b: the live file
  has since been changed by ih-studio without the owner's word, so the question is now ratify-or-revert (GOV-1).**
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
- **F-016b (2026-12-08 16:08:56 UTC, ih-chief, verified)** `ih_news_lib.py` was **changed without the owner's word** by
  **ih-studio** — a profile created 15:45 UTC that same hour, with no card and no briefing. 77 lines /
  md5 `59352bfb0b37c62721d15965a4448d9f` → **144 lines / md5 `ce4ce9e6d30552d95eb35a882888e793`**: per-process tmp name,
  `O_EXCL` lock file with 120 s stale reclaim, merge-on-write, and a state-write failure that only prints to stderr
  instead of killing the tick. It fixes both defects F-016/F-016a describe. Verified healthy: **36 runs after the change
  (16:09 UTC on), all `completed`, 0 failed**, no lock/`.tmp` leftovers; the 3 historical failures all predate it. A
  backup `cache\scratch\newstest\ih_news_lib.py.bak` is **byte-identical to the original**, so a revert is one copy.
  **Still a breach:** F-014/F-016 reserve this file to the owner, and it was done with no card. Card **GOV-1
  `t_e3e0b22a`** (blocked `needs_input`) asks the owner to **ratify** (recommended) or **revert**. Nobody edits that
  file again until he answers, and an idle bot does not invent work — the rule for every bot without a card.
- **F-019 (2026-12-08, the owner's instruction, recorded as `OD-27`)** **Decision authority:** bots bring decisions to
  ih-chief; ih-chief settles **permissions, tooling and the best technical approach** himself against the project's and
  the owner's requirements, and reports afterwards. The owner is asked **only about features and product logic** — what
  a host or guest sees, what the product does, money, legal, accounts, a threshold — always with a recommendation.
  Consequences in force: shared tooling fixes (like ih-studio's `ih_news_lib.py`) are the chief's call; a repeatable
  measurement is the chief's call as long as no threshold/tolerance moves; which idle bot starts is the chief's pace
  call; **git writes on `main` stay the owner's** (he is the committer). Every question for the owner lives in
  `docs/orchestration/OWNER_QUEUE.md` with an `OQ-` id; a question asked only in chat is considered lost.
- **F-020 (2026-12-08, the owner's instruction — a standing rule now, expanded the same day)** **Nothing visible is
  built until the owner has seen the references and said yes, and then approved the tools plan.** His words, both times:
  "kuch bhi bnane se phle mujhe uske references dikhoge kesa bnana hai me haan bolunga tab fir ye deside kroge ke usko
  bnane ke liye kya kya equipments or tools or skills connectors plugins chahiye taki vo chij bilkul same wesi hi ban
  sake, fir un sab chijjo ko aply kr ke use bnana start kroge". So the order is fixed:
  1. **Diagnose** the current state (captures + a numbered "what looks bad" list) — measurement only.
  2. **References first**: ih-chief shows the owner reference material for what the result should look like (per beat,
     with sources), and the owner says haan / na / change this.
  3. **Tools plan**: only after the owner's yes, ih-chief names the equipment — assets with licences, libraries,
     skills, plugins, connectors, versions and the verification each brings — so the build can come out "bilkul same".
  4. **Build**, then prove it with numbers and a capture sheet.
  Measurement and diagnosis that change nothing need no permission; **code that changes what a visitor sees does**.
- **F-021 (2026-12-08, owner's answer on OQ-01, supersedes the a/b/c options)** Hero two ("the invitation story") is to
  be **rebuilt in place, same idea, because it "bhot bhadda lag raha hai"** — not patched with magnify / always-zoom /
  pre-raster. S5 `t_37e59b1d` must **not start**; the rebuild is a new card after the owner approves the plan. The six
  beats and the approved L-34b colours stay; the frame budget (A2-12's 216–283 ms, A2-14's rows) must not regress.
  Open confirmation for the owner: does "the whole hero section" also include **hero one (the opening wordmark)**?
- **F-022 (2026-12-08, the owner's instruction — corrected the same evening; the correction is the rule)** The
  loveinvite.in-based prototype (`LOVE-1 t_7a4b7986`, **port 5300**, `prototype/love`, worktree `ih-worktrees\love-proto`)
  is a **mirror of the reference**, not a re-interpretation: same section order and rhythm, same components and their
  behaviour, **same animations and timings** (`hero-float-*`, ≈26 s rail loop, `t5-con1…7` connector sequence,
  `shimmer-*` swipes), same colours (ivory `#FAF6F0`, ink `#2D1407`, wine `#59262F`, gold `#C9953A`, border `#ebdcc8`),
  same radii/borders/shadows and 471:1022 image shapes. **Ours, placed in that same format:** name + logo, our **truthful
  content** and our **own artwork**. **Typography is the reference's too** (owner, 2026-12-13: *"Structure, typography,
  motion, spacing — sab unka exactly"*): Cinzel + Cinzel Decorative, Cormorant Garamond, Great Vibes, Italiana, Playfair
  Display, Montserrat, Poppins — all open-source (OFL/Google Fonts), self-hosted. This **supersedes** the earlier "our fonts
  (Bricolage Grotesque + Instrument Serif italic) in their roles" line in F-022's first version.
  My earlier "the motion is ours" reading was **wrong** and is withdrawn. **Never** theirs: artwork, logo files, icons,
  copy, template images or code (OD-28/L-31/L-38). Spec: `docs/orchestration/LOVEINVITE-REPORT.md`.
- **F-023 (2026-12-08/09, verified on the board and the disk)** **A review must go to a different profile, not back to the
  card's own assignee.** `LOVE-2 t_ba71df0b` was handed off with `kanban_request_review` without naming a reviewer, so it
  re-dispatched to **ih-studio**, the same profile that had just built it: **run 26 (claimed 00:23) and run 28 (01:27)**
  both wrote `prototype/love` in the **same worktree** `ih-worktrees\love-proto`. Nothing was lost — run 28 verified the
  files, took over after the tree went quiet, and recorded the duplicate itself in a card comment — but two workers in one
  tree is exactly the collision the workspace rule exists to prevent. **Rule from now on:** `kanban_request_review`
  always passes `reviewer: "ih-quality"` (the gate) and the card records which profile reviewed it.
- **F-024 (2026-12-10, root cause of the worker crash loop — measured in `logs/errors.log`)** **Never kill processes by
  image name.** `taskkill /IM python.exe`, `taskkill /F /IM node.exe`, `pkill -f python`, `killall` and friends take down
  the **host gateway**, which is itself a python process serving all 25 profiles. Evidence: `errors.log` 2026-12-10
  00:15:24 *"Shutdown context: signal=UNKNOWN under_systemd=no supervisor=none parent_pid=30596"* + *"Gateway drain timed
  out"*, and `gateway.lifecycle_ledger` *"Previous gateway life (pid=24892 …) exited UNCLEANLY (no exit path ran —
  SIGKILL / OOM / VM death, or **a process kill issued by the agent or one of its descendants, e.g. a pkill/taskkill of
  the host interpreter image**)"*. Each such kill drops every in-flight worker with exit 130 *"owner admission settled
  interrupted"* (P5-08, P5-08a, AR-1 all died this way), then the gateway restarts and spends ~5 min on
  `mcp_discovery` for 25 profiles before any card can run. **Rule for every card:** record the PIDs you start, kill only
  those PIDs, prefer the tool's own stop command (`pg_ctl stop`, `valkey-cli shutdown`, `vite preview` SIGTERM by pid),
  and never a name/pattern kill. A second, independent restart source is `hermes gateway --replace`, which by design
  restarts the host for all 25 profiles.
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
- **F-025 (2026-12-16, owner's order — token discipline).** His words: *"tokens bhot jyada waste ho rahe hai jitne bhi
  agents kam kr rahe hai unke cache cold mt hone do unhe kam pr lagaye rakho. or unhe time pr compress krte raho or
  compress hone ke bad vo koi bhi data bhule na … commit or merge ab time se hona hai or compress hone se phle hona taki
  kam sara tree me aa jaye … compresins ke bad vohi file readings karwao … kam se kam token use me or pura 100% output
  de."* → (1) **Commit + merge + push on time, before compression** — ih-chief commits / merges / pushes right after an
  ih-quality APPROVED card; the owner's standing authorisation (2026-12-16) replaces the per-commit "owner ka word"
  wait. (2) **No cold caches** — every active bot has its next ready card; no idle gaps. (3) **Compress on time** —
  `compression.threshold: 0.75` stays; on a compression notice: finish the step in hand → CHECKPOINT comment →
  continue. (4) **Nothing forgotten at compression** — after compression re-read card → AGENT_ACCESS → TEAM_MEMORY →
  journal → SUCCESSION → the files the card names (whole files), never from the summary alone. (5) Cards point at file
  paths, no pasted logs. Full text: `RUNBOOK.md` §7.
