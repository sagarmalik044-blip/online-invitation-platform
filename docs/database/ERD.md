# Entity Relationship Diagrams

Owner: Agent 06. Status: DRAFT. Column detail is in [`DATA_MODEL.md`](DATA_MODEL.md). The diagrams show relationships and the attributes that matter for integrity. Every tenant-scoped table also carries `tenant_id`; it is omitted from most boxes below.

## 1. Identity and tenancy

```mermaid
erDiagram
  TENANTS ||--o{ WORKSPACES : contains
  TENANTS ||--o{ USERS : "home tenant"
  WORKSPACES ||--o{ MEMBERSHIPS : has
  USERS ||--o{ MEMBERSHIPS : holds
  USERS ||--o{ STAFF_ROLE_GRANTS : "granted"
  USERS ||--o{ AUTH_SESSION : "signs in"
  USERS ||--o{ AUTH_ACCOUNT : "credentials / oauth"
  TENANTS { uuid id PK
    citext slug UK
    enum kind }
  USERS { uuid id PK
    citext email UK
    text phone_e164 UK
    enum status }
  MEMBERSHIPS { uuid workspace_id FK
    uuid user_id FK
    enum role }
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
  ORDERS ||--o{ PAYMENTS : "paid via"
  PAYMENTS ||--o{ PAYMENT_ATTEMPTS : attempts
  PAYMENTS ||--o{ REFUNDS : refunded
  ORDERS ||--o| INVOICES : "GST invoice"
  REFUNDS ||--o| CREDIT_NOTES : "credit note"
  ORDER_ITEMS ||--o| ENTITLEMENTS : grants
  LEDGER_JOURNALS ||--|{ LEDGER_ENTRIES : "balanced lines"
  LEDGER_ACCOUNTS ||--o{ LEDGER_ENTRIES : posts
  WEBHOOK_EVENTS }o..o{ PAYMENTS : "processed into"
  LEDGER_ENTRIES { uuid journal_id FK
    uuid account_id FK
    enum direction
    bigint amount_paise ">0, append-only" }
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
  EVENTS ||--o{ CEREMONIES : "sub-events"
  VENUES ||--o{ CEREMONIES : hosts
  EVENTS ||--|| INVITATIONS : has
  INVITATIONS }o--|| ENTITLEMENTS : "licensed by"
  INVITATIONS ||--|| INVITATION_DRAFTS : "working copy"
  INVITATIONS ||--o{ INVITATION_VERSIONS : "published snapshots"
  INVITATION_VERSIONS }o--|| TEMPLATE_VERSIONS : "renders with"
  INVITATION_DRAFTS }o--|| TEMPLATE_VERSIONS : "edits against"
  EVENTS { uuid event_type_id FK
    bool features_minor
    text timezone
    timestamptz retention_anchor_at }
  INVITATION_VERSIONS { int version_no
    jsonb content "immutable"
    text content_hash }
```

## 5. Guests, links, RSVP, check-in, blessings, sharing

Blessings belong to the `rsvp` module.

```mermaid
erDiagram
  EVENTS ||--o{ GUEST_GROUPS : groups
  EVENTS ||--o{ GUESTS : invites
  GUEST_GROUPS ||--o{ GUESTS : contains
  GUESTS }o--o{ CEREMONIES : "guest_ceremony_access"
  GUESTS ||--o{ GUEST_LINKS : "has (one ACTIVE)"
  GUEST_LINKS }o--|| INVITATION_VERSIONS : "pinned to"
  GUEST_LINKS ||--o{ LINK_EVENTS : "activity (partitioned)"
  GUEST_LINKS ||--|| GUEST_LINK_STATS : counters
  GUESTS ||--o{ RSVPS : "history (one current per ceremony)"
  GUESTS ||--o| CHECK_IN_PASSES : "separate credential"
  CHECK_IN_PASSES ||--o{ CHECK_INS : used
  EVENTS ||--o{ BLESSINGS : receives
  GUESTS ||--o{ BLESSINGS : writes
  EVENTS ||--o{ SHARE_BATCHES : "send sessions"
  SHARE_BATCHES ||--o{ SHARE_MESSAGES : "per guest"
  SHARE_MESSAGES }o--|| GUEST_LINKS : carries
  GUESTS { text phone_e164 "unique per event"
    enum status
    timestamptz minimised_at }
  GUEST_LINKS { bytea token_hash "UK; SHA-256 of 22-char base62 or legacy 24-char base64url token"
    bytea token_ciphertext
    text token_key_id
    enum status }
```

## 6. Gifts (G1 declared, G2 settled)

```mermaid
erDiagram
  WORKSPACES ||--o{ GIFT_RECEIVING_ACCOUNTS : "host receives via"
  EVENTS ||--o{ GIFTS : "gifts for"
  GUESTS ||--o{ GIFTS : "sent by (nullable)"
  GIFTS }o--o| PAYMENTS : "G2 only"
  GIFTS }o--o| GIFT_FEE_RULES : "fee rule version"
  GIFTS { enum mode "DIRECT_UPI_DECLARED or SPLIT_SETTLEMENT"
    bigint amount_paise
    enum host_confirmation
    bool is_anonymous }
```

