# RUNBOOK — operating the InvitationHub team

## 1. Board commands (CLI, from anywhere)

```
hermes kanban boards list                     # boards, task counts
hermes kanban boards use invitationhub        # switch the CLI's active board
hermes kanban ls                              # cards
hermes kanban show <id>                       # body, comments, events
hermes kanban create "title" --assignee ih-site --workspace worktree:C:\Users\sagar\Downloads\ih-worktrees --branch hermes/site/<task> --body-file <file>
hermes kanban assign <id> ih-qa
hermes kanban comment <id> "text"
hermes kanban block <id> --reason "..." --kind needs_input
hermes kanban unblock <id>
hermes kanban complete <id>
hermes kanban request-review <id>
hermes kanban runs <id>                       # every run of a card
hermes kanban log <id>                        # worker log
hermes kanban stats
```

## 2. Settings (already set 2026-12-08)

- `kanban.orchestrator_profile: ih-chief`, `auto_decompose: false`, `max_in_progress: 4`,
  `max_in_progress_per_profile: 1`, `review_dispatch: true`, `dispatch_interval_seconds: 30`,
  `dispatch_in_gateway: true` (one gateway runs the dispatcher — never `hermes kanban daemon`).
- All ih-* profiles: `compression.threshold: 0.75`, `compression.progress_notices: true`.

## 3. Where things live

| Need | Path |
|---|---|
| Team memory, journals, access manifests | `C:\Users\sagar\Downloads\ih-memory` (branch `hermes/memory`) |
| Task worktrees | `C:\Users\sagar\Downloads\ih-worktrees\<task>` |
| Board DB | `C:\Users\sagar\AppData\Local\hermes\kanban\boards\invitationhub\kanban.db` |
| Profiles | `C:\Users\sagar\AppData\Local\hermes\profiles\ih-*` |

## 4. Daily routine (ih-chief, end of day)

1. Rewrite TEAM_MEMORY `Now` from the board and `git log`.
2. Check every card finished today has its CHECKPOINT and its handover line.
3. Check every running card has a comment or heartbeat today.
4. Check each bot's memory is under its char limit and agrees with the files.
5. Append new lasting facts; mark contradicted ones superseded.
6. Backup: `hermes backup` + `hermes sessions export` per bot + a SQLite backup of the board, into
   `D:` or an external folder — never inside the repo, never in git. Keep 14 days.
7. Anything that needs work becomes a card, not a note.

## 5. Recovery

- Card stuck: `hermes kanban reclaim <id>` then `hermes kanban unblock <id>`.
- Dispatcher idle: check the gateway (`hermes gateway status`); `dispatch_in_gateway` means the
  default profile's gateway ticks it.
- A bot that cannot prove state: block the card, ask the chief.

## 6. Review gate — strict rules (owner's order, 2026-12-15)

Full text: `docs/orchestration/REVIEW-GATE-RULES-2026-12-15.md` (repo). The short form:
1. **No card is done without the ih-quality gate** — assignee hands off with `kanban_request_review` → `reviewer: ih-quality`
   (never back to its own assignee, F-023). `kanban_complete` without an ih-quality APPROVED review run is invalid.
2. **Every card body carries the review line** — "REVIEW GATE — when done: kanban_request_review → reviewer ih-quality;
   never kanban_complete directly. DONE = after ih-quality APPROVED."
3. **Acceptance = the owner's own words + a measurable check** (no proxy metrics; e.g. "bilkul exact copy" = side-by-side at
   matched viewports).
4. **ih-chief verifies with his own eyes before telling the owner "done".**
5. **No decision recorded without the owner's exact words** — ambiguous → ask.
6. **Dependencies gate on the review, not only on completion.**
7. **A slipped card gets a review card the same day.**
8. Measured state 2026-12-15: 78 done, 16 with an ih-quality run, 62 without; 23 of those after the review habit began
   (P5-17). Owner-ordered remedy: **AUDIT-3** (line-by-line audit of the gap).

## 7. Token discipline — owner's order (2026-12-16)

Owner's words (verbatim): *"tokens bhot jyada waste ho rahe hai … agents ke cache cold mt hone do unhe kam pr lagaye
rakho. or unhe time pr compress krte raho or compress hone ke bad vo koi bhi data bhule na … commit or merge ab time se
hona hai or compress hone se phle hona taki kam sara tree me aa jaye … compresins ke bad vohi file readings karwao …
kam se kam token use me or pura 100% output de."*

1. **Commit / merge / push on time — before compression.** After an ih-quality APPROVED card: ih-chief commits the
   approved tree, merges clean approved branches and pushes to `origin main`. The owner's word is given as a standing
   rule (2026-12-16) — this satisfies the earlier "commit only on the owner's word".
2. **Keep the prompt cache warm.** Every working bot has its next ready card the moment one finishes — no idle gaps.
   One card per bot at a time (`max_in_progress_per_profile: 1`), but the queue ahead of it is never empty.
3. **Compress on time.** `compression.threshold: 0.75` on every ih-* profile. A compression notice is a stop sign:
   finish the step in hand → write the seven-line CHECKPOINT comment → continue. Second compression in the same card →
   `SUCCESSION CANDIDATE`.
4. **Nothing is forgotten at compression.** After compression re-read: card (all comments) → AGENT_ACCESS → TEAM_MEMORY
   → own journal → SUCCESSION → the files the card names (whole files, not grep). Never continue from the summary alone.
5. **Token thrift.** Card bodies list file paths; the worker reads the files itself. Evidence lives in a file and the
   comment links it — no giant pasted logs in comments; `kanban_show` is for state, not for log floods.
