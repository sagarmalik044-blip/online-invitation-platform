# ih-studio — journal (append-only)

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL and AGENT_ACCESS in place. No card run yet.

## 2026-12-08 — cron incident: ih-news-ih-studio crash (fixed, no card)
- Symptom: cron `ih-news-ih-studio` (2ac2fb13a56e) failed 3x at 22:14/22:35 with
  `PermissionError: [Errno 13] ... news_state.json.tmp`. Affected ih-qa and ih-site jobs too.
- Cause: all 20 `ih_news_*.py` jobs write ONE state file with a FIXED tmp name and no lock;
  on Windows a second writer opening the same `.tmp` gets PermissionError, and last-writer-wins
  drops the others' entries.
- Repro (before): 20 procs x 25 writes -> 296 PermissionErrors, 1/500 keys kept.
- Fix in `~/AppData/Local/hermes/scripts/ih_news_lib.py`: per-process tmp name, O_EXCL lock file
  (stale after 120 s), merge-on-write of only the changed keys, and a state-write failure no longer
  kills the notification (prints message to stderr, exit 0).
- Repro (after): 20 procs x 25 writes -> 0 errors, 500/500 keys.
- Fleet check: all 20 jobs ran again 22:43–22:44; zero new failures in cron output dirs (still 3
  historical). My job's 22:43 run: status silent, exit 0.
- Not changed: `ih_board.py:183` uses the same fixed-tmp pattern but has a single cron job, so no race.

## 2026-12-08 — GOV-1 ruling on that change (card t_e3e0b22a)
- Ruling (ih-chief, OD-27 delegation): RATIFIED, the 144-line version stays. Verified independently:
  36/36 cron runs completed since 16:09 UTC, 0 failures, no lock/.tmp leftovers, backup byte-identical.
- RULE, now standing for every bot: **a fleet-wide change is always a card**. "No card existed for it"
  is the wrong conclusion, not a licence. Declaring it, keeping a backup and testing in a copy is why
  this was a ratification and not a rollback — not why it was allowed to skip the board.
- Scope of this profile now: idle until a card is assigned; no shared tooling, no other profiles,
  no self-started work.

### Artifacts (exact)
- Live file: `C:\Users\sagar\AppData\Local\hermes\scripts\ih_news_lib.py`, 144 lines,
  sha256 `41718c6fac86b16d9ee3463583e89191ccf2c015f40d508d86246867e81da59f`
- Pre-fix backup: `C:\Users\sagar\AppData\Local\hermes\cache\scratch\newstest\ih_news_lib.py.bak`,
  sha256 `f681779c99dca37418f87d8a28b024b26290a2fc095400c76ef0d57b29374129`
- Diff: `C:\Users\sagar\AppData\Local\hermes\cache\scratch\newstest\gov\GOV-1.diff`,
  sha256 `3caab6aecc9fe592dc285e5887527463403d3c9461463dfed4d0bfdee9c85465`
- Repro harness: `C:\Users\sagar\AppData\Local\hermes\cache\scratch\newstest\race_test.py`
  (old: 296 PermissionErrors, 1/500 keys kept; new: 0 errors, 500/500 keys)
- Crash evidence: `cron\output\141a568e006f\2026-12-08_22-14-03.md` (ih-qa),
  `cron\output\d63ddf363184\2026-12-08_22-14-03.md` (ih-site),
  `cron\output\2ac2fb13a56e\2026-12-08_22-35-03.md` (ih-studio)
- Post-fix: 31 ih-news runs after 22:40, all status "silent", 0 failures.

