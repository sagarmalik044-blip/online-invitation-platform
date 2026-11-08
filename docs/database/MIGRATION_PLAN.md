# Migration Plan: Katha SQLite to PostgreSQL

Owner: Agent 06. Status: DRAFT. Implements ADR-016 step 4. Source schema: `prisma/schema.prisma` (Katha, frozen). Target: [`schema.draft.prisma`](schema.draft.prisma) and [`sql/ledger_and_rls.draft.sql`](sql/ledger_and_rls.draft.sql).

## 1. Baseline strategy

1. **The stale migration is never applied.** `prisma/migrations/20260924085950_init` contains the legacy Vivaah schema, not Katha's (C-11). In Phase 5, Agent 00 moves it to `legacy/prisma-migrations-archive/` (the `prisma/` folder is frozen until then). Running `migrate deploy` against it would build the wrong database.
2. **A new migration history starts in `packages/db`.** `0001_baseline` is generated from the approved target schema, plus the hand-written SQL (triggers, RLS, partitions). Production never uses `prisma db push` again; it is removed from the container entrypoint (scale blocker 2 in T-004).
3. **The ETL is one-off and idempotent.** It is a script (`packages/db/scripts/migrate-katha/`) that reads SQLite through the existing Prisma 5 client, read-only, and writes to Postgres. It can be re-run from scratch: it truncates the target staging schema first, then loads.
4. **Demo data is excluded.** That means the `demo@katha.events` and `studio` seed accounts with all their events, and the fixed token `demo-guest-rohan-2026`. Reference data (tenants, categories, ledger accounts, tax rules, the 8 pilot templates) comes from target seeds, not from Katha.
5. **IDs.** Katha cuids map to new UUIDv7 IDs. A mapping table `migration_katha.id_map(source_table, source_id, target_id)` is kept for 90 days for support lookups, then dropped. It holds IDs only, no PII.

## 2. Assumptions

- **Cutover window.** Assumption A-2 (Bible): Katha has no real production customers. If that is true, the cutover is a simple stop-copy-switch. If real users exist (owner answer to OD-17), writes are frozen for the window (target ≤ 30 minutes for the expected volume), with a maintenance page on host routes. Guest invitation pages stay readable from the old app until the switch.
- The old `TOKEN_ENCRYPTION_KEY` is available to the ETL. It is read from the secret store and never logged.

## 3. Field mapping

