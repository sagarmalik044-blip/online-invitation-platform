# Backend Module Specifications

Owner: Agent 05, with Agent 08 owning the money modules and Agent 07 owning `ai`. Status: Proposed. Each module follows the folder contract in `docs/architecture/DEVELOPMENT_STANDARDS.md` §2 and the layer rules in `docs/architecture/SYSTEM_ARCHITECTURE.md` §3.

Physical table shapes are owned by Agent 06 (`docs/database/`). This file defines **which module owns which table**: exactly one owner per table.

**How to read each block:**
- **Interface** lists the exported service functions, each taking `ctx` first.
- **Events** lists what the module publishes (→) and consumes (←).
- **Policies** use `can()` action names.
- **Scope** is R1, R2 or R3.

---

## L1 Foundation

### 1. auth (Agent 05, security review by 10)
- **Responsibility:** sign-up, sign-in, sessions, password reset, MFA and step-up, realm separation; wraps Better Auth.
- **Interface:** `signUp`, `signIn`, `signOut`, `getSession`, `revokeSessions(userId)`, `startMfaEnrollment`, `verifyMfa`, `stepUp`, `issueServiceToken` (internal).
- **Owns:** `auth_accounts`, `auth_sessions`, `auth_verifications`, `mfa_factors`, `login_attempts`.
- **Events:** → `user.signed_up`, `user.signed_in`, `user.password_changed`, `session.revoked`.
- **Policies:** self only; `staff:auth.manage` (super_admin) for staff MFA resets.
- **Config:** session TTLs per realm, lockout thresholds, password policy, breached-password API toggle.
- **Failure modes:** Redis down → auth rate limits fail closed (503); breached-password API down → skip with a warning metric.
- **Scope:** R1 (email/password, staff MFA); R2 (phone OTP, Google).

### 2. users (05)
- **Responsibility:** profiles, account status, preferences, export and deletion workflows.
- **Interface:** `getProfile`, `updateProfile`, `setStatus(userId, status, reason)`, `requestExport`, `requestDeletion`, `cancelDeletion`, `listStaff`, `grantStaffRole`, `revokeStaffRole`.
- **Owns:** `users`, `user_preferences`, `staff_roles`, `export_jobs`, `deletion_requests`.
- **Events:** → `user.status_changed`, `user.deletion_requested`, `user.deleted`; ← `privacy.erasure_completed` (closes the deletion request).
- **Policies:** `user:read|update` self; `staff:user.read` (admin, support) with reason; `staff:role.grant` (super_admin + step-up).
- **Config:** deletion grace period (default 14 days), export expiry (7 days).
- **Failure modes:** export job failure → retry, then notify the user; deletion is orchestrated through events, and each module confirms with `*.erasure_done`.
- **Scope:** R1.

### 3. tenants (05)
- **Responsibility:** tenants, workspaces, memberships; resolves the default B2C tenant.
- **Interface:** `resolveTenant(ctx)`, `getWorkspace`, `createWorkspace`, `addMember`, `removeMember`, `listMemberships(userId)`.
- **Owns:** `tenants`, `workspaces`, `memberships`.
- **Events:** → `membership.changed`.
- **Policies:** `workspace:manage` for the owner; co-host roles from R2.
- **Config:** default tenant ID.
- **Failure modes:** none notable; read-heavy, so cached.
- **Scope:** R1 (default tenant, personal workspace); R2 (co-hosts); R4 (B2B, white-label).

### 4. audit (05, review by 10)
- **Responsibility:** append-only audit and access log.
- **Interface:** `record(tx, entry)`, `recordAccess(entry)`, `search(filter, cursor)`.
- **Owns:** `audit_log` (monthly partitions), `access_log`.
- **Events:** none (terminal sink).
- **Policies:** `staff:audit.read` (admin, finance scoped to financial actions).
- **Config:** redaction classes, retention (ADR-009).
- **Failure modes:** an audit write failure **fails the surrounding transaction** for sensitive actions; access-log writes are async and best-effort, with alerts.
- **Scope:** R1.

