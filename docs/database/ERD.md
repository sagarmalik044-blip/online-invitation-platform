# Entity Relationship Diagrams

Owner: Agent 06. Status: baseline v1.0, updated by T-035 and T-036 (2026-11-11). Column detail is in [`DATA_MODEL.md`](DATA_MODEL.md). The diagrams show relationships and the attributes that matter for integrity. Every tenant-scoped table also carries `tenant_id`; it is omitted from most boxes below.

T-029 (2026-11-10): royalties, the media-owner share and gift fees are gone. Sections 1, 6, 7, 7a and 8 are updated, and sections 7b, 11, 12, 13 and 14 are new.

T-035 and T-036 (2026-11-11): the pricing-toolkit and template-QA tables are in section 2; credit notes, daily balances and reconciliation in section 3; TDS rules and the payee TDS ledger in section 8; notifications and retention runs in section 9; idempotency keys, analytics events, AI usage, redirects, search-console snapshots and helpdesk links in section 10. Every table in `DATA_MODEL.md` now appears in a diagram, and every one except the four Better Auth tables is in `schema.draft.prisma`.

T-037 (2026-11-13): `MEDIA_COMMENTS` is removed from sections 7 and 7a (likes only, L-29); `PUSH_SUBSCRIPTIONS` is added to section 9 (host web push, L-30); `MEDIA_ITEMS` shows the stored compressed photo (L-24) in section 7.

## 1. Identity and tenancy

```mermaid
erDiagram
  TENANTS ||--o{ WORKSPACES : contains
  TENANTS ||--o{ USERS : "home tenant"
  WORKSPACES ||--o{ MEMBERSHIPS : has
  USERS ||--o{ MEMBERSHIPS : holds
  USERS ||--o{ STAFF_ROLE_GRANTS : "granted"
  USERS ||--o{ AUTH_SESSION : "signs in"
  USERS ||--o{ AUTH_ACCOUNT : "email / Facebook"
  EVENTS |o--o{ MEMBERSHIPS : "co-host scope"
  WORKSPACES ||--o{ MEMBERSHIP_INVITES : "co-host invites"
  EVENTS ||--o{ MEMBERSHIP_INVITES : "for event"
  MEMBERSHIP_INVITES |o..o| MEMBERSHIPS : "accepted into"
  MEMBERSHIP_INVITES { citext invitee_email
    bytea token_hash UK
    text_array permissions
    enum status
    timestamptz expires_at }
  TENANTS { uuid id PK
    citext slug UK
    enum kind }
  USERS { uuid id PK
    citext email UK
    text phone_e164 "optional"
    enum status }
  MEMBERSHIPS { uuid workspace_id FK
    uuid user_id FK
    enum role
    uuid event_id FK "required for CO_HOST"
    text_array permissions "allow-list" }
  STAFF_ROLE_GRANTS { uuid user_id FK
    enum role
    timestamptz revoked_at }
```

## 2. Catalogue, products, prices, promotions

```mermaid
erDiagram
  TEMPLATES ||--o{ TEMPLATE_VERSIONS : "versions (immutable once published)"
  TEMPLATES }o--o{ TEMPLATE_CATEGORIES : "template_category_links"
  TEMPLATE_VERSIONS ||--o{ TEMPLATE_ASSETS : bundles
  LICENSES ||--o{ TEMPLATE_ASSETS : covers
  TEMPLATES ||--o| PRODUCTS : "sold as TEMPLATE_LICENSE"
  PRODUCTS ||--o{ PRODUCT_PRICES : "versioned prices"
  CAMPAIGNS ||--o{ PROMOTIONS : groups
  PROMOTIONS ||--o{ PROMOTION_SCOPES : "applies to"
  PROMOTIONS ||--|| PROMOTION_USAGE : counters
  PROMOTIONS ||--o{ COUPONS : "codes"
  PROMOTIONS ||--o{ REDEMPTIONS : "reserved / consumed"
  PRICE_SCOPES ||--o{ SCOPED_PRICES : "region / language prices (L-8)"
  PRODUCTS ||--o{ SCOPED_PRICES : "versioned, same rules as PRODUCT_PRICES"
  PRODUCTS ||--o{ BUNDLE_ITEMS : "bundle (kind BUNDLE)"
  PRODUCTS ||--o{ BUNDLE_ITEMS : "component (never a bundle)"
  TEMPLATE_VERSIONS ||--o{ TEMPLATE_QA_RUNS : "automatic QA (L-6)"
  TEMPLATE_QA_RUNS ||--o{ TEMPLATE_QA_FINDINGS : reports
  PRODUCTS { enum kind "TEMPLATE_LICENSE, MEDIA_DOWNLOAD or BUNDLE" }
  PRICE_SCOPES { enum kind "REGION or LANGUAGE"
    text code "UK with kind" }
  SCOPED_PRICES { uuid scope_id FK
    int version
    tstzrange validity "no overlap per product, scope, currency" }
  BUNDLE_ITEMS { uuid bundle_product_id FK
    uuid component_product_id FK
    int quantity }
  TEMPLATE_QA_RUNS { enum status "latest run must be PASSED to publish" }
  TEMPLATE_QA_FINDINGS { enum severity "BLOCKER blocks publishing" }
  PRODUCT_PRICES { uuid product_id FK
    int version
    bigint base_paise
    bigint sale_paise
    tstzrange validity "no overlap" }
  PROMOTIONS { enum source
    enum discount_type
    int value_bps
    bigint value_paise
    int global_limit
    int per_user_limit }
```

