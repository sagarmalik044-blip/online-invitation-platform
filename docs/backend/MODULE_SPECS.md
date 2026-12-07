# Backend Module Specifications

Owner: Agent 05, with Agent 08 owning the money modules and Agent 07 owning `ai`. Status: Proposed (updated for T-029: owner decisions to 2026-11-10 and the module contract in `docs/orchestration/T-029_DECISION_DIGEST.md` §2). Each module follows the folder contract in `docs/architecture/DEVELOPMENT_STANDARDS.md` §2 and the layer rules in `docs/architecture/SYSTEM_ARCHITECTURE.md` §3.

Physical table shapes are owned by Agent 06 (`docs/database/`). This file defines **which module owns which table**: exactly one owner per table.

**How to read each block:**
- **Interface** lists the exported service functions, each taking `ctx` first.
- **Events** lists what the module publishes (→) and consumes (←).
- **Policies** use `can()` action names.
- **Config** lists what is **admin-managed** for that module. Owner rule R-1 ("nothing hard-coded", `DEVELOPMENT_STANDARDS.md` §13) applies to every module: texts, offers, prices, toggles, languages, thresholds and providers are configuration or data, never code constants.
- **Scope** is R1, R2 or R3. **R1 is the launch release**: everything the owner decided "at launch" is R1.
- ⚖ marks an item that still needs counsel or CA confirmation.

---

## L1 Foundation

### 1. auth (Agent 05, security review by 10)
- **Responsibility:** sign-up, sign-in, sessions, password reset, MFA and step-up, realm separation, login-method toggles, bot verification (Cloudflare Turnstile); wraps Better Auth.
- **Login methods (L-15, ADR-014 Amendment 2):**
  - Customer and partner realms at launch: **email** (password or magic link) and **Facebook Login**.
  - **Google sign-in** is implemented behind an admin toggle, off at launch.
  - **Phone OTP** is not used at launch and has no endpoint in the R1 contract. It stays an adapter slot behind an admin toggle; switching it on needs a DLT-registered SMS provider and an additive contract change.
  - Staff realm unchanged: mandatory TOTP or passkey.
- **Interface:** `signUp`, `signIn`, `signInMagicLink`, `signInSocial(provider)`, `signOut`, `getSession`, `revokeSessions(userId)`, `enabledMethods(realm)`, `verifyHuman(token, action)` (Turnstile siteverify; used by auth and by rsvp, trust-safety and partner sign-up), `startMfaEnrollment`, `verifyMfa`, `stepUp`, `issueServiceToken` (internal), `setViewerHint(userId)` and `clearViewerHint()` (L-27).
- **Viewer hint (L-27, ADR-002 Amendment 6):** at a host's sign-in this module sets one privilege-free, HMAC-signed, first-party cookie with `Domain=invitationhub.store`, so a guest link of the host's own event can show the locked gallery view; it carries no session and grants nothing (downloads are sold and served only on `invitationhub.store` against the real session). It is cleared at sign-out. `invite.invitationhub.store` sets no cookies and guests get none.
- **Owns:** `auth_account` (includes linked Facebook/Google identities), `auth_session`, `auth_verification`, `auth_two_factor` (Better Auth storage; staff second factor). Failed sign-ins count in the rate limiter and `audit_log` (no table).
- **Events:** → `user.signed_up` (with `method`), `user.signed_in`, `user.password_changed`, `session.revoked`, `auth.bot_check_failed` (risk signal).
- **Policies:** self only; `staff:auth.manage` (super_admin) for staff MFA resets; `staff:auth.methods` (admin + step-up) to switch login methods.
- **Config:** login methods per realm (toggles), Turnstile mode per form and outage behaviour, session TTLs per realm, lockout thresholds, password policy, breached-password API toggle. Turnstile and OAuth secrets come from the secrets manager.
- **Failure modes:**
  - Redis down → auth rate limits fail closed (503).
  - Breached-password API down → skip with a warning metric.
  - Turnstile siteverify down → per-form admin setting: stricter rate limits plus a risk signal (default for login and RSVP, so genuine users are not blocked), or fail closed (default for sign-up).
  - Facebook down → email methods keep working.
- **Scope:** R1 (email + magic link, Facebook, staff MFA, Turnstile, Google behind its toggle). Phone OTP: later, only if the owner switches it on.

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
- **Responsibility:** tenants, workspaces, memberships; resolves the default B2C tenant; **co-hosts with scoped, per-event permissions** (L-20, FR-USER-03).
- **Interface:** `resolveTenant(ctx)`, `getWorkspace`, `createWorkspace`, `addMember`, `removeMember`, `listMemberships(userId)`, `inviteCoHost(eventId, email, permissions[])`, `acceptCoHostInvite(inviteToken)`, `setCoHostPermissions(memberId, permissions[])`, `revokeCoHost(memberId)`, `revokeCoHostInvite(inviteId)`, `listCoHosts(eventId)`.
- **Owns:** `tenants`, `workspaces`, `memberships` (role `CO_HOST` carries an event scope and a permission set), `membership_invites` (new; see the note under the ownership index).
- **Co-host permissions:** `guests.view`, `guests.edit`, `content.edit`, `links.share`, `rsvp.view`, `shagun.view`, `gallery.moderate`. Never billing, payouts, the UPI payee or ownership transfer. Concurrent edits are protected by `If-Match` on drafts and guests.
- **Events:** → `membership.changed`, `cohost.invited` (notifications sends the email), `cohost.joined`, `cohost.revoked`.
- **Policies:** `workspace:manage` and `cohost:manage` for the owner only; every action by a co-host is attributed to that co-host in the audit log.
- **Config:** permission presets, invite expiry (default 7 days), maximum co-hosts per event.
- **Failure modes:** none notable; read-heavy, so cached. An expired or revoked invite returns `NOT_FOUND`.
- **Scope:** R1 (default tenant, personal workspace, co-hosts); R4 (B2B, white-label).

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
- **Responsibility:** feature flags, versioned targeting, kill switches (ADR-012). Every launch feature has a flag and a kill switch (R-1, FR-FF-02): growth hooks, promo pages, shagun, photo gallery and uploads, music, reminders, thank-you messages, co-hosts, the influencer programme, payout AUTO mode, AI crawler access, each login method, each payment gateway.
- **Interface:** `evaluate(key, ctx)`, `createFlag`, `publishVersion`, `rollback`, `listFlags`.
- **Owns:** `feature_flags`, `flag_versions`.
- **Events:** → `flag.changed`.
- **Policies:** `staff:flag.manage` (admin + step-up).
- **Config:** cache TTL.
- **Failure modes:** evaluation failure → the code-declared safe fallback (off or deny).
- **Scope:** R1.

### 6. entitlements (08 owns the meaning, 05 implements; L1 so that every module can check)
- **Responsibility:** what a customer may use: template licence per event, photo download access, AI and upload quotas. Any further entitlement is defined by the owner as data (OD-02); the earlier plan mechanics and the gifting-feature entitlement are withdrawn (K-06; no gift fee, OD-04).
- **Interface:** `check(ctx, subject, entitlementKey)`, `consumeQuota(ctx, key, amount)` (atomic), `grant(tx, {...source: orderItemId})`, `revoke(tx, {...source})`, `listForUser`.
- **Owns:** `entitlements`, `quota_usage`.
- **Events:** → `entitlement.granted`, `entitlement.revoked`; ← none (orders calls `grant` and `revoke` directly inside its transaction).
- **Policies:** read own; staff read with reason.
- **Config:** entitlement and quota definitions per product.
- **Failure modes:** `check` on a database error → deny with `DEPENDENCY_UNAVAILABLE`; never grant by default.
- **Scope:** R1.

