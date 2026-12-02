# Next session: start here (InvitationHub marketing prototype)

Written 2026-12-02 at the end of the build session, at the owner's request ("new chat session ke liye file ready kr do"). Read this whole file after `CONTEXT_CHECKPOINT.md` (repo root) and before anything else. Files beat chat memory; if this file and another project file disagree, say so and ask.

## 0. Paste this into the new chat

> InvitationHub marketing prototype ka kaam continue karo. Pehle `CONTEXT_CHECKPOINT.md` aur `prototype/web/NEXT_SESSION.md` poori padho, git state confirm karo, phir NEXT_SESSION.md ke section 3 ke kram se kaam karo. Rules wahi hain jo NEXT_SESSION.md section 1 mein likhe hain.

## 1. The owner's standing instructions (their words, binding)

- "Koi doosra agent, subagent ya workflow mat chalao. Reading, build, measure, score aur fix, sab kuch tum khud isi chat mein karo." (2026-11-18)
- "Jab tak main na kahun kuch commit mat karna." Merging into `main` is a separate ask. There is no remote; never push.
- "Mera approval: assets download karne ki ijazat hai (L-32), licence check aur manifest ke saath." Every downloaded or generated asset goes into `ASSET-MANIFEST.md`.
- "aage ka kam continue kro step by step kuch bhi miss nhi hona chahiye. or koi bhi error ya bugs nhi rehne chahiye." (2026-12-02)
- Reply in Hinglish (file names and code in English). Explain before asking. At a phase gate show the running site, the scorecard and suggestions, and ask ONE question with a recommendation.
- The master prompt's own rules still hold (`MASTER_PROMPT_NEXT_SESSION.md`): never edit the harness or a tolerance to make a row pass; owner-decided differences go into the `INTENTIONAL` map of `scripts/harness/compare.mjs` with the decision id; separate "built" from "verified"; never claim what was not seen or measured. Its §10.4 asks for an independent auditor agent at the end of Phase 2, which the "no subagents" instruction above overrides; ask the owner at the gate.

## 2. Where things stand (2026-12-02)

**Git.**
- `main` = `2ce0c8c` ("Add the draw-on thread between sections and the first new Home sections (B13, E01 first batch)"), fast-forwarded at the owner's word.
- Session branch `claude/invitationhub-marketing-prototype-d523db` = `2ce0c8c` **plus uncommitted work** in the worktree `.claude/worktrees/invitationhub-marketing-prototype-d523db`: the E01 second batch, QA fixes P2-16..P2-20, the QA scripts and these docs. **This work exists only in that folder's working tree.** A new session that opens a fresh worktree from `main` will not see it: open the new session in that folder, or ask the owner to commit it first. Never discard it.
- The main checkout holds two untracked items that are not ours (an instructions file for Claude and a token-saving-mods folder at its root); leave them alone.

**Built (Phase 2, Home).** Everything in `PROGRESS.md`, last two sections ("Home sections, first batch" and "second batch"):
- Home now has every row of the spec's homepage table, the wireframe's items and the E01 list, in the spec's order (config `home.sections`): journey, intro, featured, capabilities (guest-name phone with occasion tabs), collections, how it works, customisation, start from your card (AI, R1), guest personalisation (three phones), gifts and blessings (canvas bloom), gallery (renders of our own 3D scenes), words from families (placeholder slot), FAQ (FAQPage data), step into the celebration (CSS 3D), closing call to action, footer (company column).
- B13: card bend and the draw-on thread between sections (two strands, shared canvas).
- Every section has English and Hindi copy, its own colour pair in every look, the shared reveals (`src/app/reveals.ts`) and a 2d/static equivalent.

**Measured this session.** Before the last performance fixes (P2-20):
- harness: desktop 62 of 69, touch 8 of 9, B15 pass (p90 16.8 ms, no frame over 100 ms in its recordings);
- `scripts/qa/b13.mjs` 8 of 8, `scripts/qa/e01.mjs` 21 of 21;
- QA sweep clean on every tier and in both languages;
- keyboard sweep fine.

