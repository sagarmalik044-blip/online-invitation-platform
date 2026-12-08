# SUCCESSION — checkpoints, context and successor bots

The owner's requirement (2026-12-08): when a bot's context fills, a bot of the same power must continue
with everything the parent knew and everything the parent was allowed to touch — and no work may be lost
or invented along the way. This file is the contract for that.

## 1. The three truths

1. **A context window never "fills" silently.** Hermes compresses at the profile's threshold (every ih-*
   profile: **0.75**, i.e. 75 % of the window). Compression is lossy; the transcript stays searchable in
   `state.db` (`session_search`), the summary does not.
2. **Knowledge transfers through files, not through a copied context.** Card + journal + TEAM_MEMORY +
   git + the repo itself. A successor that "remembers" something not in those files is hallucinating.
3. **A successor is a new profile, cloned from the parent.** Same model, same keys, same skills, same
   tools, same SOUL skeleton — then specialised by ih-chief.

## 2. Checkpoint comment (mandatory, every bot, every time)

Write this as a card comment (`kanban_comment`) **before** continuing past a compression notice, before
blocking, and at the end of every card. Seven lines, no prose:

```
CHECKPOINT <n> · <bot> · <UTC time>
GOAL:      the card's deliverable in one line
DONE:      what is finished, with the command that proves it
DOING:     the step in hand, exact file(s)
FILES:     files/branches this bot has claimed (may write)
DECISIONS: every decision taken + its source (owner row / ADR / file), or "none"
NEXT:      the single next action, precise enough for another bot to start it
OPEN:      questions for the owner or the chief, or "none"
```

A checkpoint is a claim that can be checked. Vague checkpoints are rejected by ih-quality.

## 3. Triggers

| Trigger | What happens |
|---|---|
| Compression notice (context ≥ 75 %) | Finish only the step in hand → write CHECKPOINT → continue. Never start a new step before the checkpoint. |
| A second compression on the same card | The bot comments `SUCCESSION CANDIDATE: <reason>` and blocks the card with `kind=capability`. No successor is created yet. |
| Third compression, or the area must split into two independent streams | ih-chief creates a successor (a new card may be split instead — prefer splitting). |
| Bot dies / run fails repeatedly | Dispatcher retries per `kanban.failure_limit` (2). After that the card is auto-blocked; ih-chief decides: retry, split, or successor. |

## 4. Creating a successor (ih-chief only)

1. **A card first.** Title `Succession: <parent> → <child>`, body with the reason and the parent's card ids.
2. **Clone the profile** (same model, keys, skills, plugins, SOUL skeleton):
   `hermes profile create <child> --clone-from <parent> --no-alias --description "<role>"`
3. **Set the profile's config** to the team baseline: `compression.threshold 0.75`,
   `compression.progress_notices true`, and the kanban toolset only if the child orchestrates.
4. **Rewrite the child's SOUL.md**: role, powers, the exact file claims it inherits, the docs to read
   first, what it must never touch. The parent's SOUL is a starting point, not the answer.
5. **Write the handover file** `team-journal/HANDOVER-<parent>-to-<child>-<date>.md`:
   - the parent's lineage (who cloned whom, when, why — from TEAM_MEMORY);
   - the parent's last three checkpoints, verbatim;
   - the parent's access manifest (the `AGENT_ACCESS/` file), copied and pruned to what the child needs;
   - every open question and every blocked item;
   - the single next action.
6. **Seed the child's memory** (`profiles/<child>/memories/MEMORY.md`): a short pointer file — role, repo
   path, memory-worktree path, its AGENT_ACCESS file, its card, and the rule that files beat memory.
   Never paste a transcript into memory.
7. **Register the lineage** in TEAM_MEMORY "Lasting facts" (`F-xxx`: parent → child, date, reason, cards)
   and add the child to `AGENT_ACCESS/`.
8. **Retire the parent?** Only after the child's proof step passes. Retiring = leave the profile in place,
   stop assigning cards, and record it in TEAM_MEMORY. Never delete a profile (its sessions are the audit trail).

## 5. The successor's proof step (anti-hallucination gate)

The child's **first** card comment must contain, from fresh commands, not from the handover text:

1. `git rev-parse --short HEAD` and `git status --short` in its workspace;
2. the card id it owns and the files it claims;
3. one real command with its real output (a build, a check, or a file read with a line count);
4. one sentence on what it believes its job is.

If any of the four is missing or wrong, ih-quality blocks the card. A successor never starts work on a
summary alone — and neither does a continuing bot after a compression.

## 6. What must never happen

- A successor invented "because the work is long". Long work is a split, not a succession.
- A successor that inherits write access the parent never had.
- Two bots holding the same file claim at the same time.
- A transcript, a secret, a key or the owner's personal data inside a handover file or a memory file.
- Deleting a profile or a branch to "clean up".
