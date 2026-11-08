# Discovery Findings (Phase 1)

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.1 — input to MASTER_BUILD_BIBLE.md and the architecture phase |
| Scope | Product/business findings only. Code-level, security, compliance and frontend audits are produced by Agents 02-12 and consolidated by the orchestrator. |

---

## 1. Owner decisions required (OD)

Each needs business-owner approval. The recommended default lets work proceed if the owner does not object; it is reversible unless marked one-way.

| ID | Decision | Technical impact | Recommended default |
|---|---|---|---|
| OD-01 | Licence scope of a template purchase (one event? N events? time-bound?) | Entitlement model, pricing UX, refund rules | One purchase = one event, unlimited guests, edits until event end + 30 days |
| OD-02 | Primary business model: per-template purchase (prompt) vs existing per-event plans (Katha) | Data migration, pricing pages, tests, marketing promises ("no subscriptions") | Template purchase primary; keep free templates; convert guest caps/watermark into optional entitlements; grandfather existing paid events |
| OD-03 | Is the event social gallery + paid media downloads in MVP (P1) or P2? | +4-6 weeks P1 (storage, transcoding, moderation, protected delivery, payouts to media owners) | P2, immediately after core loop is live |
| OD-04 | Gift money path: staged G0 → G1 → G2 (ADR-007, BR-40). Owner accepts that a % gift commission (RS-02) is **not** available at launch; G2 split settlement is BLOCKED until written provider approval of the use case **and** counsel sign-off | G0: hotfix disables gifting now. G1 (R2): no gateway in the gift flow; host VPA registration and validation, declared/unverified gift states, safeguards BR-49. G2: provider adapter + linked-account KYC, built as a config switch on `gift_fee_rules` (ADR-008) | G0 now; G1 in R2 with all BR-49 safeguards; G2 only after both approvals are recorded |
| OD-05 | Gift fees: (G1) price of the flat gifting-feature entitlement; (G2 only) % commission rate and who bears gateway fees (guest / host / platform) | G1: entitlement price in `gift_fee_rules`, an ordinary platform sale. G2: displayed amounts, ledger entries, host reports | G1: flat fee, price for owner to set. G2: deduct the gateway fee from the host share, disclosed in settings and reports |
| OD-06 | Gift refund policy | G1: the platform cannot refund gifts (never holds the money); guest–host disputes go to the parties and their bank/UPI app, with platform report-and-suspend; gifting-fee refunds follow OD-15. G2: provider reversal flows, ledger | G1 as stated (BR-46). G2: finance-only, on documented request, before settlement where possible |
| OD-07 | Who is the "media owner" for revenue share (uploader? host? photographer?) and whether guests can earn | Payouts to many small payees → KYC friction, tax handling | Uploader is owner; P2 pays only verified accounts; unverified earnings held for 12 months then policy applies |
| OD-08 | Media download pricing model (flat per event, per item, by gallery size) and handling of items removed after purchase | Quote engine, refunds | Tiered flat price by number of items; removed items excluded before export, no partial refund |
| OD-09 | Which revenue streams pay influencer commission (templates only? subscriptions? media?) | Commission base, ledger | Template sales and future subscriptions only; never gifts |
| OD-10 | Launch markets, currencies and languages | Payments, tax, i18n, fonts | India, INR, English + Hindi UI; data model multi-currency ready |
| OD-11 | Brand name ("Katha" is a working name) and domains (main + short link domain) | Guest URL scheme is a one-way door once links are sent | Decide before first real guest link is sent |
| OD-12 | Guest data retention and consent wording | Automated deletion jobs; legal text | 180 days after event (BR-60); host attestation (BR-67); lawyer review |
| OD-13 | Video invitations (template videos, per-guest personalized videos) in scope? | Video template system, render pipeline, cost caps | Not in P1/P2; evaluate in P3 (static/animated web invites first) |
| OD-14 | Bulk automated messaging via WhatsApp Business API (who is the sender business, who pays per message) | WABA ownership, per-message costs, template approvals | P1 assisted send only (`wa.me`, host's own WhatsApp); P2 API send from platform WABA with metered quota |
| OD-15 | Refund policy for template purchases (window, conditions) and effect on live events | BR-08, BR-30 commission window | 7-day refund if no guest links shared; published events stay live |
| OD-16 | Support tooling: build in-house tickets vs integrate a helpdesk | Scope of FR-SUP-02 | Integrate an external helpdesk in P2; build unified customer view only |
| OD-21 | AI crawlers (GPTBot, ClaudeBot and others): allowed on marketing pages? | robots.txt per hostname; GEO visibility of marketing/marketplace pages; must not block link-preview crawlers (WhatsApp, Facebook, etc.) on the guest domain | Allow on marketing pages; disallow on the guest and app domains |
| OD-22 | Human on-call for production from R1 launch | Alert routing and paging need named responders; NFR-AV SLOs and incident timelines (incl. CERT-In 6 h reporting) cannot be met without them; runbooks assume an owner | Name at least two people and a rota before R1 launch |

OD-17 to OD-20 were added by Agent 00 and are tracked in `docs/orchestration/BLOCKERS.md`: OD-17 (legacy `?g=` links already sent?), OD-18 (B2B/white-label scope), OD-19 (third-party analytics tool), OD-20 (hosting and identity).

## 2. Missing requirements (not in the master prompt, recommended to add)

| ID | Missing requirement | Why it matters | Recommended handling |
|---|---|---|---|
| MR-01 | Video invitations | Large share of Indian e-invite demand is video for WhatsApp status | OD-13; keep renderer capability-tiered so video can be added |
| MR-02 | Per-guest link preview (Open Graph) cards | WhatsApp preview is the first thing a guest sees; crawlers do not run JS | P1 (FR-INV-05) |
| MR-03 | WhatsApp/Instagram in-app browser compatibility | Most guest opens happen in WebViews with quirks (autoplay, downloads, UPI intents, cookies) | P1 (FR-INV-12, NFR-CP-02) |
| MR-04 | Multi-ceremony events with per-guest access (mehendi/sangeet/wedding/reception) | Core to Indian weddings; prompt only says "event dates/timings" | P2 (FR-EVT-03, FR-GST-09, FR-RSVP-03); data model must allow it from P1 |
| MR-05 | Link permanence after send (pinning, friendly pages, slug redirects) | Guests hold links that cannot be recalled | P1 (BR-71..BR-77) |
| MR-06 | Guest opt-out / suppression list | Messaging policy and consent | P1 (FR-GST-10) |
| MR-07 | Indic name transliteration (Devanagari ↔ Latin) | Guest lists mix scripts; invitation language may differ from name script | P2 (AI translation module) |
| MR-08 | Check-in tools | Already exist in Katha; prompt does not mention them; risk of silent removal | Keep (FR-EVT-05) |
| MR-09 | Post-event memories / thank-you messages | Natural link between event and gallery; reuses expired links (BR-71) | P2 with gallery |
| MR-10 | Asset, font and music licensing registry | Templates with unlicensed fonts/music are a legal risk at 1000+ templates | P1 for template publishing gate |
| MR-11 | TRAI DLT registration for SMS | Indian SMS (including OTP) fails without registered headers/templates | Before FR-AUTH-02 goes live |
| MR-12 | Children's data (birthdays, baby announcements, naming ceremonies) | Special consent rules under DPDP; galleries of minors | P1 policy (BR-48, BR-93, NFR-PR-06) |
| MR-13 | Tax invoices / GST handling | Selling digital goods in India requires compliant invoices | P1 (FR-PAY-08), CA review |
| MR-14 | Grievance officer and takedown process for UGC | Intermediary obligations for user uploads | P2 with gallery |
| MR-15 | Host payee verification for gifts | G1: host's own VPA validated, changes protected by step-up + 24 h cooling (BR-49). G2: provider KYC for linked accounts | G1 in R2 (FR-GIFT-01, FR-GIFT-10); KYC only at G2 |
| MR-16 | Abuse controls on invitations (spam/phishing links disguised as invitations) | Platform domain reputation, WhatsApp blocking | P1: report link on guest page, admin suspend (FR-ADM-04) |
| MR-17 | Template QA matrix and performance budget per template | 1000+ templates must not regress guest performance | P1 publishing gate (UJ-09) |
| MR-18 | Co-host / collaborator access | Families plan weddings together | P2 (FR-USER-03) |
| MR-19 | Calendar reminders and RSVP reminders | Increases RSVP rate (SM-05) | P2 |
| MR-20 | Viral loop on guest page ("create your own") with attribution | Low-cost acquisition | P2; must be subtle and honest |
| MR-21 | Short-link domain for SMS/QR | Long URLs break in SMS and look spammy | OD-11 |
| MR-22 | Invoice/receipt and statement emails for influencers/media owners | Finance transparency | P2 with payouts |

## 3. Conflicting or ambiguous requirements

| ID | Conflict / ambiguity | Resolution proposal |
|---|---|---|
| CR-01 | Prompt monetizes per-template purchases; Katha monetizes per-event plans with "no subscriptions" promise | OD-02 |
| CR-02 | Prompt 4.7 "60% to host/media owner" while the host is also the buyer of downloads | OD-07 defines owner = uploader; BR-52 no self-payment |
| CR-03 | "Guests must not have normal download permissions" vs. guests being uploaders (they already have their own originals) | Uploader can always re-download their own uploads; restriction applies to others' media |
| CR-04 | "Millions of users" vs. "no microservices without measurable reason" | Modular monolith with separable hot paths (resolver, media, analytics ingestion) — architect to confirm |
| CR-05 | Two independently deployable websites vs. centralized business logic | Shared domain packages + one API/back-end deployment; two front-end deployments — architect to confirm |
| CR-06 | Prompt requires AI extraction from PDFs/images in the guest import while also requiring minimal personal data sent to third parties | Deterministic parsing first; AI only for unstructured inputs; provider with no-training, documented retention; host consent notice |
| CR-07 | "Display approved gift information on the event page" vs. "do not expose sensitive transaction information" | BR-45: amounts never public; names/messages only if host enables |
| CR-08 | "See the display name associated with a like" vs. guest privacy | BR-91 first name + initial |
| CR-09 | Wishes default `approved = true` in Katha vs. host "content approval" control in prompt | BR-90 default to pending for media; confirm for text blessings |
| CR-10 | Prompt lists "Tenant management" as module but tenants are not defined (hosts? planners?) | P1 tenant = account owner; workspaces in P3 (FR-TEN-02); schema tenant-ready from P1 |
| CR-11 | 3D premium experience vs. guest pages on low-end phones in WebViews | 3D only on marketing/marketplace for capable devices; guest pages 2D-first (NFR-FT-01) |
| CR-12 | "Real-time dashboard updates" vs. modest infra | Polling with short TTL in P1; SSE/WebSocket in P2 where measured need |

## 4. Edge cases to carry into tests

| ID | Edge case |
|---|---|
| EC-01 | Same phone number on two guests (e.g., couple sharing a phone) — allowed with warning, distinct links |
| EC-02 | Guest name in Devanagari, Tamil, Urdu (RTL), emoji, 1 character, 80 characters |
| EC-03 | Event spans midnight / multiple days / guests in other timezones (NRI relatives) |
| EC-04 | Host changes date after 300 links shared |
| EC-05 | UPI payment approved in app but WebView closed before callback |
| EC-06 | Two guests RSVP from the same forwarded link |
| EC-07 | Coupon with 100% discount (zero-value order) |
| EC-08 | Refund after commission already paid out |
| EC-09 | Template unpublished while 50 events use it |
| EC-10 | Event of a minor with public gallery attempt |
| EC-11 | 5,000-row XLSX with merged cells and multiple sheets |
| EC-12 | Photo of a handwritten guest list in Hinglish |
| EC-13 | Host deletes account with DECLARED gifts not yet marked (G1), or while gifts are in settlement (G2) |
| EC-14 | Admin changes a `gift_fee_rules` version while a host is buying the gifting entitlement (G1) or a guest is paying (G2) |
| EC-19 | Hijacked host account changes the VPA just before a big event (BR-49 a) |
| EC-20 | UPI intent blocked in the Instagram WebView on iOS: QR + copy-VPA fallback |
| EC-21 | Guest edits the pre-filled amount inside the UPI app (declared ≠ paid) |
| EC-15 | Wedding-season peak: 1,000+ opens/s across many events |
| EC-16 | WebGL context lost mid-scroll on homepage |
| EC-17 | Guest opts out, then host re-imports the same phone in another event |
| EC-18 | Influencer's code shared on a coupon-aggregator site (traffic spike, low quality) |

## 5. Business risks (top)

Full list in [BRD.md §7](BRD.md). Highest:
1. Regulatory exposure on gift collection (R-01): mitigated by G0 now, direct UPI at G1, and G2 only with provider + counsel approval. Residual G1 risk is fraud via hijacked or fake host accounts (BR-49).
2. WhatsApp-related account/number bans from spam-like sending (R-02).
3. Business-model change alienating existing Katha customers (R-09).
4. Media storage/egress costs without retention and quotas (R-06).
5. Scope explosion delaying the core loop (R-08).

## 6. Cross-check of commonly missed items

| Item | Applies? | Where handled |
|---|---|---|
| Video invitations | Yes — not in prompt | MR-01, OD-13 |
| Per-guest Open Graph cards | Yes | MR-02, FR-INV-05 |
| In-app browser compatibility | Yes | MR-03, FR-INV-12, NFR-CP-02 |
| Multi-ceremony per-guest access | Yes | MR-04, FR-EVT-03 |
| Link permanence | Yes | MR-05, BR-71..77 |
| Guest opt-out/suppression | Yes | MR-06, FR-GST-10 |
| Indic transliteration | Yes | MR-07 |
| Check-in tools | Yes — exists | MR-08, FR-EVT-05 |
| Post-event memories | Yes | MR-09 |
| Asset/font/music licensing | Yes | MR-10 |
| TRAI DLT for SMS | Yes | MR-11 |
| Children's data | Yes | MR-12 |

## 7. Existing Katha capabilities to verify before reuse

Listed as EXISTS in FUNCTIONAL_REQUIREMENTS.md; each needs verification by the owning agent (prompt §16: "do not assume an existing module works"):
- Guest Lens tokens (144-bit, SHA-256 lookup, AES-256-GCM copy): security agent. The URL scheme moves from `/i/{slug}?g=` to `invite.<domain>/i/{token}` (ADR-002); the check-in pass becomes a separate credential.
- RSVP with deadline + duplicate-safe matching — backend agent.
- Razorpay order/signature/webhook — payments agent.
- Studio live preview + autosave — frontend agent.
- AI Atelier extraction (OpenAI vision + offline parser) — AI agent.
- Check-in desk and QR passes — QA agent.
- Security headers, rate limits (in-process — not multi-instance safe) — security/devops agents.