## 7. Media, social, downloads

```mermaid
erDiagram
  EVENTS ||--o{ MEDIA_ITEMS : gallery
  MEDIA_ITEMS ||--o{ MEDIA_DERIVATIVES : renditions
  MEDIA_ITEMS ||--o{ MEDIA_MODERATION_ACTIONS : history
  MEDIA_ITEMS ||--o{ MEDIA_LIKES : liked
  MEDIA_ITEMS ||--o{ MEDIA_COMMENTS : discussed
  MEDIA_ITEMS ||--o{ MEDIA_ACCESS_LOG : "signed URL log"
  ORDERS ||--o| MEDIA_DOWNLOAD_PURCHASES : buys
  MEDIA_DOWNLOAD_PURCHASES ||--|{ MEDIA_DOWNLOAD_PURCHASE_ITEMS : includes
  MEDIA_DOWNLOAD_PURCHASE_ITEMS }o--|| MEDIA_ITEMS : of
  MEDIA_DOWNLOAD_PURCHASE_ITEMS ||--o| ROYALTIES : "owner share"
  MEDIA_DOWNLOAD_PURCHASES }o--|| REVENUE_SHARE_RULES : "split version"
  PAYEES ||--o{ ROYALTIES : earns
```

## 7a. Trust and safety (module `trust-safety`)

```mermaid
erDiagram
  CONTENT_REPORTS }o..o| MEDIA_ITEMS : targets
  CONTENT_REPORTS }o..o| BLESSINGS : targets
  CONTENT_REPORTS }o..o| MEDIA_COMMENTS : targets
  CONTENT_REPORTS ||--o{ TAKEDOWN_ACTIONS : "actioned by"
  TAKEDOWN_ACTIONS ||--o| TAKEDOWN_PRESERVATIONS : preserves
  CONTENT_REPORTS { enum category
    timestamptz sla_due_at
    enum status }
```

## 8. Influencers, attribution, commissions, payouts

```mermaid
erDiagram
  USERS ||--o| INFLUENCERS : "is partner"
  INFLUENCERS ||--o{ INFLUENCER_SOCIAL_ACCOUNTS : declares
  INFLUENCERS ||--o{ REFERRAL_LINKS : owns
  REFERRAL_LINKS ||--o{ REFERRAL_CLICKS : "clicks (partitioned)"
  REFERRAL_LINKS ||--o{ ATTRIBUTIONS : "credited in"
  ATTRIBUTIONS ||--|| ORDERS : "frozen on"
  INFLUENCERS ||--o{ COMMISSION_AGREEMENTS : "versioned rates"
  ORDER_ITEMS ||--o{ COMMISSIONS : accrues
  COMMISSIONS }o--|| COMMISSION_AGREEMENTS : "uses version"
  COMMISSIONS ||--o{ COMMISSION_ADJUSTMENTS : clawbacks
  INFLUENCERS ||--o| PAYEES : "paid as"
  PAYEES ||--o{ PAYOUT_REQUESTS : requests
  PAYOUT_REQUESTS ||--o| PAYOUTS : executes
  PAYOUTS ||--|{ PAYOUT_ITEMS : settles
  PAYOUT_ITEMS }o--o| COMMISSIONS : "one active item each"
  PAYOUT_ITEMS }o--o| ROYALTIES : "one active item each"
  PAYOUT_REQUESTS { enum status
    text idempotency_key UK
    uuid reviewed_by "≠ requester" }
```

## 9. Privacy, consent, suppression, imports

```mermaid
erDiagram
  PRIVACY_NOTICES ||--o{ CONSENT_RECORDS : "shown version"
  EVENTS ||--o{ HOST_IMPORT_ATTESTATIONS : attested
  IMPORT_BATCHES ||--o| HOST_IMPORT_ATTESTATIONS : "requires"
  EVENTS ||--o{ IMPORT_BATCHES : imports
  IMPORT_BATCHES ||--|{ IMPORT_ROWS : stages
  IMPORT_ROWS }o--o| GUESTS : "commits to / duplicates"
  SUPPRESSION_ENTRIES }o..o{ SHARE_MESSAGES : "checked before send"
  RIGHTS_REQUESTS }o..o| USERS : "from"
```

## 10. Platform plumbing

```mermaid
erDiagram
  FEATURE_FLAGS ||--o{ FLAG_VERSIONS : "immutable rule sets"
  OUTBOX_EVENTS ||--o{ PROCESSED_EVENTS : "consumed (per consumer)"
  AUDIT_LOG }o..o{ USERS : "actor"
  SEO_PAGES ||--o{ SEO_PAGE_VERSIONS : history
```
