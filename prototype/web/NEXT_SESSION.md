# Next session: start here (InvitationHub marketing prototype)

Rewritten 2026-12-03 at the end of the session that re-verified Phase 2, ran the independent audit and started Phase 3, at the owner's request ("new session ke liye file ready kro or ye sari findings bhi add kro jis se new session me vo sab thik ho sake"); updated the same evening after that session verified the audit fixes, fixed the open items, ran the full regression and committed (`ff22ba4`); updated 2026-12-05 for the Rajmahal pilot template (L-38) and 2026-12-06 after the owner's art (01 to 20) was checked, processed and wired in, the studio was built, the gap list was filled and committed (`1a482e0`), and Rajmahal was listed in the marketplace with a live demo; then owner decision L-39 (the templates section incomplete; templates in several formats) and `REMAINING-WORK.md` (everything left and how). Read this whole file after `CONTEXT_CHECKPOINT.md` (repo root) and before anything else. Files beat chat memory; if this file and another project file disagree, say so and ask.

## 0. Paste this into the new chat

> InvitationHub ka kaam continue karo. Pehle `CONTEXT_CHECKPOINT.md` aur `prototype/web/NEXT_SESSION.md` poori padho, git state confirm karo, phir NEXT_SESSION.md ke section 3 ke kram se kaam karo: Rajmahal pilot template (L-38), host ka studio (`/studio/`) aur marketplace ka live demo ban chuke hain (`prototype/web/L38-GAP-LIST.md` mein kya bana aur kya baki hai); template section abhi incomplete hai (L-39), use main baad mein corrections ke saath uthaunga; tab tak `prototype/web/PHASE-4-PLAN.md` (L-40: Phase 1 se 4 tak kuch baki na rahe) ke kram se kaam karo; agla kaam wahan "pending" wali pehli row hai. Downloads L-40 ke niyam se (bharosemand source, licence, audit, virus scan). Rules wahi hain jo NEXT_SESSION.md section 1 mein likhe hain.

Open the new session in the worktree `.claude/worktrees/invitationhub-marketing-prototype-d523db` if you can: the work is there (§2), and its `.claude/launch.json` then serves the right build.

## 1. The owner's standing instructions (their words, binding)

- "Koi doosra agent, subagent ya workflow mat chalao. Reading, build, measure, score aur fix, sab kuch tum khud isi chat mein karo." (2026-11-18). One exception so far: on 2026-12-03 the owner said "auditor agent alag se chalao or aghe ka work start kro", which allowed that one auditor agent. It does not carry over: any other agent needs the owner's word again.
- "Jab tak main na kahun kuch commit mat karna." Merging into `main` is a separate ask. There is no remote; never push.
- "Mera approval: assets download karne ki ijazat hai (L-32), licence check aur manifest ke saath." Every downloaded or generated asset goes into `ASSET-MANIFEST.md`.
- "aage ka kam continue kro step by step kuch bhi miss nhi hona chahiye. or koi bhi error ya bugs nhi rehne chahiye." (2026-12-02)
- "dhiyan rahe compression se koi bhi hellusination ya mistakes na ho" (2026-12-03): after a context compression, re-check every claim against the files and fresh runs before repeating it.
- Reply in Hinglish (file names and code in English). Explain before asking. At a gate show the running site, the scorecard and suggestions, and ask ONE question with a recommendation.
- The master prompt's own rules still hold (`MASTER_PROMPT_NEXT_SESSION.md`): never edit the harness or a tolerance to make a row pass (a change to a measuring method needs the owner, §10.3); owner-decided differences go into the `INTENTIONAL` map of `scripts/harness/compare.mjs` with the decision id; separate "built" from "verified"; never claim what was not seen or measured.
- Project rules: R-1 nothing hard-coded (config and content files); L-31 faith-neutral main site, gather never scatter; read the whole file before editing (grep sweeps are paused); never print or commit `.env`, secrets or `*.db`; keep the owner's personal details private.

## 2. Where things stand (2026-12-03, late evening; L-38 and git lines updated 2026-12-06)

