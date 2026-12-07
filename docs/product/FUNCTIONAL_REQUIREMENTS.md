# Functional Requirements

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.2 (T-029: aligned with owner decisions L-1..L-23 and OD-02..OD-23, 2026-11-10; ready for the baseline v1.0 freeze). T-037 (2026-11-13): photo-gallery decisions L-24..L-30 propagated |
| ID scheme | `FR-<MODULE>-<nn>`; module codes follow the 28 domain modules in master prompt §7, plus `FR-EXP` (customer experience, cross-cutting) and `FR-RSK` (risk and abuse, ADR-019). IDs are stable; new IDs are appended at the end of their group. |
| Priority | **P1** = launch (R1) · **P2** = growth/monetization · **P3** = scale/enterprise · **Toggle (off)** = built as an admin option, switched off at launch · **Later** = not built at launch · **Not built now** = rejected for now by the owner |
| Source | **PROMPT** = stated in the master prompt · **OWNER** = owner decision (ID in brackets, see `docs/orchestration/OWNER_DECISIONS.md` and [PROPOSED_ADDITIONS.md](PROPOSED_ADDITIONS.md)) · **INFERRED-*** = not approved. All requirements are new; nothing is inherited from pre-existing code (ADR-017). |
| Releases | MASTER_BUILD_BIBLE §3 (R1-R4) decides scheduling. Roughly P1 ≈ R1, P2 ≈ R2/R3, P3 ≈ R4. A row that names a release (e.g. "R1") follows that release. |
| Hosts | Website A: `invitationhub.store` (site, marketplace, dashboard, studio, checkout) and `invite.invitationhub.store` (guest pages; sets no cookies and receives only the privilege-free host viewer hint, ADR-002 Amendment 6, L-27). Website B: `admin.invitationhub.site` (staff) and `partners.invitationhub.site` (influencers). Webhooks: `api.invitationhub.store`. Signed media: `media.invitationhub.store`. |
| Legend | ⚖ = needs counsel or CA sign-off before go-live |

Acceptance criteria (AC) are written to be testable. Every module additionally inherits the generic AC in §0.

## 0. Generic acceptance criteria (apply to every FR)
- G-AC1 Server-side validation rejects invalid input with a consistent error shape (`code`, `message`, `field?`, `requestId`).
- G-AC2 Authorization checked server-side on every read and write; cross-user/cross-tenant access returns 404 (not 403) for unowned resources.
- G-AC3 Mutations that cause side effects are idempotent where retried (idempotency key or natural key).
- G-AC4 Privileged and financial mutations write an audit record (FR-AUD-01).
- G-AC5 Loading, empty, error and permission-denied states exist in the UI.
- G-AC6 Works at 360 px width and in WhatsApp, Instagram, Facebook and Telegram in-app browsers for guest-facing pages.
- G-AC7 Nothing hard-coded (owner rule R-1): every number, text, offer, toggle, language and provider named in an FR is admin-configurable, versioned and can be switched off without a code change.
- G-AC8 Every user-facing string comes from i18n keys and exists in all seven launch languages (FR-EXP-05).

---

## 1. Authentication (AUTH)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-AUTH-01 | Email sign-up/login for hosts and influencers: password or magic link | P1 | PROMPT + OWNER (L-15) | Password hashed with a memory-hard KDF; magic link single-use with expiry ≤ 15 min (configurable); login rate-limited per IP+account; generic error on bad credentials; Turnstile per FR-AUTH-11 |
| FR-AUTH-02 | Phone OTP login: built as a provider option, **off at launch** | Toggle (off) | PROMPT + OWNER (L-15) | Off by default in every environment and not shown on any login page while off. When the admin switches it on: OTP 6 digits, expiry ≤ 5 min, max attempts and resend cooldown configurable; sent only through a DLT-registered SMS template or a WhatsApp authentication template. The toggle cannot be switched on until DLT registration is recorded ⚖ |
| FR-AUTH-03 | Password reset via email link | P1 | PROMPT | Single-use token, expiry ≤ 30 min, all sessions revoked on reset |
| FR-AUTH-04 | MFA (TOTP) mandatory for every staff role on `admin.invitationhub.site` | P1 | PROMPT | Staff cannot access the portal without MFA enrolled; recovery codes; MFA reset audited; unchanged by L-15 |
| FR-AUTH-05 | Secure sessions | P1 | PROMPT + OWNER (L-27) | `__Host-` cookies (HttpOnly, Secure, SameSite, no `Domain`); idle and absolute timeouts configurable; staff sessions shorter; revoke-all-sessions; no cookie is ever set on `invite.invitationhub.store`, and the only cookie it receives is the privilege-free host viewer hint, which grants nothing (ADR-002 Amendment 6; FR-SOC-08) |
| FR-AUTH-06 | Google sign-in: built as a provider option, **off at launch** | Toggle (off) | PROMPT + OWNER (L-15) | Not shown while off; never the default method; when switched on, account linking by verified email only |
| FR-AUTH-07 | Guest access by link token (no account) | P1 | PROMPT | Token grants access only to that guest's invitation view, RSVP, shagun, gallery (if enabled), within the link lifetime (FR-INV-13) |
| FR-AUTH-08 | Separate identity realms: staff on `admin.invitationhub.site`, influencers on `partners.invitationhub.site` | P1 | PROMPT + OWNER (OD-11) | A host account cannot be granted staff roles without super-admin action; staff login only on the admin host; partner sessions require MFA before the first payout |
| FR-AUTH-09 | Facebook Login for hosts and influencers | P1 | OWNER (L-15) | Works on desktop and inside the Facebook and Instagram in-app browsers; scopes limited to public profile + email; account linking by verified email only; if Facebook returns no email, the user adds and verifies one before the first purchase or payout |
| FR-AUTH-10 | Login methods are admin toggles per realm (customer, partner) | P1 | OWNER (L-15, R-1) | Admin switches email password, magic link, Facebook, Google and phone OTP on or off and sets display order; launch state = email + Facebook on, Google and phone OTP off; change effective ≤ 60 s; switching a method off never locks anyone out (affected users are offered an email magic link); every change audited; staff MFA cannot be switched off |
| FR-AUTH-11 | Bot protection (Cloudflare Turnstile) on signup, login, RSVP and report forms | P1 | OWNER (L-16) | Token verified server-side (Siteverify) before the action runs; invisible/managed mode, so normal users see no puzzle; passes on real devices in WhatsApp, Instagram, Facebook and Telegram in-app browsers (Android and iOS); if Turnstile is unreachable, RSVP and report stay available under tighter rate limits (genuine guests are never blocked) and the outage is logged; per-form toggle in admin |

## 2. User management (USER)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-USER-01 | Profile: name, email, phone, language, notification preferences | P1 | PROMPT | Email change requires verification; phone is stored as a contact detail and verified only while phone OTP is switched on (FR-AUTH-02) |
| FR-USER-02 | Roles & permissions (RBAC): HOST, CO_HOST, INFLUENCER, SUPER_ADMIN, ADMIN, FINANCE, MARKETING, SUPPORT, DESIGNER | P1 | PROMPT | Permission matrix documented; checks enforced per API; role change audited |
| FR-USER-03 | Co-hosts per event with scoped permissions | P1 (R1) | OWNER (A-01, L-20) | Host invites by email (or shares an invite link through the tap queue); scopes: view guests, edit guests, edit content, send, view shagun ledger, view finances; a co-host can never change the UPI payee, delete the event or manage co-hosts unless the host grants "manage"; revocation effective immediately; every action attributed to the co-host; concurrent edits per FR-CUST-09 |
| FR-USER-04 | Account status: active, suspended, pending deletion, deleted | P1 | PROMPT | Suspended users cannot log in; their published invitations behave per BR-76 |
| FR-USER-05 | Self-service data export | P1 | PROMPT | Async job; archive available ≤ 24 h; link expires |
| FR-USER-06 | Self-service account deletion with grace period | P1 | PROMPT | Re-auth required; grace period configurable; financial records retained per legal policy |

## 3. Tenant management (TEN)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-TEN-01 | Every customer-owned record carries an owner/tenant scope | P1 | PROMPT | Automated test: user A cannot read/write any of user B's events, guests, media, orders |
| FR-TEN-02 | Workspaces for planners/agencies with members | P3 | PROMPT | Members see only workspace events |
| FR-TEN-03 | Custom domains / white-label per workspace | P3 | PROMPT | TLS automated; guest links survive domain addition |

