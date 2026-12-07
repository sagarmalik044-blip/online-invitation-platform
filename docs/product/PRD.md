# Product Requirements Document (PRD)

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.2 (T-029: aligned with owner decisions, 2026-11-10; input to the baseline v1.0 freeze). T-037 (2026-11-13): photo-gallery decisions L-24..L-30 propagated (hosts table, gallery and photo-download rows) |
| Source of truth | Master Build Prompt (sections 1-17) and owner decisions (`docs/orchestration/OWNER_DECISIONS.md`) |
| Related | [BRD.md](BRD.md), [USER_JOURNEYS.md](USER_JOURNEYS.md), [FUNCTIONAL_REQUIREMENTS.md](FUNCTIONAL_REQUIREMENTS.md), [NON_FUNCTIONAL_REQUIREMENTS.md](NON_FUNCTIONAL_REQUIREMENTS.md), [BUSINESS_RULES.md](BUSINESS_RULES.md), [DISCOVERY_FINDINGS.md](DISCOVERY_FINDINGS.md), [PROPOSED_ADDITIONS.md](PROPOSED_ADDITIONS.md) |

Labels used in this document set:
- **CONFIRMED**: stated in the master prompt.
- **DECIDED / OWNER**: an owner decision (OD-xx, L-xx).
- **PROPOSED**: a reasonable default from this agent; reversible; owner may change.
- **OWNER DECISION**: needs business-owner approval before build.
- **Source tags**: PROMPT = stated in the master prompt; OWNER = owner decision; INFERRED-* = not approved, listed in [PROPOSED_ADDITIONS.md](PROPOSED_ADDITIONS.md).
- ⚖ = needs counsel or CA sign-off.

---

## 1. Product vision

**InvitationHub** is an event experience platform, not a template shop. A host buys a premium invitation design, fills it in by hand, through an AI chat or by uploading documents, imports a guest list from any common format, ticks which functions each guest is invited to, and sends every guest a private, personalized link through a fast tap queue (WhatsApp, Instagram DM, Messenger) or email. Guests open that link (mostly inside WhatsApp, Instagram or Facebook on a phone), see their own name in their own script and only the functions they are invited to, RSVP, send shagun straight to the host's UPI or leave a blessing, and later share photos in an event gallery. Hosts can buy downloadable copies of the event photos. After the event, guests who took part get a thank-you, and every link turns into a promotional page that brings the next host in. Influencers (anyone) drive traffic and earn verified commissions. Administrators run the business from a separate portal.

Hosts:

| Host | Serves |
|---|---|
| `invitationhub.store` | Website, marketplace, host login, dashboard, studio, checkout |
| `invite.invitationhub.store` | Guest invitations (sets no cookies; receives only the privilege-free host viewer hint, ADR-002 Amendment 6, L-27) |
| `admin.invitationhub.site` | Staff portal |
| `partners.invitationhub.site` | Influencer portal |
| `api.invitationhub.store` | Webhooks only |
| `media.invitationhub.store` | Signed media |

Guest link: `https://invite.invitationhub.store/{event-slug}/{token}` (slug decorative; `/i/{token}` short alias; guest names never in URLs).

Product principles (derived from prompt sections 4, 11, 15 and owner rules R-1..R-4):
1. **The guest link is the product.** It must open fast on a low-end phone inside an in-app browser, never break while it is live, never expose another guest's data, and never end in a raw 404.
2. **Money is server-truth.** Prices, discounts, commissions and splits are computed and stored server-side, versioned and auditable.
3. **Guests are third parties.** They did not sign up. Collect the minimum, disclose tracking, delete on schedule.
4. **Visual premium, but usability first.** 3D/animation is progressive enhancement with a 2D fallback, never a requirement to read the invitation.
5. **Honest product.** No fake urgency, fake reference prices or fake stock, no fabricated "trending", no screenshot-proof promises, no claimed DRM, no claimed compliance without review.
6. **Nothing hard-coded** (R-1). Every text, offer, hook, price, commission, toggle, language, feature and provider is admin-managed.
7. **Genuine hosts are never blocked.** Abuse controls score and alert; only an admin stops an event.

## 2. Personas

