# ih-site — journal (append-only)

Newest last. One entry per finished card or per day, 5–10 lines:
card id, what changed, the command that proved it, what is next, anything the next bot must know.

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL, AGENT_ACCESS and TEAM_MEMORY in place. No card run yet.

## 2026-12-08 — t_6cf3c14b (S1 — QA-42 cold-load stall, A2-14)
- Workspace `C:\Users\sagar\Downloads\ih-worktrees\s1-qa42`, branch `hermes/site/qa-42` at `70c89ea`. No commit (the card forbids one).
- Traced a cold load of `/` (`scripts/qa/diag/trace-cold.mjs`, new): named the long tasks under the counter. Biggest: the
  grain tile's `toDataURL` GPU read-back 424–637 ms (`App.tsx` Grain effect), three's `checkShaderErrors` 391 ms
  per-program diagnostics at first use, and the whole-scene compile + warm-up render 200–700 ms.
- Changed `src/App.tsx` (grain canvas `willReadFrequently`), `src/stage/Stage.ts` (letters built across frames; scene
  compiled once with `compileAsync`, then rendered/uploaded one hero per frame through the post pass;
  `debug.checkShaderErrors = false`), `src/stage/wordmark.ts` (layout in the constructor, letters in `buildNext()`,
  repeated glyphs share one geometry, the letter's x still comes from its own geometry's box).
- Proof: 6 interleaved cold-load traces per build — gaps >60 ms **while the counter is visible** median 1204 → 636 ms,
  longest gap median 342 → 160 ms, every pair improved; `ReadbackImagePixels` and `checkShaderErrors` gone from the
  after traces. Captures (8 moments, desk-1x 3d-high + 3 moments 3d-low): max channel difference **0**, pixel-identical.
  `checks.mjs` 10/10 PASS, first-load JS **198.1 KB / 200**.
- Harness B02 (4 alternating pairs, load suite, desk-1x, `--url`): roll 516.6–983.4 (1/4 PASS before and after), tail
  516.7–883.3 (3/4 PASS both), curve RMSE 0.062–0.126 after / 0.068–0.080 before. The rows flip on the unchanged build
  too → **A2-14 is not closed by this change**; the stall is smaller, the row's variance is the blocker. Reported, not picked.
- Port 5174 was held by a process I did not start (the d523db worktree's preview): I measured on 5180/5181/5182 with
  `--url` and diag copies; `perf.sh` itself (pinned to 5174 via `register.mjs`) was not run. Evidence:
  `C:\Users\sagar\Downloads\ih-worktrees\s1-qa42-evidence` (traces, reports, profiles, compare tables, captures).
- Next: either accept the reduced stall or attack the remaining ~100–180 ms frames (story build, `WebGLUniforms`), and
  examine why the B02 roll is bimodal (516 vs ~960 on both builds; rollMs 520 with stepMs 360 overlaps).

## 2026-12-08 — t_bcc42b40 (S2 — A2-03 section colour wipes)
- Workspace `C:\Users\sagar\Downloads\ih-worktrees\s2-wipes`, branch `hermes/site/a2-03` at `70c89ea`. No commit (the card forbids one).
- The mask fix from `ff22ba4` was already in the tree; a fresh mask-aware measurement (new `scripts/qa/diag/wipe-contrast.mjs`: text
  counts only where it actually renders, contrast read there against the real ground, visible incoming text outside the disc counted)
  found the remaining gap: the words shared the ground's 28–32 px feather, so at w 0.15 the touch gallery eyebrow read worst tenth
  2.91:1 and FAQ 2.39 (body needs 4.5). Cause recorded before the change; A2-06 untouched.
- Changed `src/components/Backdrop.tsx` only: the incoming section's words reveal only inside the disc's solid part (`r − feather`)
  with a 2 px edge (`WORD_EDGE`); the `ahead` hidden mask, the outgoing fade (QA-34) and the settled state untouched.
- Proof: before (same build, section mask defeated = pre-fix rendering) desk-1x y 12891 title 1.10:1 median (register 1.11–1.19
  reproduced), eyebrow 1.69; after the same y 7.95 median / 6.94 worst tenth; every incoming row at w 0.15–0.85 (desk capabilities,
  touch gifts/gallery/FAQ) ≥ 4.5 (large ≥ 3), 0 visible incoming text px outside the disc, and at y = a0 − 20 no upcoming-section
  text at all. Settled captures: desk-1x and phone gallery byte-identical across the change; gifts/FAQ differ only in animated content
  (same-build two-run noise max 15). `checks.mjs` 10/10 (`--url http://localhost:5184/`), first-load JS 198.1 KB.
- Evidence: `C:\Users\sagar\Downloads\ih-worktrees\s2-wipe-evidence` (run2-*.txt, PNG pairs, checks.txt). Register A2-03 updated to
  fixed, verified 2026-12-08. Note for the next bot: at the first frozen touch position the *outgoing* section's own fade-out reads
  3.5–4.4:1; its words are on its own ground and fading — left as a design question, not part of A2-03.