**Git.**
- `main` = `64582b7` (Home complete, E01 second batch).
- Branch `claude/invitationhub-marketing-prototype-d523db` (worktree `.claude/worktrees/invitationhub-marketing-prototype-d523db`) = **`1a482e0`** (2026-12-06, on top of `ff22ba4`), both committed at the owner's word ("Commit the working tree changes with a sensible message"), **not merged** into `main` (a separate ask). `ff22ba4` holds the Phase 2 re-verification, the audit and its fixes, Phase 3 E02 and the QA scripts; `1a482e0` holds L-38: the Rajmahal template with the owner's art 01 to 20, the host's studio, most of the gap list, and the hand-off docs.
- **Committed on top of `1a482e0`** at the owner's word (2026-12-06; message starts "List Rajmahal with a live demo, record L-39 and L-40"): Rajmahal in the marketplace with a live demo (`src/data/catalogue.json` item and `_demo_note`, `src/content/market/*.json`, `MarketCard.tsx`, `TemplateDetail.tsx`, `market.css`, `public/templates/rajmahal/card.webp`, `scripts/assets/card-thumb.mjs`); in the invitation `?demo=1` (sample event, never the draft) and `?still=1` (`model.ts`, `InviteApp.tsx`, `invite.css`) and the footer link opening in the whole tab (`Extras.tsx`); long card names kept inside the foil frame (`market.css`); the checks `scripts/qa/features-check.mjs` (new), `market.mjs` (22 designs, the demo), `market-layout.mjs` (the demo page, names inside the frame), `market-contrast.mjs` (skips the live demo), `market-keyboard.mjs` (the Rajmahal page; a stop inside the demo frame is measured inside it); the studio's section panel layout and two words (`studio.css`, `src/studio/content/*.json`), `translit.ts` (one word the A08 scan refused); `ASSET-MANIFEST.md` (rows 6 to 10 brought to the shipped files, rows 26 to 29, the music note); `L38-GAP-LIST.md` statuses; `qa/results/checks.json`; these docs.
- The main checkout holds two untracked items that are not ours (an instructions file for Claude and a token-saving-mods folder at its root); leave them alone.

