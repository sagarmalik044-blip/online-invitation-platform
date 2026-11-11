# Owner Decisions Register

Owner: business owner (decides); Agent 00 records them. Each entry is binding. A later decision supersedes an earlier one only through a new entry here.

## Binding rules

| ID | Rule | Date |
|---|---|---|
| R-1 | **Nothing hard-coded.** Every text, offer, hook, price, commission, toggle, language, feature and provider is changeable, can be switched off, or removed from the admin portal or configuration, without code changes. | 2026-11-09 |
| R-2 | **Gateway switch in one click.** Payment gateways run as a combo, and the admin can switch or start a gateway in one click without the website stopping. | 2026-11-09 |
| R-3 | **Hosting replaceable.** Providers can be changed while scaling without affecting website functions. | 2026-11-09 |
| R-4 | **Approval before finalising.** One-way-door items (link formats, money flows, providers) are finalised only after explicit owner approval. | 2026-11-09 |

## Decisions

| ID | Decision | Date | Recorded in |
|---|---|---|---|
| OD-11 | **Brand InvitationHub.** Domains: website, marketplace and host dashboard on `invitationhub.store` (`www.` redirects); guest invitations on `invite.invitationhub.store`; staff portal on `admin.invitationhub.site`; influencer portal on `partners.invitationhub.site`. | 2026-11-09 | ADR-002 Amendment 4, Bible |
| OD-11a | **Guest link format:** `https://invite.invitationhub.store/{event-slug}/{token}`. The event slug is chosen by the host and is decorative. The guest's name is not in the URL; it appears on the page and in the preview card. `/i/{token}` is a short alias. | 2026-11-09 | ADR-002 Amendment 4 |
| B-05 | **Katha code moved** out of the repository to `C:\Users\sagar\Downloads\katha-app`. | 2026-11-09 | BLOCKERS |
| OD-02 | **Template purchases only** at launch. No subscriptions yet. | 2026-11-09 | Bible §2 |
| OD-07 | **Media downloads:** revenue goes to the platform. No host or uploader share. | 2026-11-09 | ADR-007 A2, BR-50/51 |
| OD-09 | **Influencer share** applies to every platform revenue stream, only when the host came through an influencer link, referral, coupon or promo code. Otherwise everything goes to the platform. On gift-related amounts the influencer cut is deducted in addition to the platform's cut. | 2026-11-09 | ADR-007 A2 |
| OD-09a | **Influencer payouts** run in AUTO or MANUAL mode, switchable by the admin. They are paid only after automated cross-checks and verification. The system produces a proof bundle, and the admin can cross-verify it. | 2026-11-09 | FR-PO-06, FR-PO-07 |
| OD-10 | **Launch languages:** English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu. More are added later as data. | 2026-11-09 | Bible §10, FR-EXP-05 |
| OD-10a | **Language switcher:** sticky and always visible while scrolling; changes language in one click; glows briefly at the start of a visit; respects reduced-motion; configurable from admin. | 2026-11-09 | FR-EXP-07 |
| OD-13 | **Photos only** in the event social gallery at launch. Video is kept as a later option. | 2026-11-09 | ADR-010 A1 |
| GH-1 | **Guest-to-customer hooks**, all admin-managed (edit, translate, A/B test, toggle, add new): preview-card brand line; call-to-action after RSVP or shagun; footer and gallery branding with real social proof; guest offer + host reward. | 2026-11-09 | FR-EXP-08, PROPOSED_ADDITIONS S-03/A-03 |

