# Next session: start here (InvitationHub)

Rewritten 2026-12-07 at the end of the session of 2026-12-02 to 2026-12-07, at the owner's request: "next session ke liye sara file taiyar kro dhiyan rahe is session me bhot sare automatic compressions hue hai usme se bhi kuch bhi chutna nhi chahiye deep dive kr ke kya kya kam ho chuka hai vo sab next session ke liye file me taiyar kro". That session had six automatic context compressions. Every statement below was checked again against git, the files and fresh runs on 2026-12-07, and the owner's 48 messages of the session were read again from its transcript. Read this whole file after `CONTEXT_CHECKPOINT.md` (repo root) and before anything else. Files beat chat memory; if this file and another project file disagree, say so and ask.

## 0. Paste this into the new chat

> InvitationHub ka kaam continue karo: pehle `CONTEXT_CHECKPOINT.md` aur `prototype/web/NEXT_SESSION.md` poori padho, git state confirm karo, phir NEXT_SESSION §3 ke order mein aage badho (files hi sach hain; commit sirf mere kehne par).

Open the new session in the worktree `.claude/worktrees/invitationhub-marketing-prototype-d523db` if you can: the work is there, and its `.claude/launch.json` serves the right build (config `web-prototype-build`, port 5174).

## 1. The owner's standing instructions (their words, binding)