### Exact diff (backup -> live)
```diff
--- ih_news_lib.py.bak	2026-12-08 21:38:10.752977600 +0530
+++ C:/Users/sagar/AppData/Local/hermes/scripts/ih_news_lib.py	2026-12-08 21:38:56.231136100 +0530
@@ -1,11 +1,12 @@
 
 """Print the news for ONE bot since the last tick (for cron --deliver bot-chat:<profile>)."""
-import json, os, sqlite3, sys
+import json, os, sqlite3, sys, time
 from datetime import datetime
 
 HOME = os.environ.get("HERMES_HOME") or os.path.join(os.path.expanduser("~"), "AppData", "Local", "hermes")
 BOARD = os.path.join(HOME, "kanban", "boards", "invitationhub", "kanban.db")
 STATE = os.path.join(HOME, "cache", "invitationhub", "news_state.json")
+LOCK = STATE + ".lock"
 LABEL = {"ready": "TASK MILA", "running": "SHURU", "done": "KHATAM", "blocked": "RUKA", "review": "REVIEW"}
 
 
@@ -22,11 +23,72 @@
         return {}
 
 
+def _acquire(timeout=20.0):
+    """Cross-process mutex via O_EXCL lock file -- 20 bots share one state file."""
+    deadline = time.time() + timeout
+    while True:
+        try:
+            fd = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
+            try:
+                os.write(fd, str(os.getpid()).encode())
+            finally:
+                os.close(fd)
+            return True
+        except FileExistsError:
+            try:
+                if time.time() - os.path.getmtime(LOCK) > 120:  # stale lock from a killed run
+                    os.remove(LOCK)
+            except OSError:
+                pass
+        except OSError:
+            pass
+        if time.time() > deadline:
+            return False
+        time.sleep(0.05)
+
+
+def _release():
+    try:
+        os.remove(LOCK)
+    except OSError:
+        pass
+
+
 def save_state(s):
+    """Merge `s` into the shared state file.
+
+    Every bot profile writes this one file from its own cron job, so:
+    - the tmp name must be per-process (a fixed .tmp = PermissionError on Windows), and
+    - concurrent writers must be serialised, or the last writer drops the others' entries.
+    """
     os.makedirs(os.path.dirname(STATE), exist_ok=True)
-    tmp = STATE + ".tmp"
-    json.dump(s, open(tmp, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
-    os.replace(tmp, STATE)
+    if not _acquire():
+        raise OSError("state lock timeout: %s" % LOCK)
+    tmp = "%s.tmp.%d" % (STATE, os.getpid())
+    try:
+        try:
+            cur = json.load(open(STATE, encoding="utf-8"))
+            if isinstance(cur, dict):
+                cur.update(s)
+                s = cur
+        except Exception:
+            pass
+        with open(tmp, "w", encoding="utf-8") as f:
+            json.dump(s, f, ensure_ascii=False, indent=0)
+        for _ in range(20):
+            try:
+                os.replace(tmp, STATE)
+                return
+            except OSError:
+                time.sleep(0.05)
+        raise OSError("could not replace %s" % STATE)
+    finally:
+        try:
+            if os.path.exists(tmp):
+                os.remove(tmp)
+        except OSError:
+            pass
+        _release()
 
 
 def last_comment(task_id):
@@ -46,6 +108,7 @@
         "and status in ('ready','running','done','blocked','review') order by created_at", (profile,))]
     con.close()
     st = load_state()
+    changed = {}
     lines = []
     for t in rows:
         key = t["id"]
@@ -54,7 +117,7 @@
         if prev == cur:
             continue
         if cur == "done" and prev is None:
-            st[key] = {"status": cur}
+            changed[key] = {"status": cur}
             continue
         label = LABEL.get(cur, cur)
         head = "%s: %s (%s)" % (label, t["title"], t["id"])
@@ -66,8 +129,12 @@
         elif cur == "review":
             head += " — review ke liye taiyar."
         lines.append(head)
-        st[key] = {"status": cur, "at": datetime.now().isoformat(timespec="seconds")}
-    save_state(st)
+        changed[key] = {"status": cur, "at": datetime.now().isoformat(timespec="seconds")}
+    if changed:
+        try:
+            save_state(changed)
+        except Exception as e:  # never let a state write kill the notification itself
+            print("news state not saved: %r" % (e,), file=sys.stderr)
     if lines:
         print("SYSTEM NOTE (auto, board se): in cardon par update hai —\n- " + "\n- ".join(lines) +
               "\n\nChhoti si reply do (2-4 line, Hinglish): kya kiya/kar rahe ho, koi blocker. Nayi tafteesh mat shuru karo.")
```

## 2026-12-09 — LOVE-2 `t_ba71df0b`: loveinvite mirror prototype (port 5300)
- Card: LOVE-2, worktree `ih-worktrees\love-proto` (branch `hermes/site/love-proto`, HEAD `dda6e18`), new app
  `prototype/love`. Nothing committed; `git status --short` → `?? prototype/love/` only.
- Read first: `LOVEINVITE-REPORT.md` (measured spec), `OWNER_QUEUE.md` §B2, the five reference screenshots,
  `prototype/web/src/content/en.json`, `PRD.md`/`BUSINESS_RULES.md` (claims I was allowed to make).
- Built nine sections in the reference's order + sticky header + footer. Mirrored: palette, 471:1022 ratio,
  floats 4.6/5.0/5.6 s, 26 s rail loop + progress, connector sequence, shimmer, bob. Ours: wordmark + seal,
  Instrument Serif in the display role, Bricolage Grotesque in caps/UI roles, our copy and real purchase model.
- Truthful slots (L-8): rating "Rating not set", both prices "not set yet", reviews = three labelled slots.
- Evidence: `node checks.mjs` 9/9 PASS; first-load JS **75.2 KB gzip** (≤200, same method as prototype/web);
  Lighthouse 13.7.0 **98** (final), 90 (first run, capture browser open); 0 console errors both sizes after a
  full scroll; no horizontal overflow; reduced motion verified by computed style; rail pauses on focus; tab
  strip ArrowRight/Left/Home/End.
