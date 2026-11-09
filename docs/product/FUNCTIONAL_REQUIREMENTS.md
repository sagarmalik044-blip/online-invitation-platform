# Functional Requirements

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.1 |
| ID scheme | `FR-<MODULE>-<nn>`; module codes follow the 28 domain modules in master prompt §7, plus `FR-EXP` (customer experience, cross-cutting) |
| Priority | **P1** = MVP core loop · **P2** = growth/monetization · **P3** = scale/enterprise (PROPOSED — see PRD §5) |
| Source | **PROMPT** = stated in the master prompt · **INFERRED-SKILL / INFERRED-RESEARCH / INFERRED-AGENT** = not approved; decision tracked in [PROPOSED_ADDITIONS.md](PROPOSED_ADDITIONS.md). All requirements are new; nothing is inherited from pre-existing code (ADR-017). |
| Releases | MASTER_BUILD_BIBLE §3 (R1-R4) decides scheduling. Roughly P1 ≈ R1, P2 ≈ R2/R3, P3 ≈ R4. A row that names a release (e.g. "R1", "R2") follows that release. |

Acceptance criteria (AC) are written to be testable. Every module additionally inherits the generic AC in §0.

## 0. Generic acceptance criteria (apply to every FR)
- G-AC1 Server-side validation rejects invalid input with a consistent error shape (`code`, `message`, `field?`, `requestId`).
- G-AC2 Authorization checked server-side on every read and write; cross-user/cross-tenant access returns 404 (not 403) for unowned resources.
- G-AC3 Mutations that cause side effects are idempotent where retried (idempotency key or natural key).
- G-AC4 Privileged and financial mutations write an audit record (FR-AUD-01).
- G-AC5 Loading, empty, error and permission-denied states exist in the UI.
- G-AC6 Works at 360 px width and in WhatsApp/Instagram in-app browsers for guest-facing pages.

---

## 1. Authentication (AUTH)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-AUTH-01 | Email + password sign-up/login for hosts | P1 | PROMPT | Password hashed with memory-hard KDF; login rate-limited per IP+account; generic error on bad credentials |
| FR-AUTH-02 | Phone OTP login (India) | P1 | PROMPT | OTP 6 digits, expiry ≤ 5 min, max attempts configurable, resend cooldown; via DLT-compliant SMS or WhatsApp auth template |
| FR-AUTH-03 | Password reset via email link | P1 | PROMPT | Single-use token, expiry ≤ 30 min, all sessions revoked on reset |
| FR-AUTH-04 | MFA (TOTP) mandatory for all Website B staff roles | P1 | PROMPT | Staff cannot access B without MFA enrolled; recovery codes; MFA reset audited |
| FR-AUTH-05 | Secure sessions | P1 | PROMPT | HttpOnly, Secure, SameSite cookies; idle and absolute timeouts configurable; staff sessions shorter; revoke-all-sessions |
| FR-AUTH-06 | OAuth login (Google) | P2 | PROMPT | Account linking by verified email only |
| FR-AUTH-07 | Guest access by link token (no account) | P1 | PROMPT | Token grants access only to that guest's invitation view, RSVP, gift, gallery (if enabled) |
| FR-AUTH-08 | Separate staff identity realm for Website B | P1 | PROMPT | A host account cannot be granted staff roles without super-admin action; staff login URL on B only |

