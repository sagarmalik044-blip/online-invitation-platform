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