After the P2-20 fixes: first-pass frames through the new sections 67 to 84 ms at worst on every tier (were up to 217 ms).

**Not yet re-verified after the P2-20 fixes.** The harness run started after them was stopped when the session ended, so the repo's `qa/metrics`, `qa/compare-*.md` and `qa/results/compare-*.json` are from the run before those fixes. Also stale:
- `qa/results/checks.json` and `SCORECARD.md` (both 12:50, before the E01 second batch);
- `qa/results/b13.json` and `qa/results/e01.json` (before the P2-20 fixes).

The P2-20 changes touch the page-wide colour system (surface rules no longer apply to `html`), the GPU warm-up, the thread's warm-up and the celebration scene's layers, so re-run everything (section 3, step 2) before anything else.

## 3. What to do next, in this order

**Step 1. Confirm the state.**
- Run `git status`, `git log --oneline -3` and `git worktree list`.
- Check that the uncommitted files listed in §2 are present (for example `src/sections/StepInto.tsx`, `scripts/qa/home-sweep.mjs`).

**Step 2. Build and re-verify everything.** From `prototype/web`:
1. Build: `pnpm build`. Start the preview with `.claude/launch.json` config `web-prototype-build` (port 5174). In the desktop app use the preview tool with that name, never a shell, for servers.
2. Harness, run alone (no other browser checks while it runs; it takes about 10 minutes). `<out>` is a folder outside the repository, for example this session's scratchpad.
   ```
   node scripts/harness/measure.mjs --site ours --profile desk-1x --out <out> --fresh true --suite load,scroll,hero,pointer,menu,list,reveal,route,frames,end
   node scripts/harness/measure.mjs --site ours --profile touch --out <out> --fresh true --suite touch,load
   node scripts/harness/analyze.mjs --site ours --profile desk-1x --out <out> --write qa/metrics --print false
   node scripts/harness/analyze.mjs --site ours --profile touch --out <out> --write qa/metrics --print false
   node scripts/harness/compare.mjs --profile desk-1x
   node scripts/harness/compare.mjs --profile touch
   ```
   The reference recordings (`raw-ref-*.json`) are in the old session's scratchpad: `C:\Users\sagar\AppData\Local\Temp\claude\5a62ef7749d30289\229c9dcf-deb8-4214-a8ff-bc5ed36bd473\scratchpad\harness`. Pass that folder as `<out>` (or copy its `raw-ref-*.json` into yours). If it is gone, re-record the reference first with `--site ref` (same commands; see `scripts/harness/README.md`).
   Expected:
   - desktop 61 to 63 of 69. Known failures, reported and not gamed: the B02 counter curve and its roll row, which flips between runs; U5, a screenshot measure; B09's two pixel rows.
   - touch 8 of 9 (M1 needs exact colour numbers).
   - B15 pass.
3. Objective checks:
   - `node scripts/qa/b13.mjs`: 8 of 8.
   - `node scripts/qa/e01.mjs`: 21 of 21.
   - `node scripts/qa/checks.mjs`: 10 of 10. The full run needs the preview, and a run with `--skip` writes a partial `checks.json`, so run it without `--skip` before the scorecard.
   - `python tools/xref_check.py` from the repo root: 72, unchanged.
4. Sweeps (screenshots go to the system temp folder):
   - `node scripts/qa/home-sweep.mjs desk-1x en`, then the same with `desk-1x hi`, `desk-1x en "?tier=3d-low"`, `desk-1x en "?tier=2d"`, `desk-1x en "?tier=static"`, `touch en` and `touch hi` (quote the `?tier=` argument). Expect no issues, no bad audit items and no logs.
   - `node scripts/qa/home-frames.mjs desk-1x`, `touch`, `desk-1x "?tier=3d-low"`, `desk-1x "?tier=2d"`: longest first-pass frame under 100 ms. Add `--map` to see where long frames fall.
   - `node scripts/qa/keyboard.mjs`: no problems. Every new section's controls are reached.
   - Look at the screenshots, not only the numbers.
