# Discovery Findings (Phase 1)

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.2 (T-029: OD statuses and inferred-requirement outcomes updated, 2026-11-10) — input to MASTER_BUILD_BIBLE.md and the baseline v1.0 freeze |
| Scope | Product/business findings only. Code-level, security, compliance and frontend audits are produced by Agents 02-12 and consolidated by the orchestrator. |
| Decisions | Binding decisions live in `docs/orchestration/OWNER_DECISIONS.md` (OD-xx, L-1..L-23) and [PROPOSED_ADDITIONS.md](PROPOSED_ADDITIONS.md). This file mirrors their status. ⚖ = needs counsel or CA sign-off. |

---

## 1. Owner decisions (OD)

| ID | Decision | Status | Outcome / recommended default | Technical impact |
|---|---|---|---|---|
| OD-01 | Licence scope of a template purchase (one event? N events? time-bound?) | **DECIDED** 2026-11-11 | One purchase = one event with all its functions (OD-01a); unlimited guests at launch, guest limits per template and pricing later (OD-01b); free edits until the guest link lifetime ends, 24 h after the event day (OD-01c, L-1) | Entitlement model, pricing UX, refund rules |
| OD-02 | Monetisation mix | **DECIDED** 2026-11-09 | Template purchases at launch; **no subscriptions**. OD-02b: exactly two launch revenue streams, template purchases and photo downloads | Pricing pages, entitlement engine kept generic |
| OD-03 | Gallery + paid downloads in R1 or later? | **DECIDED** (C-1, 2026-11-10) | Photo gallery and paid photo downloads are in R1, derived from OD-02b. The earlier default (gallery R2, downloads R3) is superseded | R1 scope includes storage, moderation cover (C-6) and protected delivery |
| OD-04 | Gift money path | **DECIDED** 2026-11-09 | Guest pays the host directly to the host's UPI ID; platform holds no gift money; **no fee or commission on gifts** at launch; shagun ledger (guest-declared, host-confirmed) as a record; gift earnings (G2) deferred until after scale with counsel ⚖ | No gateway in the gift flow; `host_upi_payees`, `shagun_ledger`; `gift_fee_rules` dormant |
| OD-05 | Gift fees and fee bearer | **MOOT** (OD-04) | No gift fee exists; revisit only with G2 ⚖ | — |
| OD-06 | Gift refund policy | **DECIDED by OD-04** | The platform cannot refund gifts (it never holds them); disputes are between guest and host; report button + admin review (BR-46) | — |
| OD-07 | Media-owner share | **DECIDED** 2026-11-09 | Photo download revenue goes to the platform; no host or uploader share; **no royalties** | Royalty tables, media-owner payables and royalty TDS removed |
| OD-08 | Photo download pricing model | **DECIDED 2026-11-12** | One flat price per event, admin-set (OD-08a); photos uploaded after the purchase included (uploads close with the link, BR-72); the purchased download is not tied to the link lifetime; removed items excluded before export, no price adjustment | Quote engine, refunds |
| OD-09 | Influencer commission scope | **DECIDED** 2026-11-09 | All platform revenue (at launch: template purchases and photo downloads), only for hosts referred through an influencer link, referral, coupon or promo code; versioned rates per influencer, template, campaign; recorded at capture, paid by payout. OD-09a: AUTO/MANUAL payouts with proof bundle. L-12/L-13: just-in-time verification, transfer fee deducted from the influencer | Commission base, ledger, payouts |
| OD-10 | Launch markets, currencies and languages | **DECIDED** 2026-11-09 | India, INR; English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu; languages are data. OD-10a: sticky language switcher | Fonts for six scripts, i18n, transliteration |
| OD-11 | Brand name and domains | **DECIDED** 2026-11-09 | InvitationHub; `invitationhub.store`, `invite.invitationhub.store`, `admin.invitationhub.site`, `partners.invitationhub.site`, `api.` and `media.invitationhub.store`. OD-11a: `https://invite.invitationhub.store/{event-slug}/{token}`, `/i/{token}` alias | Guest URL scheme frozen |
| OD-12 | Guest data retention and consent wording | **DECIDED** (default) 2026-11-10 | 180 days after the event, admin-changeable within legal minimums (L-23); consent wording still needs lawyer review ⚖ | Automated deletion jobs; legal text |
| OD-13 | Video | **DECIDED** 2026-11-09 | Photos only at launch; video is a later option behind a flag | No video pipeline cost |
| OD-14 | Bulk messaging via WhatsApp Business API | **DECIDED** 2026-11-10 (L-7) | Fast tap queue (WhatsApp, Instagram DM, Messenger) with personal links + email auto-send; platform WhatsApp API is a later option | No WABA at launch |
| OD-15 | Template refund policy | **DECIDED** (default) 2026-11-10 | 7-day refund if no guest link was sent; admin-changeable within legal minimums (L-23) | BR-08, BR-30 |
| OD-16 | Support tooling | OPEN | Integrate an external helpdesk; build the unified customer view and the automatic grievance complaint system | Scope of FR-SUP-02 |
| OD-20 | Hosting | **DECIDED** 2026-11-09 | Near-free production on Oracle Cloud Always Free + Cloudflare; accepted 1-2 h outage risk until M1-HA (ADR-013 A3) | NFR-AV-07 |
| OD-21 | AI crawlers on marketing pages | **DECIDED** 2026-11-10 (L-21, A-07) | Marketing pages open to AI crawlers (full GEO) with an admin on/off; guest and app pages always blocked | robots.txt per host; link-preview bots unaffected |
| OD-22 | Human on-call from R1 launch | **DECIDED** 2026-11-10 (L-22) | Owner + one more person on the alert rota | Paging, runbooks |
| OD-23 | Payment gateway combo | **DECIDED** 2026-11-09 | Cashfree primary, Razorpay secondary (warm), PayU optional only with a signed 0% quote; one-click switch and automatic failover | `PaymentProvider`, routing, health |
| OD-24 | 28 inferred requirements | **RESOLVED** 2026-11-10 | All reviewed one by one; outcomes in PROPOSED_ADDITIONS and L-1..L-23 | This T-029 propagation |