## 2. User management (USER)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-USER-01 | Profile: name, email, phone, language, notification preferences | P1 | PROMPT | Email/phone change requires verification |
| FR-USER-02 | Roles & permissions (RBAC): HOST, CO_HOST, INFLUENCER, SUPER_ADMIN, ADMIN, FINANCE, MARKETING, SUPPORT, DESIGNER | P1 | PROMPT | Permission matrix documented; checks enforced per API; role change audited |
| FR-USER-03 | Co-hosts per event with scoped permissions (view guests, edit guests, edit content, view finances) | P2 | INFERRED-AGENT | Invite by email/phone; revocable; activity attributed |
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
| FR-MKT-03 | Filters: event type, language, price range, design style, 2D/3D/animated | P1 | PROMPT | Filters combinable; URL reflects state (shareable) |
| FR-MKT-04 | Template detail: live animated preview with sample data, mobile/desktop toggle, languages, what's included | P1 | PROMPT | Preview uses the same renderer as real invitations; reduced-motion honoured |
| FR-MKT-05 | Price display: original and discounted price from server | P1 | PROMPT | Strike-through shown only when a real, currently valid lower price exists (no fake MRP) |
| FR-MKT-06 | Featured, trending, premium collections | P1 | PROMPT | "Trending" derived from real data or labelled as editorial pick |
| FR-MKT-07 | Purchase flow with coupon entry (see PAY, PRM) | P1 | PROMPT | Server quote → order → payment → entitlement |
| FR-MKT-08 | "My templates" in dashboard | P1 | PROMPT | Lists entitlements with version and licence scope |
| FR-MKT-09 | Watermarked preview until entitlement | P1 | PROMPT | Clean assets never served to non-entitled users (verified by test) |
| FR-MKT-10 | Recommendations ("similar", "for your event type") | P2 | PROMPT | Based on category/tags; no personal-data profiling beyond consent |

## 5. Template rendering (REN)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-REN-01 | Templates defined as versioned data (manifest + field schema + assets + theme + animation profile) | P1 | PROMPT | Adding a template requires no code deployment |
| FR-REN-02 | One renderer for marketplace preview, studio preview, published invitation, guest link | P1 | PROMPT | Visual regression tests per template |
| FR-REN-03 | Multi-language content per template (incl. Devanagari) with font fallback | P1 | PROMPT | Hindi + English verified; missing glyph falls back without tofu |
| FR-REN-04 | Design variations (color/theme/layout variants) per template | P1 | PROMPT | Variant is a template-version property, selectable by host |
| FR-REN-05 | Capability tiers: 3D → 2D animated → static, auto-selected by device/WebGL/reduced-motion/data-saver | P1 | PROMPT | WebGL failure never blanks the invitation |
| FR-REN-06 | Personalization variables with fallbacks and max lengths (`{{guest.first_name}}` → "Dear Guest") | P1 | PROMPT | Missing variable never renders literal placeholder; HTML escaped |
| FR-REN-07 | Event pins a template version; template updates opt-in | P1 | PROMPT | Publishing a new template version does not change existing events |
| FR-REN-08 | Video invitation templates | P3 | INFERRED-SKILL | See DISCOVERY_FINDINGS MR-01 (owner decision) |

## 6. Event management (EVT)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-EVT-01 | Create/edit/archive events with type, title, hosts, dates, timezone, venue, address, map location, contacts, messages | P1 | PROMPT | Timezone-correct display for guests in other zones |
| FR-EVT-02 | Event lifecycle DRAFT → PUBLISHED → ENDED → ARCHIVED (+ SUSPENDED by admin) | P1 | PROMPT | Allowed transitions enforced server-side |
| FR-EVT-03 | Multiple ceremonies/sub-events per event (mehendi, sangeet, wedding, reception) each with time/venue | P2 | INFERRED-SKILL | Guest sees only invited ceremonies |
| FR-EVT-04 | Event privacy: public link, guest-links-only, passcode | P1 | PROMPT | Passcode attempts rate-limited |
| FR-EVT-06 | Add-to-calendar (ICS/Google) | P1 | PROMPT | Correct timezone in ICS |
| FR-EVT-07 | Event dashboard with KPIs (sent, visits, RSVPs, gifts, blessings, media) | P1 | PROMPT | Numbers reconcile with underlying records |
| FR-EVT-08 | Event-level reports export (CSV) | P1 | PROMPT | Guests, RSVPs, gifts (host view), blessings |

