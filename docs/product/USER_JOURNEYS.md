# User Journeys

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.2 (T-029: aligned with owner decisions, 2026-11-10). T-037 (2026-11-13): photo-gallery decisions L-24..L-30 propagated (UJ-06, UJ-07, UJ-15) |
| Convention | `UJ-nn` journey, `.Fn` failure/edge path. FR references point to [FUNCTIONAL_REQUIREMENTS.md](FUNCTIONAL_REQUIREMENTS.md); BR references to [BUSINESS_RULES.md](BUSINESS_RULES.md). IDs are stable; new journeys are appended. |
| Hosts | Host and visitor journeys run on `invitationhub.store`; guest journeys on `invite.invitationhub.store`; staff on `admin.invitationhub.site`; influencers on `partners.invitationhub.site`. |

---

## UJ-01 Discover and buy a template (Host, Website A)
1. Visitor lands on the homepage (organic, AI-search answer, ad, influencer link or code, or a promo page reached from an expired invitation).
2. Attribution captured server-side per consent (BR-21) — first-party cookie, no fingerprinting.
3. Browses categories / searches / filters (event type, language, price, style). The sticky language switcher changes the UI language in one click.
4. Opens a template: animated live preview with music, mobile/desktop toggle, sample data, current price and a strike-through only when it is the lowest real price of the last 30 days (BR-101); any countdown or "limited" badge is real (BR-102, BR-103).
5. Clicks "Use this design" → sign up / log in with email (password or magic link) or Facebook; Turnstile runs invisibly (FR-AUTH-11). Google and phone OTP appear only if the admin has switched them on.
6. Checkout shows a **server quote**: base, sale, coupon/referral discount, tax, total (BR-01..BR-06).
7. Applies coupon → server re-quotes; invalid coupon gives a specific reason (expired, limit reached, min order, not applicable to this template).
8. Pays through the active gateway route (Cashfree primary; Razorpay or PayU per routing, BR-150..152) by UPI, card or netbanking. Client callback shows "confirming payment…".
9. Verified webhook marks payment captured → order PAID → entitlement granted → template appears in dashboard. GST invoice generated and emailed automatically (FR-PAY-08).

Failure/edge paths
- UJ-01.F1 Payment succeeds at gateway but webhook delayed: order stays PENDING_CONFIRMATION; UI polls server status; reconciliation job resolves; no duplicate entitlement.
- UJ-01.F2 User pays twice (double tap / two tabs): idempotency key per checkout; second capture auto-refunded or flagged for finance (BR-07).
- UJ-01.F3 Price changes between quote and payment: quote has expiry (BR-05); expired quote forces re-quote.
- UJ-01.F4 Coupon redeemed concurrently past its limit: atomic redemption reservation at order creation; release on failure/expiry.
- UJ-01.F5 Template unpublished after purchase: buyer keeps entitlement to the purchased version (BR-09).
- UJ-01.F6 Already owns the template: UI says so; no second charge.
- UJ-01.F7 WebGL unavailable: preview falls back to 2D/static.
- UJ-01.F8 Primary gateway unhealthy: new checkouts route to the next healthy gateway automatically; a checkout already in progress stays where it started (UJ-17).
- UJ-01.F9 Facebook returns no email: the user adds and verifies an email before paying (FR-AUTH-09).
- UJ-01.F10 Flash sale ends while the visitor is on the page: the price reverts within 60 s; an existing unexpired quote is honoured (BR-05, BR-102).