## 4. Template marketplace (MKT)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-MKT-01 | Browse templates by category (wedding, birthday, anniversary, baby, engagement, party, religious/cultural, other) | P1 | PROMPT | Category pages are server-rendered and indexable |
| FR-MKT-02 | Keyword search with typo tolerance | P1 | PROMPT | "weding" returns wedding templates; empty state suggests categories |
| FR-MKT-03 | Filters: event type, language (7 launch languages), price range, design style, 2D/3D/animated | P1 | PROMPT | Filters combinable; URL reflects state (shareable) |
| FR-MKT-04 | Template detail: live animated preview with sample data, mobile/desktop toggle, languages, music preview, what's included | P1 | PROMPT | Preview uses the same renderer as real invitations; reduced-motion honoured |
| FR-MKT-05 | Price display: original and discounted price from server | P1 | PROMPT + OWNER (L-8) | Strike-through shown only when the reference price is the lowest real price of the last 30 days (BR-101); no fake MRP |
| FR-MKT-06 | Featured, trending, premium collections | P1 | PROMPT | "Trending" derived from real data or labelled as editorial pick |
| FR-MKT-07 | Purchase flow with coupon entry (see PAY, PRM) | P1 | PROMPT | Server quote → order → payment → entitlement |
| FR-MKT-08 | "My templates" in dashboard | P1 | PROMPT | Lists entitlements with version and licence scope |
| FR-MKT-09 | Watermarked preview until entitlement | P1 | PROMPT | Clean assets never served to non-entitled users (verified by test) |
| FR-MKT-10 | Recommendations ("similar", "for your event type") | P2 | PROMPT | Based on category/tags; no personal-data profiling beyond consent; never based on a child's data (FR-ANL-08) |

## 5. Template rendering (REN)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-REN-01 | Templates defined as versioned data (manifest + field schema + assets + theme + animation profile + music default) | P1 | PROMPT | Adding a template requires no code deployment |
| FR-REN-02 | One renderer for marketplace preview, studio preview, published invitation, guest link | P1 | PROMPT | Visual regression tests per template |
| FR-REN-03 | Multi-language content per template in the seven launch languages (Latin, Devanagari, Gujarati, Bengali, Tamil, Telugu scripts) with font fallback | P1 | PROMPT + OWNER (OD-10) | Every launch language verified by template QA (FR-REN-11); missing glyph falls back without tofu; fonts subset and loaded per script |
| FR-REN-04 | Design variations (color/theme/layout variants) per template | P1 | PROMPT | Variant is a template-version property, selectable by host |
| FR-REN-05 | Capability tiers: 3D → 2D animated → static, auto-selected by device/WebGL/reduced-motion/data-saver | P1 | PROMPT | WebGL failure never blanks the invitation |
| FR-REN-06 | Personalization variables with fallbacks and max lengths (`{{guest.first_name}}` → "Dear Guest") | P1 | PROMPT | Missing variable never renders literal placeholder; HTML escaped; uses the host-corrected transliteration (FR-GST-13) |
| FR-REN-07 | Event pins a template version; template updates opt-in | P1 | PROMPT | Publishing a new template version does not change existing events |
| FR-REN-08 | Video invitation templates | Wanted; release open (L-39a) | OWNER (OD-13, L-39) | **L-39 (2026-12-06): wanted** as one of the template formats (FR-REN-13); until its release is decided (L-39a) the video pipeline, `VideoProvider` and the video tables stay behind a disabled flag. Video in the event gallery stays photos only at launch (OD-13) |
| FR-REN-09 | Per-guest section composition for multi-ceremony events | P1 (R1) | OWNER (L-2, S-05) | Each guest's invitation is composed from only the sections of the functions ticked for that guest (FR-GST-09), including animated and 3D sections; text, venue, times, images, audio and 3D files of excluded functions never appear in that guest's HTML, API payload, OG card, cache entry or signed-asset list (network-capture test); the cached shell holds no function-specific data |
| FR-REN-10 | Invitation music with a guest mute button | P1 | OWNER (L-5, S-09) | Music starts only after a user gesture (tap-to-open); a mute/unmute button stays in a bottom corner at every scroll position, target ≥ 24×24 CSS px with an accessible name; the choice persists for the guest's session; audio is lazy-loaded after the tap and never delays first render; data-saver mode does not preload audio |
| FR-REN-11 | Automatic template QA with a defect report; failed templates cannot publish | P1 | OWNER (L-6, S-10) | Runs on every template version: device tiers (NFR-FT-01..05), WhatsApp/Instagram/Facebook/Telegram in-app browsers, all 7 languages, long, short and missing names, slow network (3G profile), every function combination of multi-ceremony templates, reduced motion, size and speed budgets (NFR-PF-05, NFR-PF-07, NFR-PF-10); produces a defect report per check with screenshots; any failed blocking check sets the version to QA_FAILED and disables publish; admin can re-run; results stored with the version |
| FR-REN-13 | Template formats: 3D, 2D, video, PDF and more, each made from the same template data and the host's event data, so one customisation feeds every format | Wanted; release of each format open (L-39a) | OWNER (L-39) | Each format is offered per template where it exists; the marketplace filters and shows formats; the contents of the video and PDF formats, how they are sold and the 3D level are decided under L-39a. Prototype (Phase 4): design prototypes per `prototype/web/PHASE-4-PLAN.md` B9 |
| FR-REN-14 | Templates are complete mobile invitation websites of the type of the owner's reference (an opening, painted art, the guest's name, countdown, couple, families, functions, gallery, venues, reply, blessings, shagun, contacts, music) with original art; one pilot first | P1 | OWNER (L-38) | Art is original (no copy of the reference), with a licence record per file (FR-REN-12); the pilot "Rajmahal" is built in the prototype and the templates section stays incomplete until the owner's corrections (L-39) |
| FR-REN-12 | Automatic licence check before a template is published | P1 | OWNER (L-5, S-09) | Every font, image, illustration, 3D model and music track in the package references a licence record (source, licence type, scope, attribution, expiry); a missing, expired or out-of-scope licence blocks publish and names the asset; admin is warned before a licence expires (lead time configurable) |

## 6. Event management (EVT)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-EVT-01 | Create/edit/archive events with type, title, hosts, dates, timezone, venue, address, map location, contacts, messages | P1 | PROMPT | Timezone-correct display for guests in other zones |
| FR-EVT-02 | Event lifecycle DRAFT → PUBLISHED → ENDED → ARCHIVED (+ SUSPENDED by an admin only) | P1 | PROMPT + OWNER (L-18) | Allowed transitions enforced server-side; SUSPENDED is set only by an admin action (FR-RSK-04) |
| FR-EVT-03 | Multiple functions (ceremonies/sub-events) per event, e.g. mehendi, sangeet, wedding, reception, each with its own date, time, venue and template sections | P1 (R1) | OWNER (L-2, S-05) | Each function independently editable; a guest sees only the functions ticked for them (FR-GST-09, FR-REN-09); RSVP per function (FR-RSVP-03) |
| FR-EVT-04 | Event privacy: public link, guest-links-only, passcode | P1 | PROMPT | Passcode attempts rate-limited |
| FR-EVT-06 | Add-to-calendar (ICS/Google) | P1 | PROMPT | Correct timezone in ICS; one entry per function the guest is invited to |
| FR-EVT-07 | Event dashboard with KPIs (sent, visits, RSVPs per function, shagun declared and confirmed, blessings, photos) | P1 | PROMPT | Numbers reconcile with underlying records; declared and confirmed shagun never summed |
| FR-EVT-08 | Event-level reports export (CSV) | P1 | PROMPT | Guests, RSVPs, shagun ledger (host view), blessings |
| FR-EVT-09 | Children's events: parental consent tick | P1 | OWNER (L-9, R-05) | When an event is a child's event (event type or host flag), publish requires the host to tick a parental-consent statement that records responsibility with the parent; tick, wording version, timestamp and account are stored; the event is flagged `child_event` for FR-ANL-08 and BR-93 |