5. Scorecard: `node scripts/scorecard.mjs --phase "Phase 2 (Home): E01 complete"`. Expected: E01 (P0) passes on `qa/results/e01.json`, about 32.5 %, P0 10 of 33.

**Step 3. The older open defects** (`DEFECT-REGISTER.md`). Fix or close with evidence everything that needs no owner input, one at a time, each verified:

| ID | What | Plan |
|---|---|---|
| P1-05 (S2) | At about 520 px wide the hero words overlapped the 3D name and the header the eyebrow | Re-check after L-36 (hero one's words now sit above its frame) at 480 to 900 px; fix what still overlaps |
| QA-35 (S2) | The logo could sit on the old colour during a section wipe | The header now takes the new surface when the wipe's disc reaches it (`data-head-surface`); capture a wipe at that moment, then close or fix |
| P1-04 (S2) | The footer read empty | It now has four columns and the thread; capture and close, or fix |
| P0-01 (S2) | Hero 2 story "never viewed" | Viewed, captured and measured many times since; close with that evidence |
| QA-32 (S3) | Hindi hero 2 headline on three lines at 1440 px | Check `/hi/` at 1440 x 900; fix the line length if it still wraps |
| P2-15 (S3) | Header words over bright 3D objects and over the thread's loop | A soft legibility shadow behind the header's words (sharp, not a haze), checked against the "sharp, not faded" rule |
| QA-42 (S3), P2-03 (S3), P2-02 (S2) | Loading stall, hero one draw calls, hero one at DPR 2 | Measure again; fix if the cause is ours |

Needing the owner or an asset decision, so raise them at the gate and do not guess:
- QA-15: re-stage the flights between heroes.
- QA-20, QA-21, QA-22, QA-26: the balloon, the ring box velvet, the rose and the envelope; these need real assets.
- P1-02: the story figure.
- P1-03: the template palettes on the preview card.
- P1-06: the ivory theme's gold.

**Step 4. Docs.**
- Update `PROGRESS.md`, `DEFECT-REGISTER.md` and `CONTEXT_CHECKPOINT.md` (§4 next item, §5 A first row).
- Add an entry to `docs/orchestration/AGENT_COMMUNICATION_LOG.md`.
- No Bible change unless the owner decides something.

**Step 5. Phase 2 gate** (master prompt §8). Bring:
- the running site (`http://localhost:5174/` after a build and preview);
- the scorecard and the harness results, with what fails and why;
- captures;
- the OWNER items: B16, the smoothness the owner judges in their own Chrome; C07, real devices;
- the defects that need their decision;
- suggestions for Phase 3 (pages: Templates and detail, About and How it works, Playground, Contact and Start, Pricing and FAQ);
- ONE question with a recommendation. The independent-audit question (§1) is a candidate.

Commit only when the owner says so.

## 4. Working notes learned the hard way (do not repeat)

**How to edit.**
- **Read the whole file before editing** (the owner paused grep sweeps). Edit from exact surrounding text, then re-read the edited part.
- **Content and config JSON**:
  - insert with a small Python script (load, check the key does not exist, insert the text before the last brace, `json.loads` the result, write LF);
  - `src/content/en.json` and `hi.json` must keep the same keys;
  - long multi-line shell heredocs have failed on this machine; write the script with the Write tool, then run it.
- **Git Bash turns an argument that starts with `/` into a Windows path.** Pass `en`/`hi` to `home-sweep.mjs` (not `/` or `/hi/`), or prefix a command with `MSYS_NO_PATHCONV=1`.

**Rules the checks enforce.**
- **Claims rule (F04, `scripts/qa/checks.mjs`).** Content and data files may not contain currency signs, "price/cost/discount/offer", counts with %/k/lakh/+, "best/#1/guarantee/trusted by/award", "video", or "testimonial/review" unless `qa/claims-allowlist.json` lists that hit with its source.
- **Faith-neutral scan (A08).** Never write diya, deepak, kalash, marigold, swastika, aum, lotus, crescent, star of david, khanda, trishul or ganesh, or in Hindi दीया दीपक कलश गेंदा स्वस्तिक कमल त्रिशूल. In copy also avoid the words "om" and "cross". On the main website only; templates keep their own traditions (L-31).
- **Product promises must match the docs.** Examples:
  - shagun: from the guest's own UPI app to the hosts' UPI ID, no gift money held, no fee on gifts (OD-04);
  - gallery: no download button for guests, previews can be watermarked, no screenshot-proof claim (FR-SOC-07, FR-MED-05), closes with the link lifetime (BR-72);
  - AI: card details from a photo or PDF are R1, the conversational assistant is R2 (`docs/ai/AI_ARCHITECTURE.md`).

**Performance (B15).**
- A paint effect that first appears below the fold compiles GPU programs in view. Give it a specimen in `src/components/GpuWarm.tsx` (painted at 1 % opacity behind the opening).
- A layer whose small children spread over the screen rasterises as one huge, mostly empty layer; give each moving child its own layer.
- Do not put tokens on `html`: the surface rules use `:not(:where(html))`, and chrome that follows the page's surface uses `data-follow-surface` (P2-20).
- The shared canvas draws everything 3D on Home (one canvas, spec §8.2 rule 7):
  - the journey, opaque behind a black backing;
  - then the page-anchored scene in `src/stage/ribbon.ts`: the thread's strands (config `ribbon.strands`) and light blooms (config `pageBlooms`), with `Ribbon.warm` compiling them behind the opening.

**Layout and testing.**
- The shared `Fit` box scales first, then translates (P2-16); sections are never pinned with ScrollTrigger (use CSS sticky; `src/app/pageLeave.ts`).
- Never run browser checks while the harness runs; it measures frame times.
- The app's browser pane is small: use the headless scripts for real sizes. The Hindi site is under `/hi/`; `?tier=3d-high|3d-low|2d|static` forces a tier.

## 5. Where things are

| Need | File |
|---|---|
| Owner rules and decisions | `docs/orchestration/OWNER_DECISIONS.md` (R-1..R-4, L-31..L-37), `MASTER_BUILD_BIBLE.md` 1.0.19 |
| Build instructions and requirements register | `prototype/web/MASTER_PROMPT_NEXT_SESSION.md`, `qa/register.json`, `REQUIREMENTS-GAP-LIST.md` |
| What was built, results, failures | `prototype/web/PROGRESS.md`, `SCORECARD.md`, `DEFECT-REGISTER.md`, `qa/compare-*.md` |
| Home spec | `docs/frontend/design/INTERACTION_AND_3D_SPEC.md` §2 (homepage table), `docs/frontend/design/WIREFRAMES.md` §1 |
| Home sections | `src/pages/Home.tsx` (order from config `home.sections`); `src/sections/*.tsx`; styles `src/sections/home.css`, `story.css`, `src/index.css` |
| Copy | `src/content/en.json`, `src/content/hi.json` |
| Config (everything admin-changeable, R-1) | `src/config/site.config.json` (`home.*`, `ribbon`, `pageBlooms`, `motion.reveal`, `gpuWarm`), `src/config/themes.json` (surfaces and `sections` per look) |
| Assets and licences | `ASSET-MANIFEST.md` (asset 5: the gallery's own renders) |
| Harness and checks | `scripts/harness/` (README), `scripts/qa/` (`checks.mjs`, `b13.mjs`, `e01.mjs`, `home-sweep.mjs`, `home-frames.mjs`, `keyboard.mjs`, `trace-wheel.mjs`), `scripts/scorecard.mjs` |