| ID | Persona | Website | Goals | Key pains today |
|---|---|---|---|---|
| P-HOST | Event host (bride/groom, parent, birthday host, corporate organizer) | A | Beautiful invite fast; know who is coming to which function; receive shagun safely; keep memories | Spreadsheet guest lists, "what time is dinner?" messages, forwarded JPEGs |
| P-COHOST | Co-host / family member helping the host (launch, scoped permissions) | A | Edit guests, send links, see RSVPs without the host's password | Shared logins |
| P-GUEST | Invited guest (often older, low-end Android, WhatsApp/Instagram/Facebook WebView, reads one of seven languages) | A (guest pages) | Read details, RSVP, find venue, send blessing/shagun in under a minute, no login | Slow pages, tiny text, login walls, wrong script |
| P-UPLOADER | Guest or participant uploading photos | A (gallery) | Upload quickly from phone, see others' photos | Large files on poor networks |
| P-SADMIN | Super administrator | B | Full control, role assignment, emergency kill switches, gateway switch | — |
| P-ADMIN | Platform administrator | B | Manage users, events, templates, features, growth hooks, promo pages; review the Risk tab and stop fraudulent events | — |
| P-FIN | Finance team | B | Reconcile payments per gateway, approve payouts, process refunds, tax reports, Mismatch tab | Unreconciled gateway data |
| P-MKT | Marketing team | B | Pricing toolkit, coupons, campaigns, SEO/GEO, attribution, collaboration campaigns | No campaign data |
| P-SUP | Customer support | B | Look up a user/event/order, resolve issues, issue approved refunds, handle grievances | No unified customer view |
| P-DES | Template designer (internal at first; external in P3) | B | Upload/version templates, read the automatic QA defect report, pass the licence check | Templates must be manageable without code changes |
| P-INF | Influencer / affiliate: **anyone** (creator, planner, friend of a host), with or without social handles | B (`partners.`) | Instant code and link, campaigns, see attributed sales and earnings, get paid without paperwork until the first payout | Opaque attribution, slow KYC |

## 3. The two websites

### Website A — Customer product website (CONFIRMED) on `invitationhub.store` and `invite.invitationhub.store`
Audiences: P-HOST, P-COHOST, P-GUEST, P-UPLOADER, anonymous visitors.

| Area | Scope summary | Source |
|---|---|---|
| Marketing homepage | Premium 3D/scroll experience; all sections listed in prompt 4.1; sticky language switcher in seven languages | PROMPT + OWNER (OD-10) |
| Template marketplace | Browse, search, filters (event type, language, price, style), live animated previews with music, mobile/desktop toggle, honest original vs discounted price, coupons and offers, purchase | PROMPT + OWNER (L-8) |
| Host dashboard | Purchased templates, events (active/draft), functions, guests, links, sends, visits, RSVPs per function, shagun ledger, blessings, photos, financial summary, analytics, co-hosts | PROMPT + OWNER |
| Customization studio | Manual edit, AI chat assistant, document/image upload; functions; music change; instant preview; drafts; publish; version history + restore | PROMPT + OWNER (L-2, L-5) |
| Guest management | Manual, CSV, XLSX, PDF, images; AI extraction; review & correct; dedupe; per-guest function ticks; name transliteration | PROMPT + OWNER (L-2, L-3) |
| Sending | Fast tap queue (WhatsApp, Instagram DM, Messenger) with personal links; email auto-send; RSVP reminders. Never sends from the host's personal accounts | OWNER (L-7, L-20) |
| Personal invitation pages | Per-guest secure URL, name in the invitation's script, only the guest's functions, RSVP, design, music with mute button, report button; live until 24 h after the event day, then a promo page | PROMPT + OWNER (L-1, L-2, L-5) |
| Shagun and blessings | Direct guest → host UPI (QR / copy UPI ID); verified payee name; presets/custom amount, message, sender name, anonymous; shagun ledger (guest-declared, host-confirmed); display controls; **no platform fee** | PROMPT + OWNER (OD-04) |
| Event photo gallery | Guests: upload (scanned at upload, then lightly compressed; only the compressed photo is stored, size and quality admin-set), view, like; **no comments on photos** (L-29); report button on every photo, a reported photo hidden pending staff review ⚖. **No host approval step** (L-28). Host: privacy and upload controls; sees guest photos **locked** with a price tag and a download (purchase) control, also on a guest link when the logged-in host is detected (admin toggle, default on); notified of new photos in-app, by email and by web push. Reachable only within the guest link lifetime (BR-72); afterwards only the host's purchased downloads and the thank-you and memories view (FR-NTF-07) remain. **Photos only** | PROMPT + OWNER (OD-13, L-19, L-24..L-30) |
| Photo downloads | Host purchases the event's photos at one flat, admin-set price per event; the download is the compressed photo stored at upload and is not tied to the link lifetime; platform revenue; influencer share only if referred | PROMPT + OWNER (OD-07, OD-08, L-24, C-10) |
| Post-event | Thank-you and memories for guests who interacted; promo page with a short purchase funnel | OWNER (L-1, L-4) |