OD-17 to OD-20 were added by Agent 00 and are tracked in `docs/orchestration/BLOCKERS.md`: OD-17 (withdrawn by ADR-017), OD-18 (B2B/white-label scope), OD-19 (third-party analytics tool), OD-20 (hosting, decided above).

## 2. Missing requirements (not in the master prompt) and their outcomes

Decisions are tracked in [PROPOSED_ADDITIONS.md](PROPOSED_ADDITIONS.md).

| ID | Missing requirement | Why it matters | Outcome |
|---|---|---|---|
| MR-01 | Video invitations | Large share of Indian e-invite demand is video for WhatsApp status | **WANTED** (L-39, 2026-12-06; earlier DEFERRED by OD-13, S-02): release open (L-39a); renderer stays capability-tiered |
| MR-02 | Per-guest link preview (Open Graph) cards | WhatsApp preview is the first thing a guest sees; crawlers do not run JS | **APPROVED** R1 with admin-managed brand line (S-03): FR-INV-05 |
| MR-03 | WhatsApp/Instagram/Facebook in-app browser compatibility | Most guest opens happen in WebViews with quirks (autoplay, downloads, UPI intents, cookies) | **APPROVED** R1, incl. Facebook and Telegram (S-04): FR-INV-12, NFR-CP-02 |
| MR-04 | Multi-ceremony events with per-guest access | Core to Indian weddings | **APPROVED for R1** (S-05, L-2): FR-EVT-03, FR-GST-09, FR-RSVP-03, FR-REN-09 |
| MR-05 | Link permanence and lifetime | Guests hold links that cannot be recalled | **APPROVED, modified** (S-01, L-1): live until 24 h after the event day (live admin setting), then a promo page; never a raw 404 (FR-INV-13, FR-EXP-09, BR-72) |
| MR-06 | Guest opt-out / suppression list | Messaging policy and consent | **NOT BUILT NOW** (S-06, L-11): revisit before ~13 May 2027 or any platform-sent bulk messaging; consent per message type still captured (FR-NTF-06) |
| MR-07 | Indic name transliteration | Guest lists mix scripts | **APPROVED for R1** (S-07, L-3): FR-GST-13; host can correct |
| MR-08 | Withdrawn (ADR-017). Day-of check-in came from the out-of-scope pre-existing app | — | — |
| MR-09 | Post-event memories / thank-you messages | Natural link between event and gallery | **APPROVED, modified** (S-08, L-4): automatic, only for guests who interacted; messages only with consent (FR-NTF-07) |
| MR-10 | Asset, font and music licensing registry | Unlicensed fonts/music are a legal risk at 1000+ templates | **APPROVED + extended** (S-09, L-5): automatic licence check, copyright-free music library, host music change, guest mute button (FR-REN-10, FR-REN-12, FR-MED-10, FR-CUST-10) |
| MR-11 | TRAI DLT registration for SMS | Indian SMS (including OTP) fails without registered templates | **Not needed now** (R-06): no SMS and phone OTP off; required before the phone-OTP toggle or SMS is ever switched on ⚖ |
| MR-12 | Children's data | Special consent rules under DPDP | **APPROVED (owner design)** (R-05, L-9): adult profiling with consent only; no child profiling or ads; parental-consent tick (FR-EVT-09, FR-ANL-08, BR-137) |
| MR-13 | Tax invoices / GST handling | Selling digital goods in India requires compliant invoices | **APPROVED** (R-06): automatic GST invoices (FR-PAY-08) ⚖ |
| MR-14 | Grievance officer and takedown process | Intermediary obligations | **APPROVED** (R-03, R-06, L-10): grievance officer on the site, automatic complaint system, IT Rules timelines (FR-SUP-05, FR-SOC-06) |
| MR-15 | Host payee verification for gifts | Wrong or hijacked payee | **APPROVED as verified UPI name** (A-05): verified name shown to guests, UPI-change cooling period, gifting cool-down (FR-GIFT-01, -11, -12). Host KYC not needed (gifts go direct) |
| MR-16 | Abuse controls on invitations | Domain reputation, WhatsApp blocking, fake-event shagun fraud | **APPROVED, expanded** (A-05, L-16..L-19): report button, upload scan, image-only uploads, link allow-list, Turnstile, smart soft limits, risk scoring, Risk tab, admin-only stop (FR-RSK-01..05) |
| MR-17 | Template QA matrix and performance budget | 1000+ templates must not regress guest performance | **APPROVED + extended** (S-10, L-6): automatic QA with defect report; failures block publishing (FR-REN-11) |
| MR-18 | Co-host / collaborator access | Families plan weddings together | **APPROVED for R1** (A-01, L-20): FR-USER-03, FR-CUST-09 |
| MR-19 | RSVP reminders | Increases RSVP rate (SM-05) | **APPROVED for R1** (A-02, L-20): FR-RSVP-05 |
| MR-20 | Viral loop on guest page with attribution | Low-cost acquisition | **APPROVED** as admin-managed hooks (A-03, GH-1): FR-EXP-08 |
| MR-21 | Short-link domain for SMS/QR | Long URLs break in SMS | **CLOSED** (A-04): `/i/{token}` alias on the guest subdomain |
| MR-22 | Invoice/receipt and statement emails for influencers | Finance transparency | P2 with payouts; statements show TDS and the transfer fee deducted (FR-PO-05, FR-PO-08). Media-owner statements withdrawn (OD-07) |
| MR-23 | Pricing toolkit with legal guardrails | Every legitimate market mechanic without dark patterns | **APPROVED + extended** (R-04, L-8): FR-PRM-07..14, BR-100..108 |
| MR-24 | Influencer just-in-time verification and affiliate suite | Instant signup; verification only when money moves | **APPROVED** (L-12..L-14): FR-INF-01..11, BR-110..119 |
| MR-25 | Login methods and bot protection | Low friction without phone OTP | **APPROVED** (L-15, L-16): email + Facebook; Google and phone OTP as admin toggles; Turnstile (FR-AUTH-01, -02, -06, -09..11) |
| MR-26 | Multi-gateway resilience | No downtime on a gateway outage | **APPROVED** (R-2, OD-23): FR-PAY-12..14, BR-150..153 |