### 5. features (05)
- **Responsibility:** feature flags, versioned targeting, kill switches (ADR-012).
- **Interface:** `evaluate(key, ctx)`, `createFlag`, `publishVersion`, `rollback`, `listFlags`.
- **Owns:** `feature_flags`, `flag_versions`.
- **Events:** → `flag.changed`.
- **Policies:** `staff:flag.manage` (admin + step-up).
- **Config:** cache TTL.
- **Failure modes:** evaluation failure → the code-declared safe fallback.
- **Scope:** R1.

### 6. entitlements (08 owns the meaning, 05 implements; L1 so that every module can check)
- **Responsibility:** what a customer may use: template licence per event, guest caps, watermark removal, gifting feature, AI and upload quotas, media download access.
- **Interface:** `check(ctx, subject, entitlementKey)`, `consumeQuota(ctx, key, amount)` (atomic), `grant(tx, {...source: orderItemId})`, `revoke(tx, {...source})`, `listForUser`.
- **Owns:** `entitlements`, `quota_usage`.
- **Events:** → `entitlement.granted`, `entitlement.revoked`; ← none (orders calls `grant` and `revoke` directly inside its transaction).
- **Policies:** read own; staff read with reason.
- **Config:** quota definitions per product.
- **Failure modes:** `check` on a database error → deny with `DEPENDENCY_UNAVAILABLE`; never grant by default.
- **Scope:** R1.

### 7. privacy (10 owns the rules, 05 implements)
- **Responsibility:** notices, consents, cross-channel suppression registry, rights requests, retention schedule registry.
- **Interface:** `currentNotice(audience, locale)`, `recordConsent`, `withdrawConsent`, `isSuppressed(channel, address)`, `suppress(channel, address, reason)`, `submitRequest`, `completeRequest`, `requestGuestRemoval(linkId)`.
- **Owns:** `privacy_notices`, `consents`, `suppression_list`, `privacy_requests`, `retention_classes`.
- **Events:** → `privacy.guest_removal_requested`, `privacy.erasure_requested`, `consent.changed`; ← `*.erasure_done`.
- **Policies:** public submit; `staff:privacy.handle` (support).
- **Config:** SLA days (90), notice versions.
- **Failure modes:** a suppression-check failure **blocks sending** (fail closed).
- **Scope:** R1 (DPDP by design, ADR-009).

## L2 Product core

### 8. templates: marketplace and catalogue (05; renderer by 04)
- **Responsibility:** templates, immutable versions, categories, merchandising, publishing workflow, asset licences, catalogue search.
- **Interface:** `search(query)`, `getBySlug`, `getVersion`, `createTemplate`, `createVersion`, `validateVersion`, `submitQa`, `approve`, `reject`, `publish(versionId, canary)`, `unpublish`, `archive`, `setMerchandising`, `registerLicence`.
- **Owns:** `templates`, `template_versions`, `template_categories`, `template_assets`, `asset_licences`, `template_qa_runs`, `collections`.
- **Events:** → `template.version_published`, `template.unpublished`.
- **Policies:** public read of published versions; `staff:template.edit` (designer); `staff:template.publish` (admin, ≠ submitter).
- **Config:** QA thresholds, performance budgets per tier.
- **Failure modes:** validation-worker failure → version stays VALIDATING, with an alert. Published versions are never mutated (`TEMPLATE_VERSION_IMMUTABLE`).
- **Scope:** R1.

### 9. events (05)
- **Responsibility:** event core data, lifecycle, privacy settings, ceremonies (R2), check-in.
- **Interface:** `createEvent`, `updateEvent`, `archive`, `suspend` (staff), `getEvent`, `listEvents`, `addCeremony` (R2), `checkIn`, `undoCheckIn`, `issuePassCredential`.
- **Owns:** `events`, `ceremonies`, `checkins`, `pass_credentials`.
- **Events:** → `event.created`, `event.updated`, `event.archived`, `event.suspended`, `event.ended` (scheduler), `guest.checked_in`.
- **Policies:** `event:*` for workspace owner (co-host per R2 permissions); `staff:event.suspend`.
- **Config:** event-end grace for link expiry (default 30 days after `endsAt`).
- **Failure modes:** none special.
- **Scope:** R1 (ceremonies data model present; UI R2).