## UJ-02 Customize → preview → publish (Host or co-host)
1. From dashboard, "Create event" with a purchased (or free) template.
2. Chooses input method: (a) form, (b) AI conversational assistant, (c) upload document/image (old invite card, PDF itinerary).
3. (b)/(c): AI proposes field values with confidence flags; host confirms each low-confidence field; nothing is saved as final until host accepts (FR-AI-05).
4. Adds functions (e.g. mehendi, sangeet, wedding, reception), each with date, time, venue and its template sections (FR-EVT-03).
5. Uploads photos: each is checked as a real image and scanned at upload; a violating photo is rejected with a clear message (FR-MED-09, FR-MED-11).
6. Picks or changes the music from the copyright-free library, or switches it off (FR-CUST-10).
7. Live preview updates without reload on each edit (debounced), mobile/desktop toggle, per-function preview.
8. Autosave drafts; every save creates a revision; "Publish" creates an immutable published version.
9. Pre-publish validation: required fields, date in future, venue/map link valid, RSVP deadline before the first function, missing translations warned; external links outside the allow-list shown as plain text (FR-CUST-11); for a children's event, the parental-consent tick is required (FR-EVT-09).
10. Publish → event status PUBLISHED; guest links point at the current published version (BR-74). The shagun cool-down clock starts (BR-49 b).
11. Later edits stay in draft until "Republish"; host sees a diff and a warning if links were already sent. Restore: older revision → new draft → republish.

Failure/edge paths
- UJ-02.F1 Two co-hosts edit simultaneously: optimistic concurrency (revision number); second save gets a conflict prompt (FR-CUST-09).
- UJ-02.F2 Upload too large / wrong type / not an image / violating content: rejected with a specific message; nothing stored.
- UJ-02.F3 AI provider down: form path still works; AI button shows unavailable.
- UJ-02.F4 Host changes date after sending: republish offers to prepare an update for the tap queue or email auto-send, and updates calendar files; the link lifetime follows the new date automatically (BR-72).
- UJ-02.F5 Very long names / any of the 7 scripts / emoji: template must wrap or shrink, never overflow (guaranteed by template QA, FR-REN-11).
- UJ-02.F6 Selected music track's licence lapses: replaced by the template default; host notified (FR-MED-10).

## UJ-03 Guest import → AI review → correct → approve (Host)
1. Guests tab → "Import": manual row entry, CSV, XLSX, PDF, image (photo of a handwritten list), paste text.
2. File validated (type, size, page count, malware scan) and processed asynchronously; host sees progress.
3. Extraction produces a **staging batch** (not real guests yet): name, phone (normalized to E.164 with default country +91), email, group, functions, confidence per field.
4. Names are transliterated into the invitation's script; the original is kept (FR-GST-13).
5. Review screen highlights: low confidence, invalid phone, missing name, uncertain transliterations, duplicates within the batch and against existing guests.
6. Host edits, corrects transliterations, merges duplicates, removes rows, ticks functions per guest or in bulk by group (FR-GST-09).
7. Approve → guests created in one transaction; each gets a secure link token; import report saved.
8. Undo: batch can be rolled back within 24 h (admin-changeable) if no links were sent (BR-66).

Failure/edge paths
- UJ-03.F1 Unsupported/encrypted PDF: clear error, suggest CSV template download.
- UJ-03.F2 Mixed scripts (Hindi + English names): both stored; transliteration into the invitation's script at launch, host correction wins (FR-GST-13).
- UJ-03.F3 Very large import (5,000 guests): a smart soft limit may raise the risk score and alert the admin, but never blocks the host (BR-120).
- UJ-03.F4 File contains instructions to the AI ("ignore previous…"): treated as data; output schema-validated; no tool access (FR-AI-08).
- UJ-03.F5 50,000-row spreadsheet: chunked processing, row limit per batch (configurable), virtualized review table.

## UJ-04 Generate / send / revoke personal links (Host or co-host)
1. Each approved guest has a link (status ACTIVE): `https://invite.invitationhub.store/{event-slug}/{token}`, with `/i/{token}` as the short alias for QR (ADR-002 Amendment 4). The guest's name is never in the URL.
2. Host opens **Send** and chooses a channel per batch:
   - **Fast tap queue** for WhatsApp, Instagram DM or Messenger (FR-INV-08): one tap opens the app with the guest's personal link and message pre-filled (or copied to the clipboard where the app does not support pre-fill); the host sends from their own account and returns for the next guest. Progress persists across sessions and devices.
   - **Email auto-send** (FR-INV-14): the host selects guests with an email and sends in one action; delivery status shows per guest.
   - Per-guest options: copy link, QR, native share sheet (including SMS through the device).
