# tools

## xref_check.py: cross-reference check

`xref_check.py` checks that the documents point at things that exist in the canonical files (task T-038 e, process rule from C-9). It is read-only and uses only the Python 3.12 standard library.

### Run

From the repository root:

```
python tools/xref_check.py
```

The script scans the files git knows about (tracked, plus new files not yet added, minus git-ignored ones), so the result is the same in every checkout and worktree; the game folders in the repository root (git-ignored) are not scanned. Outside a git work tree it falls back to walking the disk.

Options: `--no-paths`, `--no-ids`, `--no-api`, `--no-schema`, `--no-numbers` switch one check off; `--show-allowlisted` also prints the findings the allowlist suppressed; `--root` and `--allowlist` change the locations. Exit code `1` means at least one ERROR remains, `0` means none.

### What it checks

| Check | What must hold | Canonical source |
|---|---|---|
| 1. paths | Every repository path cited in a Markdown file exists: `docs/...` paths, Markdown links, file names in backticks. Paths in the "Planned documents" table of `docs/orchestration/TASK_REGISTRY.md` and paths under the future code folders `apps/`, `packages/`, `infra/`, `tests/`, `.github/` are skipped. | the file tree |
| 2. ids | Every cited ID exists where its family is defined. Ranges (`BR-60..BR-62`, `FR-SEO-01..05`) and lists (`FR-NTF-01/04/05`, `NFR-PF-05, -07`) are expanded; ADR amendment citations (`ADR-002 Amendment 6`, `ADR-007 A2-A3`) must match an `## Amendment n` heading in that ADR. | FR: `docs/product/FUNCTIONAL_REQUIREMENTS.md`; NFR, WL, LT: `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md`; BR: `docs/product/BUSINESS_RULES.md`; UJ: `docs/product/USER_JOURNEYS.md`; SC: `docs/security/SECURITY_CONTROLS.md`; OD, L-n, C-n, R-n: `docs/orchestration/OWNER_DECISIONS.md` (OD also the decision table of `MASTER_BUILD_BIBLE.md`); T: `docs/orchestration/TASK_REGISTRY.md`; ADR: files in `docs/decisions` |
| 3. api | Every endpoint cited outside the catalogue (after an HTTP method, or with a `/v1/` prefix) is in the catalogue. Parameter names and the `/api` and `/v1` prefixes are normalised. The guest web routes `/{event-slug}/{token}` and `/i/{token}` are not endpoints. | `docs/api/ENDPOINT_CATALOGUE_R1.md` |
| 4. schema | (a) every catalogued table has a Prisma model (by `@@map` or model name), except the four Better Auth tables, and every model is catalogued; (b) the table-ownership index in `docs/backend/MODULE_SPECS.md` and the ERD entities name only catalogued tables; (c) enum values listed for a column in `DATA_MODEL.md`, and enum names and value lists in the endpoint catalogue, exist in the Prisma enums. | `docs/database/DATA_MODEL.md`, `docs/database/schema.draft.prisma` |
| 5. numbers | Where a document cites one NFR ID next to a number with a unit (ms, s, min, h, %, KB, MB, px) that the NFR row does not state, it is reported for a check by hand. Heuristic: never an error. | `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md` |

The short prefixes are checked only in their unambiguous form: `L-1`..`L-30` (not `L-01` or `L-DP-14`), `C-1`.. (not `C-01`), `R-1`..`R-9` (not `R-01` or the risk IDs `R-10`..), `T-` with three digits. The script prefers missing a finding over reporting a false one.

Two conventions in `DATA_MODEL.md` that check 4 understands:

- The table that follows a paragraph containing "outside the counted catalogue" lists technical tables (created by raw SQL, no Prisma model). They count as known table names for check 4b, and check 4a does not ask for a Prisma model.
- In a column's value list, for example `target_type` (MEDIA, BLESSING; COMMENT removed with photo comments), text after a `;` that contains lowercase words is a note, not a list of values.

Historical records legitimately cite withdrawn items, so `docs/orchestration/AGENT_COMMUNICATION_LOG.md`, `docs/orchestration/ARCHITECTURE_REVIEW.md`, `docs/orchestration/T-029_DECISION_DIGEST.md`, `PROJECT_SCOPE_AUDIT.md` and `docs/discovery/*` are excluded from all checks except the schema check, which reads only the canonical files.

### Reading the output

Findings are grouped by check, one per line: `SEVERITY file:line  message`, then a summary table.

- **ERROR**: a broken reference. Fix the citing document (or the canonical file, if that is the one that is wrong).
- **WARN**: probably wrong, or a missing ID or endpoint on a line that talks about a removal or withdrawal. Look at it.
- **CHECK**: heuristic number mismatch. Compare with the NFR row by hand.
- **INFO**: for the record (for example the table counts, or an OD that is defined only in the Bible's decision table).

Fix false positives in the script, never by changing a document to please the script.

### Allowlist

`tools/xref_allowlist.txt` holds the remaining exceptions, one per line: `<check> <file-glob> <regex>  # reason`. The reason is mandatory; an entry without one is ignored and reported. The report lists entries that matched nothing, so stale entries can be removed.

### Definition of Done

Before any phase gate, and before any commit that changes a canonical file, python tools/xref_check.py exits 0 or every remaining finding is explained in the hand-over.