## 7. Event customization (CUST)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-CUST-01 | Form-based editing of all template fields | P1 | PROMPT | Required-field validation per template schema |
| FR-CUST-02 | Instant live preview without full reload | P1 | PROMPT | Preview update ≤ 300 ms after input (debounced) on mid-range laptop |
| FR-CUST-03 | Autosave drafts | P1 | PROMPT | No data loss on tab close after last autosave indicator |
| FR-CUST-04 | Revision history with restore | P1 | PROMPT | Each save = revision; restore creates new draft; publish = immutable version |
| FR-CUST-05 | Publish / republish with diff and "links already sent" warning | P1 | PROMPT | Guest links show latest published version only after republish |
| FR-CUST-06 | Upload photos (cover, couple, gallery-in-invite) | P1 | PROMPT | Validated, resized, stored privately until published |
| FR-CUST-07 | AI conversational assistant to fill fields | P2 | PROMPT | See FR-AI-06 |
| FR-CUST-08 | Upload document/image to auto-fill event details | P1 | PROMPT | See FR-AI-02; host confirms before save |
| FR-CUST-09 | Optimistic concurrency for co-host edits | P2 | INFERRED-AGENT | Conflicting save prompts, no silent overwrite |

## 8. Guest management (GST)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-GST-01 | Manual add/edit/remove guests (names, phone numbers and other permitted information) | P1 | PROMPT | — |
| FR-GST-02 | Import CSV (not behind a flag) | P1 (R1) | PROMPT | Column mapping UI; downloadable sample CSV |
| FR-GST-03 | Import XLSX (not behind a flag) | P1 (R1) | PROMPT | First sheet default, sheet picker; formulas read as values |
| FR-GST-04 | Import PDF and images via AI extraction | R1, one flag per input type | PROMPT | PDF and image are separate flags. Each is enabled only after it passes its AI_EVALUATION thresholds (`docs/ai/AI_EVALUATION.md`); while a flag is off the option is hidden and CSV/XLSX/manual stay available. See FR-AI-03..05 |
| FR-GST-05 | Staging batch + review/correct/approve before commit | P1 | PROMPT | No guest row created before approval |
| FR-GST-06 | Phone normalization to E.164 with default country | P1 | PROMPT | "98765 43210", "+91-9876543210", "09876543210" → `+919876543210` |
| FR-GST-07 | Duplicate detection (within batch and against existing) | P1 | PROMPT | Same phone or same normalized name+group flagged |
| FR-GST-08 | Guest search/filter/sort; virtualized list for large events | P1 | PROMPT | 5,000 guests scroll smoothly |
| FR-GST-09 | Per-guest ceremony access | P2 | INFERRED-SKILL | Depends on FR-EVT-03 |
| FR-GST-10 | Opt-out flag per guest and suppression list | P1 | INFERRED-SKILL | Opted-out guests excluded from API sends |
| FR-GST-11 | Export guests CSV | P1 | PROMPT | Respects host permissions |
| FR-GST-12 | Import undo within window | P2 | PROMPT | BR-66 |

## 9. Invitation generation (INV)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-INV-01 | Unique, secure, non-guessable link per guest on the dedicated guest domain | P1 | PROMPT | ≥ 128-bit CSPRNG token; not derived from guest data; canonical URL `https://invite.<domain>/i/{token}` (final name OD-11, ADR-002); guest domain shares no cookies with host/staff sites |
| FR-INV-02 | Personalized view: name, greeting, event details, RSVP info, design | P1 | PROMPT | — |
| FR-INV-03 | Revoke and regenerate link | P1 | PROMPT | Revoked token shows friendly page; regenerate issues new token |
| FR-INV-04 | Link lifecycle: ACTIVE, REVOKED, EXPIRED; friendly pages for each | P1 | PROMPT | Never raw 404 for known token |
| FR-INV-05 | Per-guest Open Graph preview card (no PII beyond first name) | P1 | INFERRED-SKILL | WhatsApp shows guest-specific title on Android + iOS |
| FR-INV-06 | Token never in referrer or third-party requests | P1 | PROMPT | `Referrer-Policy` set; no third-party scripts on guest pages without consent |
| FR-INV-07 | Share per guest: WhatsApp assisted, SMS share, email, copy, QR, native share | P1 | PROMPT | Message template editable by host; status SHARED recorded |
| FR-INV-08 | Assisted bulk share queue | P1 | PROMPT | Host steps through queue; progress persists |
| FR-INV-09 | API bulk send (WhatsApp Business, SMS DLT, email) with caps, schedule, opt-out | P2 | PROMPT | Per-host daily cap; STOP honoured; delivery status tracked |
| FR-INV-10 | Public (non-personal) event link | P1 | PROMPT | Generic greeting; RSVP requires name |
| FR-INV-11 | Group/family link | P2 | INFERRED-SKILL | One link for a household |
| FR-INV-12 | In-app browser compatibility layer (detect WebView, fallback, "open in browser" hint) | P1 | INFERRED-SKILL | Tested in WhatsApp, Instagram, Facebook WebViews |

