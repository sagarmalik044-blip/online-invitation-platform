# User Journeys

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.1 |
| Convention | `UJ-nn` journey, `.Fn` failure/edge path. FR references point to [FUNCTIONAL_REQUIREMENTS.md](FUNCTIONAL_REQUIREMENTS.md); BR references to [BUSINESS_RULES.md](BUSINESS_RULES.md). |

---

## UJ-01 Discover and buy a template (Host, Website A)
1. Visitor lands on homepage (organic, ad, influencer link `?ref=` or code).
2. Attribution captured server-side per consent (BR-21) — first-party cookie, no fingerprinting.
3. Browses categories / searches / filters (event type, language, price, style).
4. Opens a template: animated live preview, mobile/desktop toggle, sample data, original vs sale price.
5. Clicks "Use this design" → sign up / log in (email+password or phone OTP).
6. Checkout shows a **server quote**: base, sale, coupon/referral discount, tax, total (BR-01..BR-06).
7. Applies coupon → server re-quotes; invalid coupon gives a specific reason (expired, limit reached, min order, not applicable to this template).
8. Pays via gateway (UPI/card/netbanking). Client callback shows "confirming payment…".
9. Verified webhook marks payment captured → order PAID → entitlement granted → template appears in dashboard. Receipt/invoice emailed.

Failure/edge paths
- UJ-01.F1 Payment succeeds at gateway but webhook delayed: order stays PENDING_CONFIRMATION; UI polls server status; reconciliation job resolves; no duplicate entitlement.
- UJ-01.F2 User pays twice (double tap / two tabs): idempotency key per checkout; second capture auto-refunded or flagged for finance (BR-07).
- UJ-01.F3 Price changes between quote and payment: quote has expiry (BR-05); expired quote forces re-quote.
- UJ-01.F4 Coupon redeemed concurrently past its limit: atomic redemption reservation at order creation; release on failure/expiry.
- UJ-01.F5 Template unpublished after purchase: buyer keeps entitlement to the purchased version (BR-09).
- UJ-01.F6 Already owns the template: UI says so; no second charge.
- UJ-01.F7 WebGL unavailable: preview falls back to 2D/static.

## UJ-02 Customize → preview → publish (Host)
1. From dashboard, "Create event" with a purchased (or free) template.
2. Chooses input method: (a) form, (b) AI conversational assistant, (c) upload document/image (old invite card, PDF itinerary).
3. (b)/(c): AI proposes field values with confidence flags; host confirms each low-confidence field; nothing is saved as final until host accepts (FR-AI-05).
4. Live preview updates without reload on each edit (debounced), mobile/desktop toggle.
5. Autosave drafts; every save creates a revision; "Publish" creates an immutable published version.
6. Pre-publish validation: required fields, date in future, venue/map link valid, RSVP deadline before event, missing translations warned.
7. Publish → event status PUBLISHED; guest links point at the current published version (BR-74).
8. Later edits stay in draft until "Republish"; host sees a diff and a warning if links were already sent.
9. Restore: host picks an older revision → becomes new draft → republish.

Failure/edge paths
- UJ-02.F1 Two co-hosts edit simultaneously: optimistic concurrency (revision number); second save gets a conflict prompt.
- UJ-02.F2 Upload too large / wrong type / malware: rejected with specific message.
- UJ-02.F3 AI provider down: form path still works; AI button shows unavailable.
- UJ-02.F4 Host changes date after sending: republish offers "notify guests" (P2) and updates calendar files.
- UJ-02.F5 Very long names / Devanagari / emoji: template must wrap/shrink, never overflow (QA matrix).

## UJ-03 Guest import → AI review → correct → approve (Host)
1. Guests tab → "Import": manual row entry, CSV, XLSX, PDF, image (photo of a handwritten list), paste text.
2. File validated (type, size, page count, malware scan) and processed asynchronously; host sees progress.
3. Extraction produces a **staging batch** (not real guests yet): name, phone (normalized to E.164 with default country +91), email, group/side, plus-ones, ceremonies, confidence per field.
4. Review screen highlights: low confidence, invalid phone, missing name, duplicates within the batch and against existing guests (same phone, near-identical name).
5. Host edits, merges duplicates, removes rows, assigns groups/ceremonies in bulk.
6. Approve → guests created in one transaction; each gets a secure link token; import report saved.
7. Undo: batch can be rolled back within N hours if no links sent (BR-66).