### Website B — Administrator & Influencer portal (CONFIRMED) on `admin.invitationhub.site` and `partners.invitationhub.site`
Audiences: P-SADMIN, P-ADMIN, P-FIN, P-MKT, P-SUP, P-DES, P-INF. Separately deployable, same backend/business logic, separate identity realms with role-based access.

| Area | Scope summary | Source |
|---|---|---|
| Admin dashboard | KPIs listed in prompt 5.1 with filters (date, campaign, category, template, country) | PROMPT |
| Template management | Create/upload/edit/publish/unpublish/archive, categories, languages, pricing, promo periods, featured/trending flags, preview media, music defaults, versions; automatic QA defect report and licence check gate publishing | PROMPT + OWNER (L-5, L-6) |
| Pricing & promotions | Full pricing toolkit with built-in legal guardrails (BR-100..108) | PROMPT + OWNER (L-8) |
| Growth | Guest-to-customer hooks (edit, translate, A/B, toggle, add new), promo page builder, host reward credits | OWNER (GH-1, L-1) |
| Feature management | Flags, settings, entitlement restriction, gradual rollout, rollback, tenant/group targeting, versioned config; login-method toggles; AI-crawler toggle; link lifetime; defaults within legal minimums | PROMPT + OWNER (R-1) |
| User management | Search, profile, status, histories (events, purchases, refunds, support, audit), suspend, delete workflow | PROMPT |
| Trust & safety | Risk tab with evidence, deep-investigation analytics, admin-only event stop, smart soft-limit rules, report queue with IT Rules timers | OWNER (L-17..L-19) |
| Analytics | Event taxonomy in prompt 5.6; funnels, cohorts, retention, LTV, attribution, template/influencer performance; consent-aware; no child profiling | PROMPT + OWNER (L-9) |
| SEO & GEO centre | Metadata, canonicals, sitemaps, robots, structured data, redirects, broken links, indexation, Search Console data, CWV, local landing pages, AI-crawler access on marketing pages | PROMPT + OWNER (L-21) |
| Payments | Gateway console: one-click switch/start (maker-checker), kill switch, per-method routing, automatic failover | OWNER (R-2, OD-23) |
| Influencer portal | Instant signup, optional handles, codes/links/QR/marketing kit, collaboration campaigns, tiers, leaderboards, analytics, commissions, balance, payout requests with just-in-time verification | PROMPT + OWNER (L-12..L-14) |
| Finance | Orders, payments, refunds, reconciliation per gateway, commission approval, payout processing (AUTO/MANUAL, proof bundle), Mismatch tab, statements, GST invoices | PROMPT + OWNER |
| Support | Unified customer view, internal notes, refund requests, grievance complaints | PROMPT + OWNER (R-06) |
| Audit | Immutable record of admin, financial, permission, risk and publish actions | PROMPT |

## 4. Success metrics (PROPOSED — owner to confirm targets)