### 7. privacy (10 owns the rules, 05 implements)
- **Responsibility:** notices, consents (per purpose and **per message type**, plus the parental consent tick for a child's details and photos), the email suppression registry (bounces, complaints, one-click unsubscribes), rights requests, retention schedule registry.
- **Guest opt-out list: not built** (L-11, ADR-009 Amendment 2). The suppression registry covers email deliverability only; it is not a guest opt-out list. Guests use the rights workflow (access, correction, erasure). Revisit before the DPDP core obligations (~13 May 2027) or before any platform-sent bulk messaging ⚖.
- **Interface:** `currentNotice(audience, locale)`, `recordConsent`, `withdrawConsent`, `hasMessageConsent(subject, messageType, channel)`, `recordParentalConsent(eventId, guestId?)`, `isSuppressed(channel, address)`, `suppress(channel, address, reason)`, `submitRequest`, `completeRequest`.
- **Owns:** `privacy_notices`, `consents`, `suppression_list`, `privacy_requests`, `retention_classes`.
- **Events:** → `privacy.erasure_requested`, `consent.changed`; ← `*.erasure_done`.
- **Policies:** public submit; `staff:privacy.handle` (support).
- **Config:** SLA days (internal target 30, legal ceiling 90), notice versions, retention defaults (guest data 180 days after the event, raw analytics 13 months), all admin-changeable within legal minimums (L-23).
- **Failure modes:** a suppression-check or consent-check failure **blocks the platform message** (fail closed).
- **Scope:** R1 (DPDP by design, ADR-009).

### 7a. localization (Agents 04 and 05) — new in T-029
- **Responsibility:**
  - Languages as data. Launch set: English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu (OD-10). New languages are added from admin.
  - UI and invitation translation entries, versioned and published per locale.
  - Configuration of the sticky language switcher (OD-10a): position, a brief glow at the start of a visit that then stops (WCAG 2.2.2), reduced-motion respected.
  - **Name transliteration** into the invitation's script (L-3), with host override.
- **Interface:** `listLanguages({enabledOnly})`, `addLanguage`, `updateLanguage`, `getBundle(locale, namespace)` (versioned, cacheable), `upsertEntry(locale, key, text)`, `publishBundle(locale)`, `missingKeys(locale)`, `switcherConfig()`, `requestTransliteration(subjectRef, name, targetScript)` (enqueues), `getTransliteration(subjectRef, script)`, `overrideTransliteration(subjectRef, script, text)`.
- **Owns:** `languages`, `translation_entries`, `name_transliterations`.
- **Events:** → `language.added`, `translations.published`, `transliteration.updated`; ← `guest.added`, `guest.imported`, `guest.updated` (name change → new transliteration), `guest.removed` and `privacy.erasure_requested` (delete transliterations), `ai.transliteration_completed`.
- **Calls:** L1 only. Transliteration runs through `ai` **asynchronously**: the job `localization.transliterate` calls `ai.transliterate`, and the result returns as `ai.transliteration_completed`. So this L1 module never calls an L2 module.
- **Policies:** public read of enabled languages and published bundles; the host (or a co-host with `guests.edit`) overrides transliterations for its own guests; `staff:i18n.edit` (marketing, designer); `staff:i18n.publish` (admin).
- **Config:** enabled languages, order and fallback chain (default English), switcher settings, transliteration on/off per script, bundle cache TTL.
- **Failure modes:** missing key → fallback language plus a metric (never a raw key on a guest page); transliteration failure → the original name is shown and the host can type it.
- **Scope:** R1.

## L2 Product core

### 8. templates: marketplace and catalogue (05; renderer by 04)
- **Responsibility:** templates, immutable versions, categories, merchandising, publishing workflow, asset licences, catalogue search.
  - **Automatic template QA** (L-6): devices; WhatsApp, Instagram, Facebook and Telegram in-app browsers; the 7 launch languages; long and short names; slow network; function (ceremony) combinations; size and speed budgets. It produces a defect report, and a failing version cannot be published.
  - **Licence gate** (L-5): fonts, images and music are checked against `asset_licences` before publishing. Library music tracks (owned by `media`) reference this registry.
- **Interface:** `search(query)`, `getBySlug`, `getVersion`, `createTemplate`, `createVersion`, `validateVersion`, `submitQa`, `qaReport(versionId)`, `approve`, `reject`, `publish(versionId, canary)`, `unpublish`, `archive`, `setMerchandising`, `registerLicence`, `licenceStatus(licenceId)`.
- **Owns:** `templates`, `template_versions`, `template_categories`, `template_assets`, `asset_licences`, `template_qa_runs`, `collections`.
- **Events:** → `template.version_published`, `template.unpublished`, `licence.expiring`.
- **Policies:** public read of published versions; `staff:template.edit` (designer); `staff:template.publish` (admin, ≠ submitter).
- **Config:** QA matrix, thresholds and performance budgets per tier.
- **Failure modes:** validation-worker failure → version stays VALIDATING, with an alert. Published versions are never mutated (`TEMPLATE_VERSION_IMMUTABLE`).
- **Scope:** R1.

### 9. events (05)
- **Responsibility:** event core data, lifecycle, privacy settings, ceremonies (functions) **at launch** (L-2), the children's-event flag (ADR-009), the **guest link lifetime** and the post-event hand-off to the promo page.
- **Link lifetime (L-1):** a guest link stays live until **24 h after the event day ends** (end of the last ceremony day in the event's time zone). The value is the admin setting `link_lifetime`, **read at request time** and never copied onto events or links, so a change applies live to existing events. After that, the guest link shows the promotional page served by `growth`; never a raw 404.
- **Interface:** `createEvent`, `updateEvent`, `archive`, `suspend` (staff; the **only** stop path, used by the admin and by risk's admin stop), `reinstate`, `getEvent`, `listEvents`, `addCeremony`, `updateCeremony`, `removeCeremony`, `linkLifetime()` (cached ≤ 60 s), `linkEndsAt(eventId)`, `setLinkLifetime` (staff, versioned).
- **Owns:** `events`, `ceremonies`, `link_lifetime` (versioned admin setting).
- **Events:** → `event.created`, `event.updated`, `event.archived`, `event.suspended`, `event.reinstated`, `event.ended` (scheduler), `event.links_ended` (lifetime reached; guest links hand off to the promo page), `link_lifetime.changed`.
- **Policies:** `event:*` for the workspace owner (co-hosts per their permissions); `staff:event.suspend` (admin + step-up); `staff:settings.link_lifetime` (admin + step-up).
- **Config:** link lifetime (default 24 h after the event day ends; it replaces the earlier 30-day expiry grace).
- **Failure modes:** setting read fails → last known value from cache, with an alert.
- **Scope:** R1 (ceremonies included).

### 10. customization (05; preview UI by 04)
- **Responsibility:** invitation drafts (optimistic concurrency), revisions, publish to an immutable `invitation_version`, assets used in the invitation.
  - **Images only**: no file or APK uploads. Every image goes through the upload moderation scan (trust-safety).
  - **External links** in invitation text must be on the admin allow-list and pass `trustSafety.checkLink` at save and at publish.
- **Interface:** `getDraft`, `saveDraft(ifMatch)`, `listRevisions`, `restoreRevision`, `publish`, `unpublish`, `presignAsset`.
- **Owns:** `invitations`, `invitation_drafts`, `invitation_revisions`, `invitation_versions`, `invitation_assets`.
- **Events:** → `invitation.version_published` (carries external-link and name fields for risk signals), `invitation.unpublished`; ← `template.unpublished` (warning only; pinned versions keep working).
- **Policies:** `invitation:edit|publish` for the workspace owner (co-host with `content.edit` may edit, not publish); publish requires the template entitlement (`entitlements.check`).
- **Config:** revision retention (last 100 checkpoints plus all published versions), external-link allow-list.
- **Failure modes:** `VERSION_MISMATCH` on concurrent edits; publish validation errors are listed field by field; `LINK_NOT_ALLOWED` for a link outside the allow-list.
- **Scope:** R1.

### 11. guests (05)
- **Responsibility:** guests, groups, **per-guest function ticks** (`guest_ceremony_access`, at launch, L-2), import batches and rows, dedupe, export.
- **Interface:** `listGuests`, `addGuest`, `updateGuest`, `removeGuest`, `setCeremonyAccess(guestId, ceremonyIds[])`, `bulkSetCeremonyAccess`, `createImportBatch`, `startImport`, `getBatch`, `listRows`, `editRow`, `resolveDuplicate`, `commitImport`, `discardImport`, `exportGuests`.
- **Owns:** `guests`, `guest_groups`, `guest_ceremony_access`, `import_batches`, `import_rows`.
- **Events:** → `guest.added`, `guest.updated`, `guest.removed`, `guest.imported`, `guest.access_changed`, `import.ready_for_review`; ← `ai.extraction_completed`, `privacy.erasure_requested`.
- **Policies:** `guest:*` for the workspace owner (co-hosts per permissions); `staff:guest.read` with reason (access-logged).
- **Config:** default country `IN`, import limits (rows, bytes), guest cap via entitlements where the owner defines one.
- **Failure modes:** a commit is one transaction (all or nothing); the unique `(event_id, phone_e164)` constraint guarantees dedupe.
- **Scope:** R1 (CSV/XLSX, function ticks); PDF/image via ai behind its flag.

### 12. invitations: personal links (05, security review by 10)
- **Responsibility:** guest links (tokens, lifecycle, version pinning), the resolver, guest-view assembly, public event link, link events, OG data.
  - **Per-guest composition (L-2):** the guest view contains only the sections of the functions that guest is invited to, including the animated and 3D sections. Details and assets of excluded functions are never sent to that guest.
  - **Preview cards:** per-guest Open Graph data (first name, event title) plus the admin-managed brand line from `growth` (`preview_card_brand`).
  - **Post-lifetime hand-off:** `resolve` returns `ENDED` once `now > events.linkEndsAt(eventId)`, evaluated live; the web app then renders the `growth` promo page.
- **URL:** `https://invite.invitationhub.store/{event-slug}/{token}` with the short alias `/i/{token}` (ADR-002 Amendment 4). The slug is decorative; guest names never appear in URLs.
- **Token format:** 22-character base62, 128-bit (ADR-002). One format only (ADR-017). Anything else returns the uniform `NOT_FOUND` before any database lookup.
- **Interface:** `generateLinks(eventId, guestIds?)`, `getLinkForHost`, `revoke`, `regenerate`, `resolve(token)`, `guestView(token)`, `publicView(slug)`, `verifyPasscode`, `reencryptBatch(kidFrom, kidTo, cursor)` (job).
- **Owns:** `guest_links`, `link_events` (partitioned), `public_links`.
- **Events:** → `link.created`, `link.revoked`, `link.superseded`, `link.opened`, `link.expired_open` (opened after the lifetime; promo page shown); ← `invitation.version_published` (pins new links; existing links keep their version until the host republishes and confirms), `guest.removed`, `event.archived`, `event.suspended`, `event.links_ended`.
- **Calls:** L1 (including localization for transliterated names), events, customization, guests, growth (read: preview-card brand line).
- **Policies:** host manages its own event's links (co-host with `links.share`); guest capability covers view only for its own link. **Link generation is never delayed by risk scoring** (L-18).
- **Config:** token bits (128), resolve cache TTL (≤ 60 s for the lifetime state), enumeration alert thresholds.
- **Failure modes:** unknown tokens get a uniform 404; the guest-view JSON degrades to a generic view; open recording is async.
- **Scope:** R1.

### 13. rsvp (05) — also owns blessings
- **Responsibility:** RSVPs per ceremony, deadline rules, open RSVP through the public link, blessings with moderation. Turnstile protects the RSVP form (L-16). The RSVP form also captures the guest's consent per message type (for example thank-you by email), recorded through `privacy`.
- **Interface:** `getRsvp(token)`, `submitRsvp(token, input)`, `submitPublicRsvp(slug, input)`, `listRsvps(eventId)`, `nonResponders(eventId)` (read, for reminders), `submitBlessing(token)`, `moderateBlessing`, `listBlessings`.
- **Owns:** `rsvps`, `rsvp_history`, `blessings`.
- **Events:** → `rsvp.submitted`, `rsvp.changed`, `blessing.submitted`, `blessing.approved`.
- **Policies:** a guest edits only its own RSVP; the host reads and moderates; public RSVP only when the host has enabled it and it never overwrites a token-held RSVP.
- **Config:** default deadline policy, blessing auto-approve (default **off**).
- **Failure modes:** `RSVP_DEADLINE_PASSED`; `HUMAN_CHECK_FAILED`.
- **Scope:** R1 (per ceremony).

### 14. media (05, security review by 10) — R1, photos only
- **Responsibility:**
  - Photo uploads (presign → quarantine), ingest pipeline, derivatives, signed delivery on `media.invitationhub.store`, access logging. **Photos only** at launch; video tables and the video pipeline stay behind the `media.video` flag (OD-13, ADR-010 Amendment 1).
  - **Compression at upload (L-24):** every photo is compressed lightly, to about the level Instagram uses, and only the compressed photo is stored, so it is also what a host downloads; no camera original is kept. Size and quality are admin settings (`media.compression.*`, R-1).
  - Every upload passes the **upload-time moderation scan** (trust-safety) before it is accepted. Nudity or violating content is rejected with the message "this content violates the rules and cannot be shared" (a translation key).
  - **No host approval (L-28):** a photo that passes the scan shows in the guest gallery at once. Every photo has a report button (trust-safety); the uploader can delete their own photo; the host can remove a photo (FR-MED-06).
  - **Locked for the host (L-25, L-27):** the host's view of the guests' photos shows the count, the price tag from admin and the download control, with the photos locked until the event's download is bought (media-sales). The same locked view shows on a guest link of the host's own event when the viewer hint is present (setting `gallery.lock_for_host_on_guest_link`).
  - **Music library** (L-5): copyright-free tracks with licence references, template default music, and the host's music choice per event. Guests get a mute button in a bottom corner.
  - Reports, takedowns, SLA timers and preservation belong to **trust-safety** (§14a).
- **Interface:** `presignUpload`, `ingest(objectKey)` (job), `finalize(mediaItemId)` (job, after an `ALLOW` scan), `uploadStatus(mediaItemId)` (includes the rejection message key), `listGallery(viewer)` (the guest gallery, or the host's locked view until the download is bought), `signForViewer`, `remove` (host or uploader), `exportZip` (for media-sales), `listMusic(filter)`, `addMusicTrack` (staff), `retireMusicTrack` (staff), `setTemplateDefaultMusic(templateVersionId, trackId)` (staff), `getEventMusic(eventId)`, `setEventMusic(eventId, trackId | templateDefault)`, `guestMusic(token)`.
- **Owns:** `media_items`, `media_derivatives`, `media_moderation_actions` (scan outcomes, staff review, hide on report, takedown, uploader self-delete and host removal; no host approval, L-28), `media_access_log`, `music_tracks` (with licence references), `template_music_defaults`, `event_music`.
- **Events:** → `media.uploaded`, `media.ready`, `media.rejected` (reason `CONTENT_POLICY`, `MALWARE` or `TYPE`), `media.removed`, `music.track_retired`; ← `moderation.scan_completed`, `event.archived`, `privacy.erasure_requested`, `takedown.ordered` (hide or remove the item, including basis `REPORT_PENDING_REVIEW` → `HIDDEN_REPORTED`), `takedown.lifted`, `licence.expiring`.
- **Calls:** L1, events, invitations (guest capability check), trust-safety (`scanUpload` only), templates (read: licence status for music).
- **Policies:** upload needs a guest capability and the host setting; the host (or a co-host with `gallery.moderate`) can remove a photo, never approve one (L-28); the uploader can delete its own items; `staff:music.manage` (designer, admin).
- **Config:** size caps, quotas, compression size and quality (`media.compression.*`; a proposal for the start values, open question of T-037 wave 1: the longest side 2,048 px at quality 0.85, which is light as L-24 asks; admin confirms or changes them, and guests only ever get the previews), signed URL TTL (5 minutes), watermark settings, `gallery.lock_for_host_on_guest_link`, music defaults (mute-button position, default volume).
- **Failure modes:**
  - Scan failure → the item stays quarantined.
  - On a CSAM match, `scanUpload` returns `BLOCK`, so the item is never stored in `originals`; trust-safety handles preservation and reporting.
  - A music licence that expires → the event falls back to the template default or to silence, with an alert.
- **Scope:** R1 (photos, music). Video: later option behind a flag.

### 14a. trust-safety (05, security review by 10) — R1
- **Responsibility:**
  - Content reports for any target: invitation page (MR-16), photo, blessing (no comments on photos, L-29). A report button sits on every invitation and every photo (L-28).
  - Reported photos are **hidden pending review by default** (admin-switchable), through `takedown.ordered` with basis `REPORT_PENDING_REVIEW`.
  - Takedown decisions and lifting.
  - Moderation SLA timers per IT Rules 2021 + 2026 amendment: **3 h** for government/court orders, **2 h** for specified content (NCII/nudity/impersonation), **36 h** for urgent complaints, **7 days** for grievances.
  - 180-day preservation vault.
  - **Upload-time scan** (`moderation_scans`): CSAM hash matching plus the `ai` module's image classifier (L-19).
  - **Link check** for external links in invitation text (allow-list and safety check).
  - Law-enforcement request workflow and the grievance-officer queue, with automatic complaint intake.
- **Interface:** `submitReport(target, reason, reporter)`, `listQueue(filter)` (staff), `decide(reportId, action, reason)`, `orderTakedown(target, basis, deadline)`, `liftTakedown`, `scanUpload(objectRef)` → `ALLOW|REVIEW|BLOCK` (writes `moderation_scans`), `checkLink(url)` → `ALLOWED|BLOCKED`, `preserve(target, basis)`, `releasePreservation` (after 180 days, or when the legal hold ends), `slaStatus(reportId)`.
- **Owns:** `content_reports`, `takedown_actions`, `takedown_preservations` (the 180-day vault), `moderation_scans`.
- **Events:** → `content.reported`, `takedown.ordered`, `takedown.lifted`, `moderation.scan_completed`, `trust_safety.sla_breach_imminent`, `trust_safety.csam_detected` (incident; no host visibility).
- **Calls:** L1 (audit, privacy, features, auth for `verifyHuman`) and `ai` (`classifyImage` only). It **never calls media, social, rsvp or invitations**, which act on `takedown.*` and `moderation.*` events, so the graph stays acyclic.
- **Policies:** anyone with access to the target (guest token, public link, host) can report, behind Turnstile; `staff:trust_safety.handle` (support, admin); law-enforcement and CSAM items are restricted to admin + step-up.
- **Config:** SLA durations per basis (from the table above), hide-reported-photos default (on), classifier labels and thresholds, link allow-list, hash-list provider credentials (secrets), preservation period (180 days).
- **Failure modes:**
  - Scan provider or classifier down → uploads stay quarantined (fail closed); the uploader sees "still processing".
  - SLA timer job down → alert, because a missed legal deadline is a page-level incident.
- **Scope:** R1 (invitation and photo reports, upload scan, takedowns, preservation vault, full SLA set).

### 15. social (05)
- **Responsibility:** likes on photos, one per guest, with the likers' display names. **No comments on photos (L-29):** comments came from the build prompt, not from the owner, and were removed.
- **Interface:** `like`, `unlike`, `listLikes`.
- **Owns:** `media_likes`.
- **Events:** → `media.liked`.
- **Policies:** guest capability; a like is removed with the photo or the guest's data.
- **Config:** likes on with the gallery; feature flag.
- **Failure modes:** none special.
- **Scope:** R1 with the photo gallery, behind its flag.

### 16. notifications (05)
- **Responsibility:**
  - **Fast tap queue** (ADR-006 Amendment 1, L-7): per-guest prepared messages with personal links, in the modes `tap_queue_whatsapp`, `tap_queue_instagram` and `tap_queue_messenger`. The next guest opens automatically after each send. Built on share batches.
  - **Email auto-send** (`email_auto`) for guests who have an email address. Only a per-email one-click unsubscribe is honoured; there is no guest opt-out list (L-11).
  - The platform **never sends automatically from a host's personal WhatsApp, Instagram or Facebook account**. The platform WhatsApp Business API and SMS (TRAI DLT) are later options behind admin toggles.
  - **RSVP reminders** (L-20): schedules per event; the platform prepares reminder batches for non-responders, sent by the host's tap queue or by email.
  - **Thank-you and memories** (L-4): only for guests who interacted (shagun declared, a photo added or liked, a blessing). Always shown on the page; sent by email (or platform WhatsApp, once enabled) only if the guest consented to that message type.
  - **Host notices (L-26, L-30):** when guests add photos the host is told, with truthful wording (L-8, for example "someone sent your event memories; download to see them"), on three channels at launch: **in-app** (a badge and a notice list on the dashboard, FR-NTF-05), **email** (FR-NTF-01) and **web push** (FR-NTF-08). Bursts are coalesced into one notice per admin-set window (`notifications.coalesce_window`, a `platform_settings` key; proposed start 30 minutes); each channel is an admin toggle and a host preference. Web push asks for the browser's permission only after a host action; on iPhone it works only once the site is added to the Home Screen.
  - Message templates per language, delivery status, host digests, co-host invite emails, staff alerts.
- **Interface:** `createShareBatch` (tap queue), `nextTapItem(batchId)`, `markSent`, `autoSendEmail(eventId, guestIds)`, `sendEmail` (enqueues), `sendTemplate(channel)` (later channels), `setReminderSchedule`, `planReminders(now)` (job), `planThankYou(eventId)` (job), `dispatchThankYou(dispatchId)` (job), `notifyStaff(alert)`, `handleDeliveryEvent`, `listShareBatch`, `noticeHost(eventId, kind)` (coalesced), `listNotices(userId)`, `markNoticesSeen(userId)`, `subscribePush(subscription)`, `unsubscribePush(endpoint)`, `setNoticePreferences(userId, prefs)`.
- **Owns:** `message_templates`, `share_batches`, `share_messages` (each message of a share batch with its delivery state), `notifications` (the host's notices and their channel), `push_subscriptions` (web push), `reminder_schedules`, `thank_you_dispatches`.
- **Host notice preferences (open design question of T-037 wave 1, proposal 2026-12-06):** a `notice_preferences jsonb` column on `users` (per notice kind, per channel: on or off), defaulting to the admin's channel toggles; Agent 06 confirms or replaces it when the schema is built in Phase 5. Admin routes for the new settings keys (`gallery.lock_for_host_on_guest_link`, `media.compression.*`, `notifications.*`) are the generic platform-settings routes of the admin module (`platform_settings`, versioned), not new endpoints.
- **Events:** → `message.sent`, `message.delivered`, `message.failed`, `message.bounced`, `reminder.batch_prepared`, `thank_you.dispatched`; ← `rsvp.submitted` (host digest), `order.paid` (receipt), `user.signed_up` (verification), `cohost.invited`, `event.ended` (thank-you planning), `gift.declared`, `media.uploaded` (also the host notice, coalesced), `media.liked`, `blessing.submitted` (interaction markers for thank-you), `risk.case_opened`, `influencer.verification_mismatch`, `payout.verification_required`, `provider.failover_started`.
- **Calls:** L1 (privacy for consent and suppression), events, guests, invitations, rsvp (read: non-responders).
- **Policies:** the host (or a co-host with `links.share`) sends only for its own events; every platform-originated message checks `privacy.hasMessageConsent` and, for email, `privacy.isSuppressed`.
- **Config:** tap-queue auto-advance, reminder offsets and caps (admin bounds; the host chooses within them), thank-you delay after the event, message templates (translation keys), channel toggles (in-app, email, web push), `notifications.coalesce_window`, VAPID keys for web push (from the secrets manager, never in config).
- **Failure modes:** provider down → retry with backoff, then DLQ; never silent.
- **Scope:** R1 (tap queue, email auto-send, reminders, thank-you). Platform WhatsApp API and SMS: later options.

### 17. ai (07) — L2, isolated
- **Responsibility:** AI gateway (provider adapters, prompts, schemas, quotas, evaluations); extraction of event details and guests; **image classification for upload moderation**; **name transliteration**; R2 conversational assistant.
- **Interface:** `extractEventDetails(input)`, `extractGuests(batchId, sourceRef)`, `suggestColumnMapping(sample)`, `classifyImage(objectRef)` (labels and scores; called only by trust-safety), `transliterate(names[], targetScript)` (called from the localization job), `assist(sessionId, message)` (R2), `usage(tenantId)`.
- **Owns:** `ai_jobs`, `ai_usage`, `ai_prompt_versions`, `ai_eval_runs`.
- **Events:** → `ai.extraction_completed`, `ai.extraction_failed`, `ai.transliteration_completed`.
- **Policies:** called by guests, customization and trust-safety, and by the localization job, on behalf of the host or the platform; quota via entitlements. **Never imports money modules**, which lint enforces.
- **Config:** provider and model IDs per task, timeouts, token caps, quotas, retention of inputs (none beyond the job).
- **Failure modes:** provider down → job retries, then "needs manual entry"; for `classifyImage`, the upload stays quarantined; invalid output → one retry, then flagged.
- **Scope:** R1 (event details, column mapping, image classification, transliteration); R2 (assistant).

### 18. influencers (05; payout side 08) — R1
- **Responsibility:**
  - **Anyone can sign up** (L-14), instantly and with no KYC (L-12). Sign-up returns a promo code and referral link immediately (orchestrated by `affiliates.enrolInfluencer`).
  - Optional social profiles on any network (Instagram, Facebook, YouTube or other).
  - Agreement acceptance records.
  - **Just-in-time verification** at the first payout: PAN plus bank account or UPI ID, checked automatically through the `VerificationProvider` port: PAN check, bank/UPI name check, PAN-bank name match, duplicate PAN or bank, self-referral.
    - Auto-approved when the names match and the fraud checks pass.
    - Otherwise status `MISMATCH`, shown in a separate admin tab with the sign-up and verification details so the admin can contact the influencer.
    - Evidence (results, provider reference IDs, timestamps) is encrypted. PAN is hashed and only ever shown masked; bank and UPI details are kept as provider tokens (ADR-009 Amendment 2).
  - **Collaboration campaigns**: influencers promote InvitationHub's own social channels and submit their posts for review.
- **Interface:** `createProfile` (called by `affiliates.enrolInfluencer`), `getProfile`, `updateProfile`, `upsertSocialProfiles`, `recordAgreementAcceptance`, `suspend`, `reinstate`, `verificationStatus(influencerId)`, `submitVerification(influencerId, {pan, payoutMethod})`, `runVerification(verificationId)` (job), `listVerifications({status})`, `decideVerification(id, decision, reason)` (staff), `payeeFingerprints(influencerId)` (hashes only), `listCollabCampaigns`, `createCollabCampaign`, `updateCollabCampaign`, `submitCollabPost(campaignId, url)`, `decideCollabSubmission`.
- **Owns:** `influencers`, `influencer_social_profiles` (supersedes `influencer_social_accounts`), `influencer_agreement_acceptances`, `influencer_verifications` (status `NOT_REQUIRED, PENDING, AUTO_APPROVED, MISMATCH, APPROVED, REJECTED`), `verification_evidence` (encrypted), `collab_campaigns`, `collab_submissions`.
- **Events:** → `influencer.signed_up` (replaces `influencer.approved`: there is no approval step), `influencer.suspended`, `influencer.verification_submitted`, `influencer.kyc_verified` (on `AUTO_APPROVED` or `APPROVED`), `influencer.verification_mismatch`, `influencer.verification_rejected`, `collab.submission_decided`; ← `fraud.signal_raised` (an open self-referral signal fails the check).
- **Policies:** partner manages its own profile; verification submit needs partner MFA and step-up (ADR-014); `staff:influencer.review` (marketing, admin) for profiles and campaigns; `staff:influencer.verify` (finance, admin + step-up) for mismatch decisions; no role can see an unmasked PAN.
- **Config:** sign-up fields and social networks (data), agreement versions, verification rules (name-match threshold, mandatory checks), collaboration campaign rules, ASCI disclosure text (translation keys).
- **Failure modes:** verification provider down → status stays `PENDING` and the job retries; a partial result never auto-approves; the payout stays held.
- **Scope:** R1 (sign-up, profiles, verification, mismatch tab, collaboration campaigns). The wider affiliate suite (tiers, leaderboards, bonuses) is detailed in design (L-14).

### 18a. growth (05; content by 09) — new in T-029
- **Responsibility:**
  - **Guest-to-customer hooks** (GH-1, FR-EXP-08), all admin-managed: edit, translate, A/B test, toggle, add new. Placements: `preview_card_brand`, `post_rsvp_cta`, `post_gift_cta`, `footer_brand`, `gallery_brand`, `guest_offer`.
  - **Social proof** comes only from analytics rollups, never invented. A line whose real number is missing or below the admin floor is hidden.
  - **Post-event promo pages** (L-1): a dynamic, admin-managed page (benefits, offers, a few-step purchase funnel) shown when a guest link's lifetime ends. It keeps the referral chain going.
  - **Host reward credits**: closed-loop platform credit, non-withdrawable, spendable only on the platform's own goods (ADR-007).
  - Invitation content is always shown first; hooks are optional decoration.
- **Interface:** `hooksFor(placement, ctx{locale, eventType, linkId})` (deterministic A/B assignment by hash), `promoPage(key, ctx{locale, referralContext})`, `createHook`, `updateHook`, `archiveHook`, `upsertVariant`, `startExperiment`, `stopExperiment`, `promoteVariant`, `experimentResults(id)`, `createPromoPage`, `updatePromoBlocks`, `publishPromoPage`, `creditBalance(userId)`, `reserveCredit(tx, userId, quoteId, amount)`, `consumeCredit(tx, orderId)`, `releaseCredit(tx, orderId)`.
- **Referral context:** hooks and promo pages carry an opaque, signed `referralContext` (event and hook IDs, no guest data). Sign-up and quotes pass it on, and orders freeze it on the order like attribution.
- **Owns:** `growth_hooks`, `growth_hook_variants` (per language, A/B), `growth_experiments`, `promo_pages`, `promo_page_blocks`, `host_reward_credits`.
- **Events:** → `hook.variant_published`, `experiment.started`, `experiment.stopped`, `promo_page.published`, `reward.credit_granted`, `reward.credit_redeemed`, `reward.credit_reversed`; ← `order.paid` (a referred customer's purchase → host reward), `order.refunded` (reverse an unredeemed reward), `analytics.social_proof_snapshot` (cached counts).
- **Calls:** L1 only (features, localization, audit). Called by invitations (preview-card line), promotions (credits) and admin.
- **Policies:** public read of active hook variants and published promo pages; the host reads its own credits; `staff:growth.edit` (marketing); `staff:growth.publish` (admin); reward rule changes need step-up.
- **Config:** placements on/off, variants per language, experiment split and success metric, reward amount and expiry, the guest offer (a reference to a `promotions` offer), social-proof floors.
- **Money rules:** credit code follows `kernel/money` (no floats). Credits are promotional and never sold or withdrawable. The accounting and GST treatment of a redemption needs CA confirmation ⚖.
- **Failure modes:** growth down → guest pages render without hooks; promo page unavailable → a cached generic promo page (never a raw 404); credit reservation runs inside the quote transaction.
- **Scope:** R1.

## L3 Money (Agent 08; all changes reviewed by 08)

### 19. promotions (08)
- **Responsibility:** the admin **pricing toolkit** (R-04, L-8), with versioned price and promotion rules:
  - MRP with strike-through, where the reference is the lowest real price of the previous 30 days;
  - % and flat discounts, coupons, promo codes;
  - flash and festival sales with real countdowns, early-bird and scheduled price rises;
  - bundles, first-purchase offers, referral and influencer codes;
  - real limited-quantity offers;
  - region and language pricing.

  Eligibility, stacking, atomic redemption (reserve, consume, release), quote computation, and application of host reward credits (through `growth`).

  **Not built** (consumer-protection dark-pattern rules): fake reference prices, timers that reset, fake stock.
- **Interface:** `quote(ctx, items, couponCode?, applyCredits?, referralContext?)`, `reserveRedemption(tx, quote)`, `consumeRedemption(tx, orderId)`, `releaseRedemption(tx, orderId)`, `createPriceVersion`, `createPromotion`, `createPromotionVersion`, `createInfluencerCode(influencerId, offerRef)` (called by affiliates), `deactivate`, `referenceLow30d(productId)`.
- **Owns:** `products`, `product_prices`, `promotions`, `promotion_versions`, `coupons`, `redemptions`, `quotes`.
- **Events:** → `price.version_created`, `promotion.version_created`, `coupon.redeemed`.
- **Calls:** L1, templates, growth (credits).
- **Policies:** public quote for self; `staff:pricing.edit` (marketing + step-up); finance reads.
- **Config:** quote TTL (15 minutes), stacking order per BR-01..BR-20 (owner to confirm), quantity caps, countdown end times.
- **Failure modes:** limit contention handled with a conditional insert or row lock; an expired quote must be requoted; a sold-out limited offer returns `OFFER_SOLD_OUT`.
- **Scope:** R1 (full toolkit, including referral and influencer codes).

### 20. orders (08)
- **Responsibility:** orders and items from quotes, state machine, automatic GST invoice numbering and generation, entitlement grant and revoke, refunds orchestration. Freezes influencer attribution and the growth `referralContext` on the order.
- **Interface:** `createOrder(quoteId, idemKey)`, `getOrder`, `listOrders`, `cancel`, `markPaid(tx, paymentRef)` (called by payments only), `requestRefund`, `approveRefund`, `issueInvoice`.
- **Owns:** `orders`, `order_items`, `order_status_history`, `invoices`, `invoice_counters`, `refund_requests`.
- **Events:** → `order.created`, `order.paid`, `order.refunded`, `order.cancelled`, `order.expired`.
- **Policies:** customer owns its orders; `staff:refund.request` (support); `staff:refund.approve` (finance + step-up, ≠ requester).
- **Config:** order expiry (30 minutes), invoice series per financial year and GSTIN, template refund window (default 7 days if no link was sent, L-23).
- **Failure modes:** `markPaid` is idempotent; an amount mismatch is quarantined (payments).
- **Scope:** R1.

### 21. payments (08)
- **Responsibility:**
  - `PaymentProvider` abstraction (ADR-007) with the gateway combo (OD-23): **Cashfree primary, Razorpay secondary (warm), PayU optional** third UPI route, enabled only with a signed 0% quote on record.
  - Provider configuration, per-method routing rules and provider health.
  - **One-click switch** of the gateway for new checkouts and payout batches, with maker-checker (R-2).
  - **Automatic failover** on health checks.
  - **One-person kill switch**, which a second person must review within 24 h.
  - Provider orders, payment attempts, a webhook inbox per provider, refunds and disputes (always on the **original** gateway), chargebacks, reconciliation per provider.
- **Interface:** `createProviderOrder`, `handleCheckoutResult`, `ingestWebhook(provider, raw, headers)`, `processWebhookEvent(id)` (job), `applyCapture`, `executeRefund`, `reconcile(provider, date)` (job), `route(method)`, `proposeRoutingChange(rules, reason)`, `approveRoutingChange(changeId)`, `activateKillSwitch(provider, reason)`, `reviewKillSwitch(id, decision)`, `recordHealth(sample)`, `evaluateFailover(now)` (job), `providerStatus()`, `paymentProof(orderId)` (captured, reconciled, settlement IDs; read by payouts).
- **Owns:** `payments`, `payment_attempts`, `webhook_events`, `refunds`, `reconciliation_runs`, `reconciliation_items`, `provider_configs` (non-secret settings and secret *references* only; PayU's signed-quote reference), `routing_rules` (versioned, per method), `provider_health`.
- **Events:** → `payment.captured`, `payment.failed`, `refund.processed`, `reconciliation.mismatch`, `routing.changed`, `provider.failover_started`, `provider.failover_ended`, `provider.kill_switch_activated`, `provider.kill_switch_reviewed`.
- **Policies:** system and webhook only for payment state changes; finance reads; `staff:payments.route.propose` (finance, admin); `staff:payments.route.approve` (admin or finance, ≠ proposer, step-up); `staff:payments.kill` (admin + step-up), reviewed by a different staff member.
- **Config:** provider keys and webhook secrets per provider (secrets, current and previous), amount tolerance (0), failover thresholds (error rate, latency, consecutive failed probes), probe interval, failback (manual by default), kill-switch review window (24 h), **sandbox forbidden when NODE_ENV=production**.
- **Failure modes:**
  - Out-of-order webhooks → forward-only transitions; mismatch → QUARANTINED with an alert.
  - Primary unhealthy → new checkouts for that method route to the next healthy provider. In-flight orders, refunds and disputes stay on their original provider.
  - All providers down → checkout shows "try again" and orders stay PENDING_PAYMENT.
  - A kill switch not reviewed within 24 h pages the on-call. It does not revert by itself.
- **Scope:** R1.

### 22. ledger (08)
- **Responsibility:** chart of accounts, journals and entries (append-only, balanced), balances views (ADR-008). A clearing account per gateway; the payout transfer-fee journal. No gift journals at launch (ADR-008 Amendment 2); the royalty accounts are withdrawn.
- **Interface:** `post(tx, journal)` (idempotent by key), `balance(account, asOf)`, `statement(account, range)`, `trialBalance(date)`.
- **Owns:** `ledger_accounts`, `ledger_journals`, `ledger_entries`, `account_daily_balances`.
- **Events:** → `journal.posted`.
- **Policies:** system writes only; `staff:ledger.read` (finance).
- **Config:** chart-of-accounts seed.
- **Failure modes:** an unbalanced journal → the transaction aborts (deferred trigger).
- **Scope:** R1.

### 23. gifts (08) — R1, shagun by direct UPI
- **Responsibility:**
  - **Shagun goes directly to the host's UPI** (OD-04, ADR-007 Amendment 3): the guest scans a QR code or copies the UPI ID. A UPI intent button is offered only where the real-device test passes (NFR-CP-02), behind a flag. The platform holds no gift money and charges **no fee or commission** on gifts at launch.
  - **Host UPI payees**: the name is verified through the `VerificationProvider` port and shown to guests ("goes to: <name>, verified"). Changing the UPI ID needs step-up re-authentication, then a **24 h cooling period** with alerts on all channels. New events get a gifting cool-down.
  - **Shagun ledger**: guest-declared entries that the host confirms, plus entries the host records (for example cash). It is a record only, not accounting and not a balance.
  - Display controls (amounts hidden publicly by default) and host statements.
  - G2 (split settlement with a commission) is deferred until after scale, with counsel ⚖. Its fields stay dormant; no `gift_fee_rules` table exists (OD-04, T-029).
- **Interface:** `getGiftingSettings`, `updateGiftingSettings`, `addPayee(upiId)`, `changePayee(upiId)` (step-up; starts the cooling period), `activatePayee(payeeId)` (job, at the end of cooling), `guestShagunSheet(token)` (payee name, verified flag, UPI ID and QR payload; only inside the sheet for a valid token, never in the cached shell or OG tags), `declareEntry(token, input)`, `recordHostEntry(eventId, input)`, `confirmEntry`, `markNotReceived`, `listLedger`, `hostStatement`.
- **Owns:** `gifting_settings`, `host_upi_payees` (verified name, cooling period), `shagun_ledger` (supersedes `gifts`), `gift_status_history` (status history of ledger entries; `gifting_settings` and `gift_status_history` are not in `DATA_MODEL.md` yet, reconciled in T-038 a).
- **Events:** → `gift.declared`, `gift.confirmed`, `upi_payee.added`, `upi_payee.change_requested`, `upi_payee.activated`, `upi_payee.name_mismatch` (risk signal).
- **Calls:** L1, events, invitations (guest capability), the `VerificationProvider` port. It never posts ledger journals at launch.
- **Policies:** guest capability to declare; the host (and a co-host with `shagun.view`) reads; only the owner adds or changes a payee (step-up).
- **Config:** presets, min/max, cooling period (24 h), new-event gifting cool-down, display defaults, name-match threshold, G2 disabled.
- **Failure modes:** verification provider down → payee stays `PENDING_VERIFICATION` and the shagun sheet stays hidden (an unverified name is never shown as verified); UPI intent unsupported in the WebView → QR and copy fallback.
- **Scope:** R1.

### 24. media-sales (08) — R1, photo downloads
- **Responsibility:** photo download products and quotes, purchases, entitlement to exports. One flat price per event, set by admin, whatever the photo count (OD-08a); photos added after the purchase are included (uploads close with the link, BR-72); buying unlocks the host's locked view (L-25). The platform sells as principal and keeps the revenue: **no host or uploader share, no royalties** (OD-07). The influencer share for referred hosts is handled by `commissions`.
- **Interface:** `quoteDownload`, `createPurchase` (via orders), `onPaid` (grants the entitlement and starts the export), `listPurchases`.
- **Owns:** `media_download_purchases`, `media_download_purchase_items` (no revenue-share table: OD-07 removed it in T-029).
- **Events:** → `media_purchase.paid`; ← `order.paid`, `order.refunded`.
- **Policies:** host buys for its own events; finance reads.
- **Config:** download product definitions and rule versions.
- **Failure modes:** export failure → retry, then the refund path.
- **Scope:** R1.

### 25. affiliates: attribution (08, analytics by 09) — R1
- **Responsibility:** influencer enrolment orchestration (instant sign-up returning the referral link and promo code), referral links, deep links and QR, codes, click capture, attribution frozen per order, fraud signals (self-referral, velocity, refund rate, same payment instrument, using `influencers.payeeFingerprints`).
- **Interface:** `enrolInfluencer(ctx, input)` → `{influencerId, promoCode, referralLink, qr}` (calls `influencers.createProfile` and `promotions.createInfluencerCode`), `createLink`, `recordClick`, `resolveAttribution(ctx, cart)` (called by orders at creation), `fraudSignals(orderId)`, `attributionValid(orderId)` (read by payouts).
- **Owns:** `referral_links`, `referral_clicks` (partitioned), `attributions`.
- **Events:** → `attribution.recorded`, `fraud.signal_raised`; ← `order.created`.
- **Policies:** partner manages its own links; marketing reads.
- **Config:** window days, model (last-click, proposed), self-referral rules, default influencer offer.
- **Failure modes:** promo-code creation fails during sign-up → the account is still created, and the code is retried and shown when ready.
- **Scope:** R1.

### 26. commissions (08) — R1
- **Responsibility:** agreements (versioned rates per influencer, template and campaign), accrual at capture **only for hosts referred** through an influencer link, referral, coupon or promo code (OD-09), on both launch revenue streams (template purchases, photo downloads); state machine, adjustments and clawbacks, maturity scheduler.
- **Interface:** `createAgreementVersion`, `accrue(orderPaidEvent)`, `mature(now)` (job), `adjust(orderRefundedEvent)`, `listForInfluencer`, `balances(influencerId)`.
- **Owns:** `commission_agreements`, `commission_agreement_versions`, `commissions`, `commission_adjustments`.
- **Events:** → `commission.accrued`, `commission.payable`, `commission.reversed`; ← `order.paid`, `order.refunded`, `influencer.suspended`.
- **Policies:** partner reads its own; `staff:commission.edit` (finance + step-up).
- **Config:** hold days, base definition (net of discount and GST), rate precedence (campaign > template > influencer default).
- **Failure modes:** none special. Gifts carry no platform revenue at launch, so nothing accrues on them. If gift earnings are added later, the influencer cut is additive per OD-09.
- **Scope:** R1.

### 27. payouts (08) — R1
- **Responsibility:**
  - Payout requests and scheduled batches.
  - **AUTO or MANUAL mode** (OD-09a, FR-PO-06), switched by the admin with maker-checker. AUTO pays only when every check passes; any failed check routes the payout to the manual queue.
  - **Automated verification with a proof bundle** (FR-PO-07): captured and reconciled payment, refund window passed, no chargeback, attribution valid, fraud checks passed, PAN and bank/UPI verified, TDS computed. The bundle stores gateway and settlement IDs, check results and timestamps, and the admin can cross-verify it. A first payout without verification is held, and the influencer is asked to verify (L-12).
  - Execution through the payout provider behind `PaymentProvider.createPayout`.
  - The **transfer fee** (₹3-5, versioned `payout_fee_rules`) is **deducted from the influencer's payout** and shown on the statement (L-13).
  - TDS (2% at launch, as `tax_rules_tds` configuration), statements, failure and reversal handling.
- **Interface:** `requestPayout`, `buildBatch(asOf)` (job), `verifyPayout(payoutId)` → proof bundle, `proofBundle(payoutId)`, `approve`, `reject`, `execute` (job), `handleProviderEvent`, `statements(payee, fy)`, `proposeMode(mode)`, `approveMode(changeId)`, `createFeeRuleVersion`.
- **Owns:** `payout_requests`, `payouts` (with the immutable proof bundle; shape by Agent 06), `payout_items`, `tds_records`, `payee_bank_refs` (tokens only), `payout_fee_rules`.
- **Events:** → `payout.requested`, `payout.verification_required`, `payout.held`, `payout.approved`, `payout.paid`, `payout.failed`, `payout.mode_changed`.
- **Calls:** L1, influencers, commissions, ledger, affiliates (attribution and fraud, read), payments (`paymentProof`, read).
- **Policies:** the payee requests; `staff:payout.approve` (finance + step-up, ≠ requester) for MANUAL mode and held payouts; mode changes are maker-checker (proposer ≠ approver) and audited.
- **Config:** mode, minimum payout, batch schedule, optional AUTO caps per payout and per day, fee rule versions, TDS rule versions, refund-window days.
- **Failure modes:** a provider reversal → re-credits the payable through a reversing journal; duplicate execution is prevented by the idempotency key; a missing verification → `VERIFICATION_REQUIRED`.
- **Open:** GST on the recovered transfer fee, and whether the fee changes the TDS base ⚖ (CA).
- **Scope:** R1.

## L4 Orchestration and read models

### 28. analytics (09)
- **Responsibility:** event catalogue enforcement, ingestion, rollups, dashboards' read models, host engagement stats, the social-proof snapshot for `growth`, read-only investigation views for `risk`, retention purge. No profiling or ads based on a child's data (ADR-009 Amendment 2).
- **Interface:** `collect(batch)`, `ingest(batch)` (job), `rollup(window)` (job), `socialProofSnapshot()` (job), `investigationView(subject, view, range)` (read), `kpis(filter)`, `eventEngagement(eventId)`, `funnel(def, filter)`.
- **Owns:** `analytics_events` (partitioned), `analytics_rollups_*`, `event_catalogue`.
- **Events:** → `analytics.social_proof_snapshot`; ← all catalogued domain events (via the outbox relay mapping).
- **Policies:** host reads its own event stats; staff reads by role.
- **Config:** consent mapping, raw retention (13 months, admin-changeable within legal minimums).
- **Failure modes:** ingestion lag is tolerated (RPO 24 h); dashboards show a "data as of" timestamp; a stale snapshot hides social proof rather than showing old numbers past its TTL.
- **Scope:** R1 (core funnels, social proof, investigation views); R2–R3 (cohorts, LTV, attribution).

### 29. seo (09)
- **Responsibility:** SEO metadata per page and template, redirects, sitemap state, structured data config, Search Console sync, broken-link scan, the **AI crawler policy**: marketing pages open to AI crawlers (full GEO) with an admin on/off; guest and app pages always blocked (L-21).
- **Interface:** `getPageMeta(path)`, `upsertPageMeta`, `createRedirect`, `resolveRedirect`, `robotsPolicy()`, `buildSitemaps` (job), `syncSearchConsole` (job).
- **Owns:** `seo_pages`, `seo_redirects`, `seo_snapshots`, `broken_links`.
- **Events:** → `seo.page_updated`; ← `template.version_published`, `template.unpublished`.
- **Policies:** `staff:seo.edit` (marketing).
- **Config:** API credentials (secrets), AI crawler toggle.
- **Failure modes:** a Search Console API failure leaves a stale snapshot, labelled with its date.
- **Scope:** R1 (sitemaps, canonicals, robots, AI crawler policy); R2–R3 (control centre).

### 30. admin (05)
- **Responsibility:** staff-facing orchestration; composes read models and invokes module commands. **No own business rules.** Screens include the Risk tab (risk), the influencer mismatch tab (influencers), the gateway console (payments), hooks, experiments and promo pages (growth), languages and translations (localization), the music library (media), payout mode and proof bundles (payouts), and platform settings such as link lifetime (events). The abuse queue UI calls **trust-safety**.
- **Interface:** route-level composition only.
- **Owns:** `admin_saved_views`.
- **Events:** none.
- **Policies:** per-endpoint staff roles (catalogue §15 and §18-§27).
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

### 32. risk (design by Agent 10, implementation by 05) — new in T-029
- **Responsibility:** automatic fraud detection (L-17, L-18, A-05).
  - Collects risk signals: account age; link-generation and send velocity; sensitive names (celebrity, bank, government) in the event title, host name or UPI payee name; UPI-name mismatch; external links in invitation text; content reports; bot signals (Turnstile failures, plus Cloudflare bot signals where the plan exposes them).
  - Computes a risk score per subject (host account, event, UPI payee) and opens cases with evidence for the admin **Risk tab**.
  - Offers **deep-investigation views** to the admin.
  - Owns the admin-set **soft-limit rules**.
  - **The system never stops an event by itself, and host links are never delayed.** The only action is an admin stop through `events.suspend`.
- **Soft limits:** published rule versions are compiled into the kernel rate limiter's configuration (in Redis). The limiter hard-blocks only the bot-speed class at once and emits `ratelimit.soft_exceeded` for every other exceedance, which raises the score and alerts the admin. Genuine hosts are never blocked.
- **Interface:** `ingestSignal(event)` (consumer), `score(subjectRef)` (job), `listCases(filter)`, `getCase(caseId)` (evidence, score history, linked entities, timeline), `addNote`, `assign`, `setCaseStatus`, `investigate(subject, views, range)` (read-only, access-logged with a reason), `stopEvent(caseId, reason)` (staff only; calls `events.suspend`), `listRules`, `publishRuleVersion`.
- **Owns:** `risk_signals`, `risk_scores`, `risk_cases`, `risk_case_notes`, `soft_limit_rules` (versioned: soft thresholds, bot-speed hard limits, signal weights, sensitive-name lists).
- **Events:** → `risk.score_changed`, `risk.case_opened`, `risk.case_closed`, `soft_limits.published`; ← `user.signed_up`, `link.created`, `message.sent`, `invitation.version_published`, `upi_payee.name_mismatch`, `upi_payee.change_requested`, `content.reported`, `auth.bot_check_failed`, `ratelimit.soft_exceeded`, `event.suspended`.
- **Calls:** read interfaces of any lower module and of analytics (`investigationView`), plus the single command `events.suspend`. A policy test proves that `stopEvent` denies every system or job actor.
- **Policies:** `staff:risk.read` (admin, support); `staff:risk.investigate` (admin, with `X-Access-Reason`); `staff:risk.stop` (admin + step-up); `staff:risk.rules` (admin + step-up).
- **Config:** everything in `soft_limit_rules`, the case-open score threshold, alert channels.
- **Failure modes:** risk down → no effect on hosts or guests (scoring is async and signals wait in the outbox); scoring lag raises an alert.
- **Scope:** R1.

---

## Provider ports (infrastructure, no tables)

Adapters live in `packages/core/src/adapters/<port>/`. The provider for each port is chosen from admin-managed configuration (R-1), never hard-coded.

| Port | Used by | Implementations |
|---|---|---|
| `PaymentProvider` | payments (checkout, refunds, settlements); payouts (`createPayout`) | Cashfree, Razorpay, PayU (ADR-007 Amendment 3) |
| `VerificationProvider` | influencers (PAN, bank and UPI name checks), gifts (UPI payee name) | The gateway's verification API, per configuration |
| `ImageClassifier` | ai (`classifyImage`) | AI gateway provider |
| `CsamHashMatcher` | trust-safety | Hash-list provider (secrets) |
| `CdnPurger` | invitations and growth jobs (link-lifetime transitions, republish) | Cloudflare API |
| `EmailProvider` | notifications | Per configuration (ADR-006) |

## Table ownership index (for Agent 06)

Regenerated 2026-12-06 from the catalogue in `docs/database/DATA_MODEL.md` (T-038 a): every table named here is catalogued, and every catalogued table has one module. Names the earlier index used are listed under "Earlier names in this index" below with what became of them.

| Module | Tables |
|---|---|
| auth | `auth_session`, `auth_account`, `auth_verification`, `auth_two_factor` (Better Auth storage, the staff second factor included) |
| users | `users`, `staff_role_grants` |
| tenants | `tenants`, `workspaces`, `memberships`, `membership_invites` |
| audit | `audit_log`, `audit_log_fin` (technical table, raw SQL) |
| features | `feature_flags`, `flag_versions` |
| entitlements | `entitlements` |
| privacy | `privacy_notices`, `consent_records`, `suppression_entries`, `rights_requests` (export and deletion requests, UJ-12), `retention_runs`, `host_import_attestations` |
| localization | `languages`, `translation_entries`, `name_transliterations` |
| templates | `templates`, `template_versions`, `template_categories`, `template_category_links`, `template_assets`, `licenses`, `template_qa_runs`, `template_qa_findings` |
| events | `event_types`, `events`, `event_slug_history`, `venues`, `ceremonies` |
| customization | `invitations`, `invitation_drafts`, `invitation_versions` |
| guests | `guests`, `guest_groups`, `guest_ceremony_access`, `import_batches`, `import_rows` |
| invitations | `guest_links`, `link_events`, `guest_link_stats` |
| rsvp | `rsvps`, `blessings` |
| media | `media_items`, `media_derivatives`, `media_moderation_actions`, `media_access_log`, `music_tracks`, `template_music_defaults`, `event_music` |
| trust-safety | `content_reports`, `takedown_actions`, `takedown_preservations`, `moderation_scans` |
| social | `media_likes` (likes only, L-29) |
| notifications | `message_templates`, `share_batches`, `share_messages`, `notifications`, `push_subscriptions`, `reminder_schedules`, `thank_you_dispatches` |
| ai | `ai_usage` |
| influencers | `influencers`, `influencer_social_profiles`, `influencer_verifications`, `verification_evidence`, `collab_campaigns`, `collab_submissions` |
| growth | `growth_hooks`, `growth_hook_variants`, `growth_experiments`, `promo_pages`, `promo_page_blocks`, `host_reward_credits` |
| promotions | `products`, `product_prices`, `price_scopes`, `scoped_prices`, `bundle_items`, `campaigns`, `promotions`, `promotion_scopes`, `promotion_usage`, `coupons`, `redemptions` |
| orders | `orders`, `order_items`, `invoices`, `credit_notes`, `tax_rules_gst`, `invoice_number_counters` (technical table, raw SQL) |
| payments | `payments`, `payment_attempts`, `webhook_events`, `refunds`, `reconciliation_runs`, `reconciliation_items`, `provider_configs`, `routing_rules`, `provider_health` |
| ledger | `ledger_accounts`, `ledger_journals`, `ledger_entries`, `account_daily_balances` |
| gifts | `host_upi_payees`, `shagun_ledger` |
| media-sales | `media_download_purchases`, `media_download_purchase_items` |
| affiliates | `referral_links`, `referral_clicks`, `attributions`, `attribution_touches` (technical table, raw SQL) |
| commissions | `commission_agreements`, `commissions`, `commission_adjustments` |
| payouts | `payees`, `payout_requests`, `payouts`, `payout_items`, `payout_fee_rules`, `tax_rules_tds`, `payee_tds_ledger` |
| analytics | `analytics_events` and the daily rollup tables (rollup_..._daily in DATA_MODEL.md §11), in the separate analytics database (ADR-012 Amendment 1) |
| seo | `seo_pages`, `seo_page_versions`, `redirects`, `search_console_snapshots` |
| admin | `platform_settings`, `platform_setting_versions` |
| support | `support_case_links` |
| risk | `risk_signals`, `risk_scores`, `risk_cases`, `risk_case_notes`, `soft_limit_rules` |
| kernel | `idempotency_keys`, `outbox_events`, `processed_events` |

`tax_rules` is owned by **payouts** (TDS) and **orders** (GST) as separate tables: `tax_rules_gst` (orders) and `tax_rules_tds` (payouts). This avoids a shared table.

**Renamed or superseded in T-029:** `gifts` → `shagun_ledger`; `influencer_social_accounts` → `influencer_social_profiles`.

### Earlier names in this index (T-038 a, 2026-12-06)

The earlier index named tables from the design notes that the catalogue names differently or does not model. Where the row says "not modelled", nothing is lost: the need is met as written, or the decision is in Phase 5. Agent 06 checks these against `DATA_MODEL.md` when the schema is built.

| Earlier name | Module | What it is now |
|---|---|---|
| `mfa_factors` | auth | kept in `auth_two_factor` (Better Auth) |
| `login_attempts` | auth | not a table: failed sign-ins count in the rate limiter (Redis) and `audit_log`; not modelled (Phase 5 decides) |
| `staff_roles` | users | renamed `staff_role_grants` |
| `user_preferences` | users | not modelled yet: where the host's notification channel preferences live is an open T-037 design question (proposal in T-037 wave 2) |
| `export_jobs`, `deletion_requests` | users | one table, `rights_requests` (privacy), covers export and deletion requests (UJ-12) |
| `access_log` | audit | the only access log is `media_access_log` (media) |
| `quota_usage` | entitlements | not modelled: quotas are read from `entitlements` and `platform_settings` |
| `consents`, `suppression_list`, `privacy_requests`, `retention_classes` | privacy | renamed `consent_records`, `suppression_entries`, `rights_requests`; retention classes are the `Ret.` column of the catalogue, and `retention_runs` records the runs |
| `asset_licences` | templates | renamed `licenses` |
| `collections` | templates | not modelled: collections are categories (`template_categories`, `template_category_links`) |
| `link_lifetime` | events | not a table: a setting in `platform_settings` with the event's own hours on `events` (FR-INV-13) |
| `invitation_revisions`, `invitation_assets` | customization | revisions are `invitation_drafts` and `invitation_versions`; the host's pictures are `media_items` |
| `public_links` | invitations | not modelled separately: the event's shared link (FR-INV-10) is decided in Phase 5 with `guest_links` |
| `rsvp_history` | rsvp | not modelled: changes to a reply are kept in `audit_log` |
| `media_moderation` | media | renamed `media_moderation_actions` |
| `takedowns`, `preservation_vault` | trust-safety | renamed `takedown_actions`, `takedown_preservations` |
| `media_comments` | social | removed: no comments on photos (L-29) |
| `share_items`, `outbound_messages`, `delivery_events` | notifications | `share_messages` holds each message of a share batch and its delivery state |
| `ai_jobs`, `ai_prompt_versions`, `ai_eval_runs` | ai | not modelled yet: AI jobs run on the queue; prompt versions and evaluation runs are decided with `docs/ai/AI_EVALUATION.md` in Phase 5 |
| `influencer_agreement_acceptances` | influencers | acceptances are recorded with `commission_agreements` (commissions) |
| `promotion_versions`, `quotes` | promotions | not modelled: a quote is computed by the server and not stored; promotion changes are kept in `audit_log` |
| `order_status_history`, `refund_requests`, `invoice_counters` | orders | status history in `audit_log`; refunds are `refunds` (payments); `invoice_counters` is `invoice_number_counters` |
| `gifting_settings`, `gift_status_history` | gifts | settings live in `platform_settings`; the status of a shagun entry is a column of `shagun_ledger`, its changes in `audit_log` |
| `commission_agreement_versions` | commissions | not modelled: agreement versions are rows of `commission_agreements` |
| `payee_bank_refs`, `tds_records` | payouts | renamed `payees`, `payee_tds_ledger` |
| `analytics_rollups_*`, `event_catalogue` | analytics | `rollup_*_daily`; the event catalogue is code and documentation (ADR-012), not a table |
| `seo_redirects`, `seo_snapshots`, `broken_links` | seo | `redirects`, `search_console_snapshots`; broken links are found by a job and not stored (not modelled) |
| `admin_saved_views` | admin | not modelled (R2) |
| `support_tickets_ref`, `support_notes` | support | `support_case_links`; notes live in the external helpdesk (OD-16) |
| `outbox`, `job_heartbeats`, `*_status_history` | kernel | `outbox_events`; job health comes from the queue; status history is kept in `audit_log` (no separate tables in the catalogue) |

**Removed in T-029:** `royalty_accruals` and the `royalty.accrued` event; the media-owner share in `revenue_share_rules`; `media_owner` payables and royalty TDS (OD-07); `privacy.guest_removal_requested`, `privacy.requestGuestRemoval` and `guests.applyRemoval` (guest opt-out not built, L-11); the gifting-feature entitlement (no gift fee, OD-04).

**Not in the T-029 module contract (needs Agent 06 and Agent 00 confirmation):** `membership_invites` (co-host invitations).