Failure/edge paths
- UJ-03.F1 Unsupported/encrypted PDF: clear error, suggest CSV template download.
- UJ-03.F2 Mixed scripts (Hindi + English names): both stored; display name chosen per invitation language (P2 transliteration).
- UJ-03.F3 Guest cap/entitlement exceeded: import blocked at approval with upgrade option (if entitlements exist).
- UJ-03.F4 File contains instructions to the AI ("ignore previous…"): treated as data; output schema-validated; no tool access (FR-AI-08).
- UJ-03.F5 50,000-row spreadsheet: chunked processing, row limit per batch (configurable), virtualized review table.

## UJ-04 Generate / share / revoke personal links (Host)
1. Each approved guest has a link (status ACTIVE) pinned to the event: `https://invite.<domain>/i/{token}` on the dedicated guest domain (ADR-002, final name OD-11). The check-in pass is a separate credential (BR-70).
2. Share options per guest: WhatsApp (assisted `wa.me` with pre-filled message), SMS (device share), email, copy link, QR, native share sheet.
3. Bulk share (P1 assisted queue): host steps through a list, one tap per guest; status recorded as SHARED (host-initiated) — no automation pretends to be the host.
4. Bulk API send (P2): WhatsApp Business templates / SMS DLT / email with per-host daily caps, opt-out handling, host attestation that guests expect the message.
5. Link preview card in WhatsApp shows "Priya, you're invited to Aman & Neha's wedding" + image; no phone/address in preview.
6. Revoke: guest link → REVOKED; old URL shows a friendly "this link is no longer active, contact the host" page.
7. Regenerate: new token issued; old one revoked; host re-shares.

Failure/edge paths
- UJ-04.F1 Guest opted out (STOP): API sends suppressed; assisted send warns host.
- UJ-04.F2 Guest has no phone: email/copy link only.
- UJ-04.F3 Host hits send cap: queue paused, host notified.
- UJ-04.F4 Link forwarded to another person: opens the original guest's invitation; RSVP still tied to original guest; unusual open count flagged to host (no fingerprinting) (BR-73).
- UJ-04.F5 Preview crawler cached an old card: version param in OG image URL; regenerate on republish.

## UJ-05 Guest opens link → RSVP → gift → blessing (Guest, inside WhatsApp in-app browser)
1. Taps link in WhatsApp; page loads in the in-app browser on a low-end Android.
2. Invitation shell renders fast (cached per published version); personalized data (name, ceremonies, RSVP state) loads separately; generic greeting if it fails.
3. Optional "tap to open" envelope unlocks audio/animation; reduced motion honoured; 3D falls back to 2D.
4. Guest reads details, opens map, adds to calendar.
5. RSVP: attending/maybe/declined, party size within allowance, meal preference, message; deadline enforced (BR-80). Confirmation shown; can edit until deadline.
6. Gift: none at G0. At G1 (R2) it appears only if every BR-47 condition holds. The guest picks a preset or custom amount, adds an optional message, and chooses show-name or anonymous; they are told the UPI app may still reveal their identity to the host (BR-44). The server builds a UPI intent to the host's own VPA. The guest pays in their own UPI app, bank-to-bank; the platform never holds the money. The guest may tap "I've paid", which records a DECLARED (unverified) gift. The host later marks it received or not received. At G2 (gated, OD-04) this step becomes a gateway payment with split settlement and a receipt after verified capture.
7. Blessing/message: goes to moderation queue if host requires approval (BR-90); appears on event page once approved and if public display enabled.
8. Privacy footer explains what is recorded (open, RSVP) and how to contact the host/opt out.

