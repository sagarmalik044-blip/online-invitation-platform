# Product Requirements Document (PRD)

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.1 (discovery phase; not architecture-frozen) |
| Source of truth | Master Build Prompt (sections 1-17) + existing Katha codebase |
| Related | [BRD.md](BRD.md), [USER_JOURNEYS.md](USER_JOURNEYS.md), [FUNCTIONAL_REQUIREMENTS.md](FUNCTIONAL_REQUIREMENTS.md), [NON_FUNCTIONAL_REQUIREMENTS.md](NON_FUNCTIONAL_REQUIREMENTS.md), [BUSINESS_RULES.md](BUSINESS_RULES.md), [DISCOVERY_FINDINGS.md](DISCOVERY_FINDINGS.md) |

Labels used in this document set:
- **CONFIRMED**: stated in the master prompt.
- **PROPOSED**: a reasonable default from this agent; reversible; owner may change.
- **OWNER DECISION**: needs business-owner approval before build.
- **EXISTS / PARTIAL / NEW**: state relative to the current Katha codebase (EXISTS still requires verification; no module is assumed to work).

---

## 1. Product vision

An event experience platform, not a template shop. A host buys a premium invitation design, fills it in by hand, through an AI chat or by uploading documents, imports a guest list from any common format, and sends every guest a private, personalized link. Guests open that link (mostly inside WhatsApp or Instagram on a phone), see their own name and the ceremonies they are invited to, RSVP, send shagun or a blessing, and later share photos and videos in an event gallery. Hosts can buy downloadable copies of that event media. Influencers drive traffic and earn verified commissions. Administrators run the whole business from a separate portal.

Product principles (PROPOSED, derived from prompt sections 4, 11, 15):
1. **The guest link is the product.** It must open fast on a low-end phone inside an in-app browser, never break after it has been sent, and never expose another guest's data.
2. **Money is server-truth.** Prices, discounts, commissions and splits are computed and stored server-side, versioned and auditable.
3. **Guests are third parties.** They did not sign up. Collect the minimum, disclose tracking, delete on schedule.
4. **Visual premium, but usability first.** 3D/animation is progressive enhancement with a 2D fallback, never a requirement to read the invitation.
5. **Honest product.** No fake urgency, no fabricated "trending", no screenshot-proof promises, no claimed DRM, no claimed compliance without review.

## 2. Personas

| ID | Persona | Website | Goals | Key pains today |
|---|---|---|---|---|
| P-HOST | Event host (bride/groom, parent, birthday host, corporate organizer) | A | Beautiful invite fast; know who is coming; collect shagun safely; keep memories | Spreadsheet guest lists, "what time is dinner?" messages, forwarded JPEGs |
| P-COHOST | Co-host / family member helping the host | A | Edit guests, see RSVPs without the host's password | Shared logins |
| P-GUEST | Invited guest (often older, low-end Android, WhatsApp WebView, Hindi/regional reader) | A (guest pages) | Read details, RSVP, find venue, send blessing/shagun in under a minute, no login | Slow pages, tiny text, login walls |
| P-UPLOADER | Guest or participant uploading photos/videos | A (gallery) | Upload quickly from phone, see others' photos | Large files on poor networks |
| P-SADMIN | Super administrator | B | Full control, role assignment, emergency kill switches | — |
| P-ADMIN | Platform administrator | B | Manage users, events, templates, features | — |
| P-FIN | Finance team | B | Reconcile payments, approve payouts, process refunds, tax reports | Unreconciled gateway data |
| P-MKT | Marketing team | B | Coupons, campaigns, SEO/GEO, attribution | No campaign data |
| P-SUP | Customer support | B | Look up a user/event/order, resolve issues, issue approved refunds | No unified customer view |
| P-DES | Template designer (internal at first; external in P3) | B | Upload/version templates, preview on devices, pass QA | Templates hard-coded in TS today |
| P-INF | Influencer / affiliate | B (influencer area) | Links/codes, see attributed sales and earnings, request payout | Opaque attribution |

## 3. The two websites

### Website A — Customer product website (CONFIRMED)
Audiences: P-HOST, P-COHOST, P-GUEST, P-UPLOADER, anonymous visitors.