## 7. Event customization (CUST)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-CUST-01 | Form-based editing of all template fields | P1 | PROMPT | Required-field validation per template schema |
| FR-CUST-02 | Instant live preview without full reload | P1 | PROMPT | Preview update ≤ 300 ms after input (debounced) on mid-range laptop |
| FR-CUST-03 | Autosave drafts | P1 | PROMPT | No data loss on tab close after last autosave indicator |
| FR-CUST-04 | Revision history with restore | P1 | PROMPT | Each save = revision; restore creates new draft; publish = immutable version |
| FR-CUST-05 | Publish / republish with diff and "links already sent" warning | P1 | PROMPT | Guest links show latest published version only after republish |
| FR-CUST-06 | Upload photos (cover, couple, gallery-in-invite) | P1 | PROMPT + OWNER (A-05) | Images only, verified and re-encoded (FR-MED-11); scanned at upload (FR-MED-09); stored privately until published |
| FR-CUST-07 | AI conversational assistant to fill fields | P2 | PROMPT | See FR-AI-06 |
| FR-CUST-08 | Upload document/image to auto-fill event details | P1 | PROMPT | See FR-AI-02; host confirms before save |
| FR-CUST-09 | Optimistic concurrency for co-host edits | P1 (R1) | OWNER (A-01) | Conflicting save prompts, no silent overwrite |
| FR-CUST-10 | Host changes the invitation music from the copyright-free library | P1 | OWNER (L-5) | Host can preview, pick or switch off music; only tracks with a valid licence record (FR-MED-10) are offered; the choice is saved per event; otherwise the template default plays; no upload of the host's own audio at launch |
| FR-CUST-11 | External links in invitation text restricted to an allow-list and safety-checked | P1 | OWNER (A-05) | Admin-managed allow-list (e.g. map providers); any other URL renders as plain text and the host is told why; allowed links are checked against a URL-reputation source at save and periodically; a flagged link is disabled and raises the risk score (FR-RSK-01) |

## 8. Guest management (GST)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-GST-01 | Manual add/edit/remove guests (names, phone numbers and other permitted information) | P1 | PROMPT | — |
| FR-GST-02 | Import CSV (not behind a flag) | P1 (R1) | PROMPT | Column mapping UI; downloadable sample CSV; optional column for function ticks |
| FR-GST-03 | Import XLSX (not behind a flag) | P1 (R1) | PROMPT | First sheet default, sheet picker; formulas read as values |
| FR-GST-04 | Import PDF and images via AI extraction | R1, one flag per input type | PROMPT | PDF and image are separate flags. Each is enabled only after it passes its AI_EVALUATION thresholds (`docs/ai/AI_EVALUATION.md`); while a flag is off the option is hidden and CSV/XLSX/manual stay available. See FR-AI-03..05 |
| FR-GST-05 | Staging batch + review/correct/approve before commit | P1 | PROMPT | No guest row created before approval |
| FR-GST-06 | Phone normalization to E.164 with default country | P1 | PROMPT | "98765 43210", "+91-9876543210", "09876543210" → `+919876543210` |
| FR-GST-07 | Duplicate detection (within batch and against existing) | P1 | PROMPT | Same phone or same normalized name+group flagged |
| FR-GST-08 | Guest search/filter/sort; virtualized list for large events | P1 | PROMPT | 5,000 guests scroll smoothly |
| FR-GST-09 | Per-guest function ticks | P1 (R1) | OWNER (L-2, S-05) | Host ticks, per guest, which functions they are invited to: individually, in bulk by group, or from an import column; changes apply on the guest's next page load; the server rejects an RSVP for a function not ticked for that guest |
| FR-GST-10 | Guest opt-out / suppression list | Not built now | OWNER (L-11, S-06) | Not built at launch. Revisit before the DPDP core obligations (~13 May 2027) or before any platform-sent bulk messaging. Consent for platform messages is still captured per message type (FR-NTF-06) |
| FR-GST-11 | Export guests CSV | P1 | PROMPT | Respects host and co-host permissions |
| FR-GST-12 | Import undo within window | P2 | PROMPT | BR-66 |
| FR-GST-13 | Name transliteration into the invitation's script | P1 (R1) | OWNER (L-3, S-07) | On import or edit, each guest name is transliterated (through the `ai` module into `name_transliterations`) into the script of the invitation language; the original is kept; the host sees both, can correct any result, and the correction wins on every later render; low-confidence results are flagged for review; guest page and OG card use the corrected form |