**Built.**
- Phase 2, Home: complete, in English and Hindi, on every tier (`PROGRESS.md`, `PHASE-2-REPORT.md`).
- Phase 3, E02: the templates marketplace (`/templates`) and the template detail (`/templates/:slug`), both languages, one on-demand chunk. Shown to the owner on 2026-12-05: the listing pages stay, the printed-card designs were rejected (L-38).
- **L-39 (2026-12-06): the templates section is INCOMPLETE.** The owner: "template me abhi bhot sari kamiya hai, is section ko abhi incomplete mark kro, bad me template section ko thik krenge." Templates are to come in several formats (3D, 2D, video, PDF and more); the release and contents of each format are open (L-39a). Do not call the templates section finished; take it up only when the owner does. Everything left and how: `REMAINING-WORK.md`.
- L-38, the Rajmahal pilot template (a guest's invitation website, `/invite/`): built with the owner's art 01 to 20 (2026-12-06); 21, 22 and 23 still drawn stand-ins. Listed first in `/templates` with its own art and a live demo (the real invitation in the phone and desktop frames, `?preview=1&demo=1`). The owner saw it in the browser pane and said to stop it there for now: "isme correction bad me krenge iske aaghe ka kam start kro" (2026-12-06). **The corrections wait for the owner's list.**
- The host's studio after the purchase (`/studio/`, 2026-12-06): Design with the live preview (sections on, off and in order, music, love story, settings for replies, links and thank-you), Guests with CSV import and Hindi spelling suggested, Send (WhatsApp, Instagram, Messenger and email queue with reminders and new links), Replies (per function, public replies, blessings to approve, shagun ledger, guest photos locked). What is built and what is left against the owner's requirements: `L38-GAP-LIST.md` (re-checked 2026-12-06). Checks on the final build: `features-check.mjs` 17 of 17, `studio-check.mjs` 18 of 18, `invite-check.mjs` 12 of 12, `market.mjs` 45 of 45, `market-layout.mjs` 0 problems, `checks.mjs` 10 of 10 (the rest in PROGRESS.md, last section). **Not yet shown to the owner.**

**Last measurements (the full regression on the final build, 2026-12-03 16:46 to 22:14; numbers in the repo's `qa/` and `SCORECARD.md`).**
- Harness: desktop 63 of 67 inside tolerance (failing: the B02 counter curve, U5 (flips between runs), B09's two pixel rows), touch 8 of 9 (M1), B15 pass (no stall over 100 ms). B08 6 of 6, B11 3 of 3, M5 pass.
- Checks 10 of 10 (first-load JavaScript 198.9 KB of 200); b13 8 of 8; e01 21 of 21; market 34 of 34; market layout 0 problems; templates keyboard 0 problems; hero titles 0 clipped; QA-35 400 frames none wrong; looks switch; seven Home sweeps clean; first-pass frames at most 49.8 to 66.8 ms; Home keyboard 89 stops, no problems; xref 72.
- Scorecard 32.5 % (66 of 203), P0 10 of 33. At the gate it read 35.0 % because U5 passed in that run and the sharpness rows were stale Phase 0 numbers; with `sharpness.mjs` re-run, A05 fails on two off-screen footer lines and a blocked Laplacian row (A2-17, an owner question).
- The independent auditor's numbers on the gate build: 31.0 % (P0 10 of 33), desktop 61 of 67, touch 8 of 9, 25 defects.

**Defects.** `DEFECT-REGISTER.md`, last section, has every A2 row with its status. Verified fixed: A2-02 to A2-09, A2-18 to A2-21, A2-23 (with one S3 note), P2-23 and P3-01 (the template preview's small lines on dark variations). Not reproduced: A2-11. Measuring limits or matching the reference: A2-10, A2-15, A2-16, A2-25. Open: A2-01 (improved; weak devices), A2-12, A2-13, A2-14, A2-17, A2-22, A2-24, the A2-23 note (a navy strip beside the celebration scene on tiers with the native scroll bar), and the older open rows (QA-15, QA-20 to QA-22, QA-26, QA-42, P1-02, P1-03, P1-06, P2-02, P2-03, P2-21).

## 3. What to do next, in this order

**Step 1. Confirm the state.** `git status`, `git log --oneline -3`, `git worktree list` (in the d523db worktree). Expect the commit after `1a482e0` (message starts "List Rajmahal with a live demo, record L-39 and L-40") on the branch and a clean tree, unless later work is listed in `PHASE-4-PLAN.md` or `PROGRESS.md`. `pnpm build` passes (it runs `tsc -b` first).

**Step 2. Serve the build.** From `prototype/web`: `pnpm build`, then the preview on port 5174.
- Session opened in the d523db worktree: preview tool with config `web-prototype-build`.
- Session opened elsewhere: the preview tool reads only its own worktree's `.claude/launch.json`, and edits to other worktrees' launch files are blocked. Grant the d523db folder with the folder-access tool and run `pnpm exec vite preview --port 5174 --strictPort` from `prototype/web` in a background shell (tell the owner why). Stopping that shell's task leaves vite running: find it with `Get-NetTCPConnection -LocalPort 5174 -State Listen` (OwningProcess) and stop that process.
- Never build while the harness, a sweep or a break test runs: the build replaces `dist/` under it. `checks.mjs` builds too.

**Step 3 (first, since 2026-12-05). The Rajmahal pilot template (owner decision L-38).** The owner saw the E02 pages and wants templates of the type of https://invitima.com/templates (complete painted invitation websites; original art, never a copy) that the host customises after purchase and sends to guests. Built so far (PROGRESS.md, last section): the prompt pack `art-briefs/rajmahal-prompt.md`, the inbox `art-inbox/rajmahal/` (out of git), the Claude Design canvas https://claude.ai/artifact/1jcrb5gjWbtTM1mn37uZrM, and the invitation website at `http://localhost:5174/invite/?g=k7x2qa` (English guest Riya), `?g=q9mb4t` (Mr Mehta, wedding only), `?g=p3fd8w` (Hindi guest), with drawn stand-ins in every art slot. In order:
1. Done 2026-12-06 for 01 to 20 (PROGRESS.md, last section): checked, copied into `art-inbox/rajmahal/` under kit names (`01-cover-wall.png` ...), processed by `node scripts/assets/invite-art.mjs --template rajmahal` (jobs `art-briefs/rajmahal-art-jobs.json`, report `qa/invite-art-rajmahal.json`, output `public/templates/rajmahal/`), wired into `src/invite/templates/rajmahal.json` (`art`, and the measured `coverOpening`, `frames`, `parchmentFrame`, `scroll`), manifest rows 6 to 25, captures looked at, all checks pass. The owner has not yet given a verdict on the pilot.
2. Art 21, 22, 23 (round 3 of the prompt file). When the owner says they are in Downloads: find the new files (modified after the last check; ChatGPT names them by their content), look at each (a thin gold divider line; a top-left corner ornament; a seamless maroon pattern with small gold flowers; transparent, or on flat green #00FF00, which the script cuts out), copy the good ones into `art-inbox/rajmahal/` as `21-gold-divider.png`, `22-corner-filigree.png`, `23-pattern-tile.png`, run the script, set `divider`, `corner`, `pattern` in `rajmahal.json` `art`, add three manifest rows (SHA-256 from the report), then re-run step 3. Where they show: the divider in the letter card, the corners on the reply card (`Respond.tsx` `Corners`, turned for each corner), the pattern repeated behind the reply section (`tile`).
3. After any change: `pnpm build`, then `node scripts/qa/invite-shots.mjs <out>` (also `"?g=p3fd8w"` and `"?g=k7x2qa" 1366x768`), `invite-check.mjs` (12 of 12), `invite-contrast.mjs` (also Hindi and 1366x768), `checks.mjs` (10 of 10; note the A08 scan covers `src/invite`, `public/templates` and the manifest too: a Hindi name containing कमल failed it once); look at every capture; show the owner and ask one question.
4. Built 2026-12-06 at the owner's word (PROGRESS.md, "The after purchase flow" and the sections after it): the studio at `http://localhost:5174/studio/` (tabs `#design`, `#guests`, `#send`, `#replies`), the gap list filled, Rajmahal in the marketplace with a live demo (`http://localhost:5174/templates/wedding-rajmahal`). Next: show it to the owner (the marketplace card and demo, Design with the preview, add two guests, send one by WhatsApp, open that guest's link, reply, see it in Replies) and ask one question; then the owner's corrections to the pilot and the studio. Waiting for the owner's permission (ask with file, source, size and licence): a QR library (shagun QR, guest QR codes), an XLSX library (guest import), a recorded copyright-free music track, fonts for Marathi, Gujarati, Bengali, Tamil and Telugu. Still not built (say so if asked): accounts and saving on the server, real links on `invite.invitationhub.store`, email sent by the platform (FR-INV-14), co-hosts (FR-USER-03), AI fill from a document (FR-CUST-08), the purchase of guest-photo downloads, OG cards per guest, the bot check; these are Phase 5. After changing the studio or the invitation: `node scripts/qa/studio-check.mjs <out>` (18 of 18; it never contacts WhatsApp: it reads the link the button would open) and `node scripts/qa/features-check.mjs` (17 of 17: love story, music and mute, calendar, bottom bar, shagun, report, guest photos, reply deadline, after the event, shared link, section order, passcode, Hindi spelling, Instagram, reminders, new-replies badge and shagun ledger, no script errors).
5. Then the other templates (Hindu, South Indian, Muslim, Punjabi, Floral, Festival wishes, ...), each with its own prompt pack, one at a time. Each is listed in the marketplace like Rajmahal: a `catalogue.json` item with `demo` (`page`, `cover` made by `node scripts/assets/card-thumb.mjs --src <art> --out public/templates/<id>/card.webp --aspect 0.74 --width 560 --focusY <0..1> --quality 0.8`, `variations` = the pack's variation ids), its words in `src/content/market/*.json`, a manifest row for the card picture; then `market.mjs` (its counts change with the list), `market-layout.mjs`, `market-keyboard.mjs`, `market-contrast.mjs`.

**Step 4. Other owner questions, one at a time** (Hinglish, explain first, recommendation first):
1. (Answered 2026-12-05 by L-38: the owner reviewed the E02 pages and asked for templates of the reference's type; the listing pages stay.)
2. P2-02 (hero one at DPR 2 on built-in GPUs): measure again first (the A2-01 governor change may have shortened the 24 s), then: a faster governor within the spec (shorter warm-up and window per step under heavy load), or start at DPR 1.5 on built-in GPUs (a spec change). The same slowness keeps a throttled phone on 3d-low for the whole scroll (A2-01: DPR 2 steps down 0.25 at a time, about 4 s each). Options in `PHASE-2-REPORT.md` §4.
3. The header pills (P2-15, a visible change; `PHASE-2-REPORT.md` §3).
4. Measuring methods (master prompt §10.3): A2-13 (B09's pixel method), A2-17 (the sharpness script's scope: off-screen footer lines, the blocked Laplacian row, the atelier look), A2-10 (M1 reads only rgb() and compares exact colours that L-34b never matches: may it be listed as an L-34b difference?). Ask whether they may be changed and how.
5. A2-22: "Words from families" placeholder slot. Recommendation: keep the slot in the prototype, hide the section in production while there are no consented testimonials (config switch).
6. A2-07: a free-spinning wheel that scrolls a whole long page goes on to the next page. Recommendation: keep (the input really travelled the page).
7. The celebration section's surface (A2-23 note): plum instead of navy, so the scroll bar's gutter matches the scene (a small visible change to the wipe into it). Recommendation: yes.
8. Assets and staging: QA-15, QA-20, QA-21, QA-22, QA-26, P1-02, P1-03, P1-06.
9. The owner's own checks: B16 smoothness in their Chrome, D06, C07 real devices.

**Step 5. Continue Phase 3** after the owner's word: About and How it works, the Playground, Contact and Start (form UI only), Pricing and FAQ (prices from admin, never invented), category pages. Each page in its own chunk (the `loadMarket()` pattern in `src/pages/market/load.ts`, warmed in `TLink.tsx`, waited for by `gate` in `RouteTransition.tsx`), its words in a content file outside the homepage bundle, a QA script like `market.mjs` and `market-keyboard.mjs`, both languages, every tier; each shown to the owner before the next. After each page run `checks.mjs` (it found F04 only in the regression).

**Step 6. Phase 4 performance items** (after the pages, unless the owner says otherwise): A2-01's remaining cost (a 20 to 45 s opening on a throttled CPU: profile loading and the stage's set-up; idle frames on 2d and 3d-low; the long frame at the switch to 2d; the spec §4 start-up probe), A2-12 (phone first-pass stalls), A2-14 (counter curve), QA-42 (loader stall), P2-03 (draw calls), A2-24 / P2-21 (first-load budget: the sections below the journey as their own chunks).

**Re-verification method** (use after any larger change; all from `prototype/web` with the preview on 5174; `<out>` outside the repository):
1. Harness (run alone, about 10 minutes):
   ```
   node scripts/harness/measure.mjs --site ours --profile desk-1x --out <out> --fresh true --suite load,scroll,hero,pointer,menu,list,reveal,route,frames,end
   node scripts/harness/measure.mjs --site ours --profile touch --out <out> --fresh true --suite touch,load
   node scripts/harness/analyze.mjs --site ours --profile desk-1x --out <out> --write qa/metrics --print false
   node scripts/harness/analyze.mjs --site ours --profile touch --out <out> --write qa/metrics --print false
   node scripts/harness/compare.mjs --profile desk-1x
   node scripts/harness/compare.mjs --profile touch
   ```
   The reference recordings (`raw-ref-desk-1x.json`, `raw-ref-touch.json`) are in `C:\Users\sagar\AppData\Local\Temp\claude\5a62ef7749d30289\229c9dcf-deb8-4214-a8ff-bc5ed36bd473\scratchpad\harness` and in `C:\Users\sagar\AppData\Local\Temp\claude\04ae1988a56b98df\732c00a0-d752-4623-97d1-4d74d50b8f5c\scratchpad\harness`; copy them into `<out>`. If both are gone, re-record with `--site ref` (`scripts/harness/README.md`).
2. `node scripts/qa/checks.mjs` (no `--skip`), `b13.mjs`, `e01.mjs`, `sharpness.mjs` (always before the scorecard).
3. `node scripts/qa/market.mjs <out>`, `market-layout.mjs 5174 <out>`, `market-keyboard.mjs`, `market-contrast.mjs` (every preview line in every design and variation), `hero-titles.mjs <out>`, `header-wipe.mjs <out>`, `looks.mjs`.
4. `home-sweep.mjs` (desk-1x en, desk-1x hi, desk-1x en "?tier=3d-low", "?tier=2d", "?tier=static", touch en, touch hi), `home-frames.mjs` (desk-1x, touch, "?tier=3d-low", "?tier=2d"), `keyboard.mjs`.
5. When contrast, touch targets, menus or hero sizes are touched: `contrast-rendered.mjs <profile> <lang> <sections|all>`, `touch-targets.mjs`, `menu-sizes.mjs <out>`, `hero-frame-sizes.mjs <out> [sizes] [path]`, `audit-visual.mjs <out>`, `static-how.mjs <out>`; the auditor's break tests in `scripts/qa/break/` (`throttle.mjs`, `chain.mjs`, `menu-stress.mjs`, `menu-repro.mjs` and the rest).
6. `node scripts/scorecard.mjs --phase "<label>"`; explain every row that moved. `python -I tools/xref_check.py` from the repo root: 72.

**Docs** after each step: `PROGRESS.md`, `DEFECT-REGISTER.md`, this file, `CONTEXT_CHECKPOINT.md` (§4 next item, §5 A first row), an entry in `docs/orchestration/AGENT_COMMUNICATION_LOG.md`. No Bible change unless the owner decides something. Commit only when the owner says so.

## 4. Working notes learned the hard way (do not repeat)

**How to edit.**
- **Read the whole file before editing** (the owner paused grep sweeps). Edit from exact surrounding text, then re-read the edited part. For very large files (`index.css`, `home.css`), read the whole section being changed and say plainly which parts were read.
- **Content and config JSON**: change with a small Python script written with the Write tool (load, check, replace or insert, `json.loads` the result, write); `src/content/en.json` and `hi.json` keep the same keys, as do `src/content/market/en.json` and `hi.json`. Long shell heredocs fail on this machine. In Python, write Windows paths as raw strings (a `\a` in a path became a bell character once).
- **Git Bash turns an argument that starts with `/` into a Windows path.** Pass `en`/`hi` to `home-sweep.mjs`, or prefix with `MSYS_NO_PATHCONV=1`.
- `ls --time-style=+%H:%M` hides the date: a file from an earlier day looked new once. Use `long-iso`.
- **A session started in another worktree** (for example the checkpoint worktree) may only write here after the folder is granted and the shell's working folder is inside this worktree: a `cd` to a folder outside the session's folders (Downloads) reset the shell to the start folder and the edit hook then refused every file here. Fix: grant the folder (folder-access tool), then `cd` into `prototype/web` once in the shell; never write around the hook.

- **JSON files written by `JSON.stringify` lose their compact layout** (`rajmahal.json` and `src/invite/config.json` keep arrays and small objects on one line): insert lines as text there, or the whole file shows as changed (happened 2026-12-06, restored from git). The content files (`content/*.json`) are in `JSON.stringify` layout already.
- **`String.prototype.replace` turns `$$` in the replacement into `$`** (`page.$$eval` became `page.$eval`, 2026-12-06): edit code from scripts with `split(a).join(b)`. After editing a check script run `node --check` on it.
- **Things drawn outside the studio's root** (portals to `document.body`) need the `st` class to get the studio's colours and type.

**Rules the checks enforce.**
- **Claims rule (F04, `scripts/qa/checks.mjs`).** Content and data files, their "_" notes included, may not contain currency signs, "price/prices/priced/cost/discount/offer", counts with %/k/lakh/+, "best/#1/guarantee/trusted by/award", "video", or "testimonial/review" unless `qa/claims-allowlist.json` lists that hit with its source ("pricing" does not match).
- **Faith-neutral scan (A08).** Never write diya, deepak, kalash, marigold, swastika, aum, lotus, crescent, star of david, khanda, trishul or ganesh, or in Hindi दीया दीपक कलश गेंदा स्वस्तिक कमल त्रिशूल. In copy also avoid "om" and "cross". Main website only; templates keep their own traditions (L-31).
- **Product promises must match the docs**: shagun from the guest's own UPI app to the hosts' UPI ID, no gift money held, no fee on gifts (OD-04); gallery: no download button for guests, previews can be watermarked, no screenshot-proof claim (FR-SOC-07, FR-MED-05), closes with the link lifetime (BR-72); AI: card details from a photo or PDF are R1, the assistant is R2; one purchase covers one event with all its functions (OD-01); prices always "from admin".
- **Touch targets**: 44 px on coarse pointers for every link, button, field and option (C03); checkboxes and radios count by their label.

**Budget and loading.**
- Homepage first-load JavaScript is 198.9 of 200 KB. `checks.mjs` counts the entry files and every modulepreload, including shared chunks such as the ticker. New code reached from Home must load on demand; words for other pages go in their own content files (the market words pushed it to 203.2 until they moved to `src/content/market/`).
- Spec §6 keeps the 2d layer "always rendered underneath": never lazy-load `Journey2D` or the story's art (tried, reverted).
- The other looks load when picked (`splitThemes` in `vite.config.ts`; `setTheme` is asynchronous); notes in "_" keys never ship (`dropJsonNotes`).

**Measuring.**
- Never run browser checks while the harness runs, and never build during any run. A sleeping machine stops a run (a TimeoutError): re-run that script.
- B04 (U5) and B08 (stagger) pass or fail between runs: run them three times before claiming either.
- Re-run `sharpness.mjs` before every scorecard (missed once: A2-17).
- The auditor's `contrast.mjs` reads color(srgb …) colours (every color-mix()) on a 0 to 255 scale, so light text counts as black; use `contrast-rendered.mjs`, which also names the element on top of each failing text. Neither can see masks: judge wipe positions on screenshots.
- A check that swipes or taps must aim at the element (the menu's stack is 320 px wide at the right on landscape phones; a swipe at the middle missed it).
- A colour test of the header during a wipe must test each side of an item on its own (a median of both sides hid the bug, QA-35).
- The market load-more test must scroll to the button; the filter checkboxes take local state (state read from the address lagged one render and flickered).
- The auditor agent hit a watchdog stall and the rate limit; it resumed with a message both times.

**Performance (B15).**
- A paint effect that first appears below the fold compiles GPU programs in view: give it a specimen in `src/components/GpuWarm.tsx`.
- A layer whose small children spread over the screen rasterises as one huge, mostly empty layer; give each moving child its own layer.
- Do not put tokens on `html`: the surface rules use `:not(:where(html))`; chrome that follows the page's surface uses `data-follow-surface` (P2-20). html's `background-color` alone follows the surface (A2-23; it is not inherited).
- One shared canvas draws everything 3D on Home (spec §8.2 rule 7): the journey, then the page-anchored thread and blooms (`src/stage/ribbon.ts`).
- The governor (`src/engine/governor.ts`) steps in the spec's order; from DPR 2 each 0.25 step needs a 1 s warm-up and a 2 s window (about 4 s each).

**Header, hero and wipes.**
- Header items follow a section wipe's disc at their own centres (`headWipe` in `Backdrop.tsx`, read by `Header.tsx`); an item's own `data-surface` overrides the journey's pair colours, so items carry it only during a section wipe.
- The incoming section is masked to the disc (`discMask` relative to the section's own rectangle); the masks are cleared on cleanup and on every change of masked element.
- Hero one's name is limited by the frame's width (`wordFill`) and height (`wordHeightFill`, `WORD_RISE` in `Stage.ts`); short landscape screens have their own block in `index.css` (P2-23). Check new hero layouts at 844 × 390 and 568 × 320 too (`hero-frame-sizes.mjs`).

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
| Templates pages | `src/pages/market/` (`Templates.tsx`, `TemplateDetail.tsx` with the live demo for an item with `demo`, `catalogue.ts`, `MarketCard.tsx`, `words.ts`, `load.ts`, `market.css`), `src/data/catalogue.json`, `src/content/market/*.json`, config `templatesPage`, card pictures by `scripts/assets/card-thumb.mjs` |
| Copy | `src/content/en.json`, `hi.json`; `src/content/market/en.json`, `hi.json` |
| Config (everything admin-changeable, R-1) | `src/config/site.config.json` (`journey.heroFrame` with `wordFill` and `wordHeightFill`), `src/config/themes.json` |
| Assets and licences | `ASSET-MANIFEST.md` (rows 6 to 25: the Rajmahal art, with a licence note for the owner; 26: the marketplace card picture; 27 to 29: the drawn stand-ins for art 21 to 23; the note on the generated music) |
| Invitation website (L-38) | `invite/index.html`, `src/invite/` (`model.ts`, `Art.tsx` with `frameVars`, `InviteApp.tsx`, `sections/`, `invite.css`), `src/invite/templates/rajmahal.json` (pack: palette, fonts, art, measured openings, motion), `src/invite/data/*.sample.json`, `src/invite/content/*.json` |
| Template art | prompt `art-briefs/rajmahal-prompt.md` (rounds 1 to 3), jobs `art-briefs/rajmahal-art-jobs.json`, originals `art-inbox/rajmahal/` (out of git), script `scripts/assets/invite-art.mjs`, output `public/templates/rajmahal/`, report `qa/invite-art-rajmahal.json` |
| Invitation checks | `scripts/qa/invite-shots.mjs`, `invite-check.mjs`, `invite-contrast.mjs` (`"?g=k7x2qa&v=sapphire"` for a colour variation), `features-check.mjs` (the gap-list features, end to end) |
| Everything left in the project and how each part will be done (2026-12-06) | `prototype/web/REMAINING-WORK.md` (§1 waiting on the owner, §2 prototype work, §3 Phases 5 to 10, §4 suggested order) |
| What the pilot and the studio still miss against the owner's requirements (re-checked 2026-12-06) | `prototype/web/L38-GAP-LIST.md` (A: the owner's own decisions; B: the specs' P1 rows, the page weight before the tap now 557 KiB against 600 KB; C: Phase 5 limits; D: waiting on the owner; E: built and checked) |
| The host's studio | `studio/index.html`, `src/studio/` (`StudioApp.tsx`, `Design.tsx`, `Guests.tsx`, `Send.tsx`, `Replies.tsx`, `store.ts`, `ui.tsx`, `studio.css`, `config.json`, `content/en.json`, `hi.json`); shared with the invitation: `src/invite/model.ts`, `src/invite/storage.ts` (the prototype's browser storage keys); check `scripts/qa/studio-check.mjs` |
| Harness and checks | `scripts/harness/` (README), `scripts/qa/` (`checks.mjs`, `b13.mjs`, `e01.mjs`, `sharpness.mjs`, `market.mjs`, `market-layout.mjs`, `market-keyboard.mjs`, `market-contrast.mjs`, `home-sweep.mjs`, `home-frames.mjs`, `keyboard.mjs`, `audit-visual.mjs`, `hero-titles.mjs`, `hero-frame-sizes.mjs`, `header-wipe.mjs`, `looks.mjs`, `touch-targets.mjs`, `menu-sizes.mjs`, `static-how.mjs`, `contrast-rendered.mjs`, `break/`), `scripts/scorecard.mjs` |
| This session's scratch files (not durable) | `C:\Users\sagar\AppData\Local\Temp\claude\04ae1988a56b98df\732c00a0-d752-4623-97d1-4d74d50b8f5c\scratchpad` (`audit/` the auditor's frozen copy and captures, `regress.log`, `recheck.log`, `harness/`, captures of this session's checks) |