| ID | Metric | Definition | Proposed MVP target |
|---|---|---|---|
| SM-01 | Visit → purchase conversion | Purchases ÷ unique marketplace visitors (consented analytics) | Baseline in first 60 days, then +20% |
| SM-02 | Purchase → published event | Published events ÷ purchases within 14 days | ≥ 70% |
| SM-03 | Time to first send | Median minutes from purchase to first guest link shared | ≤ 30 min |
| SM-04 | Guest open rate | Guests with ≥1 open ÷ guests with link shared | ≥ 75% |
| SM-05 | RSVP rate | Guests with RSVP ÷ guests opened | ≥ 50% |
| SM-06 | Guest page performance | p75 LCP on guest link, real-user, mobile | ≤ 2.5 s |
| SM-07 | AI import accuracy | Fields accepted without correction ÷ fields extracted (sampled) | ≥ 90% names, ≥ 95% phones |
| SM-08 | Payment integrity | Unreconciled payments older than 48 h | 0 |
| SM-09 | Shagun adoption | Events with ≥1 declared shagun ÷ events with shagun on | Baseline (no revenue; engagement only) |
| SM-10 | Influencer contribution | Share of revenue attributed to influencers (verified) | Baseline |
| SM-11 | Support load | Tickets per 100 published events | ≤ 5 |
| SM-12 | Guest link availability | Resolver success rate (see NFR-AV-01; NFR-AV-07 until M1-HA) | ≥ 99.95% monthly from M1-HA |
| SM-13 | Guest → host conversion | Purchases from promo pages and guest hooks ÷ unique guests reached | Baseline |
| SM-14 | Fraud handling | Median time from risk case to admin decision | Baseline; owner to set target |

## 5. Release scoping by phase

Phases follow the master prompt's execution phases; product scoping below is for the build (Phase 6 onward). Detailed requirement priority is in FUNCTIONAL_REQUIREMENTS.md. The master release table is MASTER_BUILD_BIBLE §3.

### P1 / R1 — Launch: "the core loop works for real money"
1. Accounts: email (password or magic link) and Facebook Login; Google and phone OTP built as admin toggles, **off**; staff MFA; Turnstile on signup, login, RSVP and report forms.
2. Template catalogue as **data** (manifest + schema + assets + music default), launch templates across wedding, engagement, birthday, anniversary, baby, party, religious/cultural; **automatic template QA with defect report** and **licence check** gate publishing.
3. Marketplace with search, filters, live preview, mobile/desktop toggle, server-computed price, the **pricing toolkit** with legal guardrails, gateway combo (Cashfree primary, Razorpay warm, PayU optional) with one-click switch and failover, webhook-verified purchase → entitlement, automatic GST invoice.
4. Studio: manual editing, document/image upload for event details, **multi-ceremony functions**, **music library and host music change**, instant preview, drafts, publish, version history + restore; **co-hosts** with scoped permissions.
5. Guest import: manual, CSV, XLSX; AI-assisted PDF/image extraction with mandatory review (behind a flag per type); E.164 normalization; duplicate detection; **per-guest function ticks**; **name transliteration**.
6. Per-guest secure links with per-guest section composition, revoke/regenerate, per-guest Open Graph preview with brand line, in-app-browser-safe rendering (WhatsApp, Instagram, Facebook, Telegram), **fast tap queue** + **email auto-send**, **RSVP reminders**, **link lifetime** (24 h after the event day, live admin setting), **post-event promo page**.
7. RSVP per function, blessings with moderation, guest **mute button**, sticky **language switcher**, seven launch languages.
8. **Shagun**: direct guest → host UPI, verified payee name, gifting cool-down, UPI-change cooling period, shagun ledger; no fee.
9. **Trust & safety**: report button on every invitation, upload-time photo scan, verified images only, external-link allow-list, smart soft limits, risk scoring with Risk tab and deep investigation, admin-only event stop, grievance officer with automatic complaint system.
10. **Thank-you and memories** for guests who interacted (on-page; email with consent).
11. Guest-to-customer hooks (admin-managed) and host reward credit.
12. Admin portal: users, events, templates workflow, pricing toolkit, coupons, orders/payments/refunds, gateway console, feature flags, defaults within legal minimums, AI-crawler toggle, audit log.
13. Product analytics (first-party, consent-aware), children's-data design, SEO basics + AI crawler access on marketing pages.
14. Near-free production on Oracle Cloud Always Free + Cloudflare with pgBackRest, nightly restore test and IaC rebuild (NFR-AV-07); on-call owner + one more person.

**Release question resolved (C-1, 2026-11-10):** photo gallery and paid photo downloads are in R1, following OD-02b (two revenue streams at launch). See `docs/orchestration/OWNER_DECISIONS.md` C-1.

### P2 — Growth and monetization
Extended affiliate suite (tiers, leaderboards, bonuses, marketing kit; OD-26; the influencer core, the gallery and paid downloads are R1); promotions engine at full depth (campaigns, influencer-specific discounts); conversational AI form-filling; advanced analytics (cohorts, LTV, attribution); SEO/GEO control centre; customer support tools; 3D homepage hero and premium 3D templates.

