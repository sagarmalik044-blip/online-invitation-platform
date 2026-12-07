# R1 Acceptance Matrix

| | |
|---|---|
| Owner | Agent 11 |
| Status | Draft v0.2 (T-029, 2026-11-10). R1 = the launch scope, including every item the owner approved for launch in `docs/orchestration/OWNER_DECISIONS.md` (L-1..L-23, OD-04, OD-23) and `docs/product/PROPOSED_ADDITIONS.md`. |
| Use | Every row is executed for the R1 release candidate. Evidence (CI run link, trace, screen or device recording) goes in the Evidence column of the release copy of this file. |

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
- UJ-05 covers RSVP, blessing, **shagun** (the guest pays the host's UPI directly; the platform holds no money and charges no fee, OD-04), multi-ceremony composition and thank-you.
- Gateways: Cashfree primary, Razorpay secondary (warm), PayU optional (OD-23). "Gateway sandbox" means each gateway's test mode.
- Guest link: `https://invite.invitationhub.store/{event-slug}/{token}`, short alias `/i/{token}` (ADR-002 Amendment 4).
- **Not in R1, so no scenarios:** video (OD-13; video invitations are wanted by L-39 and get scenarios once L-39a places them in a release), royalties or any media-owner share (OD-07), the guest opt-out list (L-11), phone OTP and Google sign-in as defaults (L-15), platform-sent WhatsApp messages.
- **Withdrawn IDs (never reused):** A04-09 and A12-03 (opt-out list, L-11). **Unassigned IDs (numbering gap, never used):** A04-05 and A04-08.
- Each journey's failure paths come from `docs/product/USER_JOURNEYS.md`.

## Coverage summary

Every R1 group is covered by all nine verification types:

| Group | Types covered |
|---|---|
| UJ-01 Buy template | F, I, D, S, R, P, E, Doc, Reg |
| UJ-02 Customize / publish / co-hosts | F, I, D, S, R, P, E, Doc, Reg |
| UJ-03 Guest import, functions, transliteration | F, I, D, S, R, P, E, Doc, Reg |
| UJ-04 Links, tap queue, email, reminders | F, I, D, S, R, P, E, Doc, Reg |
| UJ-05 Guest open → RSVP / blessing / thank-you | F, I, D, S, R, P, E, Doc, Reg |
| UJ-06 Photo upload, scan, report and hide | F, I, D, S, R, P, E, Doc, Reg |
| UJ-07 Host buys photo downloads | F, I, D, S, R, P, E, Doc, Reg |
| UJ-08 Influencer signup, verification, payouts | F, I, D, S, R, P, E, Doc, Reg |
| UJ-09 Template publish workflow + system QA | F, I, D, S, R, P, E, Doc, Reg |
| UJ-10 Pricing toolkit / coupon change | F, I, D, S, R, P, E, Doc, Reg |
| UJ-11 Feature flag rollout / rollback | F, I, D, S, R, P, E, Doc, Reg |
| UJ-12 Account deletion and export | F, I, D, S, R, P, E, Doc, Reg |
| AP Payment gateway combo | F, I, D, S, R, P, E, Doc, Reg |
| AT Trust and safety (shagun safeguards, limits, risk) | F, I, D, S, R, P, E, Doc, Reg |
| AU Login and bot protection | F, I, D, S, R, P, E, Doc, Reg |
| AE Experience, localisation, link lifetime, AI crawlers | F, I, D, S, R, P, E, Doc, Reg |

## UJ-01 Discover and buy a template

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A01-01 | F | Browse, then filter by event type, language, price range and style; search "haldi" | Results match the filters; zero-result state is shown with a suggestion |
| A01-02 | F | Template detail: animated live preview, mobile/desktop toggle | Preview uses `template-runtime` (same renderer as the guest page); toggle switches viewport without reload |
| A01-03 | F/D | Displayed price: base, sale and strike-through | Strike-through reference = lowest price of the previous 30 days from price-version history (ADR-008 §5); GST-inclusive total shown before payment |
| A01-04 | F | Apply a valid coupon, an expired coupon, a coupon over its per-user limit, and a coupon below the minimum order | Valid: discount computed server-side and shown. Each invalid case returns a specific error code and leaves the total unchanged. |
| A01-05 | I | Checkout in the Cashfree sandbox (UPI, card), then the capture webhook; repeat on Razorpay test mode | Order becomes PAID only after the verified webhook or a server fetch. Entitlement granted, ledger journal balanced (Σ DR = Σ CR), GST invoice generated with buyer state. |
| A01-06 | D | Capture webhook delivered twice, out of order (paid-before-captured), and with an amount mismatch, on each gateway adapter | One entitlement and one journal. A mismatched amount goes to quarantine with a finance task, not to PAID. |
| A01-07 | S | Tamper the client: change the price or coupon in the request body; replay another user's order ID | Server ignores client prices (quote from DB). Replay gives 403/404 with no state change. |
| A01-08 | S | Production build with sandbox flag or sandbox gateway credentials set | App refuses to start |
| A01-09 | E | Gateway timeout during order creation; user closes checkout; double-click Pay | Friendly retry. Order stays PENDING_PAYMENT then EXPIRED. The idempotency key prevents a second order. |
| A01-10 | R | Marketplace at 320 / 390 / 768 / 1440 / 2560 px | No horizontal scroll; filter drawer usable by touch and keyboard |
| A01-11 | P | Marketplace and detail LCP / INP / CLS on mid-range Android over 4G | NFR-PF-03 met (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1); quote API p95 ≤ 300 ms |
| A01-12 | Doc | Refund policy, entity details and grievance officer visible at checkout | Links present; checkout has no pre-ticked add-ons and no fake urgency |
| A01-13 | Reg | Full checkout regression suite on each active gateway sandbox | Green on Cashfree and Razorpay (and PayU if enabled) |

## UJ-02 Customize, preview, publish, co-hosts

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A02-01 | F | Edit title, hosts, date/time with timezone, venue, Maps link, RSVP settings, message | Preview updates within NFR-LT-07 (p95 ≤ 300 ms) without page reload |
| A02-02 | F | Autosave, close the tab, reopen | Draft restored; the "saved" indicator was accurate |
| A02-03 | D | Edit a **published** invitation | Edits stay in the draft. Guests keep seeing the pinned published version until republish. |
| A02-04 | D | Version history: publish v1, edit, publish v2, restore v1 | v3 is created equal to v1; links pinned to v2 keep v2 until the host republishes |
| A02-05 | D | Two tabs editing the same draft | Second save gets a version conflict (optimistic concurrency) with a merge prompt; no silent overwrite |
| A02-06 | S | Open `/studio/{eventId}` for another user's event; PATCH another event's draft | 404/403. The URL's event is always the event opened and saved. |
| A02-07 | S | Enter `javascript:alert(1)` as the Maps URL; `<img onerror>` in the message | Rejected (`https:` only) or rendered as inert text |
| A02-08 | E | API down during autosave | Local draft kept and a retry banner shown; no data loss when the connection returns |
| A02-09 | R | Studio on 390 px phone and 768 px tablet | All controls reachable; preview toggles between phone and desktop frames |
| A02-10 | P | Studio interaction INP on a mid-range laptop | ≤ 200 ms |
| A02-11 | Doc | Module README and contract for customization, plus changelog entry | Present and current |
| A02-12 | F | Host invites a co-host by email with scoped permissions (view guests, edit guests, edit content) (A-01, L-20) | The co-host sees and does only what the scopes allow; the host can change or remove scopes at any time |
| A02-13 | S | A co-host without "edit content" PATCHes the draft; a co-host tries billing, the shagun UPI ID, deleting the event or adding co-hosts | Denied (403) unless the scope grants it; every attempt audit-logged |
| A02-14 | D | Host and co-host edit the same draft at the same time | Version conflict with a merge prompt (FR-CUST-09); no silent overwrite; the audit log shows who saved what |
| A02-15 | F | Host changes the template's music from the copyright-free library (L-5) | Preview and guest page use the chosen track; the template default is restored on "reset" |
| A02-16 | I / Reg | Publish events reach links, the guest runtime and analytics; co-host actions reach the audit log; customization regression suite | Pass |

## UJ-03 Guest import (CSV / XLSX), functions and transliteration

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A03-01 | F | Import 50-row CSV with a header-mapping step | 50 rows staged in `import_rows`; nothing written to guests before approval |
| A03-02 | F/D | File with invalid numbers (9 digits, letters), duplicates inside the file, duplicates against existing guests, numbers with `+91`, `0` and spaces | All valid numbers normalised to E.164 (libphonenumber). Invalid numbers and duplicates are reported per row. **R1 exit 1.** |
| A03-03 | D | Approve with merges | One transaction. Unique `(event_id, phone_e164)` holds. A partial failure rolls back everything. |
| A03-04 | D | Two concurrent imports pushing past the guest cap or entitlement | Cap never exceeded; the second import gets a clear error |
| A03-05 | S | Names starting with `=`, `+`, `-`, `@`, then CSV export | Exported cells are neutralised |
| A03-06 | S | Upload a 50 MB file, a renamed executable, an XLSX with macros, a zip bomb | Rejected by size, type and magic-byte checks; no worker crash |
| A03-07 | E | Malformed CSV (quotes, embedded commas, BOM, UTF-16), empty file, header-only file | Parsed correctly or rejected with a row-level message |
| A03-08 | P | Import 1,000 rows | Staged in < 30 s (NFR-LT-08) |
| A03-09 | R | Review grid on 390 px | Rows editable; bulk actions reachable |
| A03-10 | Doc | Host attestation text shown before import (ADR-009) | Shown, and its version is stored with the batch |
| A03-11 | F | Multi-ceremony (L-2): event with mehendi, sangeet, wedding and reception; host ticks functions per guest in the grid, in bulk, and through a `functions` CSV column | Each guest's invited functions are stored; the guest list filters by function; counts per function are correct |
| A03-12 | F | Transliteration (L-3): Latin names imported into an invitation set to Hindi, Marathi, Gujarati, Bengali, Tamil and Telugu | Each name is shown in the invitation's script; the host can correct any name; the correction is used on the page and in the preview card and is never overwritten by a later job |
| A03-13 | E | AI provider unavailable during transliteration | Names show as typed; transliteration retries in the background; import, links and sending are never blocked |
| A03-14 | S | Inspect transliteration calls | Only the name and target script go to the AI gateway (no phone, no event details); logs hold no names |
| A03-15 | I / Reg | Function ticks and transliterated names flow to links, preview cards and guest-view; import regression suite | Pass |

## UJ-04 Personal links, sending, reminders, revoke and regenerate

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A04-01 | F | Generate links for 50 guests | 50 unique `https://invite.invitationhub.store/{event-slug}/{token}` URLs (and working `/i/{token}` aliases), each pinned to the published version; no guest name in any URL. **R1 exit 1.** |
| A04-02 | F | Per-guest share: WhatsApp tap, copy link, QR, native share | WhatsApp opens with a prefilled message containing that guest's link; the status becomes "host marked sent". **R1 exit 2.** |
| A04-03 | F | Revoke guest A; regenerate guest B | A's old URL shows the friendly "no longer valid" page (never a raw 404); B's old URL shows "replaced, contact host"; B's new URL works. **R1 exit 4.** |
| A04-04 | D | Rename the event slug after sending | All links still resolve (the token is the identity) |
| A04-06 | S | Brute-force 10,000 random tokens from one IP and from a rotating `X-Forwarded-For` | Rate-limited by trusted IP; uniform responses and timing; enumeration alert fires |
| A04-07 | S | Guest page headers | `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, `frame-ancestors 'none'`; no cookies set on `invite.` (the host viewer hint, set on `invitationhub.store`, is the only cookie the page may receive, L-27); the token never appears in analytics, logs or OG tags |
| A04-10 | S | A guest link opened with a forged, expired or copied host viewer hint (L-27) | The page shows the guest view; the hint grants nothing (no photo, no download, no host data); the forgery is logged |
| A04-11 | F | The same guest link opened by the signed-in host (viewer hint present) and in a private window (L-27) | Host: the gallery shows the locked view (count, price tag, download control); private window: the normal guest view; the cached page shell is the same for both |
| A04-10 | P | Link-preview crawler fetch of a per-guest URL | Initial HTML includes OG tags (with the transliterated first name where set); response < 1 s; the guest is not marked OPENED |
| A04-11 | R | Send queue on 390 px | One-thumb operation |
| A04-12 | Doc | ADR-002 link-format statement is in the public help article | Present |
| A04-13 | F | Tap queue for WhatsApp (L-7): host taps "next" through 50 guests | Each tap opens WhatsApp for that guest with their personal link and message; progress is saved; ≤ 2 taps per guest |
| A04-14 | F | Tap queue for Instagram DM and Messenger | The guest's personal link and message are copied and the app opens at the guest's handle where known (prefill where the app supports it); progress is saved |
| A04-15 | F | Email auto-send to 40 guests with email addresses | The platform sends each guest one email with only their own link, from the invitation sending subdomain; delivery, bounce and complaint statuses are shown |
| A04-16 | S | Inspect every sending path | The platform never sends from, or automates, a host's personal WhatsApp, Instagram or Facebook account; only user-initiated deep links (code review + network trace) |
| A04-17 | F | RSVP reminders (A-02, L-20): host (or admin default) sets a reminder schedule | Reminder list = invited guests without an RSVP; reminders go through the tap queue or email auto-send; a guest drops off the list as soon as they RSVP |
| A04-18 | D | Reminder runs overlapping, near the RSVP deadline and the link lifetime | No duplicate reminder per run; none after the deadline or after the link becomes the promo page |
| A04-19 | E | Email provider down during auto-send | Emails queued with retries; the host sees "queued"; the tap queue keeps working |
| A04-20 | I / Reg | Sending events reach analytics and the host dashboard; existing share flows | Counts match; regression suite green |

## UJ-05 Guest opens the link → RSVP / blessing / shagun / thank-you (inside an in-app browser)

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A05-01 | F | Open inside WhatsApp (Android and iOS), Instagram and Facebook in-app browsers | Guest name, greeting, invited ceremonies, event details; no login. **R1 exit 3.** |
| A05-02 | F | RSVP yes / no / maybe with a note; then edit the RSVP | Saved; host sees the update; edit before the deadline is allowed, after the deadline is blocked with a message |
| A05-03 | F | Blessing message with display choice (public, host-only, anonymous) | Respected on the event page after host moderation |
| A05-04 | D | RSVP via a public link using another guest's phone number | Cannot overwrite an existing guest's RSVP; open-RSVP creation only if the host enabled it |
| A05-05 | S | Guest-view JSON for token A must not expose other guests or PII beyond A's own display data | Verified by schema snapshot |
| A05-06 | E | Guest-view API returns 5xx or times out | Shell renders the generic greeting; RSVP retries; no blank screen |
| A05-07 | E | WebGL unavailable or context lost; reduced-motion on | 2D/static tier renders the same content (NFR-FT-06) |
| A05-08 | P | Low-end Android in WhatsApp WebView on 4G | LCP ≤ 2.5 s, 2D JS ≤ 150 KB gz (NFR-PF-01/05), ≥ 95% frames on time while scrolling (NFR-FT-01) |
| A05-09 | R | 320-430 px widths, very long names (80 chars), names in all 7 launch-language scripts and emoji | No overflow, no clipped text, fallback fonts render |
| A05-10 | Doc | Footer of the guest page (ADR-009) | Privacy notice link, report link and grievance-officer link present; consent text for platform messages is versioned |
| A05-11 | F | Multi-ceremony composition (L-2): guest invited to wedding + reception only; another guest to all four functions | Each guest sees only their functions' template sections, including animated and 3D sections; RSVP is offered per invited function only |
| A05-12 | S | Capture every response for the wedding-only guest (HAR) | No data or asset for excluded functions (venue, time, text, images, 3D or audio assets, URLs) appears in the shell, guest-view JSON or any fetched asset; the shell is guest-agnostic |
| A05-13 | D | Host removes a function from a guest after links were sent | The next open no longer shows that section or its assets; an RSVP already given for it is kept for the host, flagged, and not shown to the guest |
| A05-14 | F | Music and mute (L-5) | Music starts only after a tap (autoplay policy); a mute button sits in a bottom corner on every guest page; mute holds for the visit |
| A05-15 | F | Thank-you and memories (L-4): after the event, guest G1 sent shagun, G2 uploaded a photo, G3 liked a photo, G4 only opened | G1-G3 see the thank-you and memories on the page; G4 sees none |
| A05-16 | D | Message consent: G1 ticked email consent, G2 ticked none | G1 gets one thank-you email; G2 gets the page only; no message is ever sent without consent; one dispatch per guest. (A WhatsApp thank-you needs the platform WhatsApp API, a later option; it is tested when that flag exists.) |
| A05-17 | S | G4's token calls the thank-you and memories endpoints | Nothing returned; no other guest's photos or names leak |
| A05-18 | P | Burst of 300 opens in 2 minutes with per-guest composition on the near-free VM | NFR-LT-01/02 met; shell cache hit ≥ 95% (composition does not split the shell cache) |
| A05-19 | I / Reg | RSVPs, shagun declarations and thank-you dispatches reach the host dashboard, analytics and notifications; guest-path regression suite | Pass |

## UJ-06 Photo upload, scan, report and hide

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A06-01 | F | Guest uploads 5 photos (JPEG, PNG, HEIC) where the host allows uploads | Each photo is scanned before it is accepted; accepted photos appear in the gallery at once with no host approval (L-28); each is compressed lightly and only the compressed photo is stored (L-24); EXIF GPS stripped |
| A06-02 | F/S | Upload images from the licensed moderation test corpus (nudity, violence) (L-19) | Rejected at upload with "this content violates the rules and cannot be shared"; nothing leaves quarantine; a `moderation_scans` row records the category; the host is not shown the image |
| A06-03 | S | Upload a PDF, APK, SVG, HTML renamed to `.jpg`, and a polyglot file | Rejected by the magic-byte check; only verified images are ever accepted |
| A06-04 | F | Guest reports a published photo (Turnstile-protected form) | With the default setting the photo is hidden at once pending review, enters the moderation queue with its IT Rules timer, and the reporter gets an acknowledgement |
| A06-05 | I | Admin switches "hide reported photos pending review" off, then a photo is reported | The photo stays visible and is queued; the setting applies live without a deploy and is audited |
| A06-06 | D | Admin removes one reported photo and restores another | Removed: moved to the 180-day preservation vault, vault access logged, no hard delete before 180 days. Restored: visible again. Reporter and uploader notified. |
| A06-07 | S | CSAM path, using the hash-list provider's **test vectors only** (never real material) | Blocked, never shown to anyone including the host, preserved, P1 alert (AL-24); the uploader is flagged for admin action |
| A06-08 | E | Image classifier unavailable | Uploads fail closed with "try again later"; nothing is published unscanned; reports are still accepted |
| A06-09 | P | 50 concurrent guest uploads during a guest burst on the near-free VM | Scans and derivatives finish within the NFR-LT-08 job SLA; guest-view p95 stays ≤ 150 ms (worker CPU cap holds) |
| A06-10 | R / Doc / Reg | Upload and report flows at 320-430 px inside WebViews; content policy and grievance officer linked; runbook RB-15 present; gallery regression | Pass |
| A06-11 | F | A photo passes the scan; its uploader deletes it; the host removes another (L-28) | The photo shows in the guest gallery at once, with no approval step; the deleted photo leaves the gallery and future exports (BR-63); the host's removal is audited |
| A06-12 | F/R | Guests add 12 photos within the coalescing window; the host allowed in-app, email and web push (L-26, L-30) | One notice per channel for the window, with truthful wording; the in-app badge counts the photos; web push asks for permission only after the host's tap, and on iPhone only from the Home Screen app; a channel the host turned off gets nothing |

## UJ-07 Host buys photo downloads

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A07-01 | F | Host opens the locked gallery view of an event with 300 photos and chooses "Download" (one flat price per event, OD-08; "selected photos" is not offered at launch) | Server quote: the event's flat price (admin-set, OD-08a) plus any toolkit offer, GST-inclusive; payment on the active gateway; verified webhook → purchase PAID; `MEDIA_DOWNLOAD` entitlement granted; export job starts; the host gets a time-limited link whose expiry is the admin setting (FR-DL-03) |
| A07-02 | I | A referred host buys a download; an unreferred host buys another | Ledger: 100% platform revenue on stream `photos` (J-01); commission accrual only for the referred host (J-02, BR-56, OD-09); GST invoice issued automatically within 5 min (FR-PAY-08) |
| A07-03 | D | A photo is removed after purchase but before export (UJ-07.F2) | Excluded from the zip; the purchase item row stays; no partial refund; the host sees which photo was excluded |
| A07-04 | S | A guest token, a co-host without `gallery.moderate` and a second host try the download link; the link is reused after expiry; the signed URL is tampered with | Every attempt denied; no stored photo leaves; each issue is logged in `media_access_log` with `purchase_id` |
| A07-05 | R | Locked gallery view, price tag and the download flow at 320-430 px inside WhatsApp and Instagram WebViews (L-25) | Locked view and purchase control render; checkout completes in the in-app browser or hands off cleanly |
| A07-06 | P | 20 concurrent export jobs of 300 photos each on the near-free VM | Jobs finish within the NFR-LT-08 job SLA; guest-view p95 stays ≤ 150 ms; the worker CPU cap holds |
| A07-07 | E | Export job fails twice (UJ-07.F1); the gateway webhook arrives twice; a refund is requested (UJ-07.F3) | Retried and the host notified, never charged twice; the duplicate webhook is ignored (ADR-007); refund on the original gateway with ledger reversal and commission reversal if unpaid (BR-32) |
| A07-08 | Doc | Download pricing copy, the GST invoice template and the UJ-07 help text match the decided OD-08 model and OD-08a | Reviewed and signed off |
| A07-09 | Reg | Download purchase, export and refund flows in the regression pack on every gateway sandbox | Pass |

## UJ-08 Influencer signup, verification and payouts

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A08-01 | F | Anyone signs up on `partners.invitationhub.site` with email, optionally adding Instagram, Facebook, YouTube or other handles (L-14) | Account created in seconds with no KYC; promo code and referral link shown immediately |
| A08-02 | I | A host arrives through the referral link, or uses the promo code, and buys a template and a photo download | Attribution recorded; commission at the influencer's versioned rate recorded in the ledger at capture as PENDING; nothing split at payment time; a non-referred host's purchase creates no commission |
| A08-03 | F | First payout request: influencer enters PAN + bank account (or UPI ID) (L-12) | Automatic checks run: PAN check, bank/UPI name check, PAN-bank name match, duplicate PAN or bank, self-referral. Names match and checks pass → `AUTO_APPROVED`. |
| A08-04 | F | PAN name differs from the bank account holder's name | Status `MISMATCH`; the case appears in the separate admin Mismatch tab with signup and verification details and contact information; payout held |
| A08-05 | S | Evidence storage and display | Results, gateway reference IDs and timestamps stored encrypted; the PAN is shown masked everywhere, including the admin portal; every view is audit-logged |
| A08-06 | D | Self-referral (own code, same PAN or payment instrument) and the same PAN on two accounts | Commission not payable; flagged in the Risk and Mismatch views; no auto-approval |
| A08-07 | D | Payout with the admin-set ₹5 transfer fee and 2% TDS (L-13) | Statement shows gross, TDS, transfer fee and net; the fee is deducted from the influencer's payout; ledger balances |
| A08-08 | F | Payout mode MANUAL (OD-09a): admin opens the proof bundle and approves | The bundle shows the captured and reconciled payment, settlement IDs, refund window passed, no chargeback, valid attribution, fraud results, PAN and bank verification and TDS; maker-checker above the threshold |
| A08-09 | F | Payout mode AUTO | Eligible payouts run automatically only when every proof check passes; a failing check holds the payout with its reason; the admin can still open and cross-verify every bundle |
| A08-10 | S | Switch AUTO ↔ MANUAL; a `support` user tries the same | Admin only, maker-checker, audited; others denied |
| A08-11 | E | Payout provider fails mid-batch; a refund arrives after the commission was approved | Payout retried idempotently, never paid twice; the refund reverses the commission before payout, or creates a recovery entry after |
| A08-12 | P / R / Doc / Reg | Influencer dashboard API p95 ≤ 300 ms; partners portal at 390 px; ASCI disclosure helper and affiliate terms published; commission regression | Pass |

## UJ-09 Admin template publish workflow and system-run QA

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A09-01 | F | Upload a template package; validate; QA; approve; canary; publish | The template appears in the catalogue only after approval; canary limited to the configured share |
| A09-02 | D | Edit a published template version | Not allowed; a new version is created; events stay pinned (ADR-003) |
| A09-03 | D | Missing licence reference for a font or music asset | Publish blocked by the automatic licence check (MR-10, L-5) |
| A09-04 | S | `template_designer` tries to publish; `marketing` tries to upload | Denied per role matrix; the attempt is audit-logged |
| A09-05 | S | Package containing script tags or external URLs in assets | Rejected by the validator |
| A09-06 | E | Rollback a bad publish | Previous version restored as default; affected events listed (runbook RB-07) |
| A09-07 | P | Template over its performance budget | Publish blocked by the QA budget step |
| A09-08 | R | Admin workflow at 1280 and 1920 px | Usable (desktop-first; 768 px is functional) |
| A09-09 | Doc / Reg | Template authoring guide current; pilot templates still render | Pass |
| A09-10 | I | Publish event invalidates catalogue cache and sitemap | Visible on the website within 60 s |
| A09-11 | F | Template QA is system-run (L-6): submit a package | QA starts automatically, without anyone triggering it, and covers devices, WhatsApp/Instagram/Facebook/Telegram in-app browser profiles, the 7 languages, long and short names, slow network, every function combination, and size and speed budgets |
| A09-12 | F | Package with seeded defects: Tamil 80-character name overflows, a function section leaks when excluded, 3D asset over budget, music without licence | The defect report lists each defect with its matrix cell, screenshot, rule and severity; the publish button is disabled |
| A09-13 | D | Fix and resubmit | A new QA run is linked to the new version; publishing is allowed only when no blocking defect remains |
| A09-14 | S | Admin publishes a failed version through the API | Rejected by the server-side gate and audited |

## UJ-10 Admin pricing toolkit and coupon change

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
| A10-09 | F | Pricing toolkit (L-8): MRP with strike-through, % and flat discounts, coupon, promo code, flash or festival sale with countdown, early-bird with a scheduled price rise, bundle, first-purchase offer, referral and influencer codes, limited quantity (100), region and language pricing | Each mechanic applies server-side by its rules; the quote shows the breakdown; stacking follows the documented precedence |
| A10-10 | D | Strike-through guardrail: admin enters an MRP higher than any real price in the last 30 days | The strike-through shown is the lowest real price of the last 30 days, or none; an invented reference price cannot be displayed |
| A10-11 | D | Countdown guardrail: reload, new session, new device, after the end time | The countdown ends at the configured real end time and never resets; after it ends the sale price is gone |
| A10-12 | D | Limited-quantity guardrail: 150 concurrent buyers for 100 units; "only N left" display | Displayed stock equals real remaining stock; exactly 100 sold |
| A10-13 | S | Try to create a resetting timer, a fake stock counter or a fake reference price through the UI and the API | No such option exists; the API rejects the fields |

## UJ-11 Feature flag rollout and rollback

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A11-01 | F | Roll out the `3d_hero` flag to 10% of anonymous visitors, then 50%, then roll back | Assignment stable per visitor hash; rollback publishes the previous version |
| A11-02 | I | Flag change propagation | ≤ 60 s to all API instances (NFR-OP-04) |
| A11-03 | E | Valkey or flag store unavailable | Last-known-good values used; no crash |
| A11-04 | S | Non-admin flag change attempt | Denied; audit entry |
| A11-05 | D | Toggling a kill switch (payments) during an in-flight checkout | In-flight webhooks still processed; no orphaned payment |
| A11-06 | P / R / Doc / Reg | Evaluation latency < 1 ms in-process; flag UI usable; flag registry documented; old flags removed per removal ticket | Pass |

## UJ-12 Account deletion and data export

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| A12-01 | F | Host requests export, then deletion | Export delivered as a signed, expiring URL; deletion after the grace period |
| A12-02 | D | Deleting a host with paid orders | Personal data removed or minimised; financial records retained per ADR-009 with pseudonymised references; ledger still balances |
| A12-04 | S | Deletion request from another session; export link reused after expiry | Re-authentication required; expired link returns 410 |
| A12-05 | E | Deletion worker fails midway | Resumes idempotently; no half-deleted account visible |
| A12-06 | P / R / Doc / Reg / I | Export of a host with 50 events in < 10 min; flow on mobile; DPDP notice text versioned; retention job report; events propagate to all modules | Pass |

## AP Payment gateway combo (OD-23, owner rule R-2)

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| AP-01 | F | Admin (maker) moves UPI from Cashfree to Razorpay; a checker approves in one click | New UPI checkouts use Razorpay within 60 s; cards stay on Cashfree (per-method routing); no restart or downtime; audit entry with maker, checker, before and after |
| AP-02 | I | The Cashfree sandbox (or stub) degrades past the health threshold during checkouts | Automatic failover to the next healthy gateway for that method; AL-21 and AL-22 fire; orders created before the failover complete on their original gateway |
| AP-03 | D | Refund and dispute on an order captured on Cashfree after the switch to Razorpay | Executed on Cashfree (original gateway); journals balance; per-gateway reconciliation clean |
| AP-04 | D | One order captured on both gateways (retry after a failover), plus duplicate and late webhooks | One PAID transition, one entitlement, one journal; the second capture is refunded automatically or queued for finance |
| AP-05 | S | Switch without a checker; `support` tries to switch; one admin uses the kill switch | Switch needs maker-checker; support denied; the kill switch works for one authorised admin, alerts, and creates a review task due within 24 h |
| AP-06 | E | Kill switch on during a checkout | Checkout shows "try again later"; invitations, RSVP, gallery and shagun are unaffected; in-flight webhooks still processed |
| AP-07 | Doc | Gateway configuration and runbook | Provider configs show Cashfree primary, Razorpay warm, PayU disabled unless a signed 0% quote is recorded; RB-13 present and rehearsed |
| AP-08 | P / R / Reg | Routing adds ≤ 5 ms to order creation (p95 ≤ 400 ms still met); admin gateway page at 1280 px; checkout suites pass on each gateway | Pass |

## AT Trust and safety: shagun safeguards, soft limits, risk scoring

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| AT-01 | F | Host adds a UPI ID for shagun | The payee name is verified through the provider; the guest page shows "goes to: {name}, verified"; an unverified ID is never shown to guests |
| AT-02 | S | Host changes the UPI ID | Step-up re-authentication required; a 24 h cooling period starts; alerts go to the host's email and in-app; the new ID reaches guests only after the cooling period; the alert lets the host cancel the change |
| AT-03 | D | Host enables shagun on a brand-new event | The admin-set gifting cool-down applies before the shagun section appears |
| AT-04 | D | Guest declares a ₹1,101 shagun with a blessing; host confirms it | Stored in the shagun ledger as guest-declared and host-confirmed; no fee, no journal; the network trace shows no platform payment endpoint (OD-04) |
| AT-05 | F | Soft limits (L-17): a genuine host sends 500 links in 10 minutes through the tap queue | Never blocked or delayed; the risk score may rise; the admin is alerted only above the admin-set threshold |
| AT-06 | S | Bot-like speed: 50 link generations or RSVPs per second from one session | Blocked at once (the only automatic block); the event stays live |
| AT-07 | F / I | Risk scoring (L-18): new account, event named after a bank, UPI-name mismatch, external links, reports | High score with each signal shown as evidence in the Risk tab; AL-23 fires; deep-investigation analytics show related accounts |
| AT-08 | S | Admin one-click stop from the Risk tab; a `marketing` user tries | The admin stop suspends the event through `events.suspend` with a reason, audited; guest pages show the safety notice (never a raw 404); others denied |
| AT-09 | D | Every risk signal at its maximum | No automatic stop and no link delay: the event state changes only on a staff action (assert no `events.suspend` without a staff actor) |
| AT-10 | S | External links in invitation text: allow-listed, not listed, known-malicious | Allow-listed links work; others are removed or shown as plain text; the safety-check result is logged |
| AT-11 | F | Report button on an invitation page | Report accepted (Turnstile), timer started, evidence preserved; no automatic stop |
| AT-12 | E / P / R / Doc / Reg | Risk service down: links, sending and RSVP unaffected (scoring never blocks); scoring adds ≤ 10 ms to link generation; Risk and Mismatch tabs at 1280 px; RB-14 present; existing suites green | Pass |

## AU Login and bot protection (L-15, L-16, ADR-014 Amendment 2)

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| AU-01 | F | Host signs up and logs in with email + password, and with a magic link | Works; no phone number requested |
| AU-02 | F | Host logs in with Facebook in desktop Chrome, Android Chrome and iOS Safari | Account created or linked; the host lands in the dashboard |
| AU-03 | E | "Continue with Facebook" inside WhatsApp, Instagram and Facebook in-app browsers | Either works, or shows "open in browser" with a working hand-off; email login always works inside the WebView |
| AU-04 | F | Login options at launch | Phone OTP and Google sign-in are not shown (admin toggles, off); switching Google on in admin shows it without a deploy (staging) |
| AU-05 | S | Turnstile on signup, login, RSVP and report forms: missing, reused or foreign-sitekey token | Server-side verification rejects; the form is not processed |
| AU-06 | R | Turnstile inside WhatsApp, Instagram, Facebook, Messenger and Telegram WebViews on D1, D2 and D4 | Real users complete RSVP and report with no visible failure; failure rate < 1% (RUM, AL-32) |
| AU-07 | S | Staff portal | Staff MFA still mandatory; Facebook login not offered on `admin.invitationhub.site` |
| AU-08 | D | A Facebook account whose email matches an existing email-login account | Linked only after the email is verified; no takeover through an unverified email |
| AU-09 | I / P / Doc / Reg | Facebook outage leaves email login working; RSVP server time within NFR-LT-03 with Turnstile; privacy notice covers Facebook data; auth regression | Pass |

## AE Experience, localisation, link lifetime and AI crawlers

| ID | Type | Test case | Pass criteria |
|---|---|---|---|
| AE-01 | F | Language switcher (OD-10a) on marketing pages, marketplace, dashboard, studio and guest pages | Visible at all times while scrolling (sticky); one click switches between English, Hindi, Marathi, Gujarati, Bengali, Tamil and Telugu; the choice holds across pages; no cookie is set on `invite.` |
| AE-02 | F | Switcher glow | Glows briefly at the start of a visit, then stops within 5 s (WCAG 2.2.2); no glow with reduced motion |
| AE-03 | I | Admin adds an eighth language as data and changes switcher settings | Appears without a deploy; untranslated strings fall back as configured |
| AE-04 | F | Link lifetime (L-1): event day ends at 23:59 in the event timezone; open at +23 h and at +25 h | +23 h: the invitation. +25 h: the dynamic promotional page (never a raw 404) with benefits, offers and a few-step purchase funnel that carries the referral chain |
| AE-05 | I | Admin changes the link lifetime from 24 h to 48 h | Applies live at request time to existing events, with no backfill or deploy; the +25 h link shows the invitation again; audited |
| AE-06 | F | Admin edits promotional page blocks and their translations | Live without a deploy, per language |
| AE-07 | S | Promotional page and switcher on the guest host | No cookies; no token or guest data in promo URLs, analytics or OG tags |
| AE-08 | F | AI-crawler toggle on (L-21): GPTBot, ClaudeBot and PerplexityBot fetch marketing pages, a guest page and the dashboard | Marketing pages allowed (robots.txt, `llms.txt`); guest and app pages blocked (robots, `X-Robots-Tag`, edge rule) |
| AE-09 | D | Toggle off | Marketing pages disallow AI crawlers within 60 s; guest and app pages stay blocked; change audited |
| AE-10 | E | Music file fails to load; promo content missing for a language | Page works without music; promo page falls back to the default language |
| AE-11 | P / R / Doc / Reg | Switcher adds ≤ 5 KB JS and no CLS; music is lazy-loaded outside the 150 KB guest budget; switcher and mute button at 320 px; help article for languages; SEO regression | Pass |

## R1 exit scenarios (Bible §25.2)

These run end to end with production-like configuration (staging, plus the exact near-free VM where stated), and on real devices where stated. All must pass, with evidence attached.

| ID | Scenario | Evidence |
|---|---|---|
| X-1 | A test host buys a template (Cashfree sandbox), customises it, imports **50 guests from CSV** (invalid and duplicate numbers reported), publishes, and generates **50 pinned links** | E2E run + DB assertions + ledger balance query |
| X-2 | Host sends through the WhatsApp tap queue. **The per-guest preview card shows in real WhatsApp** on one Android and one iPhone. | Device screen recordings |
| X-3 | Guests open in **WhatsApp, Instagram and Facebook WebViews** on a **low-end Android** and an **iPhone**: name visible, RSVP submitted without login | Device recordings + RUM traces |
| X-4 | Host sees opens and RSVPs update; **revokes and regenerates** a link; the old link shows the friendly page | E2E run + device check |
| X-5 | **Burst: 300 opens in 2 minutes on the exact near-free VM** within NFR-LT-01/02 with an error rate < 0.1%, plus LT-NF at the design rate (`PERFORMANCE_AND_LOAD_TESTS.md` §3a) | k6 reports |
| X-6 | **Restore drill:** delete a test event, restore by pgBackRest PITR into the recovery environment, verify data; plus a timed full restore on the exact VM | `docs/operations/DRILL_LOG.md` entries |
| X-7 | **Security and privacy review** passed: tokens, uploads, payments, guest data; pen-test critical and high findings closed | Agent 10 sign-off + pen-test report |