| OD-04 | **Shagun:** the gift goes directly to the host's UPI ID. The platform holds no gift money and takes no fee or commission on gifts at launch. A shagun ledger (guest-declared, host-confirmed) keeps gift history. Gift earning methods are added after scale, with counsel. | 2026-11-09 | Bible §2, ADR-007 A3 |
| OD-02b | **Exactly two revenue streams at launch:** template purchases and photo downloads. The influencer share applies to both for referred hosts. | 2026-11-09 | Bible §2 |
| OD-23 | **Gateway combo:** Cashfree primary, Razorpay secondary (warm), PayU optional third UPI route only with a signed 0% quote. One-click switch and automatic failover from the admin portal. | 2026-11-09 | Bible §14, ADR-007 A3 |
| OD-20 (superseded by OD-20 final below) | **Hosting, in principle:** start free for complete testing (no real users or money on free tiers). Then expand in stages as traffic grows, with load balancing. No shortcut or compromise on security or speed. Stage plan pending (`HOSTING_COMPARISON.md` §9.9). | 2026-11-09 | ADR-013 |

| OD-20 | **Hosting, final:** start production on **Oracle Cloud Always Free** (Mumbai/Hyderabad, Pay-As-You-Go account), with real users and payments. Cloudflare Pro in front (recommended for payments, ~₹2.4k/month), so total ≈ ₹3k/month. Mandatory safeguards from `HOSTING_COMPARISON.md` §9.10: pgBackRest every 60 s to two encrypted India stores, nightly restore test, IaC to rebuild on Oracle or Lightsail, Cloudflare Tunnel, MFA, container limits, full go-live gate. Load balancing is added as traffic grows. A pre-built emergency path covers moving to paid Oracle shapes, a second VM plus load balancer, then M1-HA or other platforms without downtime. **Accepted risk:** until M1-HA, a VM failure can stop RSVP, payments and the dashboard for 1-2 hours; guest pages stay up from cache. | 2026-11-09 | ADR-013 A3 |
| L-1 | **Guest link lifetime:** live until 24 h after the event day ends (admin-configurable; changes apply live to existing events). Then a dynamic, admin-managed promotional page with a few-step purchase funnel. | 2026-11-09 | PROPOSED_ADDITIONS S-01 |
| L-2 | **Multi-ceremony at launch:** per-guest function ticks; each guest sees only their template sections. | 2026-11-09 | S-05 |
| L-3 | **Name transliteration** at launch. | 2026-11-09 | S-07 |
| L-4 | **Thank-you and memories** sent automatically by the platform, only to guests who interacted; messages only with consent. | 2026-11-09 | S-08 |
| L-5 | **Music:** copyright-free library; host can change music; guest mute button in a bottom corner. Licence check before publishing. | 2026-11-09 | S-09 |
| L-6 | **Automatic template testing** with a defect report; failures block publishing. | 2026-11-09 | S-10 |
| L-7 | **Sending:** fast tap queue (WhatsApp, Instagram DM, Messenger) with personal links, plus email auto-send. | 2026-11-09 | R-02 |
| L-8 | **Pricing toolkit:** every legitimate market pricing mechanic, admin-managed. Fake reference prices, resetting timers and fake stock are not built (CCPA dark-pattern rules). | 2026-11-09 | R-04 |
| L-9 | **Children's data:** adult analytics and ads profiling with consent; no child profiling or ads; parental consent tick. | 2026-11-09 | R-05 |
| L-10 | **Content report and takedown** with legal timelines. | 2026-11-09 | R-03 |
| L-11 | **Guest opt-out list** not built now (owner); revisit before DPDP core obligations or platform-sent messaging. | 2026-11-09 | S-06 |