## 3. Conflicting or ambiguous requirements

| ID | Conflict / ambiguity | Resolution |
|---|---|---|
| CR-01 | Withdrawn (ADR-017): the conflict with the out-of-scope pre-existing app's business model no longer applies | — |
| CR-02 | Prompt 4.7 "60% to host/media owner" while the host is also the buyer of downloads | **Resolved by OD-07:** no media-owner share; platform revenue |
| CR-03 | "Guests must not have normal download permissions" vs. guests being uploaders (they already have their own originals) | Uploader can always re-download their own uploads; restriction applies to others' photos |
| CR-04 | "Millions of users" vs. "no microservices without measurable reason" | Modular monolith with separable hot paths (resolver, media, analytics ingestion) |
| CR-05 | Two independently deployable websites vs. centralized business logic | Shared domain packages + one API/back-end deployment; separate front-end deployments per host |
| CR-06 | AI extraction from PDFs/images (and now transliteration and photo scanning) vs. minimal personal data sent to third parties | Deterministic parsing first; AI only where needed; provider with no-training, documented retention; host consent notice |
| CR-07 | "Display approved gift information on the event page" vs. "do not expose sensitive transaction information" | BR-45: amounts never public; names/messages only if host enables |
| CR-08 | "See the display name associated with a like" vs. guest privacy | BR-91 first name + initial |
| CR-09 | Withdrawn (ADR-017). Moderation defaults are set by BR-90 alone | — |
| CR-10 | Prompt lists "Tenant management" as module but tenants are not defined | P1 tenant = account owner; workspaces in P3 (FR-TEN-02); schema tenant-ready from P1 |
| CR-11 | 3D premium experience vs. guest pages on low-end phones in WebViews | 3D only where capable; guest pages 2D-first (NFR-FT-01); 3D sections composed per guest only when the tier allows |
| CR-12 | "Real-time dashboard updates" vs. modest infra | Polling with short TTL in P1; SSE/WebSocket where measured need |
| CR-13 | OD-02b "photo downloads at launch" vs. OD-03 default "downloads R3" | **Resolved (C-1):** gallery and downloads in R1 |
| CR-14 | Thank-you "by WhatsApp with consent" (L-4) vs. platform WhatsApp API being a later option (L-7) | At launch the message channel is email; WhatsApp follows when a platform WhatsApp channel exists |
| CR-15 | Email auto-send and email reminders are platform-sent messages, while the opt-out list is not built (L-11 says revisit before platform-sent bulk messaging) | Host-instructed sends rely on the host attestation (BR-67); platform-initiated messages need consent (BR-135); flagged for the L-11 revisit ⚖ |
| CR-16 | OD-09 "additive influencer cut on gift-related amounts" vs. OD-04 "no gift revenue" | No effect at launch; applies only if a gift earning method is ever approved (BR-142) |
| CR-17 | Phone OTP as an admin toggle (L-15) vs. "TRAI DLT not needed" (R-06) | DLT registration becomes a precondition for switching the toggle on (FR-AUTH-02) ⚖ |
| CR-18 | ADR-009: gallery launch gated on a staffed 24×7 moderation on-call vs. on-call of two people (L-22) | **Resolved (C-6, ADR-009 Amendment 3 ⚖):** the automated upload-time scan, hide-on-report by default and the on-call rota (owner + one person) replace the 24×7 gate |