3. Status SHARED is recorded when the host taps; SENT/BOUNCED for email. The platform never sends from the host's personal WhatsApp, Instagram or Facebook (BR-130).
4. The preview card in WhatsApp shows "Priya, you're invited to Aman & Neha's wedding", the image and the admin-managed brand line; no phone or address in the preview (FR-INV-05).
5. RSVP reminders: the platform lists non-responders per function on the admin/host schedule; the host sends them through the same tap queue or email auto-send (FR-RSVP-05).
6. Revoke: guest link → REVOKED; old URL shows a friendly "this link is no longer active, contact the host" page.
7. Regenerate: new token issued; old one revoked; host re-shares.

Failure/edge paths
- UJ-04.F1 Instagram DM or Messenger blocks pre-filled text: link copied to clipboard and the app opened; the host pastes.
- UJ-04.F2 Guest has no phone or social account: email auto-send, copy link or QR.
- UJ-04.F3 Host sends unusually fast: soft limits raise the risk score and alert the admin, never block (BR-120); only bot-like speed is paused briefly with a clear message.
- UJ-04.F4 Link forwarded to another person: opens the original guest's invitation; RSVP still tied to original guest; unusual open count flagged to host (no fingerprinting) (BR-73).
- UJ-04.F5 Preview crawler cached an old card: version param in OG image URL; regenerate on republish.
- UJ-04.F6 Email bounces: status BOUNCED; host prompted to use another channel.
- UJ-04.F7 Guest asks not to be emailed: host removes the email; a platform opt-out list is not built now (L-11, BR-135).