| Area | Scope summary | Katha state |
|---|---|---|
| Marketing homepage | Premium 3D/scroll experience; all sections listed in prompt 4.1 | PARTIAL (2D editorial homepage exists) |
| Template marketplace | Browse, search, filters (event type, language, price, style), live animated previews, mobile/desktop toggle, original vs discounted price, coupons, purchase | PARTIAL (gallery of 8 designs, no prices per template, no search/filters by price) |
| Host dashboard | Purchased templates, events (active/draft), guests, links, sends, visits, RSVPs, gifts, blessings, media, financial summary, analytics | PARTIAL |
| Customization studio | Manual edit, AI chat assistant, document/image upload, instant preview, drafts, publish, version history + restore | PARTIAL (live preview + autosave exist; no versions, no AI chat) |
| Guest management | Manual, CSV, XLSX, PDF, images; AI extraction; review & correct; dedupe | PARTIAL (paste-a-list + CSV export only) |
| Personal invitation pages | Per-guest secure URL, name, greeting, event details, RSVP, design | PARTIAL. Exists today as `/i/[slug]?g=token` (legacy, redirect only, OD-17). Future scheme: `https://invite.<domain>/i/{token}` on a dedicated guest domain (ADR-002; final name OD-11) |
| Gifts, shagun, blessings | Amount presets/custom, message, sender name, anonymous, confirmation, history, host reporting, display controls; staged G0/G1/G2 (BR-40) | PARTIAL (wishes wall; Razorpay gift to be disabled at G0) |
| Event social gallery | Upload/view/like photos & videos, comments/blessings, host moderation & privacy | NEW |
| Media downloads | Host purchases downloadable media; revenue share | NEW |
| Check-in | QR passes, door desk | EXISTS (not in master prompt; keep — see DISCOVERY_FINDINGS) |

### Website B — Administrator & Influencer portal (CONFIRMED)
Audiences: P-SADMIN, P-ADMIN, P-FIN, P-MKT, P-SUP, P-DES, P-INF. Separately deployable, same backend/business logic, same auth system with role-based access.

| Area | Scope summary | Katha state |
|---|---|---|
| Admin dashboard | KPIs listed in prompt 5.1 with filters (date, campaign, category, template, country) | NEW |
| Template management | Create/upload/edit/publish/unpublish/archive, categories, languages, pricing, promo periods, featured/trending flags, preview media, versions | NEW (templates are code) |
| Pricing & promotions | Base/sale price, % and fixed discounts, coupons, promo codes, referral and influencer discounts, campaigns, validity, usage and per-user limits, minimum order | NEW |
| Feature management | Flags, settings, entitlement restriction, gradual rollout, rollback, tenant/group targeting, versioned config | NEW (env `FEATURE_FLAGS` only) |
| User management | Search, profile, status, histories (events, purchases, refunds, support, audit), suspend, delete workflow | NEW |
| Analytics | Event taxonomy in prompt 5.6; funnels, cohorts, retention, LTV, attribution, template/influencer performance; consent-aware | NEW |
| SEO & GEO centre | Metadata, canonicals, sitemaps, robots, structured data, redirects, broken links, indexation, Search Console data, CWV, local landing pages, AI-search visibility where measurable | PARTIAL (static sitemap/robots/OG) |
| Influencer portal | Registration, approval, profile, agreements, links/codes/QR/assets, analytics, commissions, balance, payout requests | NEW (legacy prototype only) |
| Finance | Orders, payments, refunds, reconciliation, commission approval, payout processing, statements | NEW |
| Support | Unified customer view, internal notes, refund requests | NEW |
| Audit | Immutable record of admin, financial, permission and publish actions | NEW |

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
| SM-09 | Gift adoption | Events with ≥1 gift ÷ events with gifting enabled | Baseline |
| SM-10 | Influencer contribution | Share of revenue attributed to influencers (verified) | Baseline |
| SM-11 | Support load | Tickets per 100 published events | ≤ 5 |
| SM-12 | Guest link availability | Resolver success rate (see NFR-AV-01) | ≥ 99.95% monthly |

## 5. Release scoping by phase

Phases follow the master prompt's execution phases; product scoping below is for the build (Phase 6 onward). Detailed requirement priority is in FUNCTIONAL_REQUIREMENTS.md.