| Katha (source) | Target | Rule / notes |
|---|---|---|
| **User** `id, email, name, phone, image, createdAt` | `users` + `workspaces` (PERSONAL) + `memberships` (OWNER) | `tenant_id` = PLATFORM tenant. `phone` normalised with libphonenumber (region IN) to `phone_e164`; invalid numbers become NULL and go in the report. `image` is kept only if it uses `https://`. |
| User `passwordHash` (scrypt) | Better Auth `auth_account` (credential) | Stored with algorithm marker `scrypt-legacy`. Verified on first login, then re-hashed with argon2id (ADR-014). |
| User `role` | `staff_role_grants` | `ADMIN` becomes an `ADMIN` grant **only after owner confirmation** (list produced by the ETL). `HOST` maps to nothing. `PLANNER` (unused) maps to nothing and is reported. |
| **Event** `slug, title, startsAt, endsAt, timezone, language, status` | `events` | `retention_anchor_at = coalesce(endsAt, startsAt)`. `status` maps 1:1 (DRAFT, PUBLISHED, ARCHIVED). |
| Event `type` | `events.event_type_id` | Lossless match by slug to the seeded `event_types` reference rows (wedding, nikah, engagement, birthday, anniversary, baby-shower → baby, housewarming, corporate). Because types are data, Katha occasions that the old enum lacked get their own rows. An unknown value maps to `other` and is reported. |
| Event `venueName, address, city, mapUrl` | `venues` (one row) | `mapUrl` is kept only if it matches `^https://` (S-3). Rejected URLs are reported to the host. `geo_source = HOST`. |
| Event `hosts` (JSON string), `tagline`, `story`, `coverImage` | `invitation_drafts.content` | Validated against the pilot template's `data_schema`. Invalid fields are dropped and reported. `coverImage` is unused today and is dropped. |
| Event `plan` (FREE, UTSAV, ATELIER) | `entitlements` | Only when a PAID non-demo order exists: grandfathered `GUEST_CAP` (300 or 3000) + `NO_WATERMARK`. Source is the migrated legacy order item. FREE maps to nothing. |
| **Invitation** `templateSlug` | `invitations.template_id` | Maps to the pilot template package re-expressing that design (ADR-003 / ADR-016 step 6). An unknown slug falls back to the "gulmohar" package, **and is reported** (no silent fallback). |
| Invitation `design`, `message` | `invitation_drafts.content` | Merged with the event fields above. |
| Invitation `published`, `publishedAt` | `invitation_versions` v1 + `invitations.published_version_id` | When published: v1 = content as currently live, `published_at = publishedAt`, `published_by = owner`. |
| Invitation `allowRsvp, allowWishes, rsvpDeadline` | `invitations.allow_rsvp, allow_blessings, rsvp_deadline` | 1:1 |
| Invitation `allowGifts` | `invitations.allow_gifts = false` | **Forced off** (gifting stage G0, ADR-007). The host is told. |
| Invitation `passwordHash` | none | Unused; dropped. |
| Invitation `shareSlug` | `event_slug_history` row + a PUBLIC `guest_links` row | `/i/{shareSlug}` keeps resolving to the public invitation (MR-05). A collision with an event slug is reported. |
| Invitation `viewCount` | `rollup_event_engagement_daily` (one historical row) | The hot counter is not migrated as a column. |
| **Guest** `name` | `guests.display_name`, `first_name`, `last_name` | `display_name` = the original. First token → `first_name`, the remainder → `last_name`. Scripts other than Latin are kept as-is. |
| Guest `phone, email, side, language, plusOnesAllowed, notes` | `guests.*` | `phone` → `phone_e164`, with **in-event duplicates reported**: the first is kept, later rows are flagged for host review, never silently merged. `language` → `locale`. `plusOnesAllowed` is clamped to 0..20. |
| Guest `groupName` | `guest_groups` | One group per distinct name per event. |
| Guest `invitedEvents` (JSON string[]) | `guests.tags` | No ceremonies table existed. Values are preserved as tags `ceremony:<name>` until the host maps them to ceremonies (R2 UI). |
| Guest `status`, `lastOpenedAt` | `guests.status = ACTIVE`; `guest_link_stats.first_opened_at` / `last_opened_at` | The RSVP state now lives in `rsvps`, not on the guest. |
| Guest `tokenHash`, `tokenEnc` | `guest_links` (kind GUEST, ACTIVE) | **Decided (T-020): keep the existing token; no alias table, no re-issue.** Decrypt `tokenEnc` with the old key to get the original 144-bit base64url token. Then `token_hash = SHA-256(token)` (equal to the old `tokenHash`; verified per row). `token_ciphertext` is re-encrypted with the new key ID, AAD = link ID. `pinned_invitation_version_id` = v1. The guest's existing link keeps working at the canonical `https://{guest-domain}/i/{token}`. The resolver accepts both formats: 24-char base64url (legacy, 144-bit) and 22-char base62 (new, 128-bit). Both are resolved by SHA-256 hash lookup. If decryption fails, the link is migrated without ciphertext (hash only, still resolves). The host is shown "re-share unavailable, regenerate if needed". |
| Legacy URL `/i/{slug}?g={token}` | 301 redirect | 301 to `https://{guest-domain}/i/{token}` with **the same token**, after validating its format and confirming the SHA-256 hash exists in `guest_links`. The slug is ignored. An unknown token gets the uniform "invitation not found" page (ADR-002). No alias table, no re-issue. |
| **Rsvp** | `rsvps` (`is_current = true`, `ceremony_id = NULL`) | `created_at = updatedAt` (the latest answer). `attendees` is clamped to `1 + plus_ones_allowed`, and the original value is reported. |
| **Wish** `approved = true` | `blessings.visibility = APPROVED` | They were already public, so they stay visible to avoid surprising hosts. |
| Wish `approved = false` | `blessings.visibility = PENDING` | none |
| Wish `mediaUrl` | none | **Not migrated** (S-3: arbitrary URL). Counted in the report. Hosts can re-upload through the R2 gallery. |
| Wish `guestId` (bare string) | `blessings.guest_id` | Set only if the mapped guest exists in the same event; otherwise NULL. |
| **Gift** (any status) | `migration_katha.legacy_gifts` (read-only archive, RC-FIN) | **Not mapped into `gifts`.** Katha gifts were collected into the platform account (C-1). Real-money PAID gifts are a **finance and compliance remediation item**: list them, reconcile against Razorpay, and let the owner and counsel decide on refund or host payout. DEMO, CREATED and FAILED rows are archived only. |
| **CheckIn** | `check_ins` + new `check_in_passes` | New pass credentials are issued (S-8). `checkedInAt` and `checkedInBy` are kept. Old `/checkin/{token}` URLs resolve the invitation token and show the guest's new pass while the event is not ended. |
| **Order** PAID (non-demo, provider IDs present) | `orders` (PAID) + `order_items` + `payments` + `payment_attempts` + `ledger_journals` (ORDER_CAPTURE, dated `paid_at`) | Product = `ENTITLEMENT` kind, `entitlement_code` LEGACY_PLAN_UTSAV / LEGACY_PLAN_ATELIER, with `product_prices` v1 equal to the historical price. `amountCents` → `*_paise` (the values already were paise). `tax_paise = 0`, flagged: **the CA decides whether retroactive GST invoices are needed**. |
| Order DEMO, CREATED or FAILED | `migration_katha.legacy_orders` (archive) | No entitlement, no ledger. |
| **InviteView** with `guestId` | `link_events` (type OPENED, `occurred_at = viewedAt`) | `userAgentHash`, `ipHash` and `referrer` are **dropped** (minimisation). |
| InviteView without `guestId` | `rollup_event_engagement_daily` | Counts only. |
| **MessageLog** | `share_batches` (one synthetic batch per event, channel and day, `mode = ASSISTED` or `API`) + `share_messages` | Status map: SENT → SENT, FAILED → FAILED, QUEUED → FAILED (stale), DEMO → HOST_MARKED_SENT. `to` is not copied. `providerId` → `provider_message_id`. |