## 9. Invitation generation (INV)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-INV-01 | Unique, secure, non-guessable link per guest on the guest subdomain | P1 | PROMPT + OWNER (OD-11a, L-27) | ≥ 128-bit CSPRNG token; canonical `https://invite.invitationhub.store/{event-slug}/{token}` (event slug decorative; `/i/{token}` alias); `invite.invitationhub.store` sets no cookies and receives only the privilege-free host viewer hint (ADR-002 Amendment 6); guest name never in the URL |
| FR-INV-02 | Personalized view: name, greeting, event details, invited functions, RSVP info, design | P1 | PROMPT | — |
| FR-INV-03 | Revoke and regenerate link | P1 | PROMPT | Revoked token shows friendly page; regenerate issues new token |
| FR-INV-04 | Link lifecycle: ACTIVE, REVOKED, EXPIRED; a friendly page for each | P1 | PROMPT + OWNER (L-1) | Never a raw 404 for a known token; EXPIRED (lifetime over, FR-INV-13) shows the post-event page (FR-EXP-09) |
| FR-INV-05 | Per-guest Open Graph preview card (no PII beyond first name) with the admin-managed brand line | P1 | OWNER (S-03, GH-1) | WhatsApp shows the guest-specific title on Android + iOS; brand line from FR-EXP-08 |
| FR-INV-06 | Token never in referrer or third-party requests | P1 | PROMPT | `Referrer-Policy` set; no third-party scripts on guest pages without consent |
| FR-INV-07 | Share per guest: WhatsApp, Instagram DM, Messenger, email, copy link, QR, native share sheet (SMS only through the device share sheet) | P1 | PROMPT + OWNER (L-7) | Message template editable per language; status SHARED recorded when the host taps; the platform never sends automatically from the host's personal WhatsApp, Instagram or Facebook |
| FR-INV-08 | Fast tap queue for WhatsApp, Instagram DM and Messenger with personal links | P1 | PROMPT + OWNER (L-7, R-02) | Host steps through guests one tap per guest; personal link and message pre-filled where the app allows, otherwise copied to the clipboard and the app opened; progress persists across sessions and devices; no automation acts inside the host's accounts |
| FR-INV-09 | Platform API sending (WhatsApp Business API, SMS) | Later | PROMPT + OWNER (L-7, L-11, R-06) | Not built at launch. Enabling it needs the opt-out-list revisit (FR-GST-10), WABA and template approvals, and DLT registration for SMS ⚖ |
| FR-INV-10 | Public (non-personal) event link | P1 | PROMPT | Generic greeting; RSVP requires name |
| FR-INV-11 | Group/family link | P2 | INFERRED-SKILL | One link for a household. Not approved: registered for an owner decision as S-12 in [PROPOSED_ADDITIONS.md](PROPOSED_ADDITIONS.md) §3 (awaiting owner decision) |
| FR-INV-12 | In-app browser compatibility layer (detect WebView, fallback, "open in browser" hint) | P1 | OWNER (S-04) | Tested on real devices in WhatsApp, Instagram, Facebook and Telegram WebViews |
| FR-INV-13 | Guest link lifetime as a live admin setting | P1 | OWNER (L-1, S-01) | Default: live until 24 h after the event day ends (event timezone; for multi-ceremony events, the last function's day); global admin setting with an optional per-event override, **read at request time**, so a change applies immediately to existing events; after the lifetime the token resolves to the post-event page (FR-EXP-09); RSVP and shagun close; CDN entries are purged at expiry by a scheduled job |
| FR-INV-14 | Email auto-send of personal links | P1 | OWNER (L-7, R-02) | Host selects guests with an email address and sends in one action; each email carries the guest's personal link, host and event name, and a report link; per-host daily cap and schedule admin-set; per-guest delivery status (queued, sent, bounced, complained); SPF/DKIM/DMARC pass; bounces flagged to the host; whether invitation emails need a suppression list is part of the L-11 revisit ⚖ |
| FR-INV-15 | Report button on every invitation | P1 (R1) | OWNER (A-05, L-10) | In the invitation footer at all times; Turnstile-protected (FR-AUTH-11); categories (fake event/fraud, phishing link, abuse, impersonation, other); a report raises the risk score and opens or updates a case (FR-RSK-02); it never hides or stops the invitation by itself (BR-122); reporter gets an acknowledgement with a reference id |

## 10. RSVP (RSVP)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-RSVP-01 | Attending / maybe / declined, with an optional message | P1 | PROMPT | One current response per guest per function; changes are kept as history; Turnstile per FR-AUTH-11 |
| FR-RSVP-02 | Edit RSVP until deadline | P1 | PROMPT | After deadline: read-only with host contact |
| FR-RSVP-03 | Per-function RSVP | P1 (R1) | OWNER (L-2, S-05) | Guest answers only for functions ticked for them (FR-GST-09); host sees counts per function |
| FR-RSVP-04 | Host notification on RSVP (digest) | P2 | PROMPT | Configurable frequency |
| FR-RSVP-05 | RSVP reminders to non-responders | P1 (R1) | OWNER (A-02, L-20) | The platform prepares reminder lists of non-responders on a schedule; sent through the host's tap queue (FR-INV-08) or email auto-send (FR-INV-14); maximum frequency admin-set, host chooses within it; a guest who answers drops off the next reminder; no reminder after the RSVP deadline or the link lifetime |
| FR-RSVP-06 | RSVP via public link with name matching | P1 | PROMPT | Ambiguous match asks host, never merges silently |

## 11. AI processing (AI)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-AI-01 | Provider-agnostic AI gateway with timeouts, cost limits, fallback, logging without PII | P1 | PROMPT | Provider swap requires config only |
| FR-AI-02 | Extract event details from text/image/PDF | P1 | PROMPT | Output validated against schema; confidence per field |
| FR-AI-03 | Extract guests from CSV/XLSX (deterministic first, AI only for messy columns) | P1 | PROMPT | Clean CSV import uses no AI call |
| FR-AI-04 | Extract guests from PDF/images (OCR/vision) | R1, one flag per input type | PROMPT | Field-level confidence; uncertain/missing flagged. PDF and image flags turn on independently, only when that type meets its AI_EVALUATION thresholds; evaluation results are recorded before enabling. CSV/XLSX (FR-AI-03) are not flagged |
| FR-AI-05 | Human review mandatory before commit | P1 | PROMPT | AI output lands only in staging tables |
| FR-AI-06 | Conversational form-filling assistant | P2 | PROMPT | Assistant proposes field changes; host applies; full transcript not retained beyond configured period |
| FR-AI-07 | AI content suggestions (wording, translation) | P2 | PROMPT | Host-editable; labelled as suggestion |
| FR-AI-08 | Prompt-injection resistance | P1 | PROMPT | Uploaded content treated as data; AI has no tools that mutate data; schema-validated output |
| FR-AI-09 | AI never initiates or modifies payments/ledger/payouts | P1 | PROMPT | No AI code path has write access to payment modules (architecture test) |
| FR-AI-10 | Per-event / per-user AI quotas | P1 | PROMPT | Quota exceeded → friendly message; manual path remains |

## 12. Payments (PAY)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-PAY-01 | Server-side quote with expiry for every purchase | P1 | PROMPT | Client cannot submit an amount |
| FR-PAY-02 | Gateway order creation with idempotency | P1 | PROMPT | Same checkout key → same order |
| FR-PAY-03 | Payment state only from verified webhook / server fetch | P1 | PROMPT | Webhooks only on `api.invitationhub.store`; signature verification with timing-safe compare; frontend callback alone never grants entitlement |
| FR-PAY-04 | Webhook dedup and replay safety | P1 | PROMPT | Same event id processed once |
| FR-PAY-05 | Immutable double-entry ledger for orders (template purchases, photo downloads), refunds, influencer commissions, payouts and payout fees | P1 | PROMPT + OWNER (OD-04, OD-07) | Sum of entries per transaction = 0; no UPDATE/DELETE on ledger rows (DB-enforced); gifts post **no** ledger entries at launch (BR-40, BR-140) |
| FR-PAY-06 | Refunds (full/partial) with finance approval | P1 | PROMPT | Refund via the original gateway's API; ledger reversal; entitlement revoked per BR-08 |
| FR-PAY-07 | Daily reconciliation against gateway settlement reports (per gateway) | P1 | PROMPT | Mismatches raise alerts and a finance task |
| FR-PAY-08 | Tax computation and automatic GST invoice for every paid order | P1 | PROMPT + OWNER (R-06) | Invoice generated automatically and available in the dashboard and by email within 5 min of capture; sequential numbering per financial year; rules CA-reviewed ⚖ |
| FR-PAY-09 | Payment failure handling and retry UX | P1 | PROMPT | Failed attempt never shows success |
| FR-PAY-10 | Chargeback/dispute recording | P2 | PROMPT | Linked to order; stays on the original gateway; triggers commission clawback |
| FR-PAY-11 | Demo/test mode can never be enabled in production | P1 | PROMPT | Production boot fails if demo flag set |
| FR-PAY-12 | Multi-gateway combo with one-click switch | P1 | OWNER (R-2, OD-23) | Cashfree primary, Razorpay secondary (warm), PayU optional third UPI route only with a signed 0% quote, all behind `PaymentProvider`; admin switches or starts a gateway in one click with maker-checker; a one-person kill switch is allowed in an emergency and must be reviewed by a second admin within 24 h (alert if not); new checkouts switch in seconds without downtime; refunds and disputes finish on the original gateway |
| FR-PAY-13 | Per-method routing and automatic failover on health checks | P1 | OWNER (R-2, OD-23) | Routing rules per method (UPI, card, netbanking) and gateway in `routing_rules`; health (success rate, latency, error codes) per gateway and method in `provider_health`; when a route falls below admin-set thresholds, new checkouts for that method move to the next healthy gateway and the admin is alerted; a checkout already in progress is never moved; failback manual or after an admin-set stable period |
| FR-PAY-14 | Gateway console in admin | P1 | OWNER (R-2) | Shows each gateway's state, health, routing share and last switch; switch and start actions show the impact before confirmation; every change audited with a reason |

## 13. Gifts and blessings (GIFT)
**Decided (OD-04, 2026-11-09; ADR-007 Amendment 3):** the guest pays the host **directly to the host's UPI ID** (QR scan or copied UPI ID). The platform holds no gift money and charges **no fee or commission** on gifts at launch. The dashboard keeps a **shagun ledger** (guest-declared, host-confirmed) as a record only. Gift earnings (G2 split settlement, or a guest platform fee) are deferred until after scale and need counsel ⚖. Shagun safeguards are part of the R1 abuse controls (A-05).

| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-GIFT-01 | Host turns on shagun by registering their own UPI ID; the platform verifies it and fetches the registered payee name | P1 | PROMPT + OWNER (OD-04, A-05) | No purchase and no fee; VPA format check plus validation through the active gateway's VPA-verify API (no money moved); verified name stored in `host_upi_payees`; shagun UI hidden unless every BR-47 condition holds; a payee name that does not match the host's account name raises a risk signal (FR-RSK-01) and is shown to the host, never blocked |
| FR-GIFT-02 | Guest pays the host directly: UPI QR and copyable UPI ID (plus a UPI intent where the browser allows); preset or custom amount suggestions | P1 | PROMPT + OWNER (OD-04) | QR and UPI URI built server-side with every parameter URL-encoded; amount bounds per BR-43; note carries a short gift reference, never guest PII; the gift flow makes no gateway call and no money reaches a platform account (architecture test) |
| FR-GIFT-03 | Sender name, message, anonymous option | P1 | PROMPT | Anonymous hides the name from the host view and public display; before paying, the guest sees that the UPI app may still show their identity to the host (BR-44) |
| FR-GIFT-04 | No fee or commission on gifts at launch; G2 deferred | P1 (G2 Later) | OWNER (OD-04) | Neither checkout nor the shagun sheet ever shows a gift fee; no `gift_fee_rules` version can be activated (validation rejects it); G2 fields stay in the schema; no G2 adapter or flag is built; any gift earning method needs a new owner decision, provider approval and counsel sign-off ⚖ |
| FR-GIFT-05 | Guest declaration | P1 | PROMPT + OWNER (OD-04) | After paying in the UPI app the guest may tap "I've paid", which records a DECLARED entry in the shagun ledger; copy never says "payment successful" or "verified"; a pending declaration survives a WebView reload by gift reference |
| FR-GIFT-06 | Shagun ledger for the host (guest-declared, host-confirmed) | P1 | PROMPT + OWNER (OD-04) | Lists DECLARED / HOST_CONFIRMED / DISPUTED_BY_HOST; host marks each received or not received; declared and confirmed totals shown separately, never summed as "received"; CSV export; record only: not a balance and not in the financial ledger |
| FR-GIFT-07 | Host controls public display of sender names, amounts (default hidden) and messages | P1 | PROMPT | BR-45 |
| FR-GIFT-08 | Blessings without money (wishes wall) with moderation; owned by the `rsvp` module | P1 (R1) | PROMPT | Moderation default per BR-90; works with shagun off |
| FR-GIFT-09 | No sensitive transaction info on public pages | P1 (R1) | PROMPT | Public pages never show payment references, amounts (unless the host opts in) or contact data; the UPI ID and verified name appear only inside the shagun sheet for a valid guest token, never in the cached shell, OG tags or HTML source |
| FR-GIFT-10 | Shagun safeguards (gate for shagun) | P1 (gate) | PROMPT + OWNER (A-05) | BR-49 (a)-(e) each covered by a test; NFR-CP-02 real-device QR/copy-UPI test passed in WhatsApp, Instagram and Facebook WebViews before shagun ships; an admin suspension of shagun takes effect ≤ 60 s |
| FR-GIFT-11 | Verified payee name shown to guests | P1 | OWNER (A-05) | The shagun sheet shows "Goes to: <verified name>, verified" from the stored VPA validation; with no verified name, shagun stays hidden; after a UPI change, the new name shows only when the 24 h cooling period ends (BR-49 a) |
| FR-GIFT-12 | Gifting cool-down for new events | P1 | OWNER (A-05) | Shagun becomes available only after an admin-set period from the event's first publish (BR-49 b); the host sees when it opens; the invitation and links are never delayed by it |

## 14. Media management (MED)
**Photos only at launch (OD-13, ADR-010 Amendment 1).** Video is a later option behind a flag. Release slot of the gallery: see the OD-03 note in [DISCOVERY_FINDINGS.md](DISCOVERY_FINDINGS.md) §1. The upload-time scan, image verification and music library are R1 because host invitation photos and template music ship at launch.

| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-MED-01 | Upload photos to object storage (R2) with resumable upload | P1 (R1) | PROMPT + OWNER (OD-13) | Resumable on flaky networks; limits configurable from admin; no video upload path while the video flag is off |
| FR-MED-02 | Validation: magic-byte type check, size, malware scan | P1 (R1) | PROMPT | Disguised executables rejected; see FR-MED-11 |
| FR-MED-03 | Processing: compression at upload, thumbnails, responsive sizes (photos) | P1 (R1) | PROMPT + OWNER (OD-13, L-24) | Async; status visible; budgets per NFR-PF-09. Every photo is compressed at upload, lightly, to about the level Instagram uses (not heavily); only the compressed photo is stored, so it is also what a host downloads after purchase (FR-DL-01); no camera original is kept; the exact size and quality are admin settings (R-1) |
| FR-MED-04 | Strip EXIF GPS by default | P1 (R1) | PROMPT | Verified on processed output |
| FR-MED-05 | Protected delivery: short-lived signed URLs on `media.invitationhub.store`, preview resolution, dynamic per-viewer watermark where enabled | P1 (R1) | PROMPT | Expired URL returns 403; the stored photo (the compressed upload, L-24) is never publicly addressable |
| FR-MED-06 | Ownership: uploader + event; deletion by uploader or host | P1 (R1) | PROMPT + OWNER (L-28) | BR-63; uploaders can delete their own photos at any time (L-28, confirmed by the owner); host deletion stays (L-28). Agent 00 note, not an owner decision: in the locked view (FR-SOC-05) host deletion works through the report button, in the unlocked (purchased) view directly |
| FR-MED-07 | Access logging and rate limiting on media requests | P1 (R1) | PROMPT | Abnormal volume alert |
| FR-MED-08 | Content-hash dedup | P1 (R1) | PROMPT | — |
| FR-MED-09 | Upload-time photo scan; violating photos rejected with a clear message | P1 (R1) | OWNER (L-19, A-05) | Every photo (host invitation photos and guest uploads) is scanned before it is accepted: image classifier through the `ai` module (nudity and other violations) plus CSAM hash matching ⚖; a failing photo is rejected with "This content violates the rules and cannot be shared" in the uploader's language; uncertain results go to a review queue and stay hidden until reviewed; result stored in `moderation_scans`; scan time per NFR-LT-08 |
| FR-MED-10 | Copyright-free music library with licence references | P1 | OWNER (L-5, S-09) | Admin adds tracks with a licence record (source, licence, scope, attribution text, expiry) in `music_tracks`; tracks tagged by mood, occasion and language; a template default per template (`template_music_defaults`); a track whose licence lapses is withdrawn from new selections and replaced on existing events by the template default, with the host notified |
| FR-MED-11 | Verified images only for publishable content; no other files or APKs | P1 (R1) | OWNER (A-05) | Only JPEG, PNG, WebP and HEIC accepted, by magic bytes; re-encoded on the server with metadata stripped; SVG, PDF, archives, executables and APKs rejected (AI-import inputs under FR-AI-02/04 are processed in staging and never published) |

## 15. Event social experience (SOC)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-SOC-01 | Event photo gallery for guests with valid access (photos only, OD-13) | P1 (R1) | PROMPT + OWNER (OD-13) | Access per gallery visibility setting; within the link lifetime |
| FR-SOC-02 | Guest photo uploads (if host allows) | P1 (R1) | PROMPT | Quotas per guest/event; every upload passes FR-MED-09 |
| FR-SOC-03 | Likes with liker display name visible | P1 (R1) | PROMPT | One like per guest per item |
| FR-SOC-04 | Withdrawn: no comments on photos; likes only (L-29). Comments came from the prompt, not from the owner. Blessings and wishes on the invitation are a separate feature and stay (FR-GIFT-08) | — | OWNER (L-29) | — |
| FR-SOC-05 | Host controls: visibility, upload permission, removal, guest access, privacy; the host sees guest photos locked until the download is bought | P1 (R1) | PROMPT + OWNER (L-25, L-28) | Changes effective immediately. **No host approval step** (L-28): a photo that passes the upload-time scan (FR-MED-09) appears in the guest gallery at once. The host sees the event's guest photos in locked form, with the photo count, a price tag and a download (purchase) control; buying the download (FR-DL-01) unlocks them (L-25); the same locked view appears on a guest link when the logged-in host is detected (FR-SOC-08). This supersedes the earlier position that the host sees and approves every upload. L-28 (R-1 note): if host approval is ever wanted again, it returns as a per-event toggle, default off |
| FR-SOC-06 | Report button on every photo; reported photos hidden pending staff review by default; takedown workflow | With the gallery | OWNER (L-10, L-19, L-28, R-03) | Every photo carries a report button (L-28); photos are scanned at upload and violating content is never accepted (FR-MED-09, L-19); there is no host approval step; hide-on-report is an admin toggle (default on, BR-123); reported photos go to the staff queue handled by the on-call rota (C-6), with review and takedown within IT Rules timelines ⚖; the grievance officer and the automatic complaint system stay (FR-SUP-05); uploaders can delete their own photos (BR-63); every action audited; removed content preserved for 180 days |
| FR-SOC-07 | No download control for guests on protected media | P1 (R1) | PROMPT | No download button; no direct URL to the stored photo; honest copy (no screenshot-proof claims) |
| FR-SOC-08 | Locked gallery view on a guest link when a logged-in host of that event is detected | P1 (R1) | OWNER (L-27) | When the host of the event, logged in on `invitationhub.store`, opens any guest link of that event, the gallery section shows the same locked view as the host dashboard (photo count, price tag, download control that leads to the dashboard; FR-SOC-05) instead of the guest gallery; the rest of the page is unchanged. Detection uses the privilege-free host viewer hint (ADR-002 Amendment 6), which grants nothing: a missing, foreign or forged hint shows the normal guest view. Admin toggle `gallery.lock_for_host_on_guest_link`, default on (R-1). The lock is soft by accepted design (a private window, another browser or a logged-out host sees the guest view); the real protection is the download lock: downloads are sold and served only on `invitationhub.store` against the real session. No IP blocking, no device fingerprinting, no first-open device claim; forwarding stays allowed (BR-73). Cookie classification of the hint confirmed by counsel ⚖ |

## 16. Media downloads (DL)
OD-02b names photo downloads as one of the two launch revenue streams. They are in R1 (C-1, 2026-11-10; OD-03 is closed).

| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-DL-01 | Host purchases photo download access for the whole event | P1 (R1) | PROMPT + OWNER (OD-02b, OD-08) | One flat price per event, admin-set (OD-08a), whatever the photo count; covers photos uploaded after the purchase (uploads close with the link, BR-72); the purchased download is not tied to the link lifetime (media retention R-MEDIA); server quote; verified payment; pricing toolkit applies (FR-PRM-07..14). "Selected photos" (from the prompt) is not offered at launch because the host sees photos locked (L-25); `scope = SELECTED` stays for a later admin option |
| FR-DL-02 | Revenue to the platform; influencer share only when the host was referred (OD-07, OD-09) | P1 (R1) | PROMPT + OWNER | Split stored on purchase with rule version ids; no host or uploader share |
| FR-DL-03 | Async export (zip) with expiring link; download log | P1 (R1) | PROMPT | Link expiry configurable |
| FR-DL-04 | Withdrawn: no media-owner earnings or royalties (OD-07) | — | OWNER | — |

## 17. Influencer management (INF)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-INF-01 | Instant influencer signup for anyone, with no KYC; social handles optional | P1 (R1) | PROMPT + OWNER (L-12, L-14) | Signup on `partners.invitationhub.site` with email or Facebook (FR-AUTH-01/09) and Turnstile; returns a promo code and referral link immediately; social handles (Instagram, Facebook, YouTube or any other URL) optional and editable, stored in `influencer_social_profiles`; no PAN or bank details asked at signup |
| FR-INF-02 | Admin can reject, suspend or reinstate an influencer at any time; there is no approval gate before the first link | P1 (R1) | PROMPT + OWNER (L-12) | Audited with reason; suspension stops attribution of new clicks and holds pending commissions (UJ-08.F6) |
| FR-INF-03 | Collaboration and commission agreements with versioned clickwrap acceptance | P1 (R1) | PROMPT | Accepted version + timestamp stored |
| FR-INF-04 | Just-in-time verification at the first payout | P1 (R1) | PROMPT + OWNER (L-12) | At the first payout request the influencer gives PAN and a bank account or UPI ID; automatic checks: PAN validity, bank/UPI holder name, PAN name ↔ bank/UPI name match, duplicate PAN or bank across influencers, self-referral; status in `influencer_verifications` per BR-114; auto-approved when the names match and fraud checks pass; payout blocked until AUTO_APPROVED or APPROVED |
| FR-INF-05 | Marketing tools: referral link, code, campaign links, template links, discount codes, QR, asset library | P1 (R1) | PROMPT | Disclosure guidance shown (ASCI) |
| FR-INF-06 | Influencer dashboard: clicks, uniques, registrations, conversion, purchases (success/failed), revenue, discounts used, commission by state, payouts, fees deducted | P1 (R1) | PROMPT | Numbers match ledger and attribution tables |
| FR-INF-07 | Official social API integrations only | P3 | PROMPT | No unauthorized automated posting |
| FR-INF-08 | Admin Mismatch tab | P1 (R1) | OWNER (L-12) | Lists influencers whose verification status is MISMATCH with signup details (name, email, handles, signup date, referral stats) and verification details (masked PAN, bank/UPI holder name, failed check, gateway reference IDs, timestamps), so the admin can contact them; admin sets APPROVED or REJECTED with a reason (audited); filter and export |
| FR-INF-09 | Verification evidence encrypted; PAN masked | P1 (R1) | OWNER (L-12) | `verification_evidence` encrypted at rest with a separate key; PAN shown masked everywhere by default; full PAN visible only to FINANCE with a stated reason, access-logged (FR-AUD-03) |
| FR-INF-10 | Collaboration campaigns for InvitationHub's own social channels | P1 (R1) | OWNER (L-14) | Admin creates campaigns (`collab_campaigns`: brief, channel, deliverable, reward, dates, disclosure text); influencers join and submit post links (`collab_submissions`); admin approves or rejects; approved rewards post to the ledger and follow payout rules; ASCI disclosure checked on submission |
| FR-INF-11 | Affiliate suite | P2 (R2, OD-26) | OWNER (L-14) | Marketing kit (brand assets, captions in the 7 languages), deep links to any template or category with QR, campaign links, tiers with admin-set thresholds and rates, leaderboards (opt-in display name), bonuses (versioned rules), ASCI disclosure helper, analytics per link and campaign; every number from real attribution and ledger data |

## 18. Affiliate attribution (ATR)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-ATR-01 | Click capture with campaign params, server-side, consent-aware | P1 (R1) | PROMPT | Bot clicks filtered (UA lists, rate, Turnstile bot score) |
| FR-ATR-02 | Attribution window and model per BR-20/BR-21 | P1 (R1) | PROMPT | Configurable, versioned |
| FR-ATR-03 | Code-based attribution (coupon or promo code tied to influencer) | P1 (R1) | PROMPT | Precedence BR-22 |
| FR-ATR-04 | Fraud signals: self-referral, velocity, refund rate, same payment instrument, duplicate PAN/bank | P1 (R1) | PROMPT + OWNER (L-12) | Flagged commissions held |

## 19. Commission management (COM)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-COM-01 | Rates per influencer, per template, per campaign; precedence documented | P1 (R1) | PROMPT | BR-25; versioned |
| FR-COM-02 | Commission states PENDING → APPROVED → PAYABLE → PAID; REVERSED/HELD | P1 (R1) | PROMPT | Transitions enforced and audited |
| FR-COM-03 | Each commission stores agreement version id and computation inputs | P1 (R1) | PROMPT | Recomputation reproduces the stored value |
| FR-COM-04 | Refund/chargeback adjustments | P1 (R1) | PROMPT | BR-32 |
| FR-COM-05 | Eligibility period | P1 (R1) | PROMPT | BR-30 |
| FR-COM-06 | Commission only for referred hosts, on both launch revenue streams | P1 (R1) | OWNER (OD-09, OD-02b) | Created only when the order is attributed (BR-111) to an influencer link, referral, coupon or promo code; applies to template purchases and photo downloads; unattributed orders: 100% platform; recorded in the ledger at capture as payable and paid only by payout, never split at payment time (RBI PA Directions); no commission on gifts (no gift revenue) |

## 20. Payouts (PO)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-PO-01 | Influencer sees available, pending, paid balances | P1 (R1) | PROMPT | Derived from ledger, not a mutable balance |
| FR-PO-02 | Payout request ≥ minimum; one open request at a time | P1 (R1) | PROMPT | BR-34/35 |
| FR-PO-03 | Admin/finance review, approve/reject with reason, maker-checker above threshold | P1 (R1) | PROMPT | Audited |
| FR-PO-04 | Execute via licensed payout provider; record reference; handle failure | P1 (R1) | PROMPT | Idempotent payout key prevents duplicates |
| FR-PO-05 | Payout statements and tax deduction records | P1 (R1) | PROMPT | Gross, TDS, transfer fee (FR-PO-08) and net shown per payout; TDS handling per CA review ⚖ |
| FR-PO-06 | Payout mode AUTO or MANUAL, switched by admin from the portal (maker-checker, audited) | P1 (R1) | OWNER (OD-09a) | AUTO pays only when every check passes; any failed check routes to the manual queue |
| FR-PO-07 | Automated payout verification with a proof bundle the admin can cross-verify | P1 (R1) | OWNER (OD-09a) | Checks: payment captured and reconciled with gateway settlement, refund window passed, no chargeback, attribution valid, fraud checks, verification status AUTO_APPROVED or APPROVED (FR-INF-04), TDS 2% computed ⚖. Bundle stores gateway and settlement IDs, check results, timestamps |
| FR-PO-08 | Payout transfer fee deducted from the influencer's payout | P1 (R1) | OWNER (L-13) | Fee (default ₹3-5 per transfer) from versioned `payout_fee_rules`, admin-changeable; net = gross − TDS − fee; shown as a line on the statement; recorded as its own ledger entry; no fee when a payout fails or is reversed |

## 21. Promotions (PRM)
The pricing toolkit (L-8, R-04) is admin-managed. Fake reference prices, resetting timers and fake stock are **not built** (CCPA dark-pattern guidelines ⚖).

| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-PRM-01 | Base and sale prices per template, versioned with validity windows | P1 | PROMPT | Price history retained (needed for FR-PRM-07) |
| FR-PRM-02 | Coupon/promo codes: % or fixed, cap, validity, global limit, per-user limit, min order, applicable templates/categories | P1 | PROMPT | Atomic redemption accounting |
| FR-PRM-03 | Referral discounts (incl. the guest offer of FR-EXP-08) | P1 | PROMPT + OWNER (GH-1) | Tied to the referring host or event; host reward is closed-loop credit (BR-109) |
| FR-PRM-04 | Influencer-specific discounts | P2 | PROMPT | Tied to influencer code |
| FR-PRM-05 | Campaign offers (auto-applied) | P2 | PROMPT | Stacking per BR-03 |
| FR-PRM-06 | Quote preview tool for admins | P1 | PROMPT | Shows breakdown for sample cart |
| FR-PRM-07 | MRP and strike-through with the 30-day lowest-price rule | P1 | OWNER (L-8, R-04) | The server computes the reference price as the lowest price actually offered in the preceding 30 days; strike-through shown only when the current price is lower; the admin cannot type a reference price (BR-101) |
| FR-PRM-08 | Flash and festival sales with real countdowns | P1 | OWNER (L-8) | Countdown shows the real end time from the offer record, identical for every visitor; it never restarts on reload, new session or device; at the end the price reverts within 60 s on every surface, incl. JSON-LD (BR-102) |
| FR-PRM-09 | Early-bird offers and scheduled price rises | P1 | OWNER (L-8) | A "price rises on <date>" message appears only when a rise is scheduled; the rise applies at the stated time; cancelling a rise removes the message within 60 s (BR-104) |
| FR-PRM-10 | Bundles | P1 | OWNER (L-8) | Admin builds bundles of templates (and photo download packs when available); price computed server-side; the bundle reference price is the sum of the parts' current real prices (BR-105) |
| FR-PRM-11 | First-purchase offers | P1 | OWNER (L-8) | Eligibility checked on the server per account and payment instrument; shown only to eligible users |
| FR-PRM-12 | Real limited-quantity offers | P1 | OWNER (L-8) | Cap enforced atomically at order creation; the remaining count shown is the real remaining count; the offer ends at zero (BR-103) |
| FR-PRM-13 | Region and language pricing | P1 | OWNER (L-8) | Price rules by region and UI language; the server picks the rule; one quote shows one price; no other personal data used for pricing (BR-106) ⚖ |
| FR-PRM-14 | Dark-pattern guardrails enforced by the system | P1 | OWNER (L-8) | Admin forms and APIs reject a manually entered reference price, a countdown without a real end time or one that restarts, a stock count not backed by a real cap, and viewer or "people buying" counts not taken from real data; an automated test covers each pattern (BR-108) |

## 22. Notifications (NTF)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-NTF-01 | Transactional email (receipts, GST invoices, password reset, magic links, export ready, host notices such as "guests added photos") | P1 | PROMPT + OWNER (L-30) | SPF/DKIM/DMARC configured; email is one of the three host-notice channels (FR-NTF-05) and, with the dashboard, reaches every host (L-30) |
| FR-NTF-02 | Queue-based delivery with retries, dead-letter, status tracking | P1 | PROMPT | No silent failure; failed jobs visible in admin |
| FR-NTF-03 | Platform WhatsApp Business API and SMS (DLT) channels | Later | PROMPT + OWNER (L-7, R-06) | Not built at launch; templates approved/registered before any use ⚖ |
| FR-NTF-04 | User notification preferences and unsubscribe | P1 | PROMPT + OWNER (L-30) | One-click unsubscribe for marketing email; each host-notice channel (in-app, email, web push) is a host preference and an admin toggle (L-30, R-1) |
| FR-NTF-05 | In-app notifications for host (RSVP, shagun declared, guests added photos), with the "guests added photos" notice on three channels: in-app, email and web push | P1 (R1) | PROMPT + OWNER (L-26, L-30) | Dashboard badge and notice list. The host is notified when guests add photos (L-26) in-app, by email (FR-NTF-01) and by web push (FR-NTF-08); each channel is an admin toggle and a host preference (FR-NTF-04); bursts are coalesced into one notice per admin-set window (`notifications.dedupe_key`); wording stays truthful, with no false urgency (L-8), for example "someone sent your event memories; download to see them"; notice texts are admin-managed in every launch language (R-1) |
| FR-NTF-06 | Consent for platform messages captured per message type | P1 | OWNER (L-4, L-11) | Platform-initiated types (thank-you/memories, offers) each need the guest's or user's consent: type, channel, wording version and timestamp stored; unticked by default; withdrawable from every message and from the invitation footer; host-instructed messages (invitation, RSVP reminder) rely on the host attestation (BR-67) |
| FR-NTF-07 | Automatic thank-you and memories, only for guests who interacted | P1 | OWNER (L-4, S-08) | After the event (admin-set delay) the platform builds a thank-you and memories view (host message, selected photos) for each guest who declared shagun, uploaded a photo, liked a photo, or left a blessing; shown on that guest's link before the promo content (FR-EXP-09); an email or WhatsApp message is sent only if that guest ticked consent for the type (FR-NTF-06); at launch the message channel is email, because the platform WhatsApp channel is a later option (FR-NTF-03); guests who did not interact get nothing; host can edit the message or switch the feature off per event; dispatches recorded in `thank_you_dispatches` |
| FR-NTF-08 | Web push notifications for hosts | P1 (R1) | OWNER (L-30) | The browser's permission prompt is asked only after a host action, never on first visit; web push works on Android browsers, and on iPhone only after the host adds the site to the Home Screen (iOS 16.4 or later); built with a service worker and VAPID keys, with the host's push subscriptions stored in `push_subscriptions`; each channel is an admin toggle and a host preference (FR-NTF-04; R-1); bursts are coalesced into one notice per admin-set window (FR-NTF-05); email and the dashboard remain the channels that reach every host (L-30); wording truthful (L-8) |

## 23. Analytics (ANL)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-ANL-01 | First-party event pipeline with versioned taxonomy (events listed in prompt 5.6) | P1 | PROMPT | Each event: name, version, timestamp, anonymous/session id, user id if logged in, consent state |
| FR-ANL-02 | Consent management (analytics/marketing categories) | P1 | PROMPT | No non-essential tracking before consent |
| FR-ANL-03 | Funnels: purchase, publish, send→open→RSVP, shagun declared, promo page → purchase | P1 | PROMPT + OWNER (L-1) | — |
| FR-ANL-04 | Admin dashboard KPIs with filters (date, campaign, category, template, country) | P1 | PROMPT | KPIs reconcile with source tables |
| FR-ANL-05 | Cohorts, retention, LTV, attribution, device, geo (coarse), search analytics | P2 | PROMPT | Geo at city/region level only |
| FR-ANL-06 | Event-engagement analytics for hosts | P1 | PROMPT | — |
| FR-ANL-07 | Retention and deletion of raw analytics | P1 | PROMPT + OWNER (L-23) | BR-62: default 13 months, admin-changeable within legal bounds (FR-ADM-08) |
| FR-ANL-08 | Children's-data design | P1 | OWNER (L-9, R-05) | For events flagged `child_event` (FR-EVT-09): no profiling, ad targeting or recommendation signal derived from the child's data (name, age, photos); analytics and ads profiling only for hosts and adult guests with consent; a test proves child-event data never enters marketing or ad audiences |

## 24. SEO/GEO (SEO)
**R1 SEO basics** ship with the marketplace (review #6): DB-driven sitemap, robots fix, Product/Offer JSON-LD, AI-crawler policy. The full SEO/GEO control centre stays P2/R3.

| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-SEO-01 | Metadata/title/description for public pages | R1 basics / R2 centre (OD-26) | PROMPT | R1: generated from DB template/category data with sane defaults. R2: editable and versioned from the admin SEO centre |
| FR-SEO-02 | Canonicals, DB-driven sitemaps (templates, categories, landing pages), robots | R1 | PROMPT | Sitemap built from published DB records. Guest and promo pages never in a sitemap. Robots fix: guest paths stay **crawlable** for link-preview bots (not `Disallow`), so they can fetch OG tags, and search bots see `noindex` + `X-Robots-Tag: noindex`. AI crawler policy per FR-SEO-09 |
| FR-SEO-03 | Structured data | R1 Product/Offer / R2 rest (OD-26) | PROMPT | R1: Product/Offer JSON-LD on template pages, with prices from the server quote contract (`referencePrice` rule, review #26) and validated by a schema validator. R2: FAQPage, Organization, BreadcrumbList managed from the SEO centre |
| FR-SEO-04 | Redirects and broken links | R1 basics / R2 centre (OD-26) | PROMPT | R1: automatic 301 when a template/category/landing slug changes. R2: admin redirect manager + broken-link monitoring |
| FR-SEO-05 | Search Console | R1 basics / R2 centre (OD-26) | PROMPT | R1: property verified and sitemap submitted. R2: indexation/performance data in the SEO centre, shown as imported, never estimated |
| FR-SEO-06 | Core Web Vitals monitoring (RUM) | P1 | PROMPT | See NFR-PF |
| FR-SEO-07 | Location/occasion landing pages | P2 | PROMPT | Unique content per page |
| FR-SEO-08 | AI-search (GEO) visibility measurement | P3 | PROMPT | Measured only where data exists; no fabricated citations |
| FR-SEO-09 | AI crawlers allowed on marketing pages (full GEO) with an admin on/off | P1 | OWNER (L-21, A-07) | robots.txt per host: on `invitationhub.store` marketing and marketplace pages, named AI crawlers are allowed while the toggle is on; `invite.invitationhub.store`, dashboard/studio/checkout paths, `admin.invitationhub.site` and `partners.invitationhub.site` always disallow AI crawlers, while link-preview bots keep access to guest OG tags; toggle change live ≤ 60 s; llms.txt and clear entity pages for marketing content |

## 25. Admin management (ADM)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-ADM-01 | Admin dashboard with KPIs listed in prompt 5.1 | P1 | PROMPT | — |
| FR-ADM-02 | Template management: CRUD, upload package, categories, languages, pricing, promo periods, featured/trending, preview media, music default, versions, publish/unpublish/archive | P1 | PROMPT | Publishing workflow per UJ-09; publish blocked by FR-REN-11 and FR-REN-12 |
| FR-ADM-03 | User management: search, profile, histories, suspend, delete workflow | P1 | PROMPT | Audited |
| FR-ADM-04 | Event oversight: search, view, stop (suspend) for abuse | P1 | PROMPT + OWNER (L-18) | Only an admin stops an event (FR-RSK-04); suspended events show a neutral page |
| FR-ADM-05 | Order/payment/refund views and actions by role | P1 | PROMPT | Finance-only refund execution |
| FR-ADM-06 | Versioned money-rule configuration: prices and offers, influencer commission rules, payout fee rules; no gift-fee table at launch (T-029); no media-owner share | P1 | PROMPT + OWNER (OD-04, OD-07) | Effective-dated; no retroactive change; no gift fee can be configured at launch |
| FR-ADM-07 | Maker-checker approvals for high-risk changes | P2 | PROMPT | Configurable thresholds; gateway switch (FR-PAY-12) and payout mode (FR-PO-06) use it from R1 |
| FR-ADM-08 | Platform defaults admin-changeable within legal minimums | P1 | OWNER (L-23, A-09) | Settings: guest data retention (default 180 days after the event), template refund window (default 7 days if no guest link was sent), raw analytics retention (default 13 months), link lifetime (FR-INV-13); each has a legal floor and ceiling set by the privacy or finance owner ⚖; values outside the bounds are rejected; changes versioned and audited |

## 26. Support (SUP)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-SUP-01 | Unified customer view (events, orders, payments, refunds, tickets, audit) | P2 | PROMPT | Read-only by default |
| FR-SUP-02 | Tickets / internal notes | P2 | PROMPT | Or integration with external helpdesk (OD-16) |
| FR-SUP-03 | Support actions: resend receipt, regenerate guest link on request, raise refund request | P2 | PROMPT | Audited; no impersonation without consent banner |
| FR-SUP-04 | Help centre / FAQ | P1 | PROMPT | — |
| FR-SUP-05 | Grievance officer and automatic complaint system | P1 | OWNER (R-06) | Grievance officer's name and contact published in legal pages and footer; complaint form (Turnstile) creates a ticket with a reference id and an automatic acknowledgement; resolution clock per IT Rules and consumer-protection timelines ⚖; complainant sees status through a link |

## 27. Audit logging (AUD)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-AUD-01 | Append-only audit records: actor, role, action, target, before/after (redacted), reason, requestId, IP hash, timestamp | P1 | PROMPT | No update/delete path; retention per policy |
| FR-AUD-02 | Audit viewer in admin with filters | P1 | PROMPT | Access restricted to SUPER_ADMIN/ADMIN/FINANCE |
| FR-AUD-03 | Access logs for sensitive reads (guest lists by staff, financial reports, full PAN, risk investigations) | P1 | PROMPT | — |

## 28. Feature management (FF)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-FF-01 | Flags: boolean/multivariate, environment, % rollout, user group, entitlement, tenant targeting | P1 | PROMPT | Evaluation server-side; deterministic bucketing |
| FR-FF-02 | Kill switches for shagun, uploads, AI, email auto-send, purchases, each gateway | P1 | PROMPT | Effective ≤ 60 s |
| FR-FF-03 | Versioned configuration with rollback | P1 | PROMPT | Every change audited; rollback to any prior version |
| FR-FF-04 | Entitlement checks reusable by all modules | P1 | PROMPT | Single entitlement service |
| FR-FF-05 | Flag changes never mutate stored records | P1 | PROMPT | Test: toggling shagun off leaves shagun-ledger records untouched |

## 29. Risk and abuse (RSK)
ADR-019. Genuine hosts are never blocked or delayed. **The system never stops an event by itself.**

| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-RSK-01 | Risk scoring per account and per event | P1 (R1) | OWNER (L-18, A-05) | Signals: account age, link and guest velocity, sensitive names or keywords (admin list: celebrity, bank, government), UPI payee-name mismatch, external links, report counts, Turnstile/Cloudflare bot score, similarity to confirmed fraud; rules-based weights and thresholds admin-set and versioned in `risk_signals`/`risk_scores`; score updated ≤ 60 s after a signal; a score never changes what a host or guest sees |
| FR-RSK-02 | Admin Risk tab with evidence | P1 (R1) | OWNER (L-18) | Cases above the threshold listed in `risk_cases` with score, contributing signals and evidence; sortable and assignable; notes in `risk_case_notes`; high-risk cases page the on-call rota |
| FR-RSK-03 | Deep-investigation analytics | P1 (R1) | OWNER (L-18) | Per case: timeline, linked accounts (shared payment instrument, UPI ID or contact; no device fingerprinting), events, links, reports, payments, shagun declarations, similar cases; export; every view access-logged |
| FR-RSK-04 | Admin-only one-click event stop | P1 (R1) | OWNER (L-18, A-05) | Stop via `events.suspend` with a reason, audited, effective ≤ 60 s, reversible; guest pages show the neutral unavailable page; architecture test: no automated caller of `events.suspend`; the system never suspends an event or shagun, or delays or holds host links, by itself |
| FR-RSK-05 | Smart soft limits | P1 (R1) | OWNER (L-17) | `soft_limit_rules` admin-set per metric (links per hour, guests per day, sends, reports, events per account); crossing a soft limit raises the risk score and alerts the admin and never blocks; only a bot-like-speed limit (admin-set) blocks at once, with a clear message and automatic release; genuine-host test: a 5,000-guest import and 300 sends in 10 minutes (WL-04) trigger no block |

## X. Customer experience (EXP) — cross-cutting, Website A
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-EXP-01 | Homepage sections: hero, interactive showcase, animated categories, featured/trending/premium, how it works, customization preview, AI assistant intro, guest personalization, shagun & blessings, photo gallery showcase, testimonials, FAQ, footer | P1 (3D hero P2) | PROMPT | Each section present; content admin-editable (P2 CMS) |
| FR-EXP-02 | Scroll-driven 3D interactions where they add value, with 2D fallback | P2 | PROMPT | NFR-PF frame budgets met per tier |
| FR-EXP-03 | Reduced-motion and data-saver modes | P1 | PROMPT | `prefers-reduced-motion` disables scroll-jacking and 3D motion |
| FR-EXP-04 | Testimonials are real and consented | P1 | PROMPT | Stored with consent record; no fabricated reviews |
| FR-EXP-05 | Launch languages English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu; languages are data and new ones are added from admin | P1 | OWNER (OD-10) | All UI and invitation strings via i18n keys; no language hard-coded |
| FR-EXP-06 | Legal pages (terms, privacy, refund, grievance officer) | P1 | PROMPT | Versioned; acceptance recorded; grievance officer per FR-SUP-05 |
| FR-EXP-07 | Sticky language switcher visible on every page while scrolling; one-click change; brief glow at visit start, then it stops; reduced-motion respected | P1 | OWNER (OD-10a) | Position, animation and visibility editable from admin; passes WCAG 2.2.2 and NFR-AC-04 |
| FR-EXP-08 | Guest-to-customer hooks managed from admin: preview-card brand line, post-RSVP/shagun call-to-action, footer and gallery branding with real social proof, guest offer + host reward; add new hooks, edit text per language, A/B test, switch on/off | P1 | OWNER (GH-1) | No hook text hard-coded; social-proof numbers come only from real analytics rollups; invitation content always shown first; host reward is closed-loop, non-withdrawable platform credit (BR-109) ⚖ |
| FR-EXP-09 | Post-event promotional page | P1 | OWNER (L-1, S-01) | When a link's lifetime ends (FR-INV-13), the same URL shows an admin-managed page built from blocks (hero, benefits, offers, template carousel, real testimonials, FAQ, call-to-action) per language with A/B tests; guests who interacted see their thank-you and memories first (FR-NTF-07); the call-to-action leads to a funnel of at most three steps before payment (choose template → customise → pay), attributed to the originating event and host for the guest-offer reward; `noindex`; sets no cookies (ADR-002 Amendment 6); shows no data from the expired invitation other than that guest's thank-you; never a raw 404 |