## 3. Orders, payments, entitlements, ledger

```mermaid
erDiagram
  USERS ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : contains
  ORDER_ITEMS }o--|| PRODUCT_PRICES : "price snapshot of"
  ORDER_ITEMS }o--o| PROMOTIONS : "discount from"
  ORDER_ITEMS }o--o| TAX_RULES_GST : "GST rule version"
  ORDERS ||--o| ATTRIBUTIONS : "frozen attribution"
  ORDERS ||--o{ REDEMPTIONS : uses
  ORDERS ||--o{ PAYMENTS : "paid via (orders only)"
  PAYMENTS ||--o{ PAYMENT_ATTEMPTS : attempts
  PAYMENTS ||--o{ REFUNDS : "refunded (same provider)"
  ORDERS ||--o| INVOICES : "GST invoice"
  REFUNDS ||--o| CREDIT_NOTES : "credit note"
  INVOICES ||--o{ CREDIT_NOTES : "against the original invoice"
  LEDGER_ACCOUNTS ||--o{ ACCOUNT_DAILY_BALANCES : "derived, rebuildable"
  RECONCILIATION_RUNS ||--o{ RECONCILIATION_ITEMS : "mismatches become finance tasks"
  RECONCILIATION_ITEMS }o..o| PAYMENTS : matches
  RECONCILIATION_ITEMS }o..o| REFUNDS : matches
  ORDER_ITEMS ||--o| ENTITLEMENTS : grants
  LEDGER_JOURNALS ||--|{ LEDGER_ENTRIES : "balanced lines"
  LEDGER_ACCOUNTS ||--o{ LEDGER_ENTRIES : posts
  WEBHOOK_EVENTS }o..o{ PAYMENTS : "processed into"
  LEDGER_ENTRIES { uuid journal_id FK
    uuid account_id FK
    enum direction
    bigint amount_paise ">0, append-only" }
  LEDGER_JOURNALS { enum type "no gift type"
    text source_type "never a gift source" }
  LEDGER_ACCOUNTS { enum owner_type "PLATFORM or INFLUENCER" }
  CREDIT_NOTES { uuid refund_id FK "one per refund"
    uuid invoice_id FK
    text number UK "own gap-free series per FY" }
  ACCOUNT_DAILY_BALANCES { uuid account_id PK
    date date PK }
  RECONCILIATION_RUNS { date run_date
    enum provider "UK with run_date"
    enum status }
  PAYMENTS { uuid order_id FK "NOT NULL"
    enum provider "CASHFREE, RAZORPAY, PAYU" }
  ORDERS { enum status
    bigint total_paise
    text idempotency_key UK
    char buyer_state_code }
```

## 4. Events, invitations, versions