### 10. customization (05; preview UI by 04)
- **Responsibility:** invitation drafts (optimistic concurrency), revisions, publish to an immutable `invitation_version`, assets used in the invitation.
- **Interface:** `getDraft`, `saveDraft(ifMatch)`, `listRevisions`, `restoreRevision`, `publish`, `unpublish`, `presignAsset`.
- **Owns:** `invitations`, `invitation_drafts`, `invitation_revisions`, `invitation_versions`, `invitation_assets`.
- **Events:** → `invitation.version_published`, `invitation.unpublished`; ← `template.unpublished` (warning only; pinned versions keep working).
- **Policies:** `invitation:edit|publish` for the workspace owner; publish requires the template entitlement (`entitlements.check`).
- **Config:** revision retention (last 100 checkpoints plus all published versions).
- **Failure modes:** `VERSION_MISMATCH` on concurrent edits; publish validation errors are listed field by field.
- **Scope:** R1.

### 11. guests (05)
- **Responsibility:** guests, groups, plus-ones, ceremony access (R2), import batches and rows, dedupe, opt-out flag, export.
- **Interface:** `listGuests`, `addGuest`, `updateGuest`, `removeGuest`, `createImportBatch`, `startImport`, `getBatch`, `listRows`, `editRow`, `resolveDuplicate`, `commitImport`, `discardImport`, `exportGuests`, `applyRemoval(linkId)`.
- **Owns:** `guests`, `guest_groups`, `guest_ceremony_access`, `import_batches`, `import_rows`.
- **Events:** → `guest.added`, `guest.updated`, `guest.removed`, `guest.imported`, `import.ready_for_review`; ← `ai.extraction_completed`, `privacy.guest_removal_requested`.
- **Policies:** `guest:*` for the workspace owner; `staff:guest.read` with reason (access-logged).
- **Config:** default country `IN`, import limits (rows, bytes), guest cap via entitlements.
- **Failure modes:** a commit is one transaction (all or nothing); the unique `(event_id, phone_e164)` constraint guarantees dedupe; guest-cap check runs inside the transaction (fixes the Katha race, C-9).
- **Scope:** R1 (CSV/XLSX); R2 (PDF/image via ai).

### 12. invitations: personal links (05, security review by 10)
- **Responsibility:** guest links (tokens, lifecycle, version pinning), the resolver, guest-view assembly, public event link, link events, OG data.
- **Token formats (ADR-002 Amendment 2):** the resolver accepts **both** formats and looks either one up by `SHA-256(token)` → `guest_links.token_hash`:
  - legacy Katha tokens: 144-bit, base64url, 24 characters `[A-Za-z0-9_-]`;
  - new tokens: 128-bit, 22-character base62 `[0-9A-Za-z]`.
  - Anything matching neither shape returns the uniform `NOT_FOUND` before any DB lookup (cheap rejection, same timing budget).
  - New links are always issued in the new format. Legacy tokens are never reissued, but stay valid until revoked or expired.
  - The `token_format` column (`LEGACY_B64URL_144 | B62_128`) is metadata only and never changes lookup.
- **Interface:** `generateLinks(eventId, guestIds?)`, `getLinkForHost`, `revoke`, `regenerate`, `resolve(token)`, `guestView(token)`, `publicView(slug)`, `verifyPasscode`, `reencryptBatch(kidFrom, kidTo, cursor)` (job).
- **Owns:** `guest_links`, `link_events` (partitioned), `public_links`, `legacy_link_map`.
- **Events:** → `link.created`, `link.revoked`, `link.superseded`, `link.opened`, `link.expired_open`; ← `invitation.version_published` (pins new links; existing links keep their version until the host republishes and confirms), `guest.removed`, `event.archived`, `event.suspended`.
- **Policies:** host manages its own event's links; guest capability covers view only for its own link.
- **Config:** token bits (128), resolve cache TTL, expiry grace, enumeration alert thresholds.
- **Failure modes:** unknown tokens get a uniform 404; the guest-view JSON degrades to a generic view; open recording is async.
- **Scope:** R1.