## 10. RSVP (RSVP)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-RSVP-01 | Attending / maybe / declined, with an optional message | P1 | PROMPT | One current response per guest; changes are kept as history |
| FR-RSVP-02 | Edit RSVP until deadline | P1 | PROMPT | After deadline: read-only with host contact |
| FR-RSVP-03 | Per-ceremony RSVP | P2 | INFERRED-SKILL | Depends on FR-EVT-03 |
| FR-RSVP-04 | Host notification on RSVP (digest) | P2 | PROMPT | Configurable frequency |
| FR-RSVP-05 | RSVP reminders to non-responders | P2 | INFERRED-AGENT | Respect opt-out and caps |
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
| FR-PAY-03 | Payment state only from verified webhook / server fetch | P1 | PROMPT | Signature verification with timing-safe compare; frontend callback alone never grants entitlement |
| FR-PAY-04 | Webhook dedup and replay safety | P1 | PROMPT | Same event id processed once |
| FR-PAY-05 | Immutable double-entry ledger for orders (incl. gifting-feature entitlements), refunds, commissions, payouts, revenue shares; gift captures only at G2 | P1 | PROMPT | Sum of entries per transaction = 0; no UPDATE/DELETE on ledger rows (DB-enforced); G1 declared gifts post no ledger entries (BR-40) |
| FR-PAY-06 | Refunds (full/partial) with finance approval | P1 | PROMPT | Refund via provider API; ledger reversal; entitlement revoked per BR-08 |
| FR-PAY-07 | Daily reconciliation against gateway settlement reports | P1 | PROMPT | Mismatches raise alerts and a finance task |
| FR-PAY-08 | Tax computation and invoice/receipt generation | P1 | PROMPT | Requires CA-reviewed rules; invoice numbering sequential |
| FR-PAY-09 | Payment failure handling and retry UX | P1 | PROMPT | Failed attempt never shows success |
| FR-PAY-10 | Chargeback/dispute recording | P2 | PROMPT | Linked to order; triggers commission clawback |
| FR-PAY-11 | Demo/test mode can never be enabled in production | P1 | PROMPT | Production boot fails if demo flag set |

## 13. Gifts and blessings (GIFT)
Proposed staged model per BR-40 / ADR-007 (OD-04; the approved requirement is a configurable commission through compliant settlement): **G1** in R2 (direct guest → host UPI; flat gifting-feature fee), **G2** gated on OD-04 (licensed split settlement with % commission).

| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-GIFT-01 | Host enables gifting (G1): buys the gifting-feature entitlement, registers and validates their own UPI VPA, has passed the new-account cool-down | R2 | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | Gift UI hidden unless every BR-47 condition holds; the VPA is validated (format plus provider VPA/penny validation) before activation |
| FR-GIFT-02 | Preset amounts + custom amount within configurable min/max, pre-filled into a server-built UPI intent | R2 | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | Server enforces bounds (BR-43); UPI URI built server-side, all parameters URL-encoded; note carries a short gift reference, never guest PII |
| FR-GIFT-03 | Sender name, message, anonymous option | R2 | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | Anonymous hides the name from the host view and public display; before paying, the guest sees that the UPI app may still show their identity to the host (BR-44) |
| FR-GIFT-04 | Money path by stage. G1: guest's UPI app pays the host's VPA directly (intent on Android; QR + copy VPA where intents are blocked). G2: licensed split settlement with % commission from the versioned `gift_fee_rules` | G1 R2 / G2 gated | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | G1: the gift flow makes no gateway call and no money reaches a platform account (architecture test). G2 adapter stays behind a disabled flag until the OD-04 approvals are recorded; each G2 gift stores gross, commission, fees, net and rule version id |
| FR-GIFT-05 | Guest confirmation | R2 | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | G1: after returning from the UPI app the guest may tap "I've paid", which records a DECLARED gift; copy never says "payment successful" or "verified". G2: receipt only after verified capture |
| FR-GIFT-06 | Host gift history and summary | R2 | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | G1: lists DECLARED / HOST_CONFIRMED / DISPUTED_BY_HOST; host marks each "received" or "not received"; declared and host-confirmed totals shown separately, never summed as "received". G2: adds commission, fees, net, settlement status, reconciled with the ledger |
| FR-GIFT-07 | Host controls public display of sender names, amounts (default hidden) and messages | R2 | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | BR-45 |
| FR-GIFT-08 | Blessings without money (wishes wall) with moderation; now owned by the `rsvp` module (review #9) | R1 | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | Moderation default per BR-90; works at G0 |
| FR-GIFT-09 | No sensitive transaction info on public pages | R1 | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | Public pages never show payment ids, amounts (unless host opts in), contact data; the host VPA appears only inside the gift sheet for a valid guest token, never in the cached shell, OG tags or HTML source |
| FR-GIFT-10 | G1 safeguards (gate for R2): VPA change with step-up re-auth + 24 h cooling + notifications on all channels; new-account cool-down; report-and-suspend; in-app-browser UPI fallback | R2 (gate) | PROMPT (mechanism: INFERRED-RESEARCH, OD-04) | BR-49 (a)-(d) each covered by a test; NFR-CP-02 real-device UPI test passed in the WhatsApp and Instagram WebViews before G1 ships; suspension takes effect within the config TTL (≤ 60 s) |

## 14. Media management (MED)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-MED-01 | Upload images/videos to object storage with resumable upload | P2 | PROMPT | 500 MB video resumable on flaky network (limits configurable) |
| FR-MED-02 | Validation: magic-byte type check, size, duration, malware scan | P2 | PROMPT | Disguised executables rejected |
| FR-MED-03 | Processing: thumbnails, compression, responsive sizes, video transcode/adaptive streaming | P2 | PROMPT | Async; status visible |
| FR-MED-04 | Strip EXIF GPS by default | P2 | PROMPT | Verified on processed output |
| FR-MED-05 | Protected delivery: short-lived signed URLs, preview resolution, dynamic per-viewer watermark where enabled | P2 | PROMPT | Expired URL returns 403; originals never publicly addressable |
| FR-MED-06 | Ownership: uploader + event; deletion by uploader or host | P2 | PROMPT | BR-63 |
| FR-MED-07 | Access logging and rate limiting on media requests | P2 | PROMPT | Abnormal volume alert |
| FR-MED-08 | Content-hash dedup | P2 | PROMPT | — |

## 15. Event social experience (SOC)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-SOC-01 | Event gallery (photos/videos) for guests with valid access | P2 | PROMPT | Access per gallery visibility setting |
| FR-SOC-02 | Guest uploads (if host allows) | P2 | PROMPT | Quotas per guest/event |
| FR-SOC-03 | Likes with liker display name visible | P2 | PROMPT | One like per guest per item |
| FR-SOC-04 | Comments/blessings on media (if enabled) with moderation | P2 | PROMPT | — |
| FR-SOC-05 | Host controls: visibility, upload permission, approval, removal, guest access, privacy | P2 | PROMPT | Changes effective immediately |
| FR-SOC-06 | Report content + takedown workflow | P2 | INFERRED-RESEARCH | Grievance timelines per compliance brief |
| FR-SOC-07 | No download control for guests on protected media | P2 | PROMPT | No download button; no direct original URL; honest copy (no screenshot-proof claims) |

## 16. Media downloads (DL)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-DL-01 | Host purchases download access (all/selected) | P2 | PROMPT | Server quote; verified payment |
| FR-DL-02 | Revenue split per versioned rule (e.g., 60% media-owner share) | P2 | PROMPT | Split stored on purchase with rule version |
| FR-DL-03 | Async export (zip) with expiring link; download log | P2 | PROMPT | Link expiry configurable |
| FR-DL-04 | Media-owner earnings accrue to payable balance (via payout pipeline) | P2 | PROMPT | Depends on OD-07 |

## 17. Influencer management (INF)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-INF-01 | Influencer registration with social handles | P2 | PROMPT | — |
| FR-INF-02 | Admin approval/rejection/suspension | P2 | PROMPT | Audited |
| FR-INF-03 | Collaboration and commission agreements with versioned clickwrap acceptance | P2 | PROMPT | Accepted version + timestamp stored |
| FR-INF-04 | Payout verification (KYC/PAN/bank via provider) | P2 | PROMPT | Payout blocked until verified |
| FR-INF-05 | Marketing tools: referral link, code, campaign links, template links, discount codes, QR, asset library | P2 | PROMPT | Disclosure guidance shown (ASCI) |
| FR-INF-06 | Influencer dashboard: clicks, uniques, registrations, conversion, purchases (success/failed), revenue, discounts used, commission by state, payouts | P2 | PROMPT | Numbers match ledger and attribution tables |
| FR-INF-07 | Official social API integrations only | P3 | PROMPT | No unauthorized automated posting |

## 18. Affiliate attribution (ATR)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-ATR-01 | Click capture with campaign params, server-side, consent-aware | P2 | PROMPT | Bot clicks filtered (UA lists, rate) |
| FR-ATR-02 | Attribution window and model per BR-20/BR-21 | P2 | PROMPT | Configurable, versioned |
| FR-ATR-03 | Code-based attribution (coupon tied to influencer) | P2 | PROMPT | Precedence BR-22 |
| FR-ATR-04 | Fraud signals: self-referral, velocity, refund rate, same payment instrument | P2 | PROMPT | Flagged commissions held |

## 19. Commission management (COM)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-COM-01 | Rates per influencer, per template, per campaign; precedence documented | P2 | PROMPT | BR-25 |
| FR-COM-02 | Commission states PENDING → APPROVED → PAYABLE → PAID; REVERSED/HELD | P2 | PROMPT | Transitions enforced and audited |
| FR-COM-03 | Each commission stores agreement version id and computation inputs | P2 | PROMPT | Recomputation reproduces the stored value |
| FR-COM-04 | Refund/chargeback adjustments | P2 | PROMPT | BR-32 |
| FR-COM-05 | Eligibility period | P2 | PROMPT | BR-30 |

## 20. Payouts (PO)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-PO-01 | Influencer/media-owner sees available, pending, paid balances | P2 | PROMPT | Derived from ledger, not a mutable balance column |
| FR-PO-02 | Payout request ≥ minimum; one open request at a time | P2 | PROMPT | BR-34/35 |
| FR-PO-03 | Admin/finance review, approve/reject with reason, maker-checker above threshold | P2 | PROMPT | Audited |
| FR-PO-04 | Execute via licensed payout provider; record reference; handle failure | P2 | PROMPT | Idempotent payout key prevents duplicates |
| FR-PO-05 | Payout statements and tax deduction records | P2 | PROMPT | TDS handling per CA review |

## 21. Promotions (PRM)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-PRM-01 | Base and sale prices per template, versioned with validity windows | P1 | PROMPT | Price history retained |
| FR-PRM-02 | Coupon/promo codes: % or fixed, cap, validity, global limit, per-user limit, min order, applicable templates/categories | P1 | PROMPT | Atomic redemption accounting |
| FR-PRM-03 | Referral discounts | P2 | PROMPT | — |
| FR-PRM-04 | Influencer-specific discounts | P2 | PROMPT | Tied to influencer code |
| FR-PRM-05 | Campaign offers (auto-applied) | P2 | PROMPT | Stacking per BR-03 |
| FR-PRM-06 | Quote preview tool for admins | P1 | PROMPT | Shows breakdown for sample cart |

## 22. Notifications (NTF)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-NTF-01 | Transactional email (receipts, password reset, export ready) | P1 | PROMPT | SPF/DKIM/DMARC configured |
| FR-NTF-02 | Queue-based delivery with retries, dead-letter, status tracking | P1 | PROMPT | No silent failure; failed jobs visible in admin |
| FR-NTF-03 | WhatsApp Business templates, SMS (DLT) | P2 | PROMPT | Templates approved/registered before use |
| FR-NTF-04 | User notification preferences and unsubscribe | P1 | PROMPT | One-click unsubscribe for marketing email |
| FR-NTF-05 | In-app notifications for host (RSVP, gift, upload pending) | P2 | PROMPT | — |

## 23. Analytics (ANL)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-ANL-01 | First-party event pipeline with versioned taxonomy (events listed in prompt 5.6) | P1 | PROMPT | Each event: name, version, timestamp, anonymous/session id, user id if logged in, consent state |
| FR-ANL-02 | Consent management (analytics/marketing categories) | P1 | PROMPT | No non-essential tracking before consent |
| FR-ANL-03 | Funnels: purchase, publish, send→open→RSVP, gift | P1 | PROMPT | — |
| FR-ANL-04 | Admin dashboard KPIs with filters (date, campaign, category, template, country) | P1 | PROMPT | KPIs reconcile with source tables |
| FR-ANL-05 | Cohorts, retention, LTV, attribution, device, geo (coarse), search analytics | P2 | PROMPT | Geo at city/region level only |
| FR-ANL-06 | Event-engagement analytics for hosts | P1 | PROMPT | — |
| FR-ANL-07 | Retention and deletion of raw analytics | P1 | PROMPT | BR-62 |

## 24. SEO/GEO (SEO)
**R1 SEO basics** ship with the marketplace (review #6): DB-driven sitemap, robots fix, Product/Offer JSON-LD. The full SEO/GEO control centre stays P2/R3.

| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-SEO-01 | Metadata/title/description for public pages | R1 basics / R3 centre | PROMPT | R1: generated from DB template/category data with sane defaults. R3: editable and versioned from the admin SEO centre |
| FR-SEO-02 | Canonicals, DB-driven sitemaps (templates, categories, landing pages), robots | R1 | PROMPT | Sitemap built from published DB records. Guest pages never in a sitemap. Robots fix: guest paths stay **crawlable** (not `Disallow`), so link-preview bots can fetch OG tags and search bots can see `noindex` + `X-Robots-Tag: noindex`. AI crawler policy per OD-21 |
| FR-SEO-03 | Structured data | R1 Product/Offer / R3 rest | PROMPT | R1: Product/Offer JSON-LD on template pages, with prices from the server quote contract (`referencePrice` rule, review #26) and validated by a schema validator. R3: FAQPage, Organization, BreadcrumbList managed from the SEO centre |
| FR-SEO-04 | Redirects and broken links | R1 basics / R3 centre | PROMPT | R1: automatic 301 when a template/category/landing slug changes. R3: admin redirect manager + broken-link monitoring |
| FR-SEO-05 | Search Console | R1 basics / R3 centre | PROMPT | R1: property verified and sitemap submitted. R3: indexation/performance data in the SEO centre, shown as imported, never estimated |
| FR-SEO-06 | Core Web Vitals monitoring (RUM) | P1 | PROMPT | See NFR-PF |
| FR-SEO-07 | Location/occasion landing pages | P2 | PROMPT | Unique content per page |
| FR-SEO-08 | AI-search (GEO) visibility: llms.txt / clear entity pages; measurement only where data exists | P3 | PROMPT | No fabricated citations |

## 25. Admin management (ADM)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-ADM-01 | Admin dashboard with KPIs listed in prompt 5.1 | P1 | PROMPT | — |
| FR-ADM-02 | Template management: CRUD, upload package, categories, languages, pricing, promo periods, featured/trending, preview media, versions, publish/unpublish/archive | P1 | PROMPT | Publishing workflow per UJ-09 |
| FR-ADM-03 | User management: search, profile, histories, suspend, delete workflow | P1 | PROMPT | Audited |
| FR-ADM-04 | Event oversight: search, view, suspend (abuse) | P1 | PROMPT | Suspended events show friendly page |
| FR-ADM-05 | Order/payment/refund views and actions by role | P1 | PROMPT | Finance-only refund execution |
| FR-ADM-06 | Versioned money-rule configuration: `gift_fee_rules` (G1 flat fee; G2 bps, inactive until G2) and media `revenue_share_rules`, kept in separate tables | P1 | PROMPT | Effective-dated; no retroactive change; a G2 rate cannot take effect while the gifting stage is G1 |
| FR-ADM-07 | Maker-checker approvals for high-risk changes | P2 | PROMPT | Configurable thresholds |

## 26. Support (SUP)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-SUP-01 | Unified customer view (events, orders, payments, refunds, tickets, audit) | P2 | PROMPT | Read-only by default |
| FR-SUP-02 | Tickets / internal notes | P2 | PROMPT | Or integration with external helpdesk (OD) |
| FR-SUP-03 | Support actions: resend receipt, regenerate guest link on request, raise refund request | P2 | PROMPT | Audited; no impersonation without consent banner |
| FR-SUP-04 | Help centre / FAQ | P1 | PROMPT | — |

## 27. Audit logging (AUD)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-AUD-01 | Append-only audit records: actor, role, action, target, before/after (redacted), reason, requestId, IP hash, timestamp | P1 | PROMPT | No update/delete path; retention per policy |
| FR-AUD-02 | Audit viewer in admin with filters | P1 | PROMPT | Access restricted to SUPER_ADMIN/ADMIN/FINANCE |
| FR-AUD-03 | Access logs for sensitive reads (guest lists by staff, financial reports) | P1 | PROMPT | — |

## 28. Feature management (FF)
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-FF-01 | Flags: boolean/multivariate, environment, % rollout, user group, entitlement, tenant targeting | P1 | PROMPT | Evaluation server-side; deterministic bucketing |
| FR-FF-02 | Kill switches for gifting, uploads, AI, bulk send, purchases | P1 | PROMPT | Effective ≤ 60 s |
| FR-FF-03 | Versioned configuration with rollback | P1 | PROMPT | Every change audited; rollback to any prior version |
| FR-FF-04 | Entitlement checks reusable by all modules | P1 | PROMPT | Single entitlement service |
| FR-FF-05 | Flag changes never mutate stored records | P1 | PROMPT | Test: toggling gifting off leaves gift records untouched |

## X. Customer experience (EXP) — cross-cutting, Website A
| ID | Requirement | Pri | Source | Acceptance criteria |
|---|---|---|---|---|
| FR-EXP-01 | Homepage sections: hero, interactive showcase, animated categories, featured/trending/premium, how it works, customization preview, AI assistant intro, guest personalization, gifts & blessings, social gallery showcase, testimonials, FAQ, footer | P1 (3D hero P2) | PROMPT | Each section present; content admin-editable (P2 CMS) |
| FR-EXP-02 | Scroll-driven 3D interactions where they add value, with 2D fallback | P2 | PROMPT | NFR-PF frame budgets met per tier |
| FR-EXP-03 | Reduced-motion and data-saver modes | P1 | PROMPT | `prefers-reduced-motion` disables scroll-jacking and 3D motion |
| FR-EXP-04 | Testimonials are real and consented | P1 | PROMPT | Stored with consent record; no fabricated reviews |
| FR-EXP-05 | Hindi UI (and later regional languages) | P2 | PROMPT | All UI strings via i18n keys |
| FR-EXP-06 | Legal pages (terms, privacy, refund, grievance officer) | P1 | PROMPT | Versioned; acceptance recorded |