```mermaid
erDiagram
  WORKSPACES ||--o{ EVENTS : owns
  EVENT_TYPES ||--o{ EVENTS : "classifies (reference table)"
  EVENT_TYPES ||--o{ TEMPLATE_CATEGORIES : "default mapping"
  EVENTS ||--o{ EVENT_SLUG_HISTORY : "old slugs redirect"
  EVENTS ||--o{ VENUES : at
  EVENTS ||--o{ CEREMONIES : "functions (multi-ceremony at launch)"
  VENUES ||--o{ CEREMONIES : hosts
  EVENTS ||--|| INVITATIONS : has
  INVITATIONS }o--|| ENTITLEMENTS : "licensed by"
  INVITATIONS ||--|| INVITATION_DRAFTS : "working copy"
  INVITATIONS ||--o{ INVITATION_VERSIONS : "published snapshots"
  INVITATION_VERSIONS }o--|| TEMPLATE_VERSIONS : "renders with"
  INVITATION_DRAFTS }o--|| TEMPLATE_VERSIONS : "edits against"
  PLATFORM_SETTINGS }o..o{ EVENTS : "link lifetime read live"
  EVENTS { uuid event_type_id FK
    bool features_minor
    text timezone
    timestamptz retention_anchor_at
    int link_lifetime_override_hours "null = setting" }
  INVITATION_VERSIONS { int version_no
    jsonb content "immutable"
    text content_hash }
```

## 5. Guests, links, RSVP, blessings, sharing

Blessings belong to the `rsvp` module.

```mermaid
erDiagram
  EVENTS ||--o{ GUEST_GROUPS : groups
  EVENTS ||--o{ GUESTS : invites
  GUEST_GROUPS ||--o{ GUESTS : contains
  GUESTS }o--o{ CEREMONIES : "guest_ceremony_access (function ticks)"
  GUESTS ||--o{ GUEST_LINKS : "has (one ACTIVE)"
  GUEST_LINKS }o--|| INVITATION_VERSIONS : "pinned to"
  GUEST_LINKS ||--o{ LINK_EVENTS : "activity (partitioned)"
  GUEST_LINKS ||--|| GUEST_LINK_STATS : counters
  GUESTS ||--o{ RSVPS : "history (one current per ceremony)"
  EVENTS ||--o{ BLESSINGS : receives
  GUESTS ||--o{ BLESSINGS : writes
  EVENTS ||--o{ SHARE_BATCHES : "send sessions (tap queue, email)"
  SHARE_BATCHES ||--o{ SHARE_MESSAGES : "per guest"
  SHARE_MESSAGES }o--|| GUEST_LINKS : carries
  GUESTS { text phone_e164 "unique per event"
    enum status "ACTIVE or REMOVED"
    timestamptz minimised_at }
  GUEST_LINKS { bytea token_hash "UK; SHA-256 of 22-char base62 token"
    bytea token_ciphertext
    text token_key_id
    enum status "lifetime computed, not stored" }
```

## 6. Gifts: shagun record and host UPI payee (no platform money)

```mermaid
erDiagram
  WORKSPACES ||--o{ HOST_UPI_PAYEES : "one ACTIVE, at most one COOLING"
  HOST_UPI_PAYEES |o--o{ HOST_UPI_PAYEES : "previous payee"
  EVENTS ||--o{ SHAGUN_LEDGER : "declared gifts"
  GUESTS |o--o{ SHAGUN_LEDGER : "declared by (nullable)"
  HOST_UPI_PAYEES ||--o{ SHAGUN_LEDGER : "shown payee"
  HOST_UPI_PAYEES { bytea vpa_ciphertext
    text vpa_masked
    text verified_payee_name "shown to guests"
    timestamptz cooling_until "step-up + 24 h"
    text provider_linked_account_id "G2-reserved, NULL" }
  SHAGUN_LEDGER { bigint declared_amount_paise "only money column"
    enum host_confirmation
    bool is_anonymous
    text guest_upi_ref "unverified" }
```

## 7. Media, social, downloads, music

```mermaid
erDiagram
  EVENTS ||--o{ MEDIA_ITEMS : "gallery (photos only)"
  MEDIA_ITEMS ||--o{ MEDIA_DERIVATIVES : renditions
  MEDIA_ITEMS ||--o{ MEDIA_MODERATION_ACTIONS : history
  MEDIA_ITEMS ||--o{ MEDIA_LIKES : "liked (likes only, L-29)"
  MEDIA_ITEMS ||--o{ MEDIA_ACCESS_LOG : "signed URL log"
  ORDERS ||--o| MEDIA_DOWNLOAD_PURCHASES : "buys (platform revenue)"
  MEDIA_DOWNLOAD_PURCHASES ||--|{ MEDIA_DOWNLOAD_PURCHASE_ITEMS : includes
  MEDIA_DOWNLOAD_PURCHASE_ITEMS }o--|| MEDIA_ITEMS : of
  LICENSES ||--o{ MUSIC_TRACKS : "licence ref"
  MUSIC_TRACKS ||--o{ TEMPLATE_MUSIC_DEFAULTS : "default of"
  TEMPLATE_VERSIONS ||--o| TEMPLATE_MUSIC_DEFAULTS : "default music"
  MUSIC_TRACKS |o--o{ EVENT_MUSIC : "chosen by host"
  EVENTS ||--o| EVENT_MUSIC : "music (guest can mute)"
  MEDIA_ITEMS { text storage_key "stored compressed photo only (L-24)"
    enum moderation_status "no host approval (L-28)"
    text sha256 "UK with event_id" }
  MUSIC_TRACKS { uuid license_id FK
    enum status "APPROVED after licence check"
    text content_hash UK }
```