| L-12 | **Influencer verification just in time:** signup in seconds (no KYC) gives an instant promo code and referral link. Verification happens only at the first payout: PAN + bank account or UPI ID, checked automatically (PAN check, name check on bank/UPI, PAN-bank name match, duplicate PAN/bank, self-referral). Auto-approved when names match and fraud checks pass. Mismatch cases go to a separate admin tab with the signup and verification details, so the admin can contact them. Evidence (results, gateway reference IDs, timestamps) is stored encrypted; PAN is shown masked. | 2026-11-10 | FR-PO-07 |
| L-13 | **Payout transfer fee** (₹3-5) is deducted from the influencer's payout and shown on the statement. Admin can change this. | 2026-11-10 | ADR-007 |
| L-14 | **Anyone can be an influencer.** Signup optionally asks for Instagram, Facebook, YouTube or any social handle. A collaboration system lets influencers also promote InvitationHub's own social channels. A world-class affiliate suite (marketing kit, deep links/QR, campaigns, tiers, leaderboards, bonuses, disclosure helper, analytics) is to be detailed in design. | 2026-11-10 | FR-INF |
| L-15 | **Login:** email and Facebook only at launch. No phone OTP. Other methods stay available as admin toggles. Staff MFA unchanged. | 2026-11-10 | ADR-014 A2 |
| L-16 | **Bot protection** (Cloudflare Turnstile) on signup, login, RSVP and report forms; tested in WhatsApp in-app browsers. | 2026-11-10 | A-05 |
| L-17 | **Smart soft limits.** Genuine hosts are never blocked. Unusual activity raises the risk score and alerts the admin. Only bot-like speed is blocked at once. All thresholds are set by the admin. | 2026-11-10 | A-05 |
| L-18 | **Automatic fraud detection:** risk scoring (account age, link velocity, sensitive names such as celebrity/bank/government, UPI-name mismatch, external links, reports, bot score). A Risk tab with evidence; the admin can deep-investigate and pull detailed analytics; one-click stop. **The system never stops an event by itself.** No delays on host links. | 2026-11-10 | A-05 |
| L-19 | **Photo moderation at upload:** every photo is scanned before it is accepted. Nudity or violating content is rejected with a message ("this content violates the rules and cannot be shared"). Reported photos are hidden pending review by default (IT Rules), which the admin can switch. | 2026-11-10 | A-05, R-03 |
| L-20 | **Co-hosts** and **RSVP reminders** at launch. | 2026-11-10 | A-01, A-02 |
| L-21 | **AI search / GEO:** marketing pages open to AI crawlers; admin on/off. | 2026-11-10 | A-07 |
| L-22 | **On-call:** owner + one more person. | 2026-11-10 | A-08 |
| L-23 | **Defaults** (180 days guest data, 7-day refund, 13 months analytics) are admin-changeable within legal minimums. | 2026-11-10 | A-09 |