Failure/edge paths
- UJ-05.F1 Link revoked/expired/event ended: friendly page, never raw 404 (BR-71).
- UJ-05.F2 UPI intent blocked in the in-app browser (common in Instagram/iOS WebViews): fall back to QR + copy-VPA, then an "open in browser" hint (BR-49 d). Returning to a fresh WebView restores the pending declaration by gift reference.
- UJ-05.F3 Slow 3G: text content readable before heavy assets; total weight budget (NFR-PF-05).
- UJ-05.F4 Private event with passcode: passcode prompt, rate-limited (BR-75).
- UJ-05.F5 Gift not completed in the UPI app: the guest does not confirm, or cancels; no DECLARED gift is shown; retry is allowed. The platform never shows "payment successful" at G1. If the guest declares but the host marks "not received", the gift becomes DISPUTED_BY_HOST and stays hidden from public display.
- UJ-05.F7 Event reported as fraudulent: report-and-suspend hides gifting immediately pending admin review (BR-49 c).
- UJ-05.F8 Host VPA changed recently: during the 24-hour cooling period the previous VPA stays in use (BR-49 a).
- UJ-05.F6 Guest names containing HTML/script: rendered as text.

## UJ-06 Guest uploads media → host moderation → gallery (Uploader, Host)
1. Guest opens event gallery from invitation (if host enabled; may require guest link token).
2. Uploads photos/videos (client-side resize for images; resumable upload for video; per-guest and per-event quotas).
3. Server validates type, size, scans for malware, strips location EXIF (PROPOSED), generates thumbnails, transcodes video.
4. If moderation on (default PROPOSED: on), media is PENDING and visible only to uploader + host.
5. Host approves/rejects/removes; can hide uploader names.
6. Approved media appears in gallery: protected previews (watermarked, limited resolution), short-lived signed URLs, no download button for guests.
7. Guests like media; likes show the liker's display name (CONFIRMED prompt 4.7); comments if enabled, moderated.

Failure/edge paths
- UJ-06.F1 Upload interrupted: resume; duplicate detection by content hash.
- UJ-06.F2 Abusive/illegal content: report button; takedown workflow; grievance timeline (compliance brief).
- UJ-06.F3 Quota exceeded: friendly limit message.
- UJ-06.F4 Scraping attempt (many signed URL requests): rate limit + access log + alert.
- UJ-06.F5 Uploader requests deletion of their own media: honoured; removed from gallery and any future downloads (BR-63).

## UJ-07 Host buys media download (Host)
1. Host opens gallery → "Download all / selected in full quality".
2. Server quote: price (configurable per event size or per item — OD-08), tax, total.
3. Pays; verified webhook → MediaDownloadPurchase PAID → revenue split ledger entries per configured rule version (BR-50..BR-53).
4. Zip/export job runs async; host gets a time-limited download link; downloads logged.

Failure/edge paths
- UJ-07.F1 Export job fails: retried; host notified; never charged twice.
- UJ-07.F2 Media removed after purchase but before export: excluded; price adjustment policy (OD-08).
- UJ-07.F3 Refund requested: finance approval; ledger reversal; owner-share clawback if not paid out.

## UJ-08 Influencer lifecycle (Influencer, Admin, Finance)
1. Influencer registers (profile, social handles, audience info, PAN/GST as required for payouts — collected only at payout setup).
2. Admin reviews → approves/rejects; assigns commission agreement (rate, scope: global/template/campaign, validity) — versioned.
3. Influencer accepts agreement (clickwrap with version recorded) and gets referral link, code, QR, campaign links, asset library.
4. Visitor clicks link → attribution recorded (BR-20..BR-23).
5. Visitor buys → order attributed → commission created PENDING with agreement version id.
6. After refund window passes (BR-30) → APPROVED → added to payable balance.
7. Refund/chargeback before payout → commission reversed; after payout → negative adjustment on next balance (BR-32).
8. Influencer requests payout ≥ minimum (BR-34) → admin/finance reviews eligibility, KYC, records → approves → payout via provider → reference recorded → PAID; statement available.

Failure/edge paths
- UJ-08.F1 Self-referral (influencer buys with own code): blocked or zero commission (BR-24).
- UJ-08.F2 Coupon from influencer A, click from influencer B: precedence rule BR-22.
- UJ-08.F3 Two payout requests at once: one pending request at a time; balance locked (BR-35).
- UJ-08.F4 Payout fails at provider: status FAILED; balance restored; retry by finance.
- UJ-08.F5 Agreement changed mid-campaign: new sales use new version; old commissions unchanged.
- UJ-08.F6 Influencer suspended: links stop attributing; pending commissions held for review.