## 7a. Trust and safety (module `trust-safety`)

```mermaid
erDiagram
  CONTENT_REPORTS }o..o| MEDIA_ITEMS : targets
  CONTENT_REPORTS }o..o| BLESSINGS : targets
  CONTENT_REPORTS ||--o{ TAKEDOWN_ACTIONS : "actioned by"
  TAKEDOWN_ACTIONS ||--o| TAKEDOWN_PRESERVATIONS : preserves
  MEDIA_ITEMS ||--o{ MODERATION_SCANS : "upload-time scan"
  EVENTS ||--o{ MODERATION_SCANS : "scoped to"
  CONTENT_REPORTS { enum category
    timestamptz sla_due_at
    enum status }
  MODERATION_SCANS { enum scanner "IMAGE_CLASSIFIER or CSAM_HASH"
    enum verdict
    int attempt }
```

## 7b. Risk (module `risk`, staff only)

```mermaid
erDiagram
  RISK_SIGNALS }o..|| RISK_SCORES : "feed (subject_type, subject_id)"
  SOFT_LIMIT_RULES ||..o{ RISK_SIGNALS : "crossings raise"
  RISK_SCORES ||..o{ RISK_CASES : "open above threshold"
  RISK_CASES ||--o{ RISK_CASE_NOTES : notes
  EVENTS |o--o{ RISK_CASES : "about"
  RISK_CASES { enum status
    enum action "NONE or EVENT_SUSPENDED"
    uuid action_by "a named admin; required to stop" }
  SOFT_LIMIT_RULES { enum rule_class
    enum action "RATE_LIMIT only for BOT_SPEED" }
  RISK_SCORES { int score "0-1000"
    enum band }
```

## 8. Influencers, verification, attribution, commissions, payouts

```mermaid
erDiagram
  USERS ||--o| INFLUENCERS : "is partner (instant signup)"
  INFLUENCERS ||--o{ INFLUENCER_SOCIAL_PROFILES : "optional handles"
  INFLUENCERS ||--o{ INFLUENCER_VERIFICATIONS : "just in time, first payout"
  INFLUENCER_VERIFICATIONS ||--o{ VERIFICATION_EVIDENCE : "encrypted checks"
  INFLUENCERS ||--o{ REFERRAL_LINKS : owns
  REFERRAL_LINKS ||--o{ REFERRAL_CLICKS : "clicks (partitioned)"
  REFERRAL_LINKS ||--o{ ATTRIBUTIONS : "credited in"
  ATTRIBUTIONS ||--|| ORDERS : "frozen on (referred hosts only)"
  INFLUENCERS ||--o{ COMMISSION_AGREEMENTS : "versioned rates"
  ORDER_ITEMS ||--o{ COMMISSIONS : "accrues (templates and photos)"
  COMMISSIONS }o--|| COMMISSION_AGREEMENTS : "uses version"
  COMMISSIONS ||--o{ COMMISSION_ADJUSTMENTS : clawbacks
  COLLAB_CAMPAIGNS ||--o{ COLLAB_SUBMISSIONS : "posts for our channels"
  INFLUENCERS ||--o{ COLLAB_SUBMISSIONS : submits
  INFLUENCERS ||--o| PAYEES : "paid as"
  INFLUENCER_VERIFICATIONS ||--o| PAYEES : "approved attempt"
  PAYEES ||--o{ PAYOUT_REQUESTS : requests
  PAYOUT_REQUESTS ||--o| PAYOUTS : executes
  PAYOUT_FEE_RULES ||--o{ PAYOUTS : "transfer fee version"
  TAX_RULES_TDS ||--o{ PAYEE_TDS_LEDGER : "versioned rule (2% at launch)"
  PAYEES ||--o{ PAYEE_TDS_LEDGER : "per financial year"
  CAMPAIGNS |o--o{ REFERRAL_LINKS : "campaign link"
  TEMPLATES |o--o{ REFERRAL_LINKS : "template link"
  TEMPLATES |o--o{ COMMISSION_AGREEMENTS : "template rate"
  CAMPAIGNS |o--o{ COMMISSION_AGREEMENTS : "campaign rate"
  PAYOUTS ||--|{ PAYOUT_ITEMS : settles
  PAYOUT_ITEMS }o--o| COMMISSIONS : "one active item each"
  PAYOUT_ITEMS }o--o| COLLAB_SUBMISSIONS : "one active item each"
  INFLUENCER_VERIFICATIONS { enum status "NOT_REQUIRED..REJECTED"
    bytea pan_hash "HMAC"
    text pan_masked
    bytea pan_ciphertext
    text destination_token "provider reference" }
  TAX_RULES_TDS { text code "UK with version"
    int rate_bps
    int rate_no_pan_bps
    enum timing "ON_CREDIT or ON_PAYMENT" }
  COMMISSION_AGREEMENTS { enum scope
    int rate_bps "or flat_paise, exactly one"
    tstzrange validity "no overlap per scope key" }
  PAYOUTS { bigint gross_paise "= tds + transfer_fee + net"
    bigint transfer_fee_paise
    text proof_bundle_key }
  PAYOUT_REQUESTS { enum status
    enum mode "AUTO or MANUAL"
    text idempotency_key UK
    uuid reviewed_by "≠ requester" }
```

