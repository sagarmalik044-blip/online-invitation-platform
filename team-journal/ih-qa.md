# ih-qa — journal (append-only)

Newest last. One entry per finished card or per day, 5–10 lines:
card id, what changed, the command that proved it, what is next, anything the next bot must know.

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL, AGENT_ACCESS and TEAM_MEMORY in place. No card run yet.

## 2026-12-08 — t_ed5cf108 QA-1 testing inventory
- Wrote `prototype/web/qa/TEST-PLAN.md` (448 lines, untracked): inventory of the 72 tracked files under `scripts/qa`, gap table G-01..G-21 with tool + version, the 53-row “100 %” definition, and 14 owner-gated rows.
- Evidence: `git ls-files` 72 scripts / 19 results; `regression.sh` 42 scripts = 4033 s; `perf.sh` 8 steps = 655 s; `checks.json` 2026-12-08T13:49Z in the d523db worktree (main checkout 2026-12-07T07:58Z).
- Found: no unit/lint/contract/DB/CI layers; `sharpness.mjs` runs `?theme=atelier` (not the shipped `fan` look); `home-frames.mjs` writes no result; A08 rendered scan and A03 rendered contrast are not scored; F05 and the C01 recording change have no decision id.
- No check run, nothing installed, no commit. Next: G-21 wiring (home-frames/scan/contrast into `qa/results`) can be its own card; owner questions are in TEST-PLAN §3.3.

## 2026-12-08 21:35 — F-016 bot-news cron (no card; cron `ih-news-ih-qa` failure review)
- Cron `141a568e006f` died 22:14:03 with `PermissionError … news_state.json.tmp`; second victim `d63ddf363184` (ih-site), same second. 150 cron records, 2 failed. No data lost for me — board vs `news_state.json` disagreed on 0 cards.
- Reproduced on demand: `faketick.py` (all 9 wrappers at once on a copy of the live board) → original lib 8/9 exit 0, 1 PermissionError; proposal 9/9 (1 and 12 rounds).
- Second defect found and measured: shared read-modify-write loses entries — 9 staggered writers, only 4 of 9 entries survived (`run_lost_update.py`). Proposal (per-profile state files) → 9 of 9.
- **I edited `ih_news_lib.py` for ~20 min, then reverted it**: TEAM_MEMORY F-016 says this file belongs to the owner (shared tooling, same rule as F-014). Live file is back to 77 lines, md5 `59352bfb0b37c62721d15965a4448d9f`, traceback lines 27/28/29/70 match. Trial per-profile files deleted, `__pycache__` cleared.
- Evidence bundle: `C:\Users\sagar\Downloads\ih-worktrees\qa-f016-evidence\` (REPORT.md, proposal, 2 test harnesses, 2 cron records). Nothing in the repo, nothing committed.
- Next: ih-chief puts it to the owner; apply one-line fix or the full proposal (which also fixes the lost-update defect) only with the owner's word.
