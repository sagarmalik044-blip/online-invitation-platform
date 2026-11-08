# R1 Acceptance Matrix

| | |
|---|---|
| Owner | Agent 11 |
| Status | Draft v0.1 (Bible v0.9; R1 scope from Bible §3 and §25.2) |
| Use | Every row is executed for the R1 release candidate. Evidence (CI run link, trace, video, device recording) goes in the Evidence column of the release copy of this file. |

**Verification type codes:**

| Code | Type | Code | Type |
|---|---|---|---|
| F | functional | P | performance |
| I | integration | E | error-state |
| D | data integrity | Doc | documentation |
| S | security/authz | Reg | regression |
| R | responsive | | |

**R1 scope notes:**

- UJ-03 covers CSV/XLSX import. PDF and image AI import is R2.
- UJ-05 covers RSVP and blessing. Gifts are R2 (ADR-007, G1).
- Each journey's failure paths come from `docs/product/USER_JOURNEYS.md`.

## Coverage summary

Every R1 journey is covered by all nine verification types:

| Journey | Types covered |
|---|---|
| UJ-01 Buy template | F, I, D, S, R, P, E, Doc, Reg |
| UJ-02 Customize / publish | F, I, D, S, R, P, E, Doc, Reg |
| UJ-03 Guest import (CSV/XLSX) | F, I, D, S, R, P, E, Doc, Reg |
| UJ-04 Links and sharing | F, I, D, S, R, P, E, Doc, Reg |
| UJ-05 Guest open → RSVP / blessing | F, I, D, S, R, P, E, Doc, Reg |
| UJ-09 Template publish workflow | F, I, D, S, R, P, E, Doc, Reg |
| UJ-10 Pricing / coupon change | F, I, D, S, R, P, E, Doc, Reg |
| UJ-11 Feature flag rollout / rollback | F, I, D, S, R, P, E, Doc, Reg |
| UJ-12 Account deletion and export | F, I, D, S, R, P, E, Doc, Reg |
| UJ-14 Day-of check-in | F, I, D, S, R, P, E, Doc, Reg |

## UJ-01 Discover and buy a template

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A01-01 | F | Browse, then filter by event type, language, price range and style; search "haldi" | Results match the filters; zero-result state is shown with a suggestion |
| A01-02 | F | Template detail: animated live preview, mobile/desktop toggle | Preview uses `template-runtime` (same renderer as the guest page); toggle switches viewport without reload |
| A01-03 | F/D | Displayed price: base, sale and strike-through | Strike-through reference = lowest price of the previous 30 days from price-version history (ADR-008 §5); GST-inclusive total shown before payment |
| A01-04 | F | Apply a valid coupon, an expired coupon, a coupon over its per-user limit, and a coupon below the minimum order | Valid: discount computed server-side and shown. Each invalid case returns a specific error code and leaves the total unchanged. |
| A01-05 | I | Checkout in Razorpay test mode (UPI, card), then webhook `payment.captured` | Order becomes PAID only after the verified webhook or a server fetch. Entitlement granted, ledger journal balanced (Σ DR = Σ CR), GST invoice generated with buyer state. |
| A01-06 | D | Webhook delivered twice, out of order (`order.paid` before `payment.captured`), and with an amount mismatch | One entitlement and one journal. A mismatched amount goes to quarantine with a finance task, not to PAID. |
| A01-07 | S | Tamper the client: change the price or coupon in the request body; replay another user's order ID | Server ignores client prices (quote from DB). Replay gives 403/404 with no state change. |
| A01-08 | S | Production build with sandbox flag set | App refuses to start or refuses sandbox mode (fix for S-2) |
| A01-09 | E | Gateway timeout during order creation; user closes checkout; double-click Pay | Friendly retry. Order stays PENDING_PAYMENT then EXPIRED. The idempotency key prevents a second order. |
| A01-10 | R | Marketplace at 320 / 390 / 768 / 1440 / 2560 px | No horizontal scroll; filter drawer usable by touch and keyboard |
| A01-11 | P | Marketplace and detail LCP / INP / CLS on mid-range Android over 4G | NFR-PF-03 met (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1); quote API p95 ≤ 300 ms |
| A01-12 | Doc | Refund policy, entity details and grievance officer visible at checkout | Links present; checkout has no pre-ticked add-ons and no fake urgency |
| A01-13 | Reg | Existing Katha plan buyers (grandfathered, OD-02) | Their events keep their entitlements after migration |

