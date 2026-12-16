# Project review — 14 December 2026

Written by ih-chief after the owner's sign-off on the prototype. One place to see: what is done and verified, what is
running, what is left, and what the risks are. Every line below points at a card, an audit or a file; nothing here is a
claim without evidence behind it.

## 1. Board in one line

**53 cards done · 1 running · 4 blocked (all superseded or parked by design, none failing) · the register carries
open rows: REQ-01, REQ-06 and the TPL-COPY-1 review rows TPLC1-01..07 (older `prototype/web` rows remain open too;
AUDIT-1's AUD1-01..07 and LAUD-01..11 are closed; REQ-02..05, REQ-07 and REQ-08 closed — LAUD-10/REQ-04 by
HYGIENE-1 `t_650fdf69`, LAUD-11/REQ-05 by DOC-1b `t_8aeaaf54`, REQ-02/03 by COPY-1 `t_75f17a03`, REQ-07/08 by
CODE-1 `t_5b67700c`).** 27 of the 53 completed in the last 24 hours. Nothing committed yet — `main` is `dda6e18`
plus the working tree (see §5, risk 1).

Conformance state (independent requirements audit, read-only): `docs/orchestration/REQUIREMENTS-MATRIX-2026-12-14.md` — 148 requirement rows: 47 MET · 21 PARTLY MET · 7 NOT MET · 73 NOT YET DUE; its gaps are the register's REQ-01..08 rows.

## 2. What is built and verified

### 2.1 Marketing prototype — `prototype/love`, live on :5300  ✅ owner accepted 2026-12-14
- **Mirror of loveinvite.in measured, not guessed**: `LOVEINVITE-SPEC-V2.md` (section heights at 762 and 1440, type
  table, motion timings, asset inventory); captures and reference markup in `ih-worktrees/love-ref-evidence`.
- **Structure/type/motion**: hero (3 display lines, phone, 6 stickers, 5000/5600/6400 ms floats), template coverflow
  (150 ms cubic-bezier, drag/wheel/keyboard), pinned story (3 panels + rail), plans trio, atelier, reviews, comparison,
  FAQ; 1440 section heights within ±8 % of the reference (footer −13.9 % content-driven, accepted).
- **Our features** (LOVE-4): the 7 inside rows are PRD §5 R1 (per-guest links, multi-ceremony, RSVP per function,
  7 languages OD-10, Shagun UPI, live gallery, trust), new Languages and Shagun bands, our comparison table and FAQ.
- **Prices** (OD-31): ₹1,300 final, list ₹1,688, 23 % off — one `price` block in `site.json`, admin-changeable.
- **No demo framing** (OD-32): invite page removed, all "demo/prototype/placeholder" copy gone, CTAs land on real
  sections. Review wall with 4.8 ★★★★★ and 8 cards (sample reviews flagged in code, not on the page).
- **Art**: reference artwork downloaded under **OD-29** (30 files, manifest, Defender scan) — local prototype only;
  must be replaced by our own (ART-2) before any public launch. Two brand-bearing images cropped clean (LAUD-01).
- **Audits**: AUDIT-2 → 8 defects (LAUD-01..08); all fixed (LOVE-6) and re-audited closed (AUDIT-2b); AUDIT-2c checks
  the LOVE-9 diff.

### 2.2 Phase 5 — the real product's foundation (14 of 17 cards done)
| Layer | Card | Evidence |
|---|---|---|
| DB schema + migrations (6 files: 001 init, 002 Better Auth, ledger_core, 003 auth_grants, 004 ledger guards, 005 ceremony RLS/grants) | P5-04, P5-08a, P5-11, P5-08c, FIX-AUD1-04, P5-17 | 143 models/140 enums; fresh PG 17.12 apply; `migrate diff` empty; seed 62 rows idempotent; ledger 64/0 smoke; RLS 15/0 |
| Kernel | P5-05 | 49-code registry, UUIDv7, context, money (10k property cases), idempotency, outbox |
| API skeleton | P5-06 | OpenAPI 3.1, typed client, Bible §9 error shape, X-Request-Id, /health vs /ready |
| Worker | P5-07, P5-07b | 27 queues / 69 jobs / 23 schedules (doc-parity test), outbox relay `jobId <eventId>.<job>`, DLQ + alert, 60 s drain, scheduler leader; tick "bug" was a test window, fixed |
| Auth | P5-08a/b/c, AR-1, AR-2 | argon2id, magic link, revoke (replayed cookie 401), `__Host-` cookie, rate limits, 4 tables (002), grants (003), CSRF split (ADR-014 Amd 4) |
| Ledger | P5-11, AR-3, FIX-AUD1-04 | append-only, deferred balance trigger 23514, TRUNCATE guards (004), 8 property tests, security rulings (ADR-005 Amd 2) |
| Policy | P5-09 | 12 roles × 3 actions × 3 ownership = 108 cells, deny by default, 126 generated matrix tests |
| Flags | P5-10 | OpenFeature client over flag_versions, 15 s cache, declared safe fallback (store-failure test) |
| CI + gates | P5-12, P5-13a, CI-2, FIX-AUD1-01 | 13-stage workflow authored; every gate proven red→green; contract gate now diffs against main's published baseline |
| IaC | P5-14a | 8 OpenTofu modules, staging/prod wiring, fmt+validate green (local half) |
| Docs/rulings | DOC-1, AR-1..3, ADR-021 Amd 1–2, ADR-005 Amd 2, ADR-014 Amd 4, ADR-009 Amd 4, OD-29..32 | xref PASS, docs synced (FIX-AUD1-DOCS) |