## 4. Edge cases to carry into tests

| ID | Edge case |
|---|---|
| EC-01 | Same phone number on two guests (e.g., couple sharing a phone) — allowed with warning, distinct links |
| EC-02 | Guest name in Devanagari, Tamil, Bengali, Urdu (RTL), emoji, 1 character, 80 characters; transliteration into each launch script |
| EC-03 | Event spans midnight / multiple days / guests in other timezones (NRI relatives); link lifetime computed in the event timezone from the last function's day |
| EC-04 | Host changes the date after 300 links were shared (lifetime moves with it) |
| EC-05 | UPI payment approved in the app but WebView closed before the guest taps "I've paid" |
| EC-06 | Two guests RSVP from the same forwarded link |
| EC-07 | Coupon with 100% discount (zero-value order) |
| EC-08 | Refund after commission already paid out |
| EC-09 | Template unpublished while 50 events use it |
| EC-10 | Children's event with a public gallery attempt; parental-consent tick missing at publish |
| EC-11 | 5,000-row XLSX with merged cells and multiple sheets |
| EC-12 | Photo of a handwritten guest list in Hinglish |
| EC-13 | Host deletes the account with DECLARED shagun entries not yet marked |
| EC-14 | Admin tries to configure a gift fee (no such rule table exists at launch, T-029; the admin UI offers nothing to activate) |
| EC-15 | Wedding-season peak: 1,000+ opens/s across many events; near-free stage hits an upgrade trigger |
| EC-16 | WebGL context lost mid-scroll on homepage |
| EC-17 | Guest asks not to be emailed again (no opt-out list; host removes the email; L-11) |
| EC-18 | Influencer's code shared on a coupon-aggregator site (traffic spike, low quality) |
| EC-19 | Hijacked host account changes the UPI ID just before a big event (cooling period, BR-49 a) |
| EC-20 | UPI intent blocked in the Instagram WebView on iOS: QR + copy-UPI-ID fallback |
| EC-21 | Guest edits the pre-filled amount inside the UPI app (declared ≠ paid) |
| EC-22 | Admin changes the link lifetime while thousands of links are live (applies on the next request) |
| EC-23 | Guest not invited to the sangeet inspects network traffic for sangeet details (must find none) |
| EC-24 | Influencer's bank name differs from PAN name by initials (MISMATCH, not rejection) |
| EC-25 | Primary gateway fails mid-campaign; failover must not move in-flight checkouts |
| EC-26 | Flash-sale countdown reaches zero while a quote is open |
| EC-27 | Turnstile blocked or slow inside a WhatsApp WebView on a low-end phone |
| EC-28 | Event named after a bank or celebrity with a mismatched UPI payee name: risk case, never an automatic stop |
| EC-29 | A photo scan is uncertain (e.g. swimwear at a beach party): held for review, not rejected |
| EC-30 | Music track licence lapses after 200 events selected it |

