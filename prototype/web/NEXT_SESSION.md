# Next session: start here (InvitationHub marketing prototype)

Rewritten 2026-12-03 at the end of the session that re-verified Phase 2, ran the independent audit and started Phase 3, at the owner's request ("new session ke liye file ready kro or ye sari findings bhi add kro jis se new session me vo sab thik ho sake"). Read this whole file after `CONTEXT_CHECKPOINT.md` (repo root) and before anything else. Files beat chat memory; if this file and another project file disagree, say so and ask.

## 0. Paste this into the new chat

> InvitationHub marketing prototype ka kaam continue karo. Pehle `CONTEXT_CHECKPOINT.md` aur `prototype/web/NEXT_SESSION.md` poori padho, git state confirm karo, phir NEXT_SESSION.md ke section 3 ke kram se kaam karo: pehle audit ke fixes verify karo, phir bache hue findings fix karo, phir poora regression, phir mujhe templates pages dikhao. Rules wahi hain jo NEXT_SESSION.md section 1 mein likhe hain.

Open the new session in the worktree `.claude/worktrees/invitationhub-marketing-prototype-d523db` if you can: all the uncommitted work is there (§2), and its `.claude/launch.json` then serves the right build.

## 1. The owner's standing instructions (their words, binding)

- "Koi doosra agent, subagent ya workflow mat chalao. Reading, build, measure, score aur fix, sab kuch tum khud isi chat mein karo." (2026-11-18). One exception so far: on 2026-12-03 the owner said "auditor agent alag se chalao or aghe ka work start kro", which allowed that one auditor agent. It does not carry over: any other agent needs the owner's word again.
- "Jab tak main na kahun kuch commit mat karna." Merging into `main` is a separate ask. There is no remote; never push.
- "Mera approval: assets download karne ki ijazat hai (L-32), licence check aur manifest ke saath." Every downloaded or generated asset goes into `ASSET-MANIFEST.md`.
- "aage ka kam continue kro step by step kuch bhi miss nhi hona chahiye. or koi bhi error ya bugs nhi rehne chahiye." (2026-12-02)
- Reply in Hinglish (file names and code in English). Explain before asking. At a gate show the running site, the scorecard and suggestions, and ask ONE question with a recommendation.
- The master prompt's own rules still hold (`MASTER_PROMPT_NEXT_SESSION.md`): never edit the harness or a tolerance to make a row pass (a change to a measuring method needs the owner, §10.3); owner-decided differences go into the `INTENTIONAL` map of `scripts/harness/compare.mjs` with the decision id; separate "built" from "verified"; never claim what was not seen or measured.
- Project rules: R-1 nothing hard-coded (config and content files); L-31 faith-neutral main site, gather never scatter; read the whole file before editing (grep sweeps are paused); never print or commit `.env`, secrets or `*.db`; keep the owner's personal details private.

## 2. Where things stand (end of 2026-12-03)

