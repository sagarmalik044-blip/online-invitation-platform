# Review gate — strict rules (owner's order, 2026-12-15)

The owner's words: *"mene tumhe appoint hi kis liye kiya tha — is tum 3 main agents isi liye to appoint kiye the ki sab
kuch check kr ke kaam aage badh sake — aur tum usi cheez ko bypass krwa rahe ho."* … *"aage ke liye strict rules bnao."*

**The 3 main agents:** `ih-chief` (orchestration, owner's only voice), `ih-quality` (the gate — review, regression,
scorecard), `ih-architect` (baseline keeper — ADRs, contracts, xref).

## What happened (measured 2026-12-15 from the board DB)

- Done cards: **78**. With an `ih-quality` run: **16**. **Without: 62.**
- The review hand-off habit (`kanban_request_review` → reviewer `ih-quality`) started at **P5-17 `t_7f881e3e`** (14 Dec).
- **After that point 23 done cards had no `ih-quality` review round**: P5-10, LOVE-5, LOVE-6, FIX-AUD1-DOCS, FIX-AUD1-04,
  LOVE-7, FIX-AUD1-01, LOVE-8, P5-07b, GOV-2, LOVE-9, FIX-LAUD-09, DOC-1b, HYGIENE-1, CI-1, P6-PLAN, OCR-SPIKE-1, LOVE-10,
  CI-2, EXT-1, CI-3, TPL-ENGINE-2, P6-01.
  (Some were later reviewed by after-the-fact cards: EXT-1R, TPL-ENGINE-2R done; P6-01R ready.)
- Cards before that point were covered (fully or partly) by the independent audits AUDIT-1, AUDIT-2/2b/2c, REQ-AUDIT-1 —
  coverage to be verified by AUDIT-3.
- Owner-ordered remedy: **AUDIT-3** — line-by-line, word-by-word audit of every card that missed the gate, defects fixed.

## The strict rules (in force from 2026-12-15)

1. **No card is done without the ih-quality gate.** The assignee finishes the work and hands the card off with
   `kanban_request_review` → `reviewer: "ih-quality"` (F-023: a review never goes back to the card's own assignee).
   `kanban_complete` without an `ih-quality` APPROVED review run is **invalid**: ih-chief treats the card as not done and
   opens a review card. "Done" means: implementation + ih-quality APPROVED.
2. **Every card body carries the review line** (from 2026-12-15 on): *"REVIEW GATE — when done: `kanban_request_review` →
   reviewer `ih-quality`; never `kanban_complete` directly. DONE = after ih-quality APPROVED."*
3. **Acceptance criteria are the owner's own words + a measurable check.** Quote the requirement sentence; write the check
   that proves it (e.g. "bilkul exact copy" = reference vs our render side by side at matched viewports, 390×844 and 1440,
   cover/gate + hero at minimum). **No proxy metrics** — "a render exists" is not "it looks the same". If the check does not
   reproduce, the card is not done.
4. **ih-chief verifies with his own eyes before telling the owner "done"**: open the capture / run the command; never repeat
   a worker's claim unchecked. (TPL-COPY-1 was shown to the owner before I had looked at it — not again.)
5. **No decision is recorded without the owner's exact words.** Ambiguous message → ask; never infer. (The withdrawn
   L-39a-1 record, 2026-12-15.)
6. **Dependencies gate on the review, not only on completion**: a child card starts only after the parent's review is
   APPROVED (its review card done), not merely after the parent's implementation completes.
7. **A card that slipped gets a review card the same day**, priority behind running reviews; its dependants wait.
8. **Severity is named honestly:** in the audit/fix comments every finding has a severity (S1/S2/S3), file:line and evidence.
   A check, tolerance or measuring method is never changed to make a row pass (master prompt §10.3).

## Where this is enforced

- Every new card body: the review line (rule 2).
- Card comment added on 2026-12-15 to all open build cards (P6-02, P6-04, P6-05, P6-06, TPL-COPY-1 rework): the same rule.
- After-the-fact review cards opened: P6-01R `t_cb7abece` (ready), EXT-1R `t_86b22e33` (done), TPL-ENGINE-2R `t_100e084c`
  (done).
- **AUDIT-3** (owner-ordered): `docs/orchestration/AUDIT-3-REVIEW-GAP-2026-12-15.md` + its card.