### P1 — MVP: "the core loop works for real money"
1. Accounts (host email/password + phone OTP PROPOSED), roles, admin MFA.
2. Template catalogue as **data** (manifest + schema + assets), 10-20 launch templates across wedding, engagement, birthday, anniversary, baby, party, religious/cultural.
3. Marketplace with search, filters, live preview, mobile/desktop toggle, server-computed price, coupon apply, Razorpay checkout, webhook-verified purchase → entitlement.
4. Studio: manual editing, document/image upload for event details, instant preview, drafts, publish, version history + restore.
5. Guest import: manual, CSV, XLSX (P1); AI-assisted PDF/image extraction with mandatory review (P1, behind flag); E.164 phone normalization; duplicate detection.
6. Per-guest secure links, revoke/regenerate, per-guest Open Graph preview, in-app-browser-safe rendering, WhatsApp assisted send + copy/QR/SMS/email share.
7. RSVP, wishes/blessings with moderation.
8. Gifting G0: real-money gifting off in the current app. Blessings work. G1 (direct guest → host UPI, flat gifting-feature fee, BR-49 safeguards) follows in R2. G2 (% commission via licensed split settlement) is gated on OD-04.
9. Host dashboard: events, guests, links, opens, RSVPs, gifts, blessings.
10. Admin portal (minimal): users, events, templates publish workflow, pricing, coupons, orders/payments/refunds view, feature flags, audit log.
11. Product analytics (first-party, consent-aware) for the purchase and send→RSVP funnels.
12. Baseline security, backups with a restore drill, monitoring.

### P2 — Growth and monetization
Event social gallery (upload, likes, comments, moderation); paid media downloads with revenue share; influencer portal, attribution, commissions, payouts; promotions engine at full depth (campaigns, influencer-specific discounts); conversational AI form-filling; bulk sending through WhatsApp Business API/SMS (DLT)/email with caps and opt-out; multi-ceremony events with per-guest ceremony access; advanced analytics (cohorts, LTV, attribution); SEO/GEO control centre; co-hosts; customer support tools; 3D homepage hero and premium 3D templates.

### P3 — Scale and enterprise
Multi-tenant white-label (planners/agencies), custom domains, external designer marketplace, video invitations with per-guest personalization (if approved), post-event memories book, advanced fraud scoring, additional markets/currencies.

> The phase split above is a **PROPOSAL**. The master prompt lists the gallery and media monetization as core platform features; the owner may pull them into P1. Impact: +4-6 weeks of P1 scope (media pipeline, moderation, protected delivery). See OD-03 in DISCOVERY_FINDINGS.md.

## 6. Explicitly out of scope (all phases unless the owner adds them)

| ID | Out of scope | Reason |
|---|---|---|
| OOS-01 | Platform-held wallet / stored-value balance for guests or hosts | Prompt 4.6; likely requires RBI PPI licence |
| OOS-02 | Platform moving money between users outside a licensed provider's settlement | Prompt 4.6 |
| OOS-03 | Screenshot or screen-recording prevention claims | Prompt 4.7; technically impossible in browsers |
| OOS-04 | DRM claims without an implemented, verified DRM system | Prompt 4.7 |
| OOS-05 | Automated posting to influencers' social accounts without official API permission | Prompt 6.2 |
| OOS-06 | Contacting people from scraped or purchased lists; unsolicited bulk DMs | Platform-ban and legal risk |
| OOS-07 | Device fingerprinting of guests | Privacy (DPDP) |
| OOS-08 | AI initiating or modifying payments, refunds, payouts or ledger records | Prompt 3.2 Agent 07 |
| OOS-09 | Fabricated SEO rankings, AI-search citations, testimonials, "trending" signals | Prompt 5.7, 15 |
| OOS-10 | Microservices without a measured need | Prompt 7, 15 |
| OOS-11 | Native mobile apps | Not requested; responsive web + PWA covers guests |
| OOS-12 | Seating plans, rooms/transport logistics | Not requested; Katha README also excludes them |
| OOS-13 | Legal/tax advice to hosts (e.g., gift taxability) | Platform is not an advisor |

## 7. Assumptions (to be confirmed)

| ID | Assumption | If wrong |
|---|---|---|
| A-01 | Launch market is India; INR first; currency field kept configurable | Payment provider and tax design change |
| A-02 | Launch languages: English + Hindi; architecture supports other Indic scripts | Font and i18n scope grows |
| A-03 | Razorpay remains the payment gateway (already integrated) | Payment adapter swap; ADR change |
| A-04 | One person can host multiple events; one purchased template can be used for N events per licence terms (OWNER DECISION OD-01) | Entitlement model changes |
| A-05 | Hosts are individuals or small businesses, not enterprises, in P1 | Tenancy model simpler in P1 |
| A-06 | Most guests open links in WhatsApp in-app browser on Android | Test matrix priority |
| A-07 | Brand name "Katha" is a working name | Rename checklist in README |