## 5. Business risks (top)

Full list in [BRD.md §7](BRD.md). Highest:
1. Shagun fraud through hijacked or fake host accounts (R-11): verified payee name, cooling periods, risk scoring and admin-only stop. The platform holds no gift money (R-01 mitigated by OD-04).
2. WhatsApp/Instagram account bans from spam-like sending (R-02): host-sent tap queue only.
3. Single-VM outage in the near-free stage (R-12): accepted until M1-HA; cached guest pages stay up.
4. Scope growth in R1 after the 2026-11-10 decisions (R-08).
5. Messaging compliance without an opt-out list (R-15) ⚖.

## 6. Cross-check of commonly missed items

| Item | Applies? | Where handled |
|---|---|---|
| Video invitations | Wanted, release open (L-39a) | MR-01, OD-13, L-39 |
| Per-guest Open Graph cards | Yes, R1 | MR-02, FR-INV-05 |
| In-app browser compatibility | Yes, R1 | MR-03, FR-INV-12, NFR-CP-02 |
| Multi-ceremony per-guest access | Yes, R1 | MR-04, FR-EVT-03, FR-REN-09 |
| Link lifetime and post-event page | Yes, R1 | MR-05, FR-INV-13, FR-EXP-09 |
| Guest opt-out/suppression | Not built now | MR-06, L-11 |
| Indic transliteration | Yes, R1 | MR-07, FR-GST-13 |
| Check-in tools | Withdrawn (ADR-017) | — |
| Post-event memories / thank-you | Yes | MR-09, FR-NTF-07 |
| Asset/font/music licensing | Yes, R1 | MR-10, FR-REN-12 |
| TRAI DLT for SMS | Only if phone OTP/SMS is switched on | MR-11, FR-AUTH-02 |
| Children's data | Yes, R1 | MR-12, FR-ANL-08, BR-137 |
| Abuse and fraud | Yes, R1 | MR-16, FR-RSK-01..05 |
| Dark-pattern pricing | Yes, R1 | MR-23, FR-PRM-14 |

## 7. Existing capabilities

None. This is a new build; the pre-existing app in the workspace is out of scope (ADR-017).