## 9. Privacy, consent, suppression, imports, reminders, thank-you

```mermaid
erDiagram
  PRIVACY_NOTICES ||--o{ CONSENT_RECORDS : "shown version"
  EVENTS ||--o{ HOST_IMPORT_ATTESTATIONS : attested
  IMPORT_BATCHES ||--o| HOST_IMPORT_ATTESTATIONS : "requires"
  EVENTS ||--o{ IMPORT_BATCHES : imports
  IMPORT_BATCHES ||--|{ IMPORT_ROWS : stages
  IMPORT_ROWS }o--o| GUESTS : "commits to / duplicates"
  SUPPRESSION_ENTRIES }o..o{ SHARE_MESSAGES : "bounce / complaint check"
  RIGHTS_REQUESTS }o..o| USERS : "from"
  EVENTS ||--o{ REMINDER_SCHEDULES : "RSVP reminders"
  CEREMONIES |o--o{ REMINDER_SCHEDULES : "per function"
  MESSAGE_TEMPLATES |o--o{ REMINDER_SCHEDULES : uses
  EVENTS ||--o{ THANK_YOU_DISPATCHES : "thank-you and memories"
  GUESTS ||--o{ THANK_YOU_DISPATCHES : "interacting guests only"
  CONSENT_RECORDS |o--o{ THANK_YOU_DISPATCHES : "required unless ON_PAGE"
  USERS ||--o{ NOTIFICATIONS : "platform notices (L-26)"
  USERS ||--o{ PUSH_SUBSCRIPTIONS : "web push, one per browser (L-30)"
  RETENTION_RUNS }o..o{ PLATFORM_SETTINGS : "settings snapshot (L-23)"
  NOTIFICATIONS { text kind "data, not enum"
    enum channel "IN_APP, EMAIL, WEB_PUSH at launch; WHATSAPP, SMS later (L-30)"
    text dedupe_key "one PENDING per user, channel and key" }
  PUSH_SUBSCRIPTIONS { uuid user_id FK
    bytea endpoint_hash UK
    bytea subscription_ciphertext "endpoint and browser keys, encrypted"
    int failure_count }
  RETENTION_RUNS { text class
    jsonb counts
    jsonb settings_snapshot }
```

## 10. Platform plumbing and live settings