### 13. rsvp (05) — also owns blessings
- **Responsibility:** RSVPs (per ceremony in R2), deadline rules, open RSVP through the public link, blessings with moderation.
- **Interface:** `getRsvp(token)`, `submitRsvp(token, input)`, `submitPublicRsvp(slug, input)`, `listRsvps(eventId)`, `submitBlessing(token)`, `moderateBlessing`, `listBlessings`.
- **Owns:** `rsvps`, `rsvp_history`, `blessings`.
- **Events:** → `rsvp.submitted`, `rsvp.changed`, `blessing.submitted`, `blessing.approved`.
- **Policies:** a guest edits only its own RSVP; the host reads and moderates; public RSVP only when the host has enabled it and it never overwrites a token-held RSVP.
- **Config:** default deadline policy, blessing auto-approve (default **off**, fixing CR-09).
- **Failure modes:** `RSVP_DEADLINE_PASSED`, `RSVP_PARTY_SIZE_EXCEEDED`.
- **Scope:** R1 (per-ceremony R2).

### 14. media (05, security review by 10) — R2
- **Responsibility:** uploads (presign → quarantine), ingest pipeline, derivatives, host moderation states, signed delivery, access logging. Reports, takedowns, SLA timers and preservation belong to **trust-safety** (§14a).
- **Interface:** `presignUpload`, `ingest(objectKey)` (job; calls `trustSafety.scanUpload` as its CSAM/abuse hook), `listGallery`, `signForViewer`, `moderate`, `remove`, `exportZip` (for media-sales).
- **Owns:** `media_items`, `media_derivatives`, `media_moderation`, `media_access_log`.
- **Events:** → `media.uploaded`, `media.ready`, `media.rejected`, `media.removed`; ← `event.archived`, `privacy.erasure_requested`, `takedown.ordered` (hide or remove the item), `takedown.lifted`.
- **Policies:** upload needs a guest capability and the host setting; host moderation; uploader can delete its own items.
- **Config:** size and duration caps, quotas, signed URL TTL (5 minutes), watermark settings.
- **Failure modes:** scan failure → item stays quarantined. On a CSAM match, `scanUpload` returns `BLOCK`, so the item is never stored in `originals` and trust-safety handles preservation and reporting.
- **Scope:** R2.

### 14a. trust-safety (05, security review by 10) — R1 intake, R2 full
- **Responsibility:**
  - Content reports for any target: invitation page (MR-16), media item, comment, blessing.
  - Takedown decisions and lifting.
  - Moderation SLA timers per IT Rules 2021 + 2026 amendment: **3 h** for government/court orders, **2 h** for specified content (NCII/nudity/impersonation), **36 h** for urgent complaints, **7 days** for grievances.
  - 180-day preservation vault.
  - Upload scan hook: CSAM hash match plus nudity classifier.
  - Law-enforcement request workflow and grievance-officer queue.
- **Interface:** `submitReport(target, reason, reporter)`, `listQueue(filter)` (staff), `decide(reportId, action, reason)`, `orderTakedown(target, basis, deadline)`, `liftTakedown`, `scanUpload(objectRef)` → `ALLOW|REVIEW|BLOCK`, `preserve(target, basis)`, `releasePreservation` (after 180 days, or when the legal hold ends), `slaStatus(reportId)`.
- **Owns:** `content_reports`, `takedowns`, `preservation_vault`.
- **Events:** → `content.reported`, `takedown.ordered`, `takedown.lifted`, `trust_safety.sla_breach_imminent`, `trust_safety.csam_detected` (incident; no host visibility).
- **Calls:** L1 only (audit, privacy, features). It **never calls media, social, rsvp or invitations**, which act on `takedown.*` events, so the graph stays acyclic.
- **Policies:** anyone with access to the target (guest token, public link, host) can report; `staff:trust_safety.handle` (support, admin); law-enforcement and CSAM items are restricted to admin + step-up.
- **Config:** SLA durations per basis (from the table above, as configuration), classifier thresholds, hash-list provider credentials (secrets), preservation period (180 days).
- **Failure modes:**
  - Scan provider down → uploads stay quarantined (fail closed).
  - SLA timer job down → alert, because a missed legal deadline is a page-level incident.
- **Scope:** R1 (invitation abuse reports and takedowns, MR-16); R2 (media/comment reports, scan hook, preservation vault, full SLA set).

### 15. social (05) — R2
- **Responsibility:** likes (with display name) and comments on media.
- **Interface:** `like`, `unlike`, `listLikes`, `comment`, `moderateComment`.
- **Owns:** `media_likes`, `media_comments`.
- **Events:** → `media.liked`, `comment.submitted`.
- **Policies:** guest capability; host moderation.
- **Config:** comments on/off per event.
- **Failure modes:** none special.
- **Scope:** R2.