## 4. Procedure

1. **Rehearse.** Run the ETL against a copy of the SQLite file into a scratch Postgres and produce the report (section 5). Fix the mapping and repeat until the report is clean or the owner accepts each exception. Rehearsals are recorded in `docs/operations/DRILL_LOG.md`.
2. **Back up.** Copy the SQLite file plus its WAL to encrypted storage. Take a pre-cutover snapshot of the target database.
3. **Freeze** (only if real users exist): host write routes return 503 with a maintenance page. Guest read routes stay on.
4. **Load.** Run the ETL: export → transform → `COPY` into a `staging` schema → validate → `INSERT … SELECT` into `public` in one transaction per domain group, in dependency order. That order is identity → catalogue → events → guests/links → RSVPs/blessings/check-ins → commerce → ledger → analytics.
5. **Verify** (section 5). On any failure, abort and roll back (section 7).
6. **Switch.** Deploy `apps/web` against the API and Postgres, and enable the legacy redirects. Smoke-test 20 sampled legacy URLs (`/i/{slug}`, `/i/{slug}?g=`, `/checkin/{token}`) for 200/301 and the right guest name.
7. **Watch for 24 hours:** resolver error rate, 404 rate on `/i/*` (target 0 for known tokens), login success for migrated users.

## 5. Verification (all automated, results attached to the change record)

| Check | Pass condition |
|---|---|
| Row counts | For every source table, `source = target + excluded`, and every exclusion has a reason code (demo, invalid, archive) |
| Content checksums | SHA-256 over sorted canonical tuples, per table, computed on the transformed source and on the target. Fields: guests (`id_map`, `event`, `display_name`, `phone_e164`); RSVPs (`guest`, `response`, `attendees`); blessings (`event`, `message`, `visibility`) |
| Tokens | For 100% of migrated links, `SHA-256(decrypted legacy token) == token_hash`, and the new ciphertext decrypts to the same token |
| Money | Σ paise of PAID orders (source) = Σ `orders.total_paise` (target) = Σ ledger credits to `PLATFORM_REVENUE:entitlements` + clearing. Ledger trial balance = 0. |
| Entitlements | Every PAID UTSAV/ATELIER order has exactly one entitlement set; FREE events have none |
| Integrity | Zero violations of FK, CHECK and unique constraints (they are enforced, so the load fails otherwise). Nightly integrity job queries return 0 rows. |
| Redirects | 20 sampled legacy URLs resolve correctly; 0 raw 404s for known tokens |
| Report | Invalid phones, duplicates, dropped media URLs, rejected map URLs, unknown templates, archived gifts and orders. Shared with the owner; host-facing items are shown in each host's dashboard. |

## 6. Rules for every later migration (expand/contract)

1. **Expand.** Add nullable columns, new tables, and indexes (`CREATE INDEX CONCURRENTLY` in its own migration, outside a transaction). Deploy code that writes old and new.
2. **Backfill** in a worker job: batched (≤ 5,000 rows), idempotent, resumable, throttled, and progress-logged.
3. **Switch** reads to the new shape behind a flag. Verify with metrics and integrity queries.
4. **Contract.** Drop the old columns or tables **one release later**, after a verified backup. That step is a separate migration with a recorded restore plan.
5. **Never in one step:**
   - rename a column or table in use;
   - change a column type on a large table;
   - add `NOT NULL` without a default on a populated table;
   - drop something the previous app release still reads;
   - hold locks longer than `lock_timeout = 5s`.
6. Migrations run as their own CD step before app rollout, and stay compatible with the **previous** app version (Bible section 20).
7. Agent 06 reviews every migration. Any migration that touches money tables also needs Agent 08 review.

## 7. Rollback

| Phase | Rollback |
|---|---|
| Rehearsal | Drop the scratch database. |
| Cutover, before writes reopen | Point traffic back to the Katha app and the untouched SQLite file. Discard the Postgres load. **Zero data loss**, because writes were frozen. |
| After writes reopen | **Roll forward only.** Fix with data patches through reviewed scripts, or point-in-time restore of Postgres (RPO ≤ 1 min) if the data is corrupted. The SQLite snapshot is kept read-only for 90 days as evidence. |
| A later expand/contract migration | Expand steps are reverted with a down migration. Contract steps restore from the pre-migration backup, which is verified before contract runs. |