**Git.**
- `main` = `64582b7` (Home complete, E01 second batch; committed and fast-forwarded at the owner's word on 2026-12-02).
- **Uncommitted** in the worktree `.claude/worktrees/invitationhub-marketing-prototype-d523db` (branch `claude/invitationhub-marketing-prototype-d523db` = `64582b7`), all of it only in that folder; commit only on the owner's word; never discard:
  1. The Phase 2 re-verification and older-defect fixes (keyboard rates, first-load budget with the split looks, header pills and per-item wipe colours, hero title widths, the Hindi headline, P2-22), with `PHASE-2-REPORT.md` and the refreshed `qa/` results and `SCORECARD.md` (from the run of 2026-12-03 01:06 to 01:36).
  2. The audit: `AUDIT-PHASE-2.md`, the auditor's scripts in `scripts/qa/break/`, the A2 rows in `DEFECT-REGISTER.md`.
  3. The fixes made after the audit (A2-01 to A2-09, A2-18 to A2-20, A2-23): `src/engine/governor.ts`, `src/components/Opening.tsx`, `src/stage/Stage.ts`, `src/components/Backdrop.tsx`, `src/sections/home.css`, `src/index.css`, `src/theme/theme.ts`, `src/sections/KeepScrolling.tsx`, `src/components/Menu.tsx`, `src/sections/Gallery.tsx`, `src/sections/Personalise.tsx`, config and content.
  4. Phase 3, E02: `src/pages/market/` (Templates, TemplateDetail, catalogue, cards, words, loader, styles), `src/data/catalogue.json`, `src/content/market/en.json` and `hi.json`, routes in `src/App.tsx`, `src/components/RouteTransition.tsx` (`gate`), `src/components/TLink.tsx` (warm on hover and focus), config `templatesPage`, 5 claims-allowlist entries, `scripts/qa/market.mjs` and `market-layout.mjs`.
  5. QA scripts of this session: `scripts/qa/audit-visual.mjs`, `hero-titles.mjs`, `header-wipe.mjs`, `header-fit.mjs`, `looks.mjs`.
  6. Docs: this file, `PROGRESS.md`, `DEFECT-REGISTER.md`, `../../CONTEXT_CHECKPOINT.md`, `../../docs/orchestration/AGENT_COMMUNICATION_LOG.md`.
- The main checkout holds two untracked items that are not ours (an instructions file for Claude and a token-saving-mods folder at its root); leave them alone.

**Built.**
- Phase 2, Home: complete (every row of the spec's homepage table, the wireframe and E01), in English and Hindi, on every tier. Details: `PROGRESS.md`, `PHASE-2-REPORT.md`.
- Phase 3, E02: the templates marketplace (`/templates`) and the template detail (`/templates/:slug`), both languages, one on-demand chunk (13.5 KB gzip JS, 2.9 KB CSS). Details: `PROGRESS.md`, last section. Not yet shown to the owner.

**Last measurements.**
- Builder's final run before the audit (2026-12-03 01:06 to 01:36, the numbers in the repo's `qa/` and `SCORECARD.md`): harness desktop 64 of 69, touch 8 of 9, B15 pass; checks 10 of 10; b13 8 of 8; e01 21 of 21; sweeps and keyboard clean; xref 72; scorecard 35.0 % (P0 11 of 33).
- The independent auditor on a frozen copy of that build: scorecard 31.0 % (P0 10 of 33), desktop 61 of 67, touch 8 of 9, B15 pass; 25 defects A2-01 to A2-25 (3 S1, 9 S2, 13 S3). B04 (U5) and B08 (stagger) flip between runs; the builder had not re-run `sharpness.mjs` before the gate (A2-17).
- E02: `market.mjs` 34 of 34; `market-layout.mjs` 0 problems (2 pages × 8 sizes × 2 languages).
- After the audit fixes, only four re-checks ran (results in the A2 rows' Status column): `throttle.mjs 4` (A2-01 improved, still open), `chain.mjs` (A2-07 partly verified), `menu-short.mjs` (A2-08 verified at three sizes), `contrast.mjs` (A2-03: the script cannot see masks). **Nothing else has been re-run on the fixed build:** not the harness, not the checks, not the sweeps, not the scorecard. Homepage first-load JavaScript after the fixes: 198.9 KiB (budget 200).

**Phase 2 gate.** The gate's question was the independent auditor; the owner answered "auditor agent alag se chalao or aghe ka work start kro". So the auditor ran and Phase 3 started. The gate's later questions (P2-02, the header pills, the assets) are still unasked (§3, step 6).

## 3. What to do next, in this order

**Step 1. Confirm the state.**
- `git status`, `git log --oneline -3`, `git worktree list` (in the d523db worktree).
- Check that these exist: `AUDIT-PHASE-2.md`, `src/pages/market/Templates.tsx`, `scripts/qa/break/lib.mjs`, `scripts/qa/audit-visual.mjs`.
- `pnpm build` passes (it runs the type check `tsc -b` first).

**Step 2. Serve the build.** From `prototype/web`: `pnpm build`, then the preview on port 5174.
- Session opened in the d523db worktree: preview tool with config `web-prototype-build`.
- Session opened elsewhere: the preview tool reads only its own worktree's `.claude/launch.json`, and edits to other worktrees' launch files are blocked. Grant the d523db folder with the folder-access tool and run `pnpm exec vite preview --port 5174 --strictPort` from `prototype/web` in a background shell (tell the owner why). Stopping that shell's task leaves vite running: find it with `Get-NetTCPConnection -LocalPort 5174 -State Listen` (OwningProcess) and stop that process.
- Never build while the harness, a sweep or a break test runs: the build replaces `dist/` under it.

**Step 3. Verify every A2 fix that is "NOT yet verified"** (`DEFECT-REGISTER.md`, last section). All scripts run from `prototype/web` with the preview on 5174; `<out>` is a folder outside the repository (the session's scratchpad). Look at every capture, not only the numbers.

| ID | Run | Pass means |
|---|---|---|
| A2-02, A2-04, A2-05, A2-09, A2-18, A2-19, A2-20 | `node scripts/qa/audit-visual.mjs <out>` | `a202-*.png`: hero one's name whole inside its frame at 768, 320, 375 and 1280 px. `a204-how.png`: the rail passes behind the step numbers. `a205-hi-*.png` (DPR 2): no fragment of the hidden copy, no vowel sign cut, in the header pills, the hero button and "मेन्यू". Printed: no gallery like counts; three different phone links; the Hindi look name in Hindi; occasion and footer links 44 px tall on the phone, and the list of other small targets (find the 40 px field of A2-09 there) |
| A2-03 | Screenshots at the wipe positions that `contrast.mjs` lists (re-run of 2026-12-03, desk-1x y 12891, 13324, 14044, 19436; touch y 13192, 13922, 14653, 19085, 22498, 26118). Write a short scratch script: `customPage` or `newPage` from `scripts/qa/break/lib.mjs`, `window.__ihMeasure.goto(y)`, a 1.5 s settle, a screenshot; `node scripts/qa/break/crop.mjs <in.png> <x> <y> <w> <h> <scale> <out.png>` zooms a region | No heading or text of the next section on the old ground: the incoming section shows only inside the disc of its own colour. Also `node scripts/qa/home-frames.mjs desk-1x` and `touch`: the masks must not add long frames |
| A2-06 | `node scripts/qa/break/contrast.mjs desk-1x en` and `touch en` | No row under its need outside the wipe positions above. Still open in the re-run (fix these, step 4): collections `pc-invite` 2.51 (the cream baby-shower card's foil, `src/data/templates.json` `babyShower` palette, foil `#B98A3E` on `#F1E6D2`), celebrate `t-eyebrow` 3.88 and `ce-lead` 2.66 (desk; touch 4.16 and 2.44), capabilities `ps-url` 2.41, assistant `ai-st-a` 3.17, `ai-notice` 4.47 and `ph` 4.45, featured `roll-a` 4.46, gallery `gl-wm` 1.04 (the preview watermark: decide whether it is decoration, then hide it from the check's scope with `aria-hidden` or make it readable) |
| A2-07 | The harness's end suite (B11) | B11 rows still pass; `node scripts/qa/break/chain.mjs` keeps the fast human spin on /templates |
| A2-08 | `node scripts/qa/break/menu-short.mjs` plus 844 × 390 and 915 × 412 (edit nothing in the script: use `customPage` from `lib.mjs` in a scratch script), and the harness menu rows | The last card reachable at all five sizes; B08 and M5 pass |
| A2-01 | `node scripts/qa/break/throttle.mjs 6 3d-low,2d desk-1x,touch` | Better than the audit's 6x numbers (83 to 118 s openings); check on touch 3d-low whether the governor stepped the pixel ratio (it stayed 3d-low at 4x) |
| A2-23 | The in-app browser or the owner's Chrome on Windows, `?tier=2d`, a light section | No navy strip in the scroll bar's gutter |

Write each result into the A2 row's Status (verified with what, or still failing with numbers).

**Step 4. Fix the open A2 items that need no owner input**, one at a time, each verified as in step 3:
- A2-06: the cream card's foil (darker, keeping the palette's character; run `node scripts/check-contrast.mjs`), then the remaining contrast rows listed in step 3.
- A2-09: the 40 px field and any other target `audit-visual.mjs` lists.
- A2-10: a visible pressed state on the menu button on coarse pointers (`:active` fill with the reference's timing, 333 ms).
- A2-11: run `node scripts/qa/break/menu-stress.mjs` and `menu-repro.mjs`; if the invisible-cards state repeats, make open and close one interruptible timeline and ignore clicks while a page change folds the menu.
- A2-16: read config `motion.menu` stagger; measure B08 three times.
- A2-15: slow the scene's pointer rates by about a fifth (config `stage.pointer`), measure U5 three times.
- A2-21: the static tier's "How it works" keeps two columns on wide screens.
- A2-25: compare the header over content with the reference's captures; more top padding in sections only if ours is worse.
- A2-14 (counter curve) and A2-12 (phone first-pass stalls), A2-01's remaining cost (a 20 to 28 s opening at 4x: profile loading and the stage's set-up; idle frames on 2d and 3d-low; the spec §4 start-up probe), A2-24 / P2-21 (first-load budget: move the sections below the journey into their own chunks): Phase 4 performance work; do them after step 6 unless they block.

**Step 5. Full regression on the final build** (run alone; never build during it):
1. Harness (about 10 minutes each profile):
   ```
   node scripts/harness/measure.mjs --site ours --profile desk-1x --out <out> --fresh true --suite load,scroll,hero,pointer,menu,list,reveal,route,frames,end
   node scripts/harness/measure.mjs --site ours --profile touch --out <out> --fresh true --suite touch,load
   node scripts/harness/analyze.mjs --site ours --profile desk-1x --out <out> --write qa/metrics --print false
   node scripts/harness/analyze.mjs --site ours --profile touch --out <out> --write qa/metrics --print false
   node scripts/harness/compare.mjs --profile desk-1x
   node scripts/harness/compare.mjs --profile touch
   ```
   The reference recordings (`raw-ref-desk-1x.json`, `raw-ref-touch.json`) are in `C:\Users\sagar\AppData\Local\Temp\claude\5a62ef7749d30289\229c9dcf-deb8-4214-a8ff-bc5ed36bd473\scratchpad\harness` and in `C:\Users\sagar\AppData\Local\Temp\claude\04ae1988a56b98df\732c00a0-d752-4623-97d1-4d74d50b8f5c\scratchpad\harness`; copy them into `<out>`. If both are gone, re-record with `--site ref` (`scripts/harness/README.md`). Expected: desktop 62 to 64 of 69 (known: the B02 curve, B09's two pixel rows; B02 roll and U5 flip), touch 8 of 9 (M1), B15 pass.
2. `node scripts/qa/checks.mjs` (10 of 10, no `--skip`), `node scripts/qa/b13.mjs` (8 of 8), `node scripts/qa/e01.mjs` (21 of 21), `node scripts/qa/sharpness.mjs` (always before the scorecard; A2-17).
3. `node scripts/qa/market.mjs <out>` (34 of 34), `node scripts/qa/market-layout.mjs 5174 <out>` (0 problems), `node scripts/qa/hero-titles.mjs <out>` (no clipped line), `node scripts/qa/header-wipe.mjs <out>` (QA-35: no wrong frame), `node scripts/qa/looks.mjs`.
4. Sweeps: `node scripts/qa/home-sweep.mjs desk-1x en`, then `desk-1x hi`, `desk-1x en "?tier=3d-low"`, `desk-1x en "?tier=2d"`, `desk-1x en "?tier=static"`, `touch en`, `touch hi`; `node scripts/qa/home-frames.mjs desk-1x`, `touch`, `desk-1x "?tier=3d-low"`, `desk-1x "?tier=2d"` (longest first-pass frame under 100 ms); `node scripts/qa/keyboard.mjs`. Also check the templates pages by keyboard (not covered by any script yet).
5. Scorecard: `node scripts/scorecard.mjs --phase "Phase 3 (pages): E02 templates"`. Compare with 35.0 % and the auditor's 31.0 %, and explain every row that moved.
6. `python -I tools/xref_check.py` from the repo root: 72.

**Step 6. Show the owner, then ask one question at a time** (Hinglish, explain first, recommendation first):
1. The E02 pages: the running site (`http://localhost:5174/templates`, a detail page, the phone sheet, Hindi), captures, `market.mjs` results, and what the audit found and what is fixed. Question: are the templates pages right, and may the next page start (About and How it works)? Recommendation: yes, after any changes they ask for.
2. P2-02 (hero one at DPR 2 on built-in GPUs, about 30 fps for about 24 s): a faster governor within the spec, or start at DPR 1.5 on built-in GPUs (spec change). Options in `PHASE-2-REPORT.md` §4. The A2-01 governor change may already have shortened the 24 s: measure first.
3. The header pills (P2-15, a visible change; `PHASE-2-REPORT.md` §3).
4. A2-13 and A2-17: changes to the B09 pixel method and to the sharpness script's scope are harness changes (master prompt §10.3); ask whether they may be changed and how.
5. A2-22: "Words from families" placeholder slot. Recommendation: keep the slot in the prototype, hide the section in production while there are no consented testimonials (config switch).
6. A2-07: a free-spinning wheel that scrolls a whole long page goes on to the next page. Recommendation: keep (the input really travelled the page).
7. Assets and staging: QA-15, QA-20, QA-21, QA-22, QA-26, P1-02, P1-03, P1-06.
8. The owner's own checks: B16 smoothness in their Chrome, D06, C07 real devices.

**Step 7. Continue Phase 3** after the owner's word: About and How it works, the Playground, Contact and Start (form UI only), Pricing and FAQ (prices from admin, never invented), category pages. Each page in its own chunk (the `loadMarket()` pattern in `src/pages/market/load.ts`, warmed in `TLink.tsx`, waited for by `gate` in `RouteTransition.tsx`), its words in a content file outside the homepage bundle, a QA script like `market.mjs`, both languages, every tier; each shown to the owner before the next.

**Step 8. Docs** after each step: `PROGRESS.md`, `DEFECT-REGISTER.md`, this file, `CONTEXT_CHECKPOINT.md` (§4 next item, §5 A first row), an entry in `docs/orchestration/AGENT_COMMUNICATION_LOG.md`. No Bible change unless the owner decides something. Commit only when the owner says so.

## 4. Working notes learned the hard way (do not repeat)

**How to edit.**
- **Read the whole file before editing** (the owner paused grep sweeps). Edit from exact surrounding text, then re-read the edited part.
- **Content and config JSON**: insert with a small Python script written with the Write tool (load, check the key does not exist, insert, `json.loads` the result, write LF); `src/content/en.json` and `hi.json` keep the same keys, as do `src/content/market/en.json` and `hi.json`. Long shell heredocs fail on this machine. In Python, write Windows paths as raw strings (a `\a` in a path became a bell character once).
- **Git Bash turns an argument that starts with `/` into a Windows path.** Pass `en`/`hi` to `home-sweep.mjs`, or prefix with `MSYS_NO_PATHCONV=1`.

**Rules the checks enforce.**
- **Claims rule (F04, `scripts/qa/checks.mjs`).** Content and data files may not contain currency signs, "price/cost/discount/offer", counts with %/k/lakh/+, "best/#1/guarantee/trusted by/award", "video", or "testimonial/review" unless `qa/claims-allowlist.json` lists that hit with its source.
- **Faith-neutral scan (A08).** Never write diya, deepak, kalash, marigold, swastika, aum, lotus, crescent, star of david, khanda, trishul or ganesh, or in Hindi दीया दीपक कलश गेंदा स्वस्तिक कमल त्रिशूल. In copy also avoid "om" and "cross". Main website only; templates keep their own traditions (L-31).
- **Product promises must match the docs**: shagun from the guest's own UPI app to the hosts' UPI ID, no gift money held, no fee on gifts (OD-04); gallery: no download button for guests, previews can be watermarked, no screenshot-proof claim (FR-SOC-07, FR-MED-05), closes with the link lifetime (BR-72); AI: card details from a photo or PDF are R1, the assistant is R2; one purchase covers one event with all its functions (OD-01); prices always "from admin".

**Budget and loading.**
- Homepage first-load JavaScript is 198.9 of 200 KiB. `checks.mjs` counts the entry files and every modulepreload, including shared chunks such as the ticker. New code reached from Home must load on demand; words for other pages go in their own content files (the market words pushed it to 203.2 until they moved to `src/content/market/`).
- Spec §6 keeps the 2d layer "always rendered underneath": never lazy-load `Journey2D` or the story's art (tried, reverted).
- The other looks load when picked (`splitThemes` in `vite.config.ts`; `setTheme` is asynchronous); notes in "_" keys never ship (`dropJsonNotes`).

**Measuring.**
- Never run browser checks while the harness runs, and never build during any run.
- B04 (U5) and B08 (stagger) pass or fail between runs: run them three times before claiming either.
- Re-run `sharpness.mjs` before every scorecard (missed once: A2-17).
- `contrast.mjs` measures every text box, masked or not: it cannot confirm the A2-03 masks; use screenshots.
- A colour test of the header during a wipe must test each side of an item on its own (a median of both sides hid the bug, QA-35).
- The market load-more test must scroll to the button; the filter checkboxes take local state (state read from the address lagged one render and flickered).
- The auditor agent hit a watchdog stall and the rate limit; it resumed with a message both times.

**Performance (B15).**
- A paint effect that first appears below the fold compiles GPU programs in view: give it a specimen in `src/components/GpuWarm.tsx`.
- A layer whose small children spread over the screen rasterises as one huge, mostly empty layer; give each moving child its own layer.
- Do not put tokens on `html`: the surface rules use `:not(:where(html))`; chrome that follows the page's surface uses `data-follow-surface` (P2-20). html's `background-color` alone follows the surface (A2-23; it is not inherited).
- One shared canvas draws everything 3D on Home (spec §8.2 rule 7): the journey, then the page-anchored thread and blooms (`src/stage/ribbon.ts`).

**Header and wipes.**
- Header items follow a section wipe's disc at their own centres (`headWipe` in `Backdrop.tsx`, read by `Header.tsx`); an item's own `data-surface` overrides the journey's pair colours, so items carry it only during a section wipe.
- The incoming section is masked to the disc (`discMask` relative to the section's own rectangle); the masks are cleared on cleanup and on every change of masked element.

**Layout and testing.**
- The shared `Fit` box scales first, then translates (P2-16); sections are never pinned with ScrollTrigger (CSS sticky; `src/app/pageLeave.ts`).
- The app's browser pane is small: use the headless scripts for real sizes. Hindi is under `/hi/`; `?tier=3d-high|3d-low|2d|static` forces a tier; `?debug` shows the HUD.
- The auditor's other break scripts are kept for a full re-audit: `heroes.mjs`, `keys.mjs`, `layout.mjs`, `rm.mjs` (reduced motion), `ctxloss.mjs` (WebGL context loss), `scan.mjs`, `sheet.mjs`, `worst.mjs`, `misc.mjs`, `throttle2.mjs`, `crop.mjs`. Captures go to the system temp folder `ih-audit-captures`.

## 5. Where things are

| Need | File |
|---|---|
| Owner rules and decisions | `docs/orchestration/OWNER_DECISIONS.md` (R-1..R-4, L-31..L-37), `MASTER_BUILD_BIBLE.md` 1.0.19 |
| Build instructions and requirements register | `prototype/web/MASTER_PROMPT_NEXT_SESSION.md`, `qa/register.json`, `REQUIREMENTS-GAP-LIST.md` |
| What was built, results, failures | `prototype/web/PROGRESS.md`, `SCORECARD.md`, `DEFECT-REGISTER.md` (A2 rows at the end), `qa/compare-*.md`, `PHASE-2-REPORT.md` |
| The independent audit | `prototype/web/AUDIT-PHASE-2.md`, `scripts/qa/break/` |
| Home spec | `docs/frontend/design/INTERACTION_AND_3D_SPEC.md` §2, `docs/frontend/design/WIREFRAMES.md` §1 |
| Pages spec (Phase 3) | `docs/frontend/design/WIREFRAMES.md` §2 (marketplace list) and §3 (template detail), `docs/product/FUNCTIONAL_REQUIREMENTS.md` (FR-MKT-*), master prompt register row E02 and the rows after it |
| Home sections | `src/pages/Home.tsx` (order from config `home.sections`); `src/sections/*.tsx`; styles `src/sections/home.css`, `story.css`, `src/index.css` |
| Templates pages | `src/pages/market/` (`Templates.tsx`, `TemplateDetail.tsx`, `catalogue.ts`, `MarketCard.tsx`, `words.ts`, `load.ts`, `market.css`), `src/data/catalogue.json`, `src/content/market/*.json`, config `templatesPage` |
| Copy | `src/content/en.json`, `hi.json`; `src/content/market/en.json`, `hi.json` |
| Config (everything admin-changeable, R-1) | `src/config/site.config.json`, `src/config/themes.json` |
| Assets and licences | `ASSET-MANIFEST.md` |
| Harness and checks | `scripts/harness/` (README), `scripts/qa/` (`checks.mjs`, `b13.mjs`, `e01.mjs`, `market.mjs`, `market-layout.mjs`, `home-sweep.mjs`, `home-frames.mjs`, `keyboard.mjs`, `sharpness.mjs`, `audit-visual.mjs`, `hero-titles.mjs`, `header-wipe.mjs`, `looks.mjs`, `break/`), `scripts/scorecard.mjs` |
| This session's scratch files (not durable) | `C:\Users\sagar\AppData\Local\Temp\claude\04ae1988a56b98df\732c00a0-d752-4623-97d1-4d74d50b8f5c\scratchpad` (`audit/` the auditor's frozen copy and captures, `recheck.log`, `market/`, `harness/`) |