### 16. notifications (05)
- **Responsibility:** message templates, channel adapters (email R1; WhatsApp and SMS R2), share batches (assisted), delivery status, in-app notifications (R2), host digests.
- **Interface:** `createShareBatch`, `markSent`, `sendEmail` (enqueues), `sendTemplate(channel)` (R2), `handleDeliveryEvent`, `listShareBatch`.
- **Owns:** `message_templates`, `share_batches`, `share_items`, `outbound_messages`, `delivery_events`.
- **Events:** → `message.sent`, `message.delivered`, `message.failed`, `message.bounced`; ← `rsvp.submitted` (host digest), `order.paid` (receipt), `user.signed_up` (verification).
- **Policies:** the host sends only for its own events, with attestation; every send calls `privacy.isSuppressed`.
- **Config:** per-host daily caps, channel kill switches.
- **Failure modes:** provider down → retry with backoff, then DLQ; never silent.
- **Scope:** R1 (assisted share, email); R2 (API channels).

### 17. ai (07) — L2, isolated
- **Responsibility:** AI gateway (provider adapters, prompts, schemas, quotas, evaluations); extraction of event details and guests; R2 conversational assistant.
- **Interface:** `extractEventDetails(input)`, `extractGuests(batchId, sourceRef)`, `suggestColumnMapping(sample)`, `assist(sessionId, message)` (R2), `usage(tenantId)`.
- **Owns:** `ai_jobs`, `ai_usage`, `ai_prompt_versions`, `ai_eval_runs`.
- **Events:** → `ai.extraction_completed`, `ai.extraction_failed`.
- **Policies:** called by guests and customization on behalf of the host; quota via entitlements. **Never imports money modules**, which lint enforces.
- **Config:** provider and model IDs, timeouts, token caps, quotas, retention of inputs (none beyond the job).
- **Failure modes:** provider down → job retries, then "needs manual entry"; invalid output → one retry, then flagged.
- **Scope:** R1 (event details, column mapping); R2 (PDF/image guests, assistant).

### 18. influencers (05) — R3
- **Responsibility:** influencer accounts, application and approval, profile, social handles, KYC and PAN status (verified at the provider), agreement acceptance records.
- **Interface:** `apply`, `approve`, `reject`, `suspend`, `getProfile`, `recordAgreementAcceptance`, `setKycStatus`.
- **Owns:** `influencers`, `influencer_social_accounts`, `influencer_agreement_acceptances`.
- **Events:** → `influencer.approved`, `influencer.suspended`, `influencer.kyc_verified`.
- **Policies:** partner manages its own profile; `staff:influencer.review` (marketing, admin).
- **Config:** application fields.
- **Failure modes:** none special.
- **Scope:** R3.

## L3 Money (Agent 08; all changes reviewed by 08)

### 19. promotions (08)
- **Responsibility:** price versions with 30-day reference low, promotions and coupon versions, eligibility, stacking, atomic redemption (reserve, consume, release), quote computation.
- **Interface:** `quote(ctx, items, couponCode?)`, `reserveRedemption(tx, quote)`, `consumeRedemption(tx, orderId)`, `releaseRedemption(tx, orderId)`, `createPriceVersion`, `createPromotion`, `createPromotionVersion`, `deactivate`, `referenceLow30d(productId)`.
- **Owns:** `products`, `product_prices`, `promotions`, `promotion_versions`, `coupons`, `redemptions`, `quotes`.
- **Events:** → `price.version_created`, `promotion.version_created`, `coupon.redeemed`.
- **Policies:** public quote for self; `staff:pricing.edit` (marketing + step-up); finance reads.
- **Config:** quote TTL (15 minutes), stacking order per BR-01..BR-20 (owner to confirm).
- **Failure modes:** limit contention handled with a conditional insert or row lock; an expired quote must be requoted.
- **Scope:** R1 (prices, coupons); R2–R3 (referral, influencer, campaign offers).