- "Koi doosra agent, subagent ya workflow mat chalao. Reading, build, measure, score aur fix, sab kuch tum khud isi chat mein karo." (2026-11-18). One exception so far: on 2026-12-03 the owner said "auditor agent alag se chalao or aghe ka work start kro", which allowed that one auditor agent. It does not carry over: any other agent needs the owner's word again.
- "Jab tak main na kahun kuch commit mat karna." The owner gives that word as "Commit the working tree changes with a sensible message" (2026-12-02, 12-03, 12-06 twice, 12-07); each word covers that one commit. Merging into `main` is a separate ask ("Haan, merge karo", 2026-12-02; "merge kro jo bhi required hai merge ke liye", 2026-12-07, after which `main` held everything). There is no remote; never push.
- Downloads (L-32, then L-40 on 2026-12-06: "jo bhi permissions mere se chahiye vo approved bs dhiyan rakhna koi bhi galti na ho or koi virus ya harmfull chijje internet se download mt krna"): only from trusted sources. npm: a well-known package, its licence read, exact version pinned, no install scripts, `pnpm audit` after. Fonts: Fontsource, SIL OFL. Media: only CC0 or public domain, the licence page read first, a header check, a Windows Defender scan (`MpCmdRun.exe -Scan -ScanType 3 -File <path>`), a row in `ASSET-MANIFEST.md`. Nothing executable.
- Never create accounts, keys or payments (the owner's, Phase 5). Never type real-format PAN, bank account or IFSC values; tests use empty or malformed values only.
- "aage ka kam continue kro step by step kuch bhi miss nhi hona chahiye. or koi bhi error ya bugs nhi rehne chahiye." (2026-12-02); "thik kro or phase 4 tak ki sari chijje complete kr ke do binna error ke sari chijje." (2026-12-06).
- "dhiyan rahe compression se koi bhi hellusination ya mistakes na ho" (2026-12-03): after a context compression, re-check every claim against the files and fresh runs before repeating it.
- The templates section is INCOMPLETE (L-39, 2026-12-06: "template me abhi bhot sari kamiya hai, is section ko abhi incomplete mark kro, bad me template section ko thik krenge"). Never call it finished; the corrections and L-39a wait for the owner.
- Templates of the reference type (L-38, 2026-12-05): complete painted invitation websites like https://invitima.com/templates, which the host customises after purchase and sends to guests. The owner asked for a "100% copy"; a copy of another site's art and design is not allowed (copyright), so: the same type with original art, made by the owner in ChatGPT from one prompt per template (`art-briefs/`). The owner was unhappy with the quality before L-38: show the running thing, look at your own output first, ask for references before designing.
- Reply in Hinglish (file names and code in English). Explain before asking. At a gate show the running site, the scorecard and suggestions, and ask ONE question with a recommendation.
- The master prompt's rules (`MASTER_PROMPT_NEXT_SESSION.md`): never edit the harness or a tolerance to make a row pass (a change to a measuring method needs the owner, §10.3); owner-decided differences go into the `INTENTIONAL` map of `scripts/harness/compare.mjs` with the decision id; separate "built" from "verified"; never claim what was not seen or measured.
- Project rules: R-1 nothing hard-coded (config and content files); L-31 faith-neutral main site (templates keep their own traditions), gather never scatter; read the whole file before editing (grep sweeps are paused since 2026-11-12); never print or commit `.env`, secrets or `*.db`; keep the owner's personal details private; check a requirement's Source column before calling it the owner's choice.

## 2. Where things stand (checked 2026-12-07)

**Git.**
- **`main` and the branch `claude/invitationhub-marketing-prototype-d523db` point at the same commit** since 2026-12-07: at the owner's word ("merge kro jo bhi required hai merge ke liye") `main` was fast-forwarded to the branch; the top commit's message starts "Record the merge of the Phases 1 to 4 work into main". Below it, all committed on the branch at the owner's word: `c581c38` (2026-12-07: the final results and this hand-off), `b3a18b9` (2026-12-07: everything else of the L-40 tracker up to the axe fixes), `b0a567e` (2026-12-06: Rajmahal listed with a live demo, L-39 and L-40, B1 to B6), `1a482e0` (2026-12-06: L-38, the Rajmahal template with the owner's art 01 to 20, the host's studio, most of the gap list), `ff22ba4` (2026-12-03: the Phase 2 re-verification, the independent audit and its fixes, the templates pages E02), then `64582b7` (2026-12-02, Home complete).
- Nothing was left uncommitted. Kept out of git on purpose, in the d523db worktree only: `prototype/web/harness-ref/` (the reference's recordings), `prototype/web/art-inbox/` (the owner's original art), `node_modules`. The main checkout has the code but not these: work in the d523db worktree, or copy them before measuring elsewhere.
- Other worktrees: `modes-1bd481` (branch `claude/mods-88a148`) holds an old uncommitted copy of the T-037 wave 1 edits: never commit from it or discard it without the owner. The worktree `token-saving-mods-review-0b93cb` and the main checkout's two untracked items (an instructions file for Claude and a token-saving-mods folder at its root) are not this project's work: leave them alone. `context-checkpoint-3f8582` is where the 2026-12-02 to 07 session started (at `2ce0c8c`, nothing of ours uncommitted there).

**Built (every part has its own check script; results in `PHASE-1-4-REPORT.md` §2).**
- Marketing site (Website A): Home complete in English and Hindi on every tier (E01); the templates marketplace and template detail (E02; the listing stays, its printed-card designs were rejected by L-38; Rajmahal is listed first with a live demo); the further pages (C1): About, How it works, Playground, Pricing (no prices, "set by admin"), FAQ, Contact, Start (a three-step funnel into the studio's checkout), Partners (leads to the partners' portal), the occasions and one page per occasion.
- The guest's invitation website `/invite/` (L-38 pilot "Rajmahal"; INCOMPLETE, L-39): the owner's art 01 to 20, drawn stand-ins for 21 to 23; per-guest functions, reply per function, blessings, shagun by UPI with QR and the guest's declaration, guest photos, calendar, love story, music (a CC0 veena recording in the platform library, manifest row 30, plus generated presets), seven languages (English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu; every non-English line marked for a native speaker's review), the formats as design prototypes (`&format=card` printable card, `&fx=3d` a 3D layer after the tap, `scripts/formats/video.mjs` a recording), the page after the event (thank-you, promo).
- The host's studio `/studio/`: design with live preview, guests (CSV and Excel import with undo), send queue (WhatsApp, Instagram, Messenger, email; reminders; new links), replies, the photo download purchase (test payment, zip), buying a template (`?buy=<slug>`, "My templates" `?home=1`), account data export and deletion. Everything is kept in the browser (a prototype).
- Website B prototypes: the staff console `/admin/` (template publishing with licence and QA blocks and a second approver, pricing under BR-101 and BR-108, flags, support with refunds by finance, Risk, gateways with failover and a kill switch, audit with a formula-safe CSV) and the partners' portal `/portal/`.
- Documents: `docs/frontend/design/DESIGN_SYSTEM.md` v1, `DEVICE-TEST-SCRIPT.md` (the owner's real phones), `PHASE-4-PLAN.md` (the tracker, every row done or explained), `PHASE-1-4-REPORT.md` (what was done, the checks, the owner-only list).
- Project documents (Phases 1 to 3 follow-ups): T-037 wave 2 and T-038 done (2026-12-06), L-38 to L-40 in the detail docs, the CA review note for LEDGER J-14 and J-04, `tools/xref_check.py` 0 errors.

**Last measurements (2026-12-07, the final build).**
- Scorecard 77.8 % (158 of 203), P0 24 of 33, no NOT-RUN row. FAIL: A06 (P4-09), B02 (A2-14, QA-42), B04 (A2-15), B09 (A2-13), C02 (A2-10), C05 (the phone at 6x, P2-02). BLOCKED: A05 (A2-17). PARTIAL: A10 (art 21 to 23), C01 (the reference's recording). OWNER: A02, B16, C07, D06, F05.
- Harness desktop 61 of 67 (plus 2 owner-decided), touch 8 of 9. `checks.mjs` 10 of 10 (homepage first-load JavaScript 198.0 KB of 200). The full regression (42 scripts): 41 clean, `a11y-check.mjs` failed (P4-11); after the axe fixes `a11y-check.mjs` 11 of 11 (it runs the three keyboard sweeps too), `site.mjs` 49 of 49 and `e01.mjs` 21 of 21 were re-run (5 of the 42 with `keyboard.mjs` and `market-keyboard.mjs`); the other 37 scripts ran before those small fixes (ARIA attributes, the menu word's visibility after its roll, the phones' row focus) and were not re-run after them. Frames on the first pass: longest 17.0 to 17.4 ms (one 33.2 ms frame on 3d-low). xref 0 errors.

**Defects.** `DEFECT-REGISTER.md` has every row with its 2026-12-07 state (sections: carried over, Phases 0 to 3, the audit's A2 rows, the Phase 4 work's P4-01 to P4-12). Open for the agent: QA-42, A2-14 (follows QA-42), P2-03, A2-12 (the frame after rapid page changes, not measured again), A2-24 / P2-21 (budget edge), A2-01's rest (the long frame at the switch to 2d, the spec §4 start-up probe, not implemented). Open for the owner: P2-02, A2-10, A2-13, A2-17, P4-09, the notes P4-07, P4-08, P4-12, and the asset rows QA-15, QA-20 to QA-22, QA-26, P1-02, P1-03, P1-06.

**What the owner last did and said (2026-12-07).** Asked what is done and what is left ("sab kuch sahi sahi btana"; answered), asked for the commit (`b3a18b9`), asked for the site to check it themself ("site live kr ke do me khud chek krunga": the preview was opened in the app's browser pane at `http://localhost:5174/` with the list of pages; it is local to this computer, a public address needs their hosting account, and phone access on the same Wi-Fi was offered and not yet answered), then asked for this hand-off, its commit (`c581c38`) and the merge into `main` ("merge kro jo bhi required hai merge ke liye").

## 3. What to do next, in this order

**Step 1. Confirm the state.** In the d523db worktree: `git status`, `git log --oneline -5`, `git worktree list`. Expect a clean tree with the branch and `main` at the same commit (§2), unless later work is listed in `PROGRESS.md`. `pnpm --dir prototype/web build` passes (it runs `tsc -b` first).

**Step 2. Serve the build.** `pnpm build` from `prototype/web`, then the preview on port 5174.
- Session opened in the d523db worktree: preview tool, config `web-prototype-build`.
- Session opened elsewhere: the preview tool reads only its own worktree's `.claude/launch.json`, and edits to other worktrees' launch files are blocked. Grant the d523db folder with the folder-access tool and run `pnpm exec vite preview --port 5174 --strictPort` from `prototype/web` in a background shell (tell the owner why). Stopping that shell's task leaves vite running: find it with `Get-NetTCPConnection -LocalPort 5174 -State Listen` (OwningProcess) and stop that process.
- Never build while a measuring run, a sweep, the harness or a break test runs: the build replaces `dist/` under it (`checks.mjs` builds too).

**Step 3. Ask the owner, one question at a time, recommendation first** (Hinglish, explain first). Start with what they were doing:
1. Their own look at the site (they said "me khud chek krunga"): ask what they found; offer phone access on the same Wi-Fi if they want it (a second preview with `--host` on another port; it exposes the site to their local network only). Their findings come before anything else.
2. (Done 2026-12-07: everything is committed and merged into `main`.) Any new work is committed only on their word, and merged only when they ask.
3. The templates section (L-39): their corrections to the Rajmahal pilot and the studio; L-39a (the release and contents of each format: 3D, 2D, video, PDF; sold apart or with the website invitation; the 3D level); art 21, 22, 23 (round 3 of `art-briefs/rajmahal-prompt.md`; process them as §4 "Template art" says).
4. P2-02, the governor's speed: (a) step faster under heavy load, within the spec, which also takes a phone at 6x CPU to 2d inside the scroll (the one C05 row left); or (b) start 2x screens with a built-in GPU at DPR 1.5 (a spec change). No recommendation is recorded; the agent's suggestion is (a), said as a suggestion.
5. Measuring methods (master prompt §10.3): A2-13 (B09's pixel method), A2-17 (sharpness scope, the Laplacian baseline), A2-10 (M1 reads exact rgb() colours), P4-09 (the new bloom sub-check: is the glow round the gold letters "restrained"; may the check measure the noise of the brightest pixels), C01 (adding carousel snap and touch wipe origin to the reference's recording is a harness change); and the three notes to approve or reverse: P4-07, P4-08, P4-12.
6. Native speakers for Hindi, Marathi, Gujarati, Bengali, Tamil and Telugu (`src/config/languages.json` `review`).
7. The assets and staging items (QA-15, QA-20 to QA-22, QA-26, P1-02, P1-03, P1-06).
8. The pending decisions BR-93, S-12, the gift income model.
9. Real phones (C07, the Phase 4 exit) with `DEVICE-TEST-SCRIPT.md`; B16 smoothness in their Chrome; D06.
10. The lawyer and the CA (B-04; the GST rate in the console's quote stays empty until confirmed); Phase 5 accounts (Oracle Cloud, Cloudflare, Cashfree and Razorpay sandbox) and the move to Phase 5.

**Step 4. Agent work that needs no owner decision** (say what it costs and ask whether to start; one item at a time, each with its check):
1. QA-42, the cold-load stall under the counter: a Chrome trace of a cold load (`scripts/qa/trace-wheel.mjs` is a model for traces), name the long tasks, pre-bake the glyph geometry at build time, spread the stage's set-up over frames; then the harness B02 rows again (A2-14). Run `perf.sh` alone; never pick a passing run.
2. P2-03, 50 draw calls against 40: the 13 letters move one by one (`src/stage/wordmark.ts`), so batch them as one `THREE.BatchedMesh` per material (face, second face, wall) with each letter's matrix; update `scene-check.mjs` (it reads the letters as meshes) and look at the opening frame by frame.
3. A2-24 / P2-21: the homepage first load is 198.0 KB of 200; the next step is the sections below the journey as their own chunks (spec §8.2 rule 9).
4. A2-12: measure the frame after rapid page changes again (`home-frames.mjs touch --map` and a page-change loop).
5. A2-01's rest: the long frame at the switch to 2d; the spec §4 start-up frame-time probe (not implemented; `detectTier` in `src/engine/tier.ts`).

**Re-verification method** (after any larger change; from `prototype/web` with the preview on 5174; `<out>` outside the repository; one run at a time):
1. Timing runs alone (about 15 min): `bash scripts/qa/run/perf.sh <prototype/web> <out> harness-ref` (register C05, harness desktop and touch, analyze, compare, sharpness). The reference's recordings are in `harness-ref/` (git-ignored; same files as the 2026-11-17 recording); if lost, record again with `--site ref` (`scripts/harness/README.md`).
2. `node scripts/qa/checks.mjs` (builds; no `--skip`).
3. `bash scripts/qa/run/regression.sh <prototype/web> <out>` (42 scripts, about 2 h; `a11y-check.mjs` alone about 40 min). Read `<out>/summary.txt`; every FAIL line is a finding.
4. Register parts when touched: `node scripts/qa/register.mjs <out> a10,c01,c03,c04,c05,f01` (c04 walks 24 layout runs and 156 page loads; c05 is timing-sensitive, run it alone).
5. `node scripts/scorecard.mjs --phase "<label>"`; explain every row that moved. `python -I tools/xref_check.py` from the repo root: 0 errors.
6. Diagnosis: `scripts/qa/diag/` (README: the governor traces, the CPU profile, P2-02, axe in detail and in view).

**Docs** after each step: `PROGRESS.md`, `DEFECT-REGISTER.md`, `PHASE-4-PLAN.md` while it is the tracker, this file, `CONTEXT_CHECKPOINT.md` (§4 next item, §5 A first row), a line in `docs/orchestration/AGENT_COMMUNICATION_LOG.md`. A Bible change only when the owner decides something (with `OWNER_DECISIONS.md` and the log in the same change). Commit only when the owner says so.

## 4. Working notes learned the hard way (do not repeat)

**How to edit.**
- **Read the whole file before editing** (the owner paused grep sweeps). Edit from exact surrounding text, then re-read the edited part. For very large files (`index.css` 2,900 lines, `home.css`), read the whole file in parts or at least the whole section changed, and say plainly which parts were read.
- **Never rebuild a file from `git show HEAD`**: it drops uncommitted work (2026-12-07: `src/content/hi.json` lost the further pages' Hindi menu names for a moment; restored from the earlier build).
- **Content and config JSON**: change with a small Python script written with the Write tool (load, check, replace or insert, `json.loads` the result, write); `src/content/en.json` and `hi.json` keep the same keys, as do `src/content/market/*.json`, `src/content/site/*.json` and the studio's and invitation's word files (seven languages there). Long shell heredocs fail on this machine. In Python, write Windows paths as raw strings.
- **JSON written by `JSON.stringify` loses a compact layout** (`rajmahal.json`, `src/invite/config.json` keep arrays on one line): insert lines as text there.
- **`String.prototype.replace` turns `$$` into `$`** in the replacement: edit code from scripts with `split(a).join(b)`. After editing a check script run `node --check` on it.
- **Git Bash**: a heredoc turns `\\` into `\` (write scripts with a backslash with the Write tool); an argument that starts with `/` becomes a Windows path (pass `en`/`hi`, or prefix `MSYS_NO_PATHCONV=1`, also for URLs like `/about`). `ls --time-style=+%H:%M` hides the date: use `long-iso`.
- **A session started in another worktree** may only write here after the folder is granted and the shell's working folder is inside this worktree; a `cd` outside the session's folders resets the shell. Never write around the edit hook.
- **The homepage budget and languages**: only English's words ship with the first load; every other language is a loader (`LOADERS` in `src/app/i18n.ts`; the invitation's `loadWords` and the studio's `loadStudioWords` the same way). New pages go in a lazy chunk (`src/pages/chunks.ts`). Fonts for a script load only for that script (fontsource unicode-range).
- **Touch-target readings taken while a section reveals** read under 44 px: re-measure at rest.
- **Things drawn outside the studio's root** (portals to `document.body`) need the `st` class.
- **GSAP SplitText**: `aria: 'auto'` puts an aria-label on the split element, which ARIA forbids on a `<p>` or a plain `<span>` (axe aria-prohibited-attr). Line splits use `aria: 'none'` (whole words stay in each line); letter splits keep `'auto'` only on headings; a split plain span is hidden (`aria-hidden`) with a screen-reader copy beside it (`Featured.tsx`).
- **The menu button** keeps its aria-label ("Open menu" holds the visible "Menu"; phones show only the icon, so the label is its only name); the word parked out of view is `visibility: hidden` once its roll ends (`index.css` .menu-label), or axe counts both words as shown.
- **The phones' sideways row** (`Personalise.tsx`) takes focus as a group named by its section's title only while it really scrolls.

**Rules the checks enforce.**
- **Claims rule (F04, `checks.mjs`).** Content and data files, their "_" notes included, may not contain currency signs, "price/prices/priced/cost/discount/offer", counts with %/k/lakh/+, "best/#1/guarantee/trusted by/award", "video", or "testimonial/review" unless `qa/claims-allowlist.json` lists that hit with its source ("pricing" does not match; write "check", not "review", in notes).
- **Faith-neutral scan (A08).** Never write diya, deepak, kalash, marigold, swastika, aum, lotus, crescent, star of david, khanda, trishul or ganesh, or in Hindi दीया दीपक कलश गेंदा स्वस्तिक कमल त्रिशूल. In copy also avoid "om" and "cross" (a Hindi name with कमल failed once). The scan covers `src/invite`, `public/templates` and the manifest too; audio files are skipped by extension (P4-08). Main website only; templates keep their own traditions (L-31).
- **Product promises must match the docs**: shagun from the guest's own UPI app to the hosts' UPI ID, no gift money held, no fee on gifts (OD-04); gallery: no download button for guests, previews may be watermarked, no screenshot-proof claim (FR-SOC-07, FR-MED-05), closes with the link lifetime (BR-72); AI: card details from a photo or PDF are R1, the assistant R2; one purchase covers one event with all its functions (OD-01); prices always "from admin".
- **Touch targets**: 44 px on coarse pointers for every link, button, field and option (C03).
- **The scorecard's `partial`**: a result marked partial keeps its whole row PARTIAL; drop the flag only when another script truly covers the rest of the row, and say so in the script (done for E08, F01, F02 in `site.mjs`).

**Budget and loading.**
- Homepage first-load JavaScript 198.0 of 200 KB. `checks.mjs` counts the entry files and every modulepreload. New code reached from Home must load on demand.
- Spec §6 keeps the 2d layer "always rendered underneath": never lazy-load `Journey2D` or the story's art (tried, reverted).
- The other looks load when picked (`splitThemes`); notes in "_" keys never ship (`dropJsonNotes`).

**Measuring.**
- One browser run at a time; never build during any run. A sleeping machine stops a run (a TimeoutError): re-run that script.
- B04 (U5), B08 (stagger) and the B02 roll and tail flip between runs: never re-run to pick a passing run; report the run as measured.
- Re-run `sharpness.mjs` before every scorecard (it is in `perf.sh`).
- Colour contrast: the auditor's `contrast.mjs` reads color(srgb …) as 0 to 255 (light text counts as black): use `contrast-rendered.mjs`. Neither, nor axe, can see the wipe masks; at the top of a page axe reads every later section against the first section's colour, so `a11y-check.mjs` reads each flagged node again on screen once its section's wipe has finished (P4-12; `scripts/qa/diag/axe-inview.mjs`).
- The layout break test (`break/layout.mjs`) counts text hidden by a clipping ancestor; `register.mjs` c04 reads those sizes again at rest (P4-07).
- A check that swipes or taps must aim at the element; a colour test of the header during a wipe tests each side of an item on its own.
- A06's bloom is measured with `__ihMeasure.bloom(on)`, which holds the bloom against the governor (`Stage.qaBloom`).

**Performance.**
- The governor (`src/engine/governor.ts`): steps in the spec's order (post-processing off, DPR −0.25 to 1.0, halve instances, 3d-low, 2d); a step needs a 2 s window and 3 s over budget (1 s when the median frame is over 2.5 refreshes). It counts the thread-only frames too, and a return of the scene to the screen only pauses it (`Governor.pause`: the gap dropped, the evidence kept), never resets it (P4-10). Test any change with `scripts/qa/diag/gov-6x.mjs` (desk-1x and touch) and `gov-check.mjs` (no step unthrottled).
- A paint effect that first appears below the fold compiles GPU programs in view: give it a specimen in `src/components/GpuWarm.tsx`. A layer whose small children spread over the screen rasterises as one huge layer: give each moving child its own layer.
- Do not put tokens on `html`; chrome that follows the page's surface uses `data-follow-surface`; html's `background-color` alone follows the surface (A2-23).
- One shared canvas draws everything 3D on Home (spec §8.2 rule 7): the journey, then the page-anchored thread and blooms (`src/stage/ribbon.ts`).

**Header, hero and wipes.**
- Header items follow a section wipe's disc at their own centres (`headWipe` in `Backdrop.tsx`); the incoming section is masked to the disc (`discMask`), and a section waiting for its wipe is hidden; the wipe runs while the section's top rises from 60 % to 10 % of the screen (plus `data-wipe-lead`).
- Hero one's name is limited by the frame's width (`wordFill`) and height (`wordHeightFill`); check new hero layouts at 844 × 390 and 568 × 320 (`hero-frame-sizes.mjs`).

**Layout and testing.**
- The shared `Fit` box scales first, then translates; sections are never pinned with ScrollTrigger (CSS sticky).
- The app's browser pane is small: use the headless scripts for real sizes. Hindi is under `/hi/`; `?tier=3d-high|3d-low|2d|static` forces a tier; `?debug` shows the HUD (governor window, DPR, draw calls).
- Test guests on the invitation: `?g=k7x2qa` (English, Riya), `?g=q9mb4t` (wedding only), `?g=p3fd8w` (Hindi); `?preview=1&demo=1` the sample event; `?still=1` reduced motion; `&format=card`, `&fx=3d`.
- The auditor's break scripts in `scripts/qa/break/` (throttle, layout, ctxloss, chain, menu-stress and more) write captures to the system temp folder `ih-audit-captures`.

**Template art** (when the owner's round-3 files come): find the new files in Downloads (modified after the last check; ChatGPT names them by content), look at each (a thin gold divider; a top-left corner ornament; a seamless maroon pattern with small gold flowers; transparent or on flat green #00FF00), copy the good ones into `art-inbox/rajmahal/` as `21-gold-divider.png`, `22-corner-filigree.png`, `23-pattern-tile.png`, run `node scripts/assets/invite-art.mjs --template rajmahal`, set `divider`, `corner`, `pattern` in `src/invite/templates/rajmahal.json` `art`, add manifest rows (SHA-256 from `qa/invite-art-rajmahal.json`), then `invite-shots.mjs`, `invite-check.mjs`, `invite-contrast.mjs`, `checks.mjs`, look at every capture.

## 5. Where things are

| Need | File |
|---|---|
| Owner rules and decisions | `docs/orchestration/OWNER_DECISIONS.md` (R-1..R-4, L-31..L-40), `MASTER_BUILD_BIBLE.md` 1.0.23 |
| The Phases 1 to 4 tracker and report | `prototype/web/PHASE-4-PLAN.md`, `prototype/web/PHASE-1-4-REPORT.md` |
| Build instructions and the requirements register | `prototype/web/MASTER_PROMPT_NEXT_SESSION.md`, `qa/register.json`, `REQUIREMENTS-GAP-LIST.md` |
| What was built, results, failures | `PROGRESS.md`, `SCORECARD.md`, `DEFECT-REGISTER.md`, `qa/compare-*.md`, `qa/results/`, `PHASE-2-REPORT.md`, `AUDIT-PHASE-2.md` |
| Everything left in the project and how (2026-12-06) | `REMAINING-WORK.md` (§1 owner, §2 prototype, §3 Phases 5 to 10), `L38-GAP-LIST.md` |
| Specs | `docs/frontend/design/INTERACTION_AND_3D_SPEC.md`, `WIREFRAMES.md`, `DESIGN_SYSTEM.md` v1, `docs/product/FUNCTIONAL_REQUIREMENTS.md`, `docs/frontend/FRONTEND_ARCHITECTURE.md` |
| Marketing site | `src/pages/Home.tsx`, `src/sections/*.tsx` (`home.css`, `story.css`, `src/index.css`), `src/pages/market/` (templates), `src/pages/site/` (further pages), words `src/content/{en,hi}.json`, `market/`, `site/`; config `src/config/site.config.json`, `themes.json`, `languages.json` |
| 3D and motion | `src/stage/` (`Stage.ts`, `wordmark.ts`, `post.ts`, `ribbon.ts`), `src/engine/` (`governor.ts`, `tier.ts`, `scroll.ts`), `src/components/Backdrop.tsx`, `StageHost.tsx`; QA hook `src/app/measure.ts` (`__ihMeasure`) |
| Invitation website | `invite/index.html`, `src/invite/` (`model.ts`, `InviteApp.tsx`, `sections/`, `formats/`, `music.ts`, `music-library.json`, `QrCode.tsx`, `invite.css`, `config.json`, `templates/rajmahal.json`, `content/*.json` in seven languages) |
| Template art | `art-briefs/rajmahal-prompt.md` (rounds 1 to 3), `art-briefs/rajmahal-art-jobs.json`, `art-inbox/rajmahal/` (out of git), `scripts/assets/invite-art.mjs`, `public/templates/rajmahal/`, Claude Design canvas https://claude.ai/artifact/1jcrb5gjWbtTM1mn37uZrM |
| Host's studio | `studio/index.html`, `src/studio/` (`StudioApp.tsx`, `Design.tsx`, `Guests.tsx`, `Send.tsx`, `Replies.tsx`, `Photos.tsx`, `Account.tsx`, `xlsx.ts`, `zip.ts`, `store.ts`, `ui.tsx`, `content/*.json`) |
| Staff console and partners' portal | `admin/index.html`, `src/portal/admin/` (`Admin.tsx`, `store.ts`, `config.json`, `sample.json`, `content/`); `portal/index.html`, `src/portal/` |
| Assets and licences | `ASSET-MANIFEST.md` (Rajmahal art rows 6 to 25, card 26, stand-ins 27 to 29, the CC0 music row 30, fonts and axe-core, rejected candidates) |
| Checks | `scripts/qa/` (one per part: `checks.mjs`, `site.mjs`, `market*.mjs`, `invite-*.mjs`, `studio-check.mjs`, `features-check.mjs`, `photos-check.mjs`, `qr-check.mjs`, `xlsx-check.mjs`, `buy-check.mjs`, `data-check.mjs`, `lang-check.mjs`, `languages-check.mjs`, `formats-check.mjs`, `music-check.mjs`, `inapp-check.mjs`, `admin-check.mjs`, `portal-check.mjs`, `scene-check.mjs`, `register.mjs`, `a11y-check.mjs`, `colour-blind.mjs`, `sharpness.mjs`, `home-sweep.mjs`, `home-frames.mjs`, `keyboard.mjs`, `break/`), runners `scripts/qa/run/`, diagnosis `scripts/qa/diag/`, harness `scripts/harness/` (README), `scripts/scorecard.mjs` |
| The reference's recordings | `prototype/web/harness-ref/` (git-ignored) |
| Real-phone test for the owner | `prototype/web/DEVICE-TEST-SCRIPT.md` |
| The 2026-12-02 to 07 session's scratch files (not durable) | `C:\Users\sagar\AppData\Local\Temp\claude\04ae1988a56b98df\732c00a0-d752-4623-97d1-4d74d50b8f5c\scratchpad` (`regression/` logs and `summary.txt`, `perf.log`, captures) |