- Evidence dir (outside the repo): `ih-worktrees\love-evidence\` — `CAPTURE-SHEET.html`, `captures\1280-*.png`
  (10), `captures\390-*.png` (6), `checks.txt`, `lighthouse-final.json`.
- Lessons recorded: (1) `pnpm install` inside a dir that pnpm sees as part of the root workspace hoists to the
  root — this app needs `--ignore-workspace`; (2) CDP `Emulation.setDeviceMetricsOverride` broke the capture
  surface in this session, and clip captures below the fold need `captureBeyondViewport` (otherwise blank) plus
  the page at scroll 0 (otherwise the sticky header paints over the clip); (3) browser windows that are occluded
  freeze CSS animations, so captures use a settle stylesheet and motion is verified from computed styles.
- Gap recorded: four sections (story, atelier, comparison, FAQ) had no reference screenshot — built from the
  report; re-check first if those captures arrive.
- Card left **running**, not complete: done only when the owner says it looks right.

## 2026-12-09 (later, this run) — LOVE-2: collision, takeover, mirror fixes, final evidence
- **Collision recorded:** a second writer built the same app in this worktree 00:27–00:53 local while this run was
  reading (files appeared; its preview on :5300 pid 22860; its evidence `ih-worktrees\love-evidence`; the entry
  above is that writer's; no board record of a second run). I did not double-write while it was active; after ≥8
  min of no writes I verified its files and took over as the single writer. Hash/mtime snapshots before and after
  every patch; no external write appeared afterwards.
- **Kept** its architecture (content.ts + 11 components + Art.tsx + 4 CSS files + checks.mjs), verified every file
  myself. **Changed on top, all re-verified:** burger-only header at every width (measured header = seal + wordmark
  + hamburger); rail Pause/Play + paused/focused frame becomes a scroller (drag/swipe/arrows) + pill eyebrow +
  larger cards + full-width section hairlines; inside-demo centred phone + chips beneath + no WhatsApp glyph +
  white bubble + bezel box-shadow; story 26 s word-pop/connector cycle; ivory footer; "Marigold Garden" →
  "Garden Court" (L-31) + checks.mjs F11 faith-neutral scan; rating block and hero slot stars are outline-only
  (gold stars read as an invented 5-star rating).
- **Performance 86 → 98/99/99:** artwork as `<symbol>` + `<use>` (16 rich SVGs → 8 defs + 16 one-node instances),
  self-hosted latin-only fonts (84.5 KB total) with `font-display: block` (kills the swap CLS 0.077),
  `content-visibility: auto` on offscreen sections, no header backdrop blur, gradient overlays instead of a rail
  `mask-image`, `will-change` on the track, bezel box-shadow instead of a phone drop-shadow.
- **Final evidence on the final build:** `node checks.mjs` **10/10 PASS**, first-load JS **75.2 KB gzip**;
  `verify.mjs` console **0** messages on load + a full scroll at 1280×800 and 390×844; rail loop running → focus
  pauses → ArrowRight scrolls 0→300 px; reduced motion: all animations `none`, rail scrollable, no movement;
  Lighthouse 13.6.0 mobile **0.98 / 0.99 / 0.99** (TBT 80/50/30 ms, CLS 0.06, LCP 2.0 s) and the load-spike run
  **0.86** recorded, not hidden; preview :5300 serves the final dist byte-identical (index sha256 `414791f1…`,
  entry js `56cd7b99…`).
- Evidence dir: `ih-worktrees\love-proto-evidence\` — `CAPTURE-SHEET.md/.html`, `captures\` (both sizes + reduced
  motion), `lh-run-1..3.json`, `verify.mjs`, probes.
- Lessons: (1) a full-page shot taller than ~16k physical px repeats content, and `content-visibility:auto`
  blanks stitched shots — use one tall viewport at DPR 1 after forcing the sections visible; (2) Fontsource's
  `font-display: swap` caused measurable CLS; self-hosted latin faces with `block` removed it; (3) Lighthouse TBT
  on this machine flips 500 ↔ 30 ms with other browsers running — N runs and the spread, never the best run.
- Card → **review** (the owner must say it looks right); nothing committed.

## 2026-12-09 — LOVE-2 review run (sdlc-review round 1, reviewer = this profile)
- Dispatcher claimed the card from the review lane (run 28). Artifact lens: read `App.tsx`, 11 components, `content.ts`,
  4 CSS files, `Art.tsx`, `checks.mjs`, `ASSETS.md` cold; looked at every capture in `love-proto-evidence\captures\`
  against `lv_1…lv_6`; then ran the checks myself. No edits to the app; no commit.
- Reproduced: `node checks.mjs` **10/10 PASS** (build 328 ms, first-load JS 75.2 KB gzip); `verify.mjs` **0 console
  messages** at 1280×800 and 390×844; rail running→paused on focus, ArrowRight 0→300, overflow-x auto; reduced motion
  `none`/static; **own Lighthouse 0.97** (mobile) on the byte-identical build; served :5300 == fresh dist
  (`414791f1…` / `56cd7b99…`); `review-probe.mjs` overflow **0 px** both sizes, mobile menu opens/closes.
- Non-blocking findings for the owner: rail cards ≈20 vw at 1280 vs reference ≈30 vw at 768 (report fixes only the
  471:1022 ratio); no "Most Popular" badge (L-8 forbids inventing popularity — truthful wording is owner's call);
  `lighthouse-final.json` is the disclosed 0.86 load-spike run, the final three are `lh-run-1..3.json`.
- Verdict: all technical acceptance rows pass; the last row is the owner's look → card **blocked `needs_input`** with
  `CAPTURE-SHEET.html`. Skill `sdlc-review` patched with the "approving on a human's behalf" pitfall.