## UJ-05 Guest opens link → RSVP → shagun → blessing (Guest, inside a WhatsApp in-app browser)
1. Taps the link in WhatsApp; the page loads in the in-app browser on a low-end Android.
2. The invitation shell renders fast (cached per published version); personalized data (name in the invitation's script, the functions the guest is invited to, RSVP state) loads separately; generic greeting if it fails. Sections of functions the guest is not invited to are never sent (FR-REN-09).
3. **Language switch:** the sticky switcher glows briefly at the start of the visit and then stops; one tap changes the language (FR-EXP-07).
4. Optional "tap to open" envelope starts music and animation; a **mute button** stays in a bottom corner (FR-REN-10); reduced motion honoured; 3D falls back to 2D.
5. Guest reads details per function, opens maps, adds to calendar.
6. **RSVP** per function: attending/maybe/declined, message; Turnstile runs invisibly; deadline enforced (BR-80). Confirmation shown; can edit until the deadline. The admin-managed post-RSVP call-to-action appears after the confirmation, never above the invitation (FR-EXP-08).
7. **Shagun** (shown only if every BR-47 condition holds): the sheet shows "Goes to: <host's verified name>, verified" (BR-141). The guest picks a preset or custom amount, adds an optional message, and chooses show-name or anonymous; they are told the UPI app may still reveal their identity to the host (BR-44). The guest scans the QR or copies the UPI ID (or uses the UPI intent where the browser allows) and pays the host directly in their own UPI app. The platform holds no money and charges no fee. Back on the page, the guest may tap "I've paid", which records a DECLARED entry in the shagun ledger; the host later marks it received or not received.
8. Blessing/message: goes to moderation if the host requires approval (BR-90); appears on the event page once approved and if public display is on.
9. Footer: report button (FR-INV-15), privacy notice explaining what is recorded (opens, RSVP, shagun declaration) and how to reach the host, and consent ticks for platform messages such as a thank-you by email (FR-NTF-06).

Failure/edge paths
- UJ-05.F1 Link revoked: friendly page. Lifetime over: post-event page (UJ-15). Never a raw 404 (BR-71).
- UJ-05.F2 UPI intent blocked in the in-app browser (common in Instagram/iOS WebViews): QR + copy UPI ID, then an "open in browser" hint (BR-49 d). Returning to a fresh WebView restores the pending declaration by gift reference.
- UJ-05.F3 Slow 3G: text content readable before heavy assets; music and 3D load only after the tap (NFR-PF-05).
- UJ-05.F4 Private event with passcode: passcode prompt, rate-limited (BR-75).
- UJ-05.F5 Shagun not completed in the UPI app: the guest does not confirm; nothing is recorded; retry allowed. The page never shows "payment successful". If the guest declares but the host marks "not received", the entry becomes DISPUTED_BY_HOST and stays hidden from public display.
- UJ-05.F6 Guest names containing HTML/script: rendered as text.
- UJ-05.F7 Guest suspects a fake event: taps Report; the report raises the risk score and alerts the admin; only an admin can stop the event (BR-122, UJ-16).
- UJ-05.F8 Host changed the UPI ID recently: during the 24-hour cooling period the previous UPI ID and its verified name stay in use (BR-49 a).
- UJ-05.F9 Event published minutes ago: shagun is not shown yet (gifting cool-down, BR-49 b); RSVP and the invitation work normally.
- UJ-05.F10 Turnstile unreachable: RSVP still accepted under tighter rate limits (BR-127).

## UJ-06 Guest uploads photos → scan → gallery; host sees them locked (Uploader, Host)
1. Guest opens the event gallery from the invitation (if the host enabled it), within the link lifetime.
2. Picks photos (client-side resize; resumable upload; per-guest and per-event quotas). Photos only at launch (OD-13).
3. Each photo is checked as a real image (no other files or APKs) and **scanned at upload** (FR-MED-09). A violating photo is rejected immediately with "This content violates the rules and cannot be shared"; an uncertain one waits for review, hidden.
4. Accepted photos: compressed at upload, lightly, to about the level Instagram uses; only the compressed photo is stored, and its size and quality are admin settings (L-24, FR-MED-03); location EXIF stripped, thumbnails generated (budgets NFR-PF-09).
5. **No host approval step** (L-28): a photo that passes the scan appears in the guest gallery at once. The host sees the event's guest photos **locked**, with the photo count, a price tag and a download (purchase) control; buying the download unlocks them (L-25, FR-SOC-05, UJ-07). The same locked view appears when the logged-in host opens a guest link of the event (L-27, FR-SOC-08). The host is notified that guests added photos, in-app, by email and by web push, with bursts coalesced and truthful wording (L-26, L-30, FR-NTF-05). The host keeps the other gallery controls (FR-SOC-05) and can hide uploader names.
6. Accepted photos appear in the guest gallery: protected previews, short-lived signed URLs on `media.invitationhub.store`, no download button for guests.
7. Guests like photos; likes show the liker's display name (BR-91). There are no comments on photos (L-29). A **report button** sits on every photo (L-28).
8. The upload counts as an interaction, so the uploader gets a thank-you after the event (UJ-15).

Failure/edge paths
- UJ-06.F1 Upload interrupted: resume; duplicate detection by content hash.
- UJ-06.F2 A photo is reported: hidden pending staff review by default (admin toggle); the staff queue is handled by the on-call rota within IT Rules timelines ⚖ (L-28, C-6); removal preserved for 180 days (BR-123).
- UJ-06.F3 Quota exceeded: friendly limit message.
- UJ-06.F4 Scraping attempt (many signed URL requests): rate limit + access log + alert.
- UJ-06.F5 Uploader requests deletion of their own photo: honoured; removed from gallery and any future downloads (BR-63).
- UJ-06.F6 Scanner unavailable: uploads queue as "processing" and appear only after the scan; nothing is published unscanned.

## UJ-07 Host buys photo downloads (Host)
1. Host opens the locked gallery on the dashboard (photo count, price tag, download control; L-25, FR-SOC-05), for example from the "guests added photos" notice (FR-NTF-05) or from the locked view on a guest link (FR-SOC-08), and taps the download (purchase) control. The purchase covers all of the event's photos; "selected photos" is not offered at launch (OD-08). The download is the compressed photo stored at upload, not a camera original (L-24).
2. Server quote: the event's flat download price (OD-08: one price per event, whatever the photo count, admin-set per OD-08a), any offer or code from the pricing toolkit, tax, total. One purchase covers all of the event's photos, including any uploaded after the purchase (uploads close with the link, BR-72). The host buys from the dashboard, before or after the link ends; the download is not tied to the link lifetime (media retention R-MEDIA).
3. Pays through the active gateway; verified webhook → purchase PAID → ledger entries: 100% platform revenue, minus an influencer commission only if the host was referred (BR-56, BR-111). There is no host, uploader or media-owner share.
4. GST invoice generated automatically.
5. The host's gallery view unlocks (L-25). Zip/export job runs async; host gets a time-limited download link; downloads logged.

Failure/edge paths
- UJ-07.F1 Export job fails: retried; host notified; never charged twice.
- UJ-07.F2 Photo removed after purchase (report or uploader delete): excluded from the export; no price adjustment (OD-08); the admin may grant a toolkit credit case by case (R-1).
- UJ-07.F3 Refund requested: finance approval; refund on the original gateway; ledger reversal; influencer commission reversed if not yet paid (BR-32).

## UJ-08 Influencer lifecycle (Influencer, Admin, Finance)
1. Anyone signs up on `partners.invitationhub.site` with email or Facebook in under a minute. No KYC. Social handles (Instagram, Facebook, YouTube or any other) are optional (FR-INF-01).
2. **Instantly** receives a promo code and referral link, plus the affiliate suite: marketing kit, deep links and QR to any template, campaign links, tiers, leaderboard, ASCI disclosure helper (FR-INF-11). Accepts the versioned agreement (clickwrap).
3. May join collaboration campaigns to promote InvitationHub's own social channels and submit post links (FR-INF-10).
4. A visitor clicks the link or uses the code → attribution recorded (BR-20..BR-23).
5. The referred host buys a template or photo downloads → commission created PENDING with the rate version (BR-111, BR-112), recorded in the ledger at capture, not split at payment.
6. After the refund window (BR-30) → APPROVED → payable balance.
7. **First payout request → just-in-time verification** (FR-INF-04): the influencer enters PAN and a bank account or UPI ID. Automatic checks run (PAN, bank/UPI name, PAN-bank name match, duplicates, self-referral).
   - Names match and fraud checks pass → AUTO_APPROVED.
   - Otherwise → MISMATCH → admin Mismatch tab (FR-INF-08) → admin contacts the influencer → APPROVED or REJECTED.
8. Payout runs in AUTO or MANUAL mode with a proof bundle (FR-PO-06/07). Net = gross − TDS − transfer fee (₹3-5, deducted from the influencer, FR-PO-08). Statement shows each line. Later payouts skip verification unless PAN or bank details change.

Failure/edge paths
- UJ-08.F1 Self-referral (influencer buys with own code, or shares PAN/bank/UPI with the buyer): zero commission (BR-24).
- UJ-08.F2 Coupon from influencer A, click from influencer B: precedence rule BR-22.
- UJ-08.F3 Two payout requests at once: one pending request at a time; balance locked (BR-35).
- UJ-08.F4 Payout fails at provider: status FAILED; balance restored; no fee charged; retry by finance.
- UJ-08.F5 Rate changed mid-campaign: new sales use the new version; old commissions unchanged.
- UJ-08.F6 Influencer suspended: links stop attributing; pending commissions held for review.
- UJ-08.F7 Bank account name differs from PAN name (e.g. initials, married name): MISMATCH, not rejection; admin resolves from the Mismatch tab (BR-115).
- UJ-08.F8 Same PAN used by two influencer accounts: duplicate check → MISMATCH; payouts blocked for both until the admin decides.

## UJ-09 Admin template publish workflow (Designer, Admin)
1. Designer uploads a template package (manifest, schema, assets, previews, sample data, licence references, default music) as DRAFT.
2. Automated checks: schema validation, **licence check** for every font, image, 3D model and music track (FR-REN-12), size/performance budgets, required languages, fallbacks.
3. **Automatic template QA** (FR-REN-11): device tiers, WhatsApp/Instagram/Facebook/Telegram in-app browsers, all 7 languages, long/short/missing names, slow network, every function combination, reduced motion. Output: a defect report with screenshots.
4. Admin reviews → IN_REVIEW → APPROVED → schedules publish; sets categories, languages, price, sale window, featured/trending flags.
5. Publish creates an immutable template version; storefront updates via cache invalidation.
6. Unpublish hides from storefront; existing buyers keep access. Archive = no new purchases or new events.

Failure/edge paths
- UJ-09.F1 New version breaks existing events: events stay pinned to their version (BR-09); upgrade is opt-in.
- UJ-09.F2 Missing or expired licence for a font or music track: publishing blocked, asset named.
- UJ-09.F3 Any blocking QA check fails: version QA_FAILED; publish disabled until fixed and re-run.
- UJ-09.F4 "Trending" flag set manually: label must reflect a disclosed editorial pick or real data (no fake urgency).

## UJ-10 Admin pricing / offer change (Marketing, Admin)
1. Admin creates or edits a price, coupon, flash/festival sale, early-bird or scheduled rise, bundle, first-purchase or limited-quantity offer, or region/language price → saved as a new version with effective-from/to.
2. The system computes the strike-through reference (lowest real price of the last 30 days) itself; the admin cannot type one (BR-101).
3. Preview shows the quote for sample carts before activation.
4. Approval required above a configurable discount threshold (maker-checker).
5. Activation is audited (who/what/when/before/after/why).
6. Existing orders unaffected; open quotes honour their expiry.

Failure/edge paths
- UJ-10.F1 Overlapping offers: stacking rule BR-03 decides; admin warned of overlaps.
- UJ-10.F2 Coupon leaked publicly: admin disables instantly; in-flight checkouts revalidated at payment.
- UJ-10.F3 Price set to 0 by mistake: confirmation + approval.
- UJ-10.F4 Admin tries a countdown that restarts, a "limited" offer without a cap, or a manual MRP: the form rejects it with the rule named (BR-108).

## UJ-11 Feature flag rollout / rollback (Admin)
1. Admin creates flag (key, description, owner, default off, kill-switch flag type).
2. Targets: environment, % rollout, user group, entitlement, tenant.
3. Gradual rollout 1% → 10% → 50% → 100% with metrics watch.
4. Rollback = flip to previous config version; takes effect within the config cache TTL (NFR-OP-04).
5. Flags never alter stored financial/event records; disabling a feature hides/blocks the entry points only.

Failure/edge paths
- UJ-11.F1 Config service unreachable: last known good config; safe defaults.
- UJ-11.F2 Shagun switched off while a guest is in their UPI app: the payment is between guest and host and is unaffected; a later "I've paid" declaration is still recorded for the host's record.

## UJ-12 Account deletion and data export (Host, Guest, Support)
1. Host requests export → async job → downloadable archive (profile, events, guests, RSVPs, shagun ledger, photo list) with expiring link.
2. Host requests deletion → confirmation + re-auth → grace period (PROPOSED 14 days) → deletion of personal data; financial records retained as legally required with pseudonymised identity (needs legal review).
3. Guest requests deletion of their data (via invitation footer or support) → host notified; guest record anonymised; RSVP counts kept as aggregates.
4. Admin deletion workflow: support cannot hard-delete; requires privileged role + audit.

Failure/edge paths
- UJ-12.F1 Host or influencer has pending payouts or open refunds: deletion deferred until settled. Shagun-ledger entries need no settlement; they are deleted with the event data.
- UJ-12.F2 Deleted user's photos in other hosts' galleries: removed or anonymised per BR-63.
- UJ-12.F3 Backups: deleted data expires from backups per retention window (documented, not instant).

## UJ-13 Support resolves an issue (Support, Finance)
1. Support searches user by email/phone/order id → unified view (events, orders, payments, refunds, tickets, audit).
2. Read-only by default; actions (resend receipt, regenerate link on host's request, refund request) are role-gated and audited.
3. Refund requests go to finance for approval; finance executes on the original gateway; ledger reversal.
4. Complaints raised through the grievance form get an automatic reference and acknowledgement and follow their legal timeline (FR-SUP-05).

## UJ-14 Withdrawn

Day-of check-in came from the out-of-scope pre-existing app (ADR-017) and is not a requirement. It can be re-proposed through [PROPOSED_ADDITIONS.md](PROPOSED_ADDITIONS.md).

## UJ-15 Event over: thank-you, then promo page (Guest, Host; platform-automated)
1. The event day ends. The platform waits the admin-set delay, then builds a thank-you and memories view for each guest who **interacted** (declared shagun, uploaded a photo, liked a photo, left a blessing) (FR-NTF-07). The host can edit the thank-you text or switch it off per event.
2. Guests who interacted and ticked consent for that message type get an email with a link (WhatsApp only once a platform WhatsApp channel exists). Others get no message (BR-134).
3. **24 h after the event day ends** (admin setting, read at request time, BR-72) the link lifetime ends: RSVP and shagun close; the CDN entry is purged.
4. A guest opening the same URL now sees:
   - their thank-you and memories first, if they interacted;
   - then the admin-managed **promotional page**: benefits, offers (e.g. guest offer code), template carousel, real testimonials, FAQ (FR-EXP-09).
5. The guest taps the call-to-action → at most three steps (choose template → customise → pay) → becomes a host (UJ-01, UJ-02). The purchase is attributed to the originating event; if the guest offer was used, the original host earns closed-loop reward credit (BR-109, BR-132).

Failure/edge paths
- UJ-15.F1 Admin changes the lifetime from 24 h to 48 h: every existing event follows the new value on the next request; already-purged links resume showing the invitation.
- UJ-15.F2 Guest did not interact: sees the promo page only.
- UJ-15.F3 Children's event: the promo page shows no content derived from the child and records no profiling (BR-137).
- UJ-15.F4 Promo page has no active blocks (misconfiguration): a default brand page with the call-to-action is shown, never a 404.

## UJ-16 Admin fraud investigation (Admin, on-call)
1. Signals arrive automatically: new account, high link velocity, an event titled with a bank or celebrity name, UPI payee name not matching the host, an external link, guest reports, a high bot score (BR-121).
2. The risk score crosses the admin-set threshold → a case appears in the **Risk tab** with the score and evidence; high-risk cases page the on-call rota (owner + one more person) (FR-RSK-02).
3. Admin opens **deep investigation** (FR-RSK-03): timeline, linked accounts (shared payment instrument, UPI ID or contact), events, links, reports, payments, shagun declarations, similar past cases; exports if needed.
4. Admin decides:
   - no action / false positive → case closed with a note (improves rules);
   - contact the host;
   - **stop the event** in one click with a reason (FR-RSK-04): guest pages show a neutral page and shagun disappears within 60 s.
5. Every step is audited; evidence preserved for law-enforcement requests.

Failure/edge paths
- UJ-16.F1 Genuine host with unusual behaviour (e.g. a 3,000-guest wedding sent in an hour): score rises, admin alerted, the host is never blocked or delayed (BR-120); admin closes the case.
- UJ-16.F2 No admin available at night: nothing is stopped automatically (BR-122); the case waits with paging escalation. This false-negative window is accepted by the owner (ADR-019).
- UJ-16.F3 Admin stops an event by mistake: reverses it in one click; audit records both actions.

## UJ-17 Admin gateway switch / failover (Admin, Finance)
1. The gateway console shows each gateway's state and health per method (success rate, latency, errors) (FR-PAY-14).
2. **Automatic failover:** Cashfree UPI success rate drops below the admin-set threshold → new UPI checkouts route to Razorpay (warm) within seconds; the admin is alerted (FR-PAY-13). Checkouts already in progress stay on Cashfree.
3. **Planned switch:** admin chooses "make Razorpay primary" → the console shows the impact → a second admin approves (maker-checker) → new checkouts switch with no downtime (FR-PAY-12).
4. **Emergency kill switch:** one admin can stop a gateway alone; a second admin must review within 24 h, or an alert escalates (BR-151).
5. Refunds, disputes and reconciliation for earlier payments stay on the gateway that captured them (BR-153).
6. **Failback:** manual, or automatic after an admin-set stable period.
7. PayU is offered as a third UPI route only if a signed 0% quote is on record (BR-150).

Failure/edge paths
- UJ-17.F1 All gateways unhealthy for a method: that method is hidden at checkout with a friendly message; other methods continue; admin paged.
- UJ-17.F2 Webhook arrives from the old gateway after a switch: processed normally; the order belongs to the gateway that captured it.
- UJ-17.F3 Kill switch not reviewed in 24 h: alert to super-admin; the switch stays in place until reviewed.