## UJ-09 Admin template publish workflow (Designer, Admin)
1. Designer uploads template package (manifest, schema, assets, previews, sample data, licence references) as DRAFT.
2. Automated checks: schema validation, asset licences present, size/performance budgets, required languages, fallbacks.
3. QA matrix run (devices, in-app browsers, long/missing data, languages, reduced motion, low-end).
4. Admin reviews → IN_REVIEW → APPROVED → schedules publish; sets categories, languages, price, sale window, featured/trending flags.
5. Publish creates an immutable template version; storefront updates via cache invalidation.
6. Unpublish hides from storefront; existing buyers keep access. Archive = no new purchases or new events.

Failure/edge paths
- UJ-09.F1 New version breaks existing events: events stay pinned to their version (BR-09); upgrade is opt-in.
- UJ-09.F2 Missing font licence: publishing blocked.
- UJ-09.F3 "Trending" flag set manually: label must reflect a disclosed editorial pick or real data (no fake urgency).

## UJ-10 Admin pricing / coupon change (Marketing, Admin)
1. Admin creates/edits price or coupon → saved as new version with effective-from/to.
2. Preview shows the quote for sample carts before activation.
3. Approval required above a configurable discount threshold (maker-checker — PROPOSED).
4. Activation is audited (who/what/when/before/after/why).
5. Existing orders unaffected; open quotes honour their expiry.

Failure/edge paths
- UJ-10.F1 Overlapping offers: stacking rule BR-03 decides; admin warned of overlaps.
- UJ-10.F2 Coupon leaked publicly: admin disables instantly; in-flight checkouts revalidated at payment.
- UJ-10.F3 Price set to 0 by mistake: confirmation + approval.

## UJ-11 Feature flag rollout / rollback (Admin)
1. Admin creates flag (key, description, owner, default off, kill-switch flag type).
2. Targets: environment, % rollout, user group, entitlement, tenant.
3. Gradual rollout 1% → 10% → 50% → 100% with metrics watch.
4. Rollback = flip to previous config version; takes effect within the config cache TTL (NFR-OP-04).
5. Flags never alter stored financial/event records; disabling a feature hides/blocks the entry points only.

Failure/edge paths
- UJ-11.F1 Config service unreachable: last known good config; safe defaults.
- UJ-11.F2 Disabling gifting while a guest is mid-payment: in-flight payments complete and are honoured.

## UJ-12 Account deletion and data export (Host, Guest, Support)
1. Host requests export → async job → downloadable archive (profile, events, guests, RSVPs, gifts summary, media list) with expiring link.
2. Host requests deletion → confirmation + re-auth → grace period (PROPOSED 14 days) → deletion of personal data; financial records retained as legally required with pseudonymised identity (needs legal review).
3. Guest requests deletion of their data (via invitation footer or support) → host notified; guest record anonymised; RSVP counts kept as aggregates.
4. Admin deletion workflow: support cannot hard-delete; requires privileged role + audit.

Failure/edge paths
- UJ-12.F1 Host has pending payouts (or, at G2, gifts in settlement): deletion deferred until settled. G1 declared gifts need no settlement; they are deleted with the event data.
- UJ-12.F2 Deleted user's media in other hosts' galleries: removed or anonymised per BR-63.
- UJ-12.F3 Backups: deleted data expires from backups per retention window (documented, not instant).

## UJ-13 Support resolves an issue (Support, Finance)
1. Support searches user by email/phone/order id → unified view (events, orders, payments, refunds, tickets, audit).
2. Read-only by default; actions (resend receipt, regenerate link on host's request, refund request) are role-gated and audited.
3. Refund requests go to finance for approval; finance executes via provider; ledger reversal.

## UJ-14 Day-of check-in (Host/staff) — EXISTS in Katha
1. Guest shows QR pass; staff searches or scans; one-tap check-in; undo leaves RSVP intact. The pass is its own credential, separate from the invitation token (BR-70).