| C-1 | **Gallery and photo downloads are in R1.** Derived from OD-02b ("two earning methods now: templates and photo downloads"), so OD-03 is closed. Shagun (direct UPI), multi-ceremony, co-hosts, reminders and transliteration are also R1. | 2026-11-10 | T-029 reconciliation |
| C-2 | The **additive influencer cut on gift amounts** (OD-09) applies only if gift revenue is introduced later. At launch there is no gift revenue, so there is no gift cut. | 2026-11-10 | T-029 reconciliation |
| C-3 | **Phone OTP** can only be switched on after TRAI DLT registration. | 2026-11-10 | T-029 reconciliation |
| C-4 | **Thank-you messages** go by email only at launch (with consent), because the platform WhatsApp API is a later option. | 2026-11-10 | T-029 reconciliation |
| C-5 | **Email auto-send** includes a one-click unsubscribe (email-channel suppression only), as Gmail and Yahoo bulk-sender rules require. The cross-channel opt-out list stays deferred (L-11). | 2026-11-10 | T-029 reconciliation |
| C-6 | **Gallery moderation cover:** automated upload scan + hide-on-report + the on-call rota (owner + one person) handling escalations and government orders within legal timelines replaces the earlier "24×7 human moderation" gate ⚖. | 2026-11-10 | ADR-009 A3 |
| C-7 | **Text corrections on the owner's instruction; no decision changed.** An audit of `CONTEXT_CHECKPOINT.md` found stale text, which now matches existing decisions: Bible §4 shows the OD-24 outcomes, the Bible §25.4 OD-09 row carries the C-2 qualifier, T-027 is marked done, Agent 06's pending review is registered as T-035, and the checkpoint is corrected. | 2026-11-11 | Bible 1.0.1, checkpoint audit |
| C-8 | **Text corrections on the owner's instruction after a full project audit; no decision changed.** Stale lines now match existing decisions: the Bible (1.0.2 change-log row lists the sections), `BLOCKERS.md` (OD table), `PROJECT_STATE.md`, `TASK_REGISTRY.md`, `docs/README.md`, `docs/decisions/README.md`, `DISCOVERY_FINDINGS.md` (OD-03, CR-18), `BRD.md`, `PROPOSED_ADDITIONS.md` (heading), `DEVELOPMENT_STANDARDS.md` (E2E journeys) and the database draft labels. Two gaps are now on record: **OD-08 is open and needed for R1** (it was listed as a later-release item although C-1 put photo downloads in R1), and **the Prisma draft is partial** (37 catalogued tables not drafted; new task T-036). T-035 now also covers two more tables missing from the ERD. | 2026-11-11 | Bible 1.0.2, project audit |
| OD-01a | **One template purchase covers one event**, including all of that event's functions (mehendi, sangeet, wedding, reception and so on; FR-EVT-03). Another event needs another purchase; multi-event offers remain possible as bundles or coupons from the pricing toolkit (L-8). Changeable from admin (R-1). | 2026-11-11 | Bible §25.4 |
| OD-01b | **Guests per template purchase: unlimited at launch.** Planned later change (owner): guest limits per template, and pricing changed along with them. Both must be changeable from the admin portal without a code change (R-1). The data model already allows it (`entitlements.kind = GUEST_CAP` with `limit_value`). | 2026-11-11 | Bible §25.4, `DATA_MODEL.md` (`entitlements`) |
| OD-01c | **Free edits until the guest link lifetime ends** (24 h after the event day ends, L-1). After that the link stays as the promotional page. | 2026-11-11 | Bible §25.4 |
| OD-08a | **Photo download prices are set by the admin** and can be changed at any time, discounted or put on offer (pricing toolkit, L-8; R-1). The pricing *model* (slabs by photo count, per photo, or flat) is still open as OD-08. | 2026-11-11 | Bible §25.4 |
| L-24 | **Photos are compressed at upload**, lightly, to about the level Instagram uses; not heavily. Only the compressed photo is stored, so it is also what a host downloads. The exact size and quality are admin settings (R-1). | 2026-11-11 | Bible §25.4 note; propagation T-037 |
| L-25 | **The host sees the event's guest photos in locked form**, with a price tag and a download (purchase) control; buying the download unlocks them. **This supersedes the earlier position** that the host sees and approves every uploaded photo (UJ-06 step 5, FR-SOC-05). Guests keep the full social gallery as before: view, upload, like, comment, report. | 2026-11-11 | Bible §25.4 note; propagation T-037 |
| L-26 | **The host is notified when guests add photos**, by push notification or message, with wording such as "someone sent your event memories; download to see them". The wording must stay truthful (no false urgency, L-8). | 2026-11-11 | Bible §25.4 note; propagation T-037 |

## Pending decisions

| ID | Question | Status |
|---|---|---|
| OD-20a | Exact Stage 0 free stack and stage triggers | **Resolved** by OD-20 final (near-free production) |
| OD-01 | What one template purchase covers | **Resolved 2026-11-11** by OD-01a, OD-01b and OD-01c. Agent 00 note for Phase 4 design (not a decision): a host must not be able to reuse one purchase for another event by moving the event date |
| OD-08 | Photo download pricing model | **OPEN, needed for R1** (photo downloads are in R1, C-1). Recommended: tiered flat price per event (slabs by photo count). Prices themselves are admin-set (OD-08a) |
| L-25a | Follow-ups to L-24..L-26 that the owner has not answered yet: (1) a host can open any guest link and view the gallery there, so the lock is on the host dashboard and on downloads, not on viewing as a guest; (2) who approves or removes photos now that the host no longer sees them before paying; (3) which channels carry the host notification at launch (web push needs browser permission and, on iPhone, an installed web app; email and the dashboard are the dependable channels) | **OPEN** |
| OD-24 | 28 inferred requirements in `docs/product/PROPOSED_ADDITIONS.md` | **Resolved 2026-11-10**: all reviewed one by one (see PROPOSED_ADDITIONS and L-1..L-23) |