### 2.3 Audits run
- **AUDIT-1** (backend): 7/7 gates green; fresh-DB migrations; negative controls reproduced; 6 spot-checks confirmed;
  findings 3 S2 + 4 S3 → **AUD1-01 fixed (FIX-AUD1-01), AUD1-02 ruled accepted (test window; bound unchanged),
  AUD1-04 fixed (FIX-AUD1-04), S3 fixed (FIX-AUD1-DOCS)**.
- **AUDIT-2 / 2b** (prototype): LAUD-01..08 closed by AUDIT-2b; AUDIT-2c done — LAUD-09 closed by FIX-LAUD-09 (F10 aligned to OD-31 + LOVE-9); LAUD-10 closed by HYGIENE-1 `t_650fdf69` (MANIFEST kept out of `dist/`, 404 on preview); LAUD-11 closed by DOC-1b `t_8aeaaf54` (README/ASSETS → eight families; residual `src/main.tsx:4` comment still says "nine").
- **Review gate (from 2026-12-15)**: `docs/orchestration/REVIEW-GATE-RULES-2026-12-15.md` — no card is done without the ih-quality gate (APPROVED review); the owner-ordered AUDIT-3 (`t_84c93b1d`, `docs/orchestration/AUDIT-3-REVIEW-GAP-2026-12-15.md`) audited the review-gap cards and routed the fix cards (AUD3-01..09).

## 3. Running now
- **P5-17 "Hello module"** (ih-api): the Phase 5 exit slice — contract → policy → repo → migration 005 → tests → every
  gate; local half (staging half waits on accounts).
- **AUDIT-2c** (ih-quality): final check of LOVE-9.

## 4. What is left

### Phase 5 remaining
| Card | What | Needs |
|---|---|---|
| P5-15 | Observability baseline (OTel, dashboards, alert rules as code) | **OQ-11 accounts** (staging) |
| P5-16 | Backup + restore drill (pgBackRest ×2, nightly restore test) | **OQ-11 accounts** |
| P5-14b | IaC cloud half + DNS on the two domains | **OQ-11 accounts**, registrar/nameserver answer |
| P5-17 staging half | Deploy + staging smoke + restore drill | **OQ-11 accounts** |

### Phase 6–10 — the product itself (PRD R1 order)
1. Guest invitation website (`invite.invitationhub.store`)
2. Host studio (design, guests, send queue, replies, photos)
3. Marketplace + checkout (Cashfree/Razorpay switch, GST invoice)
4. Shagun (UPI) — ledger ready
5. Messaging (WhatsApp/Instagram/Messenger/email, reminders)
6. Media (gallery, paid downloads, storage)
7. Staff console + partners' portal (`admin.` / `partners.`)
8. Analytics, trust & safety, privacy
9. Templates marketplace — **L-39 INCOMPLETE** (never call it finished)

## 5. Risks — read these before anything else

1. **Nothing is committed.** 53 cards of work sit in the working tree on `dda6e18`. One bad `git checkout` loses it.
   The owner commits himself; this is the single biggest practical risk on the project today.
2. **OD-29 artwork is third-party** (owner-authorised, not licence-clean) — local prototype only. **ART-2 (own artwork)
   is required before any public launch**, and the deployment cards must not promote third-party art.
3. **Sample reviews** in the prototype are samples (flagged in code) — replace with real verified reviews before launch.
4. **Auth**: the four `auth_*` tables have no RLS (ADR-021 Amd 1 exception); `auth_session.token` is a bearer credential
   stored as-is (residual risk recorded); `auth_two_factor` ungranted until the staff-MFA card.
5. **Ledger**: the account-identity guard is a sequential trigger, not a unique index (concurrent first-insert possible);
   the read gate is a missing-filter guard, not a privilege boundary (ADR-005 Amd 2); no `app_ledger` role in R1.
6. **Worker**: no `processed_jobs` table; LISTEN has no trigger (250 ms poll is the wake); no product job handlers yet.
7. **CI never ran on GitHub** (no remote); `pnpm audit`/OSV keep 2 dev-only findings (effect high, glob moderate) red;
   P5-12 harness ran against fixture routes; P5-14a IaC is local-validate only.
8. **Open owner questions** (OWNER_QUEUE.md §B): OQ-06, OQ-08, OQ-09, OQ-10, OQ-11 (accounts), OQ-12 (L-39 templates),
   OQ-13 (legal bundle). Open detail: registrar / nameservers on Cloudflare.

## 6. Verdict

The foundation (Phase 5) is sound and independently audited; the prototype is approved by the owner and audited clean.
The next unlocks, in order: **commit** (protect the work), **OQ-11 accounts** (open the deployment cards and the staging
half of P5-17), then Phase 6 product modules. Nothing is blocked by a failure — the four blocked cards are superseded
records (LOVE-1, LOVE-2, ART-1, S5).