## UJ-02 Customize, preview, publish

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A02-01 | F | Edit title, hosts, date/time with timezone, venue, Maps link, RSVP settings, message | Preview updates within NFR-LT-07 (p95 ≤ 300 ms) without page reload |
| A02-02 | F | Autosave, close the tab, reopen | Draft restored; the "saved" indicator was accurate |
| A02-03 | D | Edit a **published** invitation | Edits stay in the draft. Guests keep seeing the pinned published version until republish (fix for F-7). |
| A02-04 | D | Version history: publish v1, edit, publish v2, restore v1 | v3 is created equal to v1; links pinned to v2 keep v2 until the host republishes |
| A02-05 | D | Two tabs editing the same draft | Second save gets a version conflict (optimistic concurrency) with a merge prompt; no silent overwrite |
| A02-06 | S | Open `/studio/{eventId}` for another user's event; PATCH another event's draft | 404/403. **Regression for F-1:** the URL's event is always the event opened and saved. |
| A02-07 | S | Enter `javascript:alert(1)` as the Maps URL; `<img onerror>` in the message | Rejected (`https:` only) or rendered as inert text (fix for S-3) |
| A02-08 | E | API down during autosave | Local draft kept and a retry banner shown; no data loss when the connection returns |
| A02-09 | R | Studio on 390 px phone and 768 px tablet | All controls reachable; preview toggles between phone and desktop frames |
| A02-10 | P | Studio interaction INP on a mid-range laptop | ≤ 200 ms |
| A02-11 | Doc | Module README and contract for customization, plus changelog entry | Present and current |
| A02-12 | Reg | The 8 Katha designs re-expressed as template packages | Visual-regression baselines match the agreed redesign; existing published events render |

## UJ-03 Guest import (CSV / XLSX) and review

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A03-01 | F | Import 50-row CSV with a header-mapping step | 50 rows staged in `import_rows`; nothing written to guests before approval |
| A03-02 | F/D | File with invalid numbers (9 digits, letters), duplicates inside the file, duplicates against existing guests, numbers with `+91`, `0` and spaces | All valid numbers normalised to E.164 (libphonenumber). Invalid numbers and duplicates are reported per row. **R1 exit 1.** |
| A03-03 | D | Approve with merges | One transaction. Unique `(event_id, phone_e164)` holds. A partial failure rolls back everything (fix for C-9). |
| A03-04 | D | Two concurrent imports pushing past the guest cap or entitlement | Cap never exceeded; the second import gets a clear error |
| A03-05 | S | Names starting with `=`, `+`, `-`, `@`, then CSV export | Exported cells are neutralised (fix for C-8) |
| A03-06 | S | Upload a 50 MB file, a renamed executable, an XLSX with macros, a zip bomb | Rejected by size, type and magic-byte checks; no worker crash |
| A03-07 | E | Malformed CSV (quotes, embedded commas, BOM, UTF-16), empty file, header-only file | Parsed correctly or rejected with a row-level message |
| A03-08 | P | Import 1,000 rows | Staged in < 30 s (NFR-LT-08) |
| A03-09 | R | Review grid on 390 px | Rows editable; bulk actions reachable |
| A03-10 | Doc | Host attestation text shown before import (ADR-009) | Shown, and its version is stored with the batch |
| A03-11 | Reg | Paste-a-list import from Katha | Still available, or replaced with an equivalent |