### P3 — Scale and enterprise
Multi-tenant white-label (planners/agencies), custom domains, external designer marketplace, post-event memories book, ML fraud scoring on top of the rules, additional markets/currencies.

### Later options (built only on a new owner decision)
Video in the gallery (OD-13); video invitations, now wanted by the owner with their release open (L-39, L-39a); platform WhatsApp Business API and SMS sending (L-7); gift earning methods (G2, ⚖); guest opt-out list (L-11; revisit before ~13 May 2027 or any platform-sent bulk messaging); subscriptions (OD-02).

## 6. Explicitly out of scope (all phases unless the owner adds them)

| ID | Out of scope | Reason |
|---|---|---|
| OOS-01 | Platform-held wallet / stored-value balance for guests or hosts | Prompt 4.6; likely requires RBI PPI licence. Host reward credit is closed-loop and non-withdrawable (BR-109 ⚖) |
| OOS-02 | Platform receiving, holding or moving gift money | Prompt 4.6; OD-04 (direct UPI) |
| OOS-03 | Screenshot or screen-recording prevention claims | Prompt 4.7; technically impossible in browsers |
| OOS-04 | DRM claims without an implemented, verified DRM system | Prompt 4.7 |
| OOS-05 | Automated posting to influencers' social accounts without official API permission | Prompt 6.2 |
| OOS-06 | Contacting people from scraped or purchased lists; unsolicited bulk DMs; automatic sending from a host's personal WhatsApp, Instagram or Facebook | Platform-ban and legal risk (L-7) |
| OOS-07 | Device fingerprinting of guests | Privacy (DPDP) |
| OOS-08 | AI initiating or modifying payments, refunds, payouts or ledger records | Prompt 3.2 Agent 07 |
| OOS-09 | Fabricated SEO rankings, AI-search citations, testimonials, "trending" signals, reference prices, timers or stock | Prompt 5.7, 15; CCPA dark-pattern rules (L-8) |
| OOS-10 | Microservices without a measured need | Prompt 7, 15 |
| OOS-11 | Native mobile apps | Not requested; responsive web + PWA covers guests |
| OOS-12 | Seating plans, rooms/transport logistics | Not requested |
| OOS-13 | Legal/tax advice to hosts (e.g., gift taxability) | Platform is not an advisor |
| OOS-14 | **Video** in the gallery at launch; video invitations until their release is decided | OD-13: gallery photos only, later option behind a flag; video invitations wanted by L-39 (2026-12-06), release open (L-39a) |
| OOS-15 | **Guest opt-out / suppression list** as a built feature | L-11: not built now; revisit before ~13 May 2027 or any platform-sent bulk messaging. Consent per message type is still captured |
| OOS-16 | **Gift earnings** of any kind (gift fee, % commission, guest platform fee) at launch | OD-04: deferred until after scale, with counsel ⚖ |
| OOS-17 | **Platform WhatsApp Business API** (and SMS) sending | L-7: a later option |
| OOS-18 | Subscriptions and royalties / media-owner shares | OD-02, OD-07 |
| OOS-19 | Automatic stopping of events or delaying of host links by the system | L-18: only an admin stops an event |
| OOS-20 | File or APK uploads (anything other than verified images) | `PROPOSED_ADDITIONS.md` A-05 (verified images only), not assumption A-05 below |

## 7. Assumptions (to be confirmed)

| ID | Assumption | If wrong |
|---|---|---|
| A-01 | Launch market is India; INR first; currency field kept configurable | Payment provider and tax design change |
| A-02 | Launch languages: English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu (**DECIDED**, OD-10); more added as data from admin | — |
| A-03 | Gateways: Cashfree primary, Razorpay secondary (warm), PayU optional only with a signed 0% quote (**DECIDED**, OD-23) | Adapter swap behind `PaymentProvider`; no ADR change |
| A-04 | One person can host multiple events; one template purchase covers one event with all its functions (OD-01a, decided 2026-11-11) | Entitlement model changes |
| A-05 | Hosts are individuals or small businesses, not enterprises, in P1 | Tenancy model simpler in P1 |
| A-06 | Most guests open links in WhatsApp in-app browser on Android | Test matrix priority |
| A-07 | Brand **InvitationHub** with the domains in §1 (**DECIDED**, OD-11) | — |