```mermaid
erDiagram
  FEATURE_FLAGS ||--o{ FLAG_VERSIONS : "immutable rule sets"
  OUTBOX_EVENTS ||--o{ PROCESSED_EVENTS : "consumed (per consumer)"
  AUDIT_LOG }o..o{ USERS : "actor"
  SEO_PAGES ||--o{ SEO_PAGE_VERSIONS : history
  PLATFORM_SETTINGS ||--o{ PLATFORM_SETTING_VERSIONS : "append-only history"
  USERS |o--o{ AI_USAGE : "quota metering (FR-AI-10)"
  USERS ||--o{ SUPPORT_CASE_LINKS : "external helpdesk (OD-16, R2)"
  SEO_PAGES }o..o{ REDIRECTS : "slug changes (R1 automatic; admin manager later)"
  IDEMPOTENCY_KEYS { text scope
    text key "UK with scope"
    enum status
    timestamptz expires_at "money scopes 30 days, others 24 h" }
  ANALYTICS_EVENTS { timestamptz occurred_at PK "partitioned monthly; separate analytics instance"
    uuid id PK
    text name
    jsonb props "catalogue-governed; no raw IP" }
  AI_USAGE { text feature
    int input_tokens
    int cost_minor }
  REDIRECTS { text from_path UK
    text to_path "never itself"
    int status_code "301, 302 or 308" }
  SEARCH_CONSOLE_SNAPSHOTS { date date
    text query
    text page "UK with date and source; imported, never estimated" }
  SUPPORT_CASE_LINKS { text external_ref UK
    enum status }
  PLATFORM_SETTINGS { text key UK
    jsonb value "read live"
    jsonb min_value "legal floor"
    jsonb max_value }
```

## 11. Growth (module `growth`)

```mermaid
erDiagram
  GROWTH_HOOKS ||--o{ GROWTH_HOOK_VARIANTS : "per language, A/B"
  LANGUAGES ||--o{ GROWTH_HOOK_VARIANTS : "in"
  GROWTH_HOOKS |o--o{ GROWTH_EXPERIMENTS : "tested by"
  PROMO_PAGES |o--o{ GROWTH_EXPERIMENTS : "tested by"
  PROMO_PAGES ||--o{ PROMO_PAGE_BLOCKS : "blocks per language"
  PROMOTIONS |o--o{ PROMO_PAGE_BLOCKS : "real offer behind"
  PROMOTIONS |o--o{ GROWTH_HOOKS : "guest offer code"
  GROWTH_HOOKS |o--o{ HOST_REWARD_CREDITS : "reward source"
  WORKSPACES ||--o{ HOST_REWARD_CREDITS : "closed-loop credit"
  ORDERS |o--o{ HOST_REWARD_CREDITS : "granted by / redeemed on"
  GROWTH_HOOKS { text placement "data, admin can add"
    enum status
    text social_proof_metric "rollups only" }
  HOST_REWARD_CREDITS { enum kind "GRANT, REDEEM, EXPIRE, REVERSE; no cash-out"
    bigint amount_paise ">0, append-only" }
```

## 12. Localization (module `localization`)

```mermaid
erDiagram
  LANGUAGES ||--o{ TRANSLATION_ENTRIES : "strings"
  LANGUAGES ||--o{ NAME_TRANSLITERATIONS : "target script"
  EVENTS ||--o{ NAME_TRANSLITERATIONS : "names in event"
  GUESTS |o--o{ NAME_TRANSLITERATIONS : "guest name (host can correct)"
  LANGUAGES ||--o{ PROMO_PAGE_BLOCKS : "in"
  LANGUAGES { text code UK "en hi mr gu bn ta te"
    text script
    enum status }
  TRANSLATION_ENTRIES { text namespace
    text key
    int version
    enum status "one PUBLISHED per key and language" }
```

## 13. Payment providers (module `payments`)

```mermaid
erDiagram
  PROVIDER_CONFIGS ||--o{ ROUTING_RULES : "routes to"
  PROVIDER_CONFIGS ||--o{ PROVIDER_HEALTH : "health windows"
  PROVIDER_HEALTH }o..o{ ROUTING_RULES : "drives failover"
  PROVIDER_CONFIGS ||--o{ PAYMENTS : "captures (refunds stay on it)"
  PROVIDER_CONFIGS { enum provider UK "CASHFREE, RAZORPAY, PAYU"
    enum role "PRIMARY, SECONDARY, OPTIONAL"
    enum state "ACTIVE, WARM_STANDBY, DISABLED, KILLED"
    text zero_fee_quote_ref "PayU only"
    timestamptz kill_switch_review_due_at "+24 h" }
  ROUTING_RULES { enum purpose "CHECKOUT or PAYOUT"
    enum method
    int priority }
```

## 14. Removed by T-029

`ROYALTIES`, `REVENUE_SHARE_RULES`, the media-owner payee kind and payout source (OD-07); `GIFTS` (G1/G2), `GIFT_FEE_RULES`, `GIFT_RECEIVING_ACCOUNTS` and `PAYMENTS.gift_id` (OD-04); `INFLUENCER_SOCIAL_ACCOUNTS` (replaced by `INFLUENCER_SOCIAL_PROFILES`).