### 20. orders (08)
- **Responsibility:** orders and items from quotes, state machine, invoice numbering, entitlement grant and revoke, refunds orchestration.
- **Interface:** `createOrder(quoteId, idemKey)`, `getOrder`, `listOrders`, `cancel`, `markPaid(tx, paymentRef)` (called by payments only), `requestRefund`, `approveRefund`, `issueInvoice`.
- **Owns:** `orders`, `order_items`, `order_status_history`, `invoices`, `invoice_counters`, `refund_requests`.
- **Events:** → `order.created`, `order.paid`, `order.refunded`, `order.cancelled`, `order.expired`.
- **Policies:** customer owns its orders; `staff:refund.request` (support); `staff:refund.approve` (finance + step-up, ≠ requester).
- **Config:** order expiry (30 minutes), invoice series per financial year and GSTIN.
- **Failure modes:** `markPaid` is idempotent; an amount mismatch is quarantined (payments).
- **Scope:** R1.

### 21. payments (08)
- **Responsibility:** provider abstraction (ADR-007), provider orders, payment attempts, webhook inbox and processing, refunds at the provider, chargebacks (R2), reconciliation.
- **Interface:** `createProviderOrder`, `handleCheckoutResult`, `ingestWebhook(raw, headers)`, `processWebhookEvent(id)` (job), `applyCapture`, `executeRefund`, `reconcile(date)` (job).
- **Owns:** `payments`, `payment_attempts`, `webhook_events`, `provider_refunds`, `reconciliation_runs`, `reconciliation_items`.
- **Events:** → `payment.captured`, `payment.failed`, `refund.processed`, `reconciliation.mismatch`.
- **Policies:** system and webhook only for state changes; finance reads.
- **Config:** provider keys (secrets), amount tolerance (0), webhook secrets (current and previous), **sandbox forbidden when NODE_ENV=production**.
- **Failure modes:** out-of-order webhooks → forward-only transitions; mismatch → QUARANTINED with an alert.
- **Scope:** R1.

### 22. ledger (08)
- **Responsibility:** chart of accounts, journals and entries (append-only, balanced), balances views (ADR-008).
- **Interface:** `post(tx, journal)` (idempotent by key), `balance(account, asOf)`, `statement(account, range)`, `trialBalance(date)`.
- **Owns:** `ledger_accounts`, `ledger_journals`, `ledger_entries`, `ledger_daily_balances`.
- **Events:** → `journal.posted`.
- **Policies:** system writes only; `staff:ledger.read` (finance).
- **Config:** chart-of-accounts seed.
- **Failure modes:** an unbalanced journal → the transaction aborts (deferred trigger).
- **Scope:** R1.