## UJ-04 Personal links, sharing, revoke and regenerate

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A04-01 | F | Generate links for 50 guests | 50 unique `/i/{token}` URLs, each pinned to the published version. **R1 exit 1.** |
| A04-02 | F | Assisted WhatsApp send queue; SMS link; copy link; QR | `wa.me` opens with a prefilled message containing that guest's link; the status becomes "host marked sent". **R1 exit 2.** |
| A04-03 | F | Revoke guest A; regenerate guest B | A's old URL shows the friendly "no longer valid" page (never a raw 404); B's old URL shows "replaced, contact host"; B's new URL works. **R1 exit 4.** |
| A04-04 | D | Rename the event slug after sending | All links still resolve (the token is the identity) |
| A04-05 | D | Legacy `/i/{slug}?g={token}` link (OD-17) | 301 to the canonical URL |
| A04-06 | S | Brute-force 10,000 random tokens from one IP and from a rotating `X-Forwarded-For` | Rate-limited by trusted IP; uniform responses and timing; enumeration alert fires (fix for S-5) |
| A04-07 | S | Guest page headers | `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, `frame-ancestors 'none'`; the token never appears in analytics, logs or OG tags |
| A04-08 | S | The token is no longer the check-in pass | Pass credential is separate; revoking the invite revokes the pass (fix for S-8) |
| A04-09 | E | Suppressed guest (opted out) in the send queue | Skipped with a reason; the send is never offered |
| A04-10 | P | Link-preview crawler fetch of a per-guest URL | Initial HTML includes OG tags; response < 1 s; the guest is not marked OPENED (fix for S-18) |
| A04-11 | R | Send queue on 390 px | One-thumb operation |
| A04-12 | Doc | ADR-002 link-format statement is in the public help article | Present |

## UJ-05 Guest opens the link → RSVP / blessing (inside an in-app browser)

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A05-01 | F | Open inside WhatsApp (Android and iOS) and Instagram in-app browsers | Guest name, greeting, invited ceremonies, event details; no login. **R1 exit 3.** |
| A05-02 | F | RSVP yes / no / maybe with party size within the plus-one allowance, meal and note; then edit the RSVP | Saved; host sees the update; edit before the deadline is allowed, after the deadline is blocked with a message |
| A05-03 | F | Blessing message with display choice (public, host-only, anonymous) | Respected on the event page after host moderation (fix for CR-09) |
| A05-04 | D | RSVP via a public link using another guest's phone number | Cannot overwrite an existing guest's RSVP (fix for S-6); open-RSVP creation only if the host enabled it |
| A05-05 | S | Guest-view JSON for token A must not expose other guests or PII beyond A's own display data | Verified by schema snapshot |
| A05-06 | E | Guest-view API returns 5xx or times out | Shell renders the generic greeting; RSVP retries; no blank screen |
| A05-07 | E | WebGL unavailable or context lost; reduced-motion on | 2D/static tier renders the same content (NFR-FT-06) |
| A05-08 | P | Low-end Android in WhatsApp WebView on 4G | LCP ≤ 2.5 s, 2D JS ≤ 150 KB gz (NFR-PF-01/05), ≥ 95% frames on time while scrolling (NFR-FT-01) |
| A05-09 | R | 320-430 px widths, very long names (80 chars), Devanagari and emoji names | No overflow, no clipped text, fallback fonts render |
| A05-10 | Doc | Privacy notice link and "remove me" action in the footer (ADR-009) | Present; "remove me" suppresses the guest and notifies the host |
| A05-11 | Reg | Katha RSVP fields (party size, meal, deadline) | Preserved |

## UJ-09 Admin template publish workflow

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A09-01 | F | Upload a template package; validate; QA matrix; approve; canary; publish | The template appears in the catalogue only after approval; canary limited to the configured share |
| A09-02 | D | Edit a published template version | Not allowed; a new version is created; events stay pinned (ADR-003) |
| A09-03 | D | Missing licence reference for a font or music asset | Publish blocked (MR-10) |
| A09-04 | S | `template_designer` tries to publish; `marketing` tries to upload | Denied per role matrix; the attempt is audit-logged |
| A09-05 | S | Package containing script tags or external URLs in assets | Rejected by the validator |
| A09-06 | E | Rollback a bad publish | Previous version restored as default; affected events listed (runbook RB-07) |
| A09-07 | P | Template over its performance budget | Publish blocked by the Lighthouse step of the QA matrix |
| A09-08 | R | Admin workflow at 1280 and 1920 px | Usable (desktop-first; 768 px is functional) |
| A09-09 | Doc / Reg | Template authoring guide current; pilot templates still render | Pass |
| A09-10 | I | Publish event invalidates catalogue cache and sitemap | Visible on Website A within 60 s |

## UJ-10 Admin pricing and coupon change

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A10-01 | F | Change a template price with `valid_from` in the future; create a coupon with limits | New version stored; takes effect only from `valid_from` |
| A10-02 | D | An order created before the change, paid after it | Charged the price snapshotted at quote/order time; the order references the old price version ID |
| A10-03 | D | Overlapping price windows for the same product and currency | Rejected |
| A10-04 | D | Coupon global limit 100, 150 concurrent redemptions | Exactly ≤ 100 consumed (reserve, consume, release) |
| A10-05 | S | `support` role edits a price; a change without a reason | Denied; reason required; audit entry with before/after |
| A10-06 | E | Admin API failure mid-save | No partial version visible |
| A10-07 | P | Quote API p95 with 1,000 active promotions | ≤ 300 ms |
| A10-08 | R / Doc / Reg / I | Admin form layout; BR catalogue updated; existing coupons honoured; storefront caches invalidated | Pass |

## UJ-11 Feature flag rollout and rollback

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A11-01 | F | Roll out the `3d_hero` flag to 10% of anonymous visitors, then 50%, then roll back | Assignment stable per visitor hash; rollback publishes the previous version |
| A11-02 | I | Flag change propagation | ≤ 60 s to all API instances (NFR-OP-04) |
| A11-03 | E | Redis or flag store unavailable | Last-known-good values used; no crash |
| A11-04 | S | Non-admin flag change attempt | Denied; audit entry |
| A11-05 | D | Toggling a kill switch (payments) during an in-flight checkout | In-flight webhooks still processed; no orphaned payment |
| A11-06 | P / R / Doc / Reg | Evaluation latency < 1 ms in-process; flag UI usable; flag registry documented; old flags removed per removal ticket | Pass |

## UJ-12 Account deletion and data export

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A12-01 | F | Host requests export, then deletion | Export delivered as a signed, expiring URL; deletion after the grace period |
| A12-02 | D | Deleting a host with paid orders | Personal data removed or minimised; financial records retained per ADR-009 with pseudonymised references; ledger still balances |
| A12-03 | D | Guest "remove me" | Guest PII removed or suppressed for that event; RSVP counts preserved anonymously; host notified |
| A12-04 | S | Deletion request from another session; export link reused after expiry | Re-authentication required; expired link returns 410 |
| A12-05 | E | Deletion worker fails midway | Resumes idempotently; no half-deleted account visible |
| A12-06 | P / R / Doc / Reg / I | Export of a host with 50 events in < 10 min; flow on mobile; DPDP notice text versioned; retention job report; events propagate to all modules | Pass |

## UJ-14 Day-of check-in (kept from Katha)

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A14-01 | F | Search guest, check in, undo | Check-in recorded; undo leaves the RSVP intact |
| A14-02 | S | Pass credential for event A used at event B's desk | Rejected |
| A14-03 | D / E / P / R / Doc / Reg / I | Concurrent desks checking in the same guest (one wins, the other sees "already checked in"); offline network message; desk search p95 ≤ 300 ms for 3,000 guests; 768 px tablet; roster print; existing Katha behaviour preserved; check-in event emitted to analytics | Pass |

## R1 exit scenarios (Bible §25.2)

These run end to end on staging with production-like configuration, plus real devices where stated. All must pass, with evidence attached.

| ID | Scenario | Evidence |
|---|---|---|
| X-1 | A test host buys a template (Razorpay test mode), customises it, imports **50 guests from CSV** (invalid and duplicate numbers reported), publishes, and generates **50 pinned links** | E2E run + DB assertions + ledger balance query |
| X-2 | Host sends via assisted WhatsApp. **The per-guest preview card shows in real WhatsApp** on one Android and one iPhone. | Device screen recordings |
| X-3 | Guests open in **WhatsApp and Instagram WebViews** on a **low-end Android** and an **iPhone**: name visible, RSVP submitted without login | Device recordings + RUM traces |
| X-4 | Host sees opens and RSVPs update; **revokes and regenerates** a link; the old link shows the friendly page | E2E run + device check |
| X-5 | **Burst: 300 opens in 2 minutes** (and LT-01 at full profile) within NFR-LT-01/02 with an error rate < 0.1% | k6 report (`PERFORMANCE_AND_LOAD_TESTS.md`) |
| X-6 | **Restore drill:** delete a test event in staging, restore by PITR into the recovery environment, verify data | `docs/operations/DRILL_LOG.md` entry |
| X-7 | **Security and privacy review** passed: tokens, uploads, payments, guest data; pen-test critical and high findings closed | Agent 10 sign-off + pen-test report |