### 23. gifts (08) — R2 (G1)
- **Responsibility:** gifting settings (host VPA, verification, entitlement), declared gifts, host confirmation, display controls, host statements; G2 adapter later.
- **Interface:** `getGiftingSettings`, `updateGiftingSettings`, `verifyVpa`, `declareGift(token, input)`, `confirmReceived`, `listGifts`, `hostStatement`.
- **Owns:** `gifting_settings`, `gifts`, `gift_status_history`, `gift_fee_rules` (G2 only; kept separate from media `revenue_share_rules` so the two money modules don't share a table).
- **Events:** → `gift.declared`, `gift.confirmed`.
- **Policies:** guest capability to declare; host reads and confirms; amounts hidden publicly by default (FR-GIFT-07/09).
- **Config:** presets, min/max, G2 disabled.
- **Failure modes:** a UPI intent unsupported in the WebView → QR and copy-VPA fallback.
- **Scope:** R2.

### 24. media-sales (08) — R3
- **Responsibility:** download products and quotes, purchases, entitlement to exports, royalty calculation per `revenue_share_rules` version.
- **Interface:** `quoteDownload`, `createPurchase` (via orders), `onPaid` (grants entitlement, accrues royalty), `listRoyalties`.
- **Owns:** `media_download_purchases`, `royalty_accruals`, `revenue_share_rules`.
- **Events:** → `media_purchase.paid`, `royalty.accrued`; ← `order.paid`, `order.refunded`.
- **Policies:** host buys for its own events; finance reads.
- **Config:** rule versions.
- **Failure modes:** export failure → retry, then refund path.
- **Scope:** R3.

### 25. affiliates: attribution (08, analytics by 09) — R3
- **Responsibility:** referral links and codes, click capture, attribution frozen per order, fraud signals.
- **Interface:** `createLink`, `recordClick`, `resolveAttribution(ctx, cart)` (called by orders at creation), `fraudSignals(orderId)`.
- **Owns:** `referral_links`, `referral_clicks` (partitioned), `attributions`.
- **Events:** → `attribution.recorded`, `fraud.signal_raised`; ← `order.created`.
- **Policies:** partner manages its own links; marketing reads.
- **Config:** window days, model (last-click, proposed), self-referral rules.
- **Failure modes:** none special.
- **Scope:** R3.

### 26. commissions (08) — R3
- **Responsibility:** agreements (versioned), accrual, state machine, adjustments and clawbacks, maturity scheduler.
- **Interface:** `createAgreementVersion`, `accrue(orderPaidEvent)`, `mature(now)` (job), `adjust(orderRefundedEvent)`, `listForInfluencer`, `balances(influencerId)`.
- **Owns:** `commission_agreements`, `commission_agreement_versions`, `commissions`, `commission_adjustments`.
- **Events:** → `commission.accrued`, `commission.payable`, `commission.reversed`; ← `order.paid`, `order.refunded`, `influencer.suspended`.
- **Policies:** partner reads its own; `staff:commission.edit` (finance + step-up).
- **Config:** hold days, base definition (net of discount and GST).
- **Failure modes:** none special. Gifts never accrue (enforced by the event source and by tests).
- **Scope:** R3.

### 27. payouts (08) — R3
- **Responsibility:** payout requests, maker-checker approval, execution via RazorpayX, TDS computation and statements, failure and reversal handling.
- **Interface:** `requestPayout`, `approve`, `reject`, `execute` (job), `handleProviderEvent`, `statements(payee, fy)`.
- **Owns:** `payout_requests`, `payouts`, `payout_items`, `tds_records`, `payee_bank_refs` (tokens only).
- **Events:** → `payout.requested`, `payout.approved`, `payout.paid`, `payout.failed`.
- **Policies:** the payee requests; `staff:payout.approve` (finance + step-up, ≠ requester).
- **Config:** minimum payout, TDS `tax_rules` versions, maker-checker threshold.
- **Failure modes:** a provider reversal → re-credits the payable through a reversing journal; duplicate execution is prevented by the idempotency key.
- **Scope:** R3.

## L4 Orchestration and read models

### 28. analytics (09)
- **Responsibility:** event catalogue enforcement, ingestion, rollups, dashboards' read models, host engagement stats, retention purge.
- **Interface:** `collect(batch)`, `ingest(batch)` (job), `rollup(window)` (job), `kpis(filter)`, `eventEngagement(eventId)`, `funnel(def, filter)`.
- **Owns:** `analytics_events` (partitioned), `analytics_rollups_*`, `event_catalogue`.
- **Events:** ← all catalogued domain events (via the outbox relay mapping).
- **Policies:** host reads its own event stats; staff reads by role.
- **Config:** consent mapping, raw retention (13 months).
- **Failure modes:** ingestion lag is tolerated (RPO 24 h); dashboards show a "data as of" timestamp.
- **Scope:** R1 (core funnels); R2–R3 (cohorts, LTV, attribution).

### 29. seo (09)
- **Responsibility:** SEO metadata per page and template, redirects, sitemap state, structured data config, Search Console sync, broken-link scan.
- **Interface:** `getPageMeta(path)`, `upsertPageMeta`, `createRedirect`, `resolveRedirect`, `buildSitemaps` (job), `syncSearchConsole` (job).
- **Owns:** `seo_pages`, `seo_redirects`, `seo_snapshots`, `broken_links`.
- **Events:** → `seo.page_updated`; ← `template.version_published`, `template.unpublished`.
- **Policies:** `staff:seo.edit` (marketing).
- **Config:** API credentials (secrets).
- **Failure modes:** a Search Console API failure leaves a stale snapshot, labelled with its date.
- **Scope:** R1 (sitemaps, canonicals, robots); R2–R3 (control centre).

### 30. admin (05)
- **Responsibility:** staff-facing orchestration; composes read models and invokes module commands. **No own business rules.**
- **Interface:** route-level composition only (KPIs, user and event oversight). The abuse queue UI calls **trust-safety**.
- **Owns:** `admin_saved_views`.
- **Events:** none.
- **Policies:** per-endpoint staff roles (catalogue §15).
- **Config:** none notable.
- **Failure modes:** inherits from the modules it calls.
- **Scope:** R1.

### 31. support (05)
- **Responsibility:** unified customer view, helpdesk integration (OD-16), support actions (resend receipt, regenerate link on request, raise refund request).
- **Interface:** `customerView(userId)`, `linkTicket`, `supportAction(type, target, reason)`.
- **Owns:** `support_tickets_ref`, `support_notes`.
- **Events:** → `ticket.created`.
- **Policies:** `staff:support.*` with reason (access-logged).
- **Config:** helpdesk credentials.
- **Failure modes:** helpdesk down → notes are kept locally.
- **Scope:** R1 (help centre content); R2 (tooling).

---

## Table ownership index (for Agent 06)

| Module | Tables |
|---|---|
| auth | `auth_*`, `mfa_factors`, `login_attempts` |
| users | `users`, `user_preferences`, `staff_roles`, `export_jobs`, `deletion_requests` |
| tenants | `tenants`, `workspaces`, `memberships` |
| audit | `audit_log`, `access_log` |
| features | `feature_flags`, `flag_versions` |
| entitlements | `entitlements`, `quota_usage` |
| privacy | `privacy_notices`, `consents`, `suppression_list`, `privacy_requests`, `retention_classes` |
| templates | `templates`, `template_versions`, `template_categories`, `template_assets`, `asset_licences`, `template_qa_runs`, `collections` |
| events | `events`, `ceremonies`, `checkins`, `pass_credentials` |
| customization | `invitations`, `invitation_drafts`, `invitation_revisions`, `invitation_versions`, `invitation_assets` |
| guests | `guests`, `guest_groups`, `guest_ceremony_access`, `import_batches`, `import_rows` |
| invitations | `guest_links`, `link_events`, `public_links`, `legacy_link_map` |
| rsvp | `rsvps`, `rsvp_history`, `blessings` |
| media | `media_items`, `media_derivatives`, `media_moderation`, `media_access_log` |
| trust-safety | `content_reports`, `takedowns`, `preservation_vault` |
| social | `media_likes`, `media_comments` |
| notifications | `message_templates`, `share_batches`, `share_items`, `outbound_messages`, `delivery_events` |
| ai | `ai_jobs`, `ai_usage`, `ai_prompt_versions`, `ai_eval_runs` |
| influencers | `influencers`, `influencer_social_accounts`, `influencer_agreement_acceptances` |
| promotions | `products`, `product_prices`, `promotions`, `promotion_versions`, `coupons`, `redemptions`, `quotes` |
| orders | `orders`, `order_items`, `order_status_history`, `invoices`, `invoice_counters`, `refund_requests` |
| payments | `payments`, `payment_attempts`, `webhook_events`, `provider_refunds`, `reconciliation_runs`, `reconciliation_items` |
| ledger | `ledger_accounts`, `ledger_journals`, `ledger_entries`, `ledger_daily_balances` |
| gifts | `gifting_settings`, `gifts`, `gift_status_history`, `gift_fee_rules` (G2) |
| media-sales | `media_download_purchases`, `royalty_accruals`, `revenue_share_rules` |
| affiliates | `referral_links`, `referral_clicks`, `attributions` |
| commissions | `commission_agreements`, `commission_agreement_versions`, `commissions`, `commission_adjustments` |
| payouts | `payout_requests`, `payouts`, `payout_items`, `tds_records`, `payee_bank_refs` |
| analytics | `analytics_events`, `analytics_rollups_*`, `event_catalogue` |
| seo | `seo_pages`, `seo_redirects`, `seo_snapshots`, `broken_links` |
| admin | `admin_saved_views` |
| support | `support_tickets_ref`, `support_notes` |
| kernel | `idempotency_keys`, `outbox`, `processed_events`, `*_status_history` (owned by the entity's module) |

`tax_rules` is owned by **payouts** (TDS) and **orders** (GST) as separate tables: `tax_rules_gst` (orders) and `tax_rules_tds` (payouts). This avoids a shared table.
