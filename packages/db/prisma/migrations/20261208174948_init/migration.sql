-- Migration 001 - P5-04 (card t_6d82ebc2). Baseline ruled in ADR-021.
-- Generated: prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script
--            (Prisma CLI 7.10.1; 139 CREATE TABLE, 140 CREATE TYPE).
-- Hand-edits, exactly the two ADR-021 allows:
--   1. CREATE EXTENSION IF NOT EXISTS citext; prepended - the generator emits CITEXT
--      columns and no CREATE EXTENSION.
--   2. The foundation access-control section appended at the end (roles, session-context
--      helpers, RLS on workspaces/memberships, grants; docs/database/sql/ledger_and_rls.draft.sql
--      section 6, ADR-021 point 3).
-- No other structural hand-edit. Migration history is a one-way door: never edit this file
-- after it is applied; later changes use expand/contract (Bible section 8) and must pass
-- scripts/check-destructive-migrations.mjs.
--
-- The four Better Auth tables (auth_session, auth_account, auth_verification,
-- auth_two_factor) are deliberately NOT created here: they arrive with the Better Auth CLI
-- in P5-08 (ADR-021 point 2).

CREATE EXTENSION IF NOT EXISTS citext;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TenantKind" AS ENUM ('PLATFORM', 'BUSINESS');

-- CreateEnum
CREATE TYPE "WorkspaceKind" AS ENUM ('PERSONAL', 'TEAM');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'PENDING_DELETION', 'DELETED');

-- CreateEnum
CREATE TYPE "WorkspaceRole" AS ENUM ('OWNER', 'CO_HOST', 'VIEWER');

-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'FINANCE', 'MARKETING', 'SUPPORT', 'TEMPLATE_DESIGNER');

-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TemplateVersionStatus" AS ENUM ('DRAFT', 'VALIDATING', 'QA', 'APPROVED', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "AssetKind" AS ENUM ('IMAGE', 'FONT', 'AUDIO', 'MODEL_GLB', 'PREVIEW_IMAGE', 'PREVIEW_VIDEO');

-- CreateEnum
CREATE TYPE "ProductKind" AS ENUM ('TEMPLATE_LICENSE', 'MEDIA_DOWNLOAD', 'BUNDLE');

-- CreateEnum
CREATE TYPE "PromotionSource" AS ENUM ('COUPON', 'PROMO', 'REFERRAL', 'INFLUENCER', 'CAMPAIGN', 'AUTOMATIC');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENT', 'FIXED');

-- CreateEnum
CREATE TYPE "PromotionStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'PAUSED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RedemptionStatus" AS ENUM ('RESERVED', 'CONSUMED', 'RELEASED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('DRAFT', 'PENDING_PAYMENT', 'PAID', 'PART_REFUNDED', 'REFUNDED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "EntitlementKind" AS ENUM ('TEMPLATE_LICENSE', 'GUEST_CAP', 'NO_WATERMARK', 'MEDIA_DOWNLOAD', 'PREMIUM_FEATURE');

-- CreateEnum
CREATE TYPE "EntitlementStatus" AS ENUM ('ACTIVE', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('RAZORPAY', 'CASHFREE', 'PAYU');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'PART_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "WebhookProcessingStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED', 'QUARANTINED');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'APPROVED', 'PROCESSING', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "LedgerOwnerType" AS ENUM ('PLATFORM', 'INFLUENCER');

-- CreateEnum
CREATE TYPE "LedgerSide" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "JournalType" AS ENUM ('ORDER_CAPTURE', 'REFUND', 'GATEWAY_FEE', 'COMMISSION_ACCRUAL', 'COMMISSION_REVERSAL', 'PAYOUT', 'TDS', 'SETTLEMENT', 'ADJUSTMENT', 'INFLUENCER_BONUS_ACCRUAL', 'PAYOUT_TRANSFER_FEE');

-- CreateEnum
CREATE TYPE "TaxonomyStatus" AS ENUM ('ACTIVE', 'RETIRED');

-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ENDED', 'ARCHIVED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "GuestStatus" AS ENUM ('ACTIVE', 'REMOVED');

-- CreateEnum
CREATE TYPE "GuestSource" AS ENUM ('MANUAL', 'CSV', 'XLSX', 'AI_IMPORT', 'OPEN_RSVP');

-- CreateEnum
CREATE TYPE "GuestGroupKind" AS ENUM ('HOUSEHOLD', 'CUSTOM');

-- CreateEnum
CREATE TYPE "LinkKind" AS ENUM ('GUEST', 'GROUP', 'PUBLIC');

-- CreateEnum
CREATE TYPE "LinkStatus" AS ENUM ('ACTIVE', 'REVOKED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "LinkEventType" AS ENUM ('CREATED', 'SHARED', 'DELIVERED', 'OPENED_FIRST', 'OPENED', 'RSVP_SUBMITTED', 'REVOKED', 'EXPIRED_OPEN', 'PREVIEW_FETCHED');

-- CreateEnum
CREATE TYPE "RsvpResponse" AS ENUM ('ATTENDING', 'DECLINED', 'MAYBE');

-- CreateEnum
CREATE TYPE "ModerationVisibility" AS ENUM ('PENDING', 'APPROVED', 'HIDDEN', 'REMOVED');

-- CreateEnum
CREATE TYPE "Channel" AS ENUM ('WHATSAPP', 'SMS', 'EMAIL', 'SHARE_SHEET', 'COPY_LINK', 'QR', 'INSTAGRAM_DM', 'MESSENGER');

-- CreateEnum
CREATE TYPE "ShareMode" AS ENUM ('ASSISTED', 'API');

-- CreateEnum
CREATE TYPE "ShareMessageStatus" AS ENUM ('QUEUED', 'OPENED_IN_APP', 'HOST_MARKED_SENT', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SUPPRESSED');

-- CreateEnum
CREATE TYPE "MessageCategory" AS ENUM ('UTILITY', 'MARKETING', 'AUTHENTICATION', 'TRANSACTIONAL');

-- CreateEnum
CREATE TYPE "SuppressionReason" AS ENUM ('BOUNCE', 'COMPLAINT', 'ADMIN');

-- CreateEnum
CREATE TYPE "NoticeAudience" AS ENUM ('HOST', 'GUEST', 'INFLUENCER', 'UPLOADER', 'VISITOR');

-- CreateEnum
CREATE TYPE "ConsentSubjectKind" AS ENUM ('USER', 'GUEST', 'VISITOR', 'INFLUENCER');

-- CreateEnum
CREATE TYPE "ConsentPurpose" AS ENUM ('ACCOUNT', 'EVENT_DELIVERY', 'ANALYTICS', 'MARKETING', 'AI_PROCESSING', 'GALLERY_UPLOAD', 'PLATFORM_WHATSAPP', 'PARENTAL_CONSENT_CHILD', 'THANK_YOU_MESSAGE', 'ADS_PROFILING');

-- CreateEnum
CREATE TYPE "ConsentAction" AS ENUM ('GRANT', 'WITHDRAW');

-- CreateEnum
CREATE TYPE "ConsentSource" AS ENUM ('UI', 'CONSENT_MANAGER', 'HOST_ATTESTATION');

-- CreateEnum
CREATE TYPE "FlagType" AS ENUM ('BOOLEAN', 'VARIANT', 'NUMBER');

-- CreateEnum
CREATE TYPE "FlagVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "IdempotencyStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ImportSourceKind" AS ENUM ('CSV', 'XLSX', 'PDF', 'IMAGE', 'PASTE');

-- CreateEnum
CREATE TYPE "ImportBatchStatus" AS ENUM ('UPLOADED', 'PARSING', 'AI_PROCESSING', 'READY_FOR_REVIEW', 'COMMITTED', 'REJECTED', 'EXPIRED', 'FAILED', 'UNDONE');

-- CreateEnum
CREATE TYPE "ImportRowDecision" AS ENUM ('PENDING', 'ACCEPT', 'EDIT', 'SKIP', 'MERGE');

-- CreateEnum
CREATE TYPE "AnalyticsSource" AS ENUM ('CLIENT', 'SERVER');

-- CreateEnum
CREATE TYPE "ActorKind" AS ENUM ('USER', 'STAFF', 'GUEST_TOKEN', 'INFLUENCER', 'SYSTEM');

-- CreateEnum
CREATE TYPE "InviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "SettingValueType" AS ENUM ('BOOLEAN', 'INTEGER', 'STRING', 'JSON');

-- CreateEnum
CREATE TYPE "RuleStatus" AS ENUM ('DRAFT', 'ACTIVE', 'RETIRED');

-- CreateEnum
CREATE TYPE "GrowthStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ExperimentStatus" AS ENUM ('DRAFT', 'RUNNING', 'STOPPED', 'CONCLUDED');

-- CreateEnum
CREATE TYPE "PromoPageKind" AS ENUM ('POST_EVENT', 'CAMPAIGN');

-- CreateEnum
CREATE TYPE "PromoBlockKind" AS ENUM ('HERO', 'BENEFITS', 'OFFER', 'TEMPLATE_CAROUSEL', 'TESTIMONIAL', 'FAQ', 'CTA');

-- CreateEnum
CREATE TYPE "RewardCreditKind" AS ENUM ('GRANT', 'REDEEM', 'EXPIRE', 'REVERSE');

-- CreateEnum
CREATE TYPE "RiskSubjectType" AS ENUM ('USER', 'EVENT', 'INFLUENCER');

-- CreateEnum
CREATE TYPE "RiskSignalKind" AS ENUM ('ACCOUNT_AGE', 'LINK_VELOCITY', 'GUEST_VELOCITY', 'SENSITIVE_NAME', 'UPI_NAME_MISMATCH', 'EXTERNAL_LINK', 'CONTENT_REPORT', 'BOT_SCORE', 'SOFT_LIMIT', 'FRAUD_SIMILARITY');

-- CreateEnum
CREATE TYPE "RiskBand" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "RiskCaseStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'ACTIONED', 'DISMISSED', 'CLOSED');

-- CreateEnum
CREATE TYPE "RiskCaseAction" AS ENUM ('NONE', 'EVENT_SUSPENDED');

-- CreateEnum
CREATE TYPE "SoftLimitClass" AS ENUM ('BOT_SPEED', 'UNUSUAL_ACTIVITY');

-- CreateEnum
CREATE TYPE "SoftLimitAction" AS ENUM ('RAISE_SCORE', 'ALERT_ADMIN', 'RATE_LIMIT');

-- CreateEnum
CREATE TYPE "ScanKind" AS ENUM ('IMAGE_CLASSIFIER', 'CSAM_HASH');

-- CreateEnum
CREATE TYPE "ScanVerdict" AS ENUM ('PASS', 'REJECT', 'NEEDS_REVIEW', 'CSAM_MATCH', 'ERROR');

-- CreateEnum
CREATE TYPE "InfluencerVerificationStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'AUTO_APPROVED', 'MISMATCH', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PayoutDestinationKind" AS ENUM ('BANK_ACCOUNT', 'UPI');

-- CreateEnum
CREATE TYPE "VerificationCheckKind" AS ENUM ('PAN_VALIDITY', 'PAN_NAME', 'BANK_ACCOUNT_NAME', 'UPI_NAME', 'PAN_BANK_NAME_MATCH', 'DUPLICATE_PAN', 'DUPLICATE_DESTINATION', 'SELF_REFERRAL', 'FRAUD_SCREEN');

-- CreateEnum
CREATE TYPE "CheckResult" AS ENUM ('PASS', 'FAIL', 'INCONCLUSIVE', 'ERROR');

-- CreateEnum
CREATE TYPE "CollabCampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'ENDED');

-- CreateEnum
CREATE TYPE "CollabSubmissionStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'REWARDED', 'REVERSED');

-- CreateEnum
CREATE TYPE "PayoutMethod" AS ENUM ('UPI', 'IMPS', 'NEFT');

-- CreateEnum
CREATE TYPE "FeeBearer" AS ENUM ('PAYEE', 'PLATFORM');

-- CreateEnum
CREATE TYPE "LanguageStatus" AS ENUM ('ACTIVE', 'HIDDEN', 'RETIRED');

-- CreateEnum
CREATE TYPE "TextDirection" AS ENUM ('LTR', 'RTL');

-- CreateEnum
CREATE TYPE "TranslationStatus" AS ENUM ('DRAFT', 'MACHINE', 'REVIEWED', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "TranslationOrigin" AS ENUM ('HUMAN', 'AI', 'IMPORT');

-- CreateEnum
CREATE TYPE "TransliterationMethod" AS ENUM ('AI', 'DICTIONARY', 'HOST_OVERRIDE');

-- CreateEnum
CREATE TYPE "MusicTrackStatus" AS ENUM ('PENDING_CHECK', 'APPROVED', 'BLOCKED', 'RETIRED');

-- CreateEnum
CREATE TYPE "EventMusicSource" AS ENUM ('TEMPLATE_DEFAULT', 'HOST_CHOICE', 'NONE');

-- CreateEnum
CREATE TYPE "ReminderKind" AS ENUM ('RSVP_REMINDER', 'EVENT_REMINDER');

-- CreateEnum
CREATE TYPE "ReminderAudience" AS ENUM ('NOT_RESPONDED', 'MAYBE', 'ATTENDING', 'ALL_INVITED');

-- CreateEnum
CREATE TYPE "ReminderDelivery" AS ENUM ('TAP_QUEUE', 'EMAIL_AUTO');

-- CreateEnum
CREATE TYPE "ReminderStatus" AS ENUM ('SCHEDULED', 'RUNNING', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ThankYouTrigger" AS ENUM ('SHAGUN_DECLARED', 'PHOTO_UPLOADED', 'BLESSING', 'SOCIAL_INTERACTION');

-- CreateEnum
CREATE TYPE "ThankYouChannel" AS ENUM ('ON_PAGE', 'EMAIL', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "DispatchStatus" AS ENUM ('PENDING', 'SHOWN', 'SENT', 'DELIVERED', 'FAILED', 'SKIPPED_NO_CONSENT');

-- CreateEnum
CREATE TYPE "ProviderRole" AS ENUM ('PRIMARY', 'SECONDARY', 'OPTIONAL');

-- CreateEnum
CREATE TYPE "ProviderState" AS ENUM ('ACTIVE', 'WARM_STANDBY', 'DISABLED', 'KILLED');

-- CreateEnum
CREATE TYPE "RoutingPurpose" AS ENUM ('CHECKOUT', 'PAYOUT');

-- CreateEnum
CREATE TYPE "PaymentMethodClass" AS ENUM ('UPI', 'CARD', 'NETBANKING', 'WALLET', 'ANY');

-- CreateEnum
CREATE TYPE "ProviderHealthStatus" AS ENUM ('HEALTHY', 'DEGRADED', 'DOWN');

-- CreateEnum
CREATE TYPE "HealthSource" AS ENUM ('SYNTHETIC_PROBE', 'LIVE_TRAFFIC', 'PROVIDER_STATUS');

-- CreateEnum
CREATE TYPE "ShagunConfirmation" AS ENUM ('UNCONFIRMED', 'RECEIVED', 'NOT_RECEIVED');

-- CreateEnum
CREATE TYPE "HostUpiPayeeStatus" AS ENUM ('PENDING_VERIFICATION', 'COOLING', 'ACTIVE', 'SUPERSEDED', 'DISABLED');

-- CreateEnum
CREATE TYPE "PriceScopeKind" AS ENUM ('REGION', 'LANGUAGE');

-- CreateEnum
CREATE TYPE "TemplateQaRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'PASSED', 'FAILED', 'ERROR');

-- CreateEnum
CREATE TYPE "QaSeverity" AS ENUM ('BLOCKER', 'MAJOR', 'MINOR', 'INFO');

-- CreateEnum
CREATE TYPE "UploaderKind" AS ENUM ('GUEST', 'HOST', 'CO_HOST');

-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('IMAGE', 'VIDEO');

-- CreateEnum
CREATE TYPE "MediaItemStatus" AS ENUM ('UPLOADING', 'QUARANTINED', 'PROCESSING', 'READY', 'FAILED', 'REJECTED_SCAN');

-- CreateEnum
CREATE TYPE "MediaModerationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REMOVED', 'HIDDEN_REPORTED');

-- CreateEnum
CREATE TYPE "MediaDerivativeKind" AS ENUM ('THUMBNAIL', 'PREVIEW_WATERMARKED', 'RESPONSIVE', 'HLS', 'POSTER');

-- CreateEnum
CREATE TYPE "MediaModerationActionKind" AS ENUM ('APPROVE', 'REJECT', 'HIDE', 'UNHIDE', 'REMOVE', 'RESTORE');

-- CreateEnum
CREATE TYPE "MediaAccessAction" AS ENUM ('VIEW_SIGNED', 'DOWNLOAD_SIGNED');

-- CreateEnum
CREATE TYPE "DownloadScope" AS ENUM ('ALL_APPROVED', 'SELECTED');

-- CreateEnum
CREATE TYPE "DownloadPurchaseStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'EXPORTING', 'READY', 'EXPIRED', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ReportTargetType" AS ENUM ('MEDIA', 'BLESSING', 'INVITATION');

-- CreateEnum
CREATE TYPE "ReporterKind" AS ENUM ('GUEST_TOKEN', 'USER', 'STAFF', 'ANONYMOUS', 'AUTHORITY');

-- CreateEnum
CREATE TYPE "ReportCategory" AS ENUM ('CSAM', 'NCII', 'ABUSE', 'COPYRIGHT', 'SPAM', 'LEGAL_ORDER', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'TRIAGED', 'ACTIONED', 'REJECTED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "TakedownActionKind" AS ENUM ('HIDE', 'REMOVE', 'RESTORE', 'BLOCK_UPLOADER');

-- CreateEnum
CREATE TYPE "TakedownBasis" AS ENUM ('REPORT', 'GOVT_ORDER', 'COURT_ORDER', 'PROACTIVE_SCAN');

-- CreateEnum
CREATE TYPE "InfluencerStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ReferralLinkStatus" AS ENUM ('ACTIVE', 'PAUSED', 'RETIRED');

-- CreateEnum
CREATE TYPE "AttributionModel" AS ENUM ('LAST_TOUCH');

-- CreateEnum
CREATE TYPE "TouchType" AS ENUM ('CLICK', 'CODE');

-- CreateEnum
CREATE TYPE "AgreementScope" AS ENUM ('PLATFORM_DEFAULT', 'INFLUENCER_DEFAULT', 'TEMPLATE', 'CAMPAIGN');

-- CreateEnum
CREATE TYPE "CommissionBase" AS ENUM ('NET_EX_TAX');

-- CreateEnum
CREATE TYPE "CommissionStatus" AS ENUM ('PENDING', 'APPROVED', 'PAYABLE', 'PAID', 'REVERSED', 'HELD');

-- CreateEnum
CREATE TYPE "CommissionAdjustmentKind" AS ENUM ('REFUND_CLAWBACK', 'CHARGEBACK', 'MANUAL');

-- CreateEnum
CREATE TYPE "TdsTiming" AS ENUM ('ON_CREDIT', 'ON_PAYMENT');

-- CreateEnum
CREATE TYPE "PayeeKind" AS ENUM ('INFLUENCER');

-- CreateEnum
CREATE TYPE "PayeeStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "PayoutMode" AS ENUM ('AUTO', 'MANUAL');

-- CreateEnum
CREATE TYPE "PayoutRequestStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'PROCESSING', 'PAID', 'FAILED');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('INITIATED', 'PROCESSING', 'PAID', 'FAILED', 'REVERSED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'WEB_PUSH', 'WHATSAPP', 'SMS');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SUPPRESSED');

-- CreateEnum
CREATE TYPE "RightsRequestType" AS ENUM ('ACCESS', 'CORRECTION', 'ERASURE', 'NOMINATION', 'GRIEVANCE', 'WITHDRAW');

-- CreateEnum
CREATE TYPE "RightsRequestStatus" AS ENUM ('RECEIVED', 'IDENTITY_PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "RetentionRunStatus" AS ENUM ('RUNNING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "ReconciliationRunStatus" AS ENUM ('RUNNING', 'MATCHED', 'MISMATCHED', 'RESOLVED', 'FAILED');

-- CreateEnum
CREATE TYPE "ReconciliationItemKind" AS ENUM ('MISSING_IN_LEDGER', 'MISSING_AT_PROVIDER', 'AMOUNT_MISMATCH', 'FEE_MISMATCH', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "ReconciliationResolution" AS ENUM ('PENDING', 'ADJUSTED', 'PROVIDER_CORRECTED', 'WRITTEN_OFF', 'IGNORED');

-- CreateEnum
CREATE TYPE "SeoPageStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SupportCaseStatus" AS ENUM ('OPEN', 'PENDING', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "tenants" (
    "id" UUID NOT NULL,
    "slug" CITEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "TenantKind" NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "branding" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspaces" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "kind" "WorkspaceKind" NOT NULL,
    "name" TEXT NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "email" CITEXT NOT NULL,
    "email_verified_at" TIMESTAMPTZ(6),
    "phone_e164" TEXT,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'en-IN',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "pseudonymised_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "WorkspaceRole" NOT NULL,
    "event_id" UUID,
    "permissions" TEXT[],
    "invited_by" UUID,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_invites" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "invitee_email" CITEXT NOT NULL,
    "role" "WorkspaceRole" NOT NULL DEFAULT 'CO_HOST',
    "permissions" TEXT[],
    "token_hash" BYTEA NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "InviteStatus" NOT NULL DEFAULT 'PENDING',
    "invited_by" UUID NOT NULL,
    "accepted_by_user_id" UUID,
    "accepted_at" TIMESTAMPTZ(6),
    "revoked_by" UUID,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membership_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_role_grants" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "StaffRole" NOT NULL,
    "granted_by" UUID NOT NULL,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),
    "reason" TEXT NOT NULL,

    CONSTRAINT "staff_role_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_categories" (
    "id" UUID NOT NULL,
    "slug" CITEXT NOT NULL,
    "name_i18n" JSONB NOT NULL,
    "parent_id" UUID,
    "event_type_id" UUID,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "status" "TaxonomyStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "template_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "templates" (
    "id" UUID NOT NULL,
    "slug" CITEXT NOT NULL,
    "status" "TemplateStatus" NOT NULL DEFAULT 'DRAFT',
    "current_version_id" UUID,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "featured_rank" INTEGER,
    "editorial_pick" BOOLEAN NOT NULL DEFAULT false,
    "trending_score" INTEGER,
    "trending_computed_at" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_category_links" (
    "template_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,

    CONSTRAINT "template_category_links_pkey" PRIMARY KEY ("template_id","category_id")
);

-- CreateTable
CREATE TABLE "template_versions" (
    "id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "semver" TEXT NOT NULL,
    "status" "TemplateVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "manifest" JSONB NOT NULL,
    "data_schema" JSONB NOT NULL,
    "languages" TEXT[],
    "styles" TEXT[],
    "tiers" TEXT[],
    "perf_budget" JSONB NOT NULL,
    "content_hash" TEXT NOT NULL,
    "patch_compatible" BOOLEAN NOT NULL DEFAULT false,
    "approved_by" UUID,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "template_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_assets" (
    "id" UUID NOT NULL,
    "template_version_id" UUID NOT NULL,
    "kind" "AssetKind" NOT NULL,
    "storage_key" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "bytes" BIGINT NOT NULL,
    "mime" TEXT NOT NULL,
    "license_id" UUID,

    CONSTRAINT "template_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "licenses" (
    "id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "terms_url" TEXT NOT NULL,
    "allowed_use" TEXT NOT NULL,
    "attribution" TEXT,
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "licenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "kind" "ProductKind" NOT NULL,
    "template_id" UUID,
    "entitlement_code" TEXT,
    "sac_code" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_prices" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "version" INTEGER NOT NULL,
    "base_paise" BIGINT NOT NULL,
    "sale_paise" BIGINT,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_to" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_rules_gst" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "section_ref" TEXT NOT NULL,
    "rate_bps" INTEGER NOT NULL,
    "sac_code" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_to" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_rules_gst_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6),
    "owner_user_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "source" "PromotionSource" NOT NULL,
    "discount_type" "DiscountType" NOT NULL,
    "value_bps" INTEGER,
    "value_paise" BIGINT,
    "max_discount_paise" BIGINT,
    "min_order_paise" BIGINT,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6),
    "global_limit" INTEGER,
    "per_user_limit" INTEGER,
    "first_purchase_only" BOOLEAN NOT NULL DEFAULT false,
    "campaign_id" UUID,
    "influencer_id" UUID,
    "status" "PromotionStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotion_scopes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "promotion_id" UUID NOT NULL,
    "template_id" UUID,
    "category_id" UUID,

    CONSTRAINT "promotion_scopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotion_usage" (
    "promotion_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reserved_count" INTEGER NOT NULL DEFAULT 0,
    "consumed_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "promotion_usage_pkey" PRIMARY KEY ("promotion_id")
);

-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "promotion_id" UUID NOT NULL,
    "code" CITEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "redemptions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "promotion_id" UUID NOT NULL,
    "coupon_id" UUID,
    "user_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "status" "RedemptionStatus" NOT NULL DEFAULT 'RESERVED',
    "reserved_until" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_id" UUID,
    "status" "OrderStatus" NOT NULL DEFAULT 'DRAFT',
    "currency" CHAR(3) NOT NULL,
    "subtotal_paise" BIGINT NOT NULL,
    "discount_paise" BIGINT NOT NULL DEFAULT 0,
    "tax_paise" BIGINT NOT NULL DEFAULT 0,
    "total_paise" BIGINT NOT NULL,
    "quote_expires_at" TIMESTAMPTZ(6) NOT NULL,
    "attribution_id" UUID,
    "idempotency_key" TEXT NOT NULL,
    "buyer_state_code" CHAR(2),
    "buyer_gstin" TEXT,
    "paid_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "product_price_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_paise" BIGINT NOT NULL,
    "discount_paise" BIGINT NOT NULL DEFAULT 0,
    "tax_paise" BIGINT NOT NULL DEFAULT 0,
    "line_total_paise" BIGINT NOT NULL,
    "promotion_id" UUID,
    "tax_rule_gst_id" UUID,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "seller_gstin" TEXT NOT NULL,
    "buyer_state_code" CHAR(2) NOT NULL,
    "sac_code" TEXT NOT NULL,
    "taxable_paise" BIGINT NOT NULL,
    "cgst_paise" BIGINT NOT NULL DEFAULT 0,
    "sgst_paise" BIGINT NOT NULL DEFAULT 0,
    "igst_paise" BIGINT NOT NULL DEFAULT 0,
    "issued_at" TIMESTAMPTZ(6) NOT NULL,
    "pdf_storage_key" TEXT,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entitlements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "EntitlementKind" NOT NULL,
    "template_id" UUID,
    "purchased_template_version_id" UUID,
    "event_id" UUID,
    "limit_value" INTEGER,
    "source_order_item_id" UUID,
    "status" "EntitlementStatus" NOT NULL DEFAULT 'ACTIVE',
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6),
    "revoked_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "entitlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "provider_order_id" TEXT NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'CREATED',
    "captured_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_attempts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "provider_payment_id" TEXT NOT NULL,
    "method" TEXT,
    "status" TEXT NOT NULL,
    "error_code" TEXT,
    "error_description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "provider_event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "signature_valid" BOOLEAN NOT NULL,
    "payload" JSONB NOT NULL,
    "payload_sha256" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processing_status" "WebhookProcessingStatus" NOT NULL DEFAULT 'RECEIVED',
    "processed_at" TIMESTAMPTZ(6),
    "error" TEXT,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "provider_refund_id" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "requested_by" UUID NOT NULL,
    "approved_by" UUID,
    "processed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_accounts" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "owner_type" "LedgerOwnerType" NOT NULL,
    "owner_id" UUID,
    "currency" CHAR(3) NOT NULL,
    "normal_side" "LedgerSide" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_journals" (
    "id" UUID NOT NULL,
    "type" "JournalType" NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" UUID NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "posted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "memo" TEXT,
    "created_by" UUID,

    CONSTRAINT "ledger_journals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL,
    "journal_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "direction" "LedgerSide" NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_types" (
    "id" UUID NOT NULL,
    "slug" CITEXT NOT NULL,
    "name_i18n" JSONB NOT NULL,
    "parent_id" UUID,
    "default_features_minor" BOOLEAN NOT NULL DEFAULT false,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "status" "TaxonomyStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "slug" CITEXT NOT NULL,
    "title" TEXT NOT NULL,
    "event_type_id" UUID NOT NULL,
    "features_minor" BOOLEAN NOT NULL DEFAULT false,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6),
    "retention_anchor_at" TIMESTAMPTZ(6),
    "link_lifetime_override_hours" INTEGER,
    "status" "EventStatus" NOT NULL DEFAULT 'DRAFT',
    "language" TEXT NOT NULL DEFAULT 'en',
    "lock_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_slug_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "slug" CITEXT NOT NULL,
    "retired_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_slug_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venues" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "google_place_id" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "geo_source" TEXT,
    "geo_fetched_at" TIMESTAMPTZ(6),
    "maps_url" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "venues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ceremonies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6),
    "venue_id" UUID,
    "dress_code" TEXT,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "ceremonies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "entitlement_id" UUID,
    "published_version_id" UUID,
    "allow_rsvp" BOOLEAN NOT NULL DEFAULT true,
    "allow_blessings" BOOLEAN NOT NULL DEFAULT true,
    "allow_gifts" BOOLEAN NOT NULL DEFAULT false,
    "open_rsvp" BOOLEAN NOT NULL DEFAULT false,
    "rsvp_deadline" TIMESTAMPTZ(6),
    "passcode_hash" TEXT,
    "lock_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitation_drafts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "invitation_id" UUID NOT NULL,
    "base_version_id" UUID,
    "template_version_id" UUID NOT NULL,
    "content" JSONB NOT NULL,
    "lock_version" INTEGER NOT NULL DEFAULT 0,
    "updated_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invitation_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitation_versions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "invitation_id" UUID NOT NULL,
    "version_no" INTEGER NOT NULL,
    "template_version_id" UUID NOT NULL,
    "content" JSONB NOT NULL,
    "content_hash" TEXT NOT NULL,
    "published_by" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(6) NOT NULL,
    "restored_from_version_id" UUID,

    CONSTRAINT "invitation_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guest_groups" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "GuestGroupKind" NOT NULL DEFAULT 'CUSTOM',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guest_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "group_id" UUID,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT,
    "display_name" TEXT NOT NULL,
    "salutation" TEXT,
    "phone_e164" TEXT,
    "email" CITEXT,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "tags" TEXT[],
    "notes" TEXT,
    "status" "GuestStatus" NOT NULL DEFAULT 'ACTIVE',
    "source" "GuestSource" NOT NULL DEFAULT 'MANUAL',
    "import_batch_id" UUID,
    "minimised_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "guests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guest_ceremony_access" (
    "tenant_id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "ceremony_id" UUID NOT NULL,

    CONSTRAINT "guest_ceremony_access_pkey" PRIMARY KEY ("guest_id","ceremony_id")
);

-- CreateTable
CREATE TABLE "guest_links" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "guest_id" UUID,
    "group_id" UUID,
    "kind" "LinkKind" NOT NULL DEFAULT 'GUEST',
    "token_hash" BYTEA NOT NULL,
    "token_ciphertext" BYTEA,
    "token_key_id" TEXT,
    "pinned_invitation_version_id" UUID NOT NULL,
    "status" "LinkStatus" NOT NULL DEFAULT 'ACTIVE',
    "revoked_at" TIMESTAMPTZ(6),
    "revoked_reason" TEXT,
    "superseded_by_id" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guest_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "link_events" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "tenant_id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "guest_id" UUID,
    "type" "LinkEventType" NOT NULL,
    "channel" "Channel",
    "is_bot" BOOLEAN NOT NULL DEFAULT false,
    "meta" JSONB,

    CONSTRAINT "link_events_pkey" PRIMARY KEY ("occurred_at","id")
);

-- CreateTable
CREATE TABLE "guest_link_stats" (
    "link_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "first_opened_at" TIMESTAMPTZ(6),
    "last_opened_at" TIMESTAMPTZ(6),
    "open_count" INTEGER NOT NULL DEFAULT 0,
    "distinct_sessions_day" INTEGER NOT NULL DEFAULT 0,
    "distinct_sessions_date" DATE,

    CONSTRAINT "guest_link_stats_pkey" PRIMARY KEY ("link_id")
);

-- CreateTable
CREATE TABLE "rsvps" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "ceremony_id" UUID,
    "response" "RsvpResponse" NOT NULL,
    "message" TEXT,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "submitted_via_link_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rsvps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blessings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "guest_id" UUID,
    "author_display_name" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "ModerationVisibility" NOT NULL DEFAULT 'PENDING',
    "moderated_by" UUID,
    "moderated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "blessings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "channel" "Channel" NOT NULL,
    "name" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "category" "MessageCategory" NOT NULL,
    "provider_template_name" TEXT,
    "dlt_template_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "share_batches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "channel" "Channel" NOT NULL,
    "mode" "ShareMode" NOT NULL DEFAULT 'ASSISTED',
    "message_template_id" UUID,
    "host_attested_at" TIMESTAMPTZ(6) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "share_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "share_messages" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "guest_id" UUID,
    "link_id" UUID NOT NULL,
    "channel" "Channel" NOT NULL,
    "status" "ShareMessageStatus" NOT NULL DEFAULT 'QUEUED',
    "provider_message_id" TEXT,
    "error_code" TEXT,
    "sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "share_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppression_entries" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "contact_hash" BYTEA NOT NULL,
    "channel" "Channel",
    "scope_event_id" UUID,
    "reason" "SuppressionReason" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suppression_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "privacy_notices" (
    "id" UUID NOT NULL,
    "audience" "NoticeAudience" NOT NULL,
    "locale" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "published_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "privacy_notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_records" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "subject_kind" "ConsentSubjectKind" NOT NULL,
    "subject_ref_hash" BYTEA NOT NULL,
    "purpose" "ConsentPurpose" NOT NULL,
    "channel" "Channel",
    "action" "ConsentAction" NOT NULL,
    "notice_id" UUID,
    "source" "ConsentSource" NOT NULL,
    "consent_manager_ref" TEXT,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "host_import_attestations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "import_batch_id" UUID,
    "attestation_version" INTEGER NOT NULL,
    "attested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "host_import_attestations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "tenant_id" UUID,
    "actor_kind" "ActorKind" NOT NULL,
    "actor_id" UUID,
    "actor_role" TEXT,
    "action" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "resource_id" TEXT,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "request_id" TEXT,
    "ip_prefix_hash" BYTEA,
    "retention_class" TEXT NOT NULL,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("occurred_at","id")
);

-- CreateTable
CREATE TABLE "feature_flags" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "type" "FlagType" NOT NULL,
    "owner_module" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "default_value" JSONB NOT NULL,
    "published_version_id" UUID,
    "is_kill_switch" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flag_versions" (
    "id" UUID NOT NULL,
    "flag_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "rules" JSONB NOT NULL,
    "status" "FlagVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "published_by" UUID,
    "published_at" TIMESTAMPTZ(6),
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flag_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "aggregate_type" TEXT NOT NULL,
    "aggregate_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "event_version" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(6),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processed_events" (
    "consumer" TEXT NOT NULL,
    "event_id" UUID NOT NULL,
    "processed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "processed_events_pkey" PRIMARY KEY ("consumer","event_id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "request_sha256" TEXT NOT NULL,
    "status" "IdempotencyStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "response_status" INTEGER,
    "response_body" JSONB,
    "locked_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_batches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "source_kind" "ImportSourceKind" NOT NULL,
    "source_storage_key" TEXT,
    "source_deleted_at" TIMESTAMPTZ(6),
    "status" "ImportBatchStatus" NOT NULL DEFAULT 'UPLOADED',
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "ai_provider" TEXT,
    "ai_model" TEXT,
    "prompt_version" TEXT,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "committed_at" TIMESTAMPTZ(6),
    "undo_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_rows" (
    "id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "row_no" INTEGER NOT NULL,
    "raw" JSONB NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "phone_raw" TEXT,
    "phone_e164" TEXT,
    "email" TEXT,
    "group_name" TEXT,
    "ceremony_names" TEXT[],
    "field_confidence" JSONB,
    "issues" TEXT[],
    "duplicate_of_guest_id" UUID,
    "duplicate_of_row_id" UUID,
    "decision" "ImportRowDecision" NOT NULL DEFAULT 'PENDING',
    "committed_guest_id" UUID,

    CONSTRAINT "import_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics_events" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name" TEXT NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "source" "AnalyticsSource" NOT NULL,
    "anon_id" TEXT,
    "user_id" UUID,
    "tenant_id" UUID,
    "session_id" TEXT,
    "props" JSONB NOT NULL,
    "consent_category" TEXT NOT NULL,
    "geo_country" CHAR(2),
    "geo_region" TEXT,
    "geo_city" TEXT,
    "device_class" TEXT,
    "ua_family" TEXT,

    CONSTRAINT "analytics_events_pkey" PRIMARY KEY ("occurred_at","id")
);

-- CreateTable
CREATE TABLE "platform_settings" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "owner_module" TEXT NOT NULL,
    "value_type" "SettingValueType" NOT NULL,
    "value" JSONB NOT NULL,
    "default_value" JSONB NOT NULL,
    "min_value" JSONB,
    "max_value" JSONB,
    "legal_basis" TEXT,
    "requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "apply_delay_hours" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "description" TEXT NOT NULL,
    "updated_by" UUID,
    "approved_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_setting_versions" (
    "id" UUID NOT NULL,
    "setting_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "value" JSONB NOT NULL,
    "effective_at" TIMESTAMPTZ(6) NOT NULL,
    "changed_by" UUID NOT NULL,
    "approved_by" UUID,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_setting_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "growth_hooks" (
    "id" UUID NOT NULL,
    "key" CITEXT NOT NULL,
    "placement" TEXT NOT NULL,
    "status" "GrowthStatus" NOT NULL DEFAULT 'DRAFT',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "audience_rules" JSONB,
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "social_proof_metric" TEXT,
    "offer_promotion_id" UUID,
    "host_reward_paise" BIGINT,
    "host_reward_expiry_days" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "growth_hooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "growth_hook_variants" (
    "id" UUID NOT NULL,
    "hook_id" UUID NOT NULL,
    "language_code" TEXT NOT NULL,
    "variant_key" TEXT NOT NULL DEFAULT 'A',
    "copy" JSONB NOT NULL,
    "cta_path" TEXT,
    "asset_key" TEXT,
    "weight_bps" INTEGER NOT NULL DEFAULT 10000,
    "status" "GrowthStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "growth_hook_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "growth_experiments" (
    "id" UUID NOT NULL,
    "key" CITEXT NOT NULL,
    "hook_id" UUID,
    "promo_page_id" UUID,
    "name" TEXT NOT NULL,
    "status" "ExperimentStatus" NOT NULL DEFAULT 'DRAFT',
    "allocation" JSONB NOT NULL,
    "primary_metric" TEXT NOT NULL,
    "flag_key" TEXT,
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "winner_variant_key" TEXT,
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "growth_experiments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promo_pages" (
    "id" UUID NOT NULL,
    "key" CITEXT NOT NULL,
    "kind" "PromoPageKind" NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "audience_rules" JSONB,
    "status" "GrowthStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "published_at" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "promo_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promo_page_blocks" (
    "id" UUID NOT NULL,
    "promo_page_id" UUID NOT NULL,
    "language_code" TEXT NOT NULL,
    "variant_key" TEXT NOT NULL DEFAULT 'A',
    "sort" INTEGER NOT NULL,
    "kind" "PromoBlockKind" NOT NULL,
    "content" JSONB NOT NULL,
    "promotion_id" UUID,
    "status" "GrowthStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "promo_page_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "host_reward_credits" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "RewardCreditKind" NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "source_hook_id" UUID,
    "source_event_id" UUID,
    "source_order_id" UUID,
    "redeemed_order_id" UUID,
    "reverses_credit_id" UUID,
    "expires_at" TIMESTAMPTZ(6),
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "host_reward_credits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_signals" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "subject_type" "RiskSubjectType" NOT NULL,
    "subject_id" UUID NOT NULL,
    "kind" "RiskSignalKind" NOT NULL,
    "weight" INTEGER NOT NULL,
    "rule_key" TEXT,
    "rule_version" INTEGER,
    "evidence" JSONB NOT NULL,
    "observed_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_signals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_scores" (
    "subject_type" "RiskSubjectType" NOT NULL,
    "subject_id" UUID NOT NULL,
    "tenant_id" UUID,
    "score" INTEGER NOT NULL,
    "band" "RiskBand" NOT NULL,
    "model_version" TEXT NOT NULL,
    "top_signal_ids" UUID[],
    "computed_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "risk_scores_pkey" PRIMARY KEY ("subject_type","subject_id")
);

-- CreateTable
CREATE TABLE "risk_cases" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "subject_type" "RiskSubjectType" NOT NULL,
    "subject_id" UUID NOT NULL,
    "event_id" UUID,
    "status" "RiskCaseStatus" NOT NULL DEFAULT 'OPEN',
    "opened_reason" TEXT NOT NULL,
    "score_at_open" INTEGER NOT NULL,
    "band_at_open" "RiskBand" NOT NULL,
    "assigned_to" UUID,
    "action" "RiskCaseAction" NOT NULL DEFAULT 'NONE',
    "action_by" UUID,
    "action_at" TIMESTAMPTZ(6),
    "suspension_command_id" UUID,
    "resolution" TEXT,
    "closed_by" UUID,
    "closed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "risk_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_case_notes" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_case_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "soft_limit_rules" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "rule_class" "SoftLimitClass" NOT NULL,
    "metric" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "window_seconds" INTEGER NOT NULL,
    "threshold" INTEGER NOT NULL,
    "action" "SoftLimitAction" NOT NULL,
    "score_delta" INTEGER NOT NULL DEFAULT 0,
    "applies_to_account_age_days" INTEGER,
    "status" "RuleStatus" NOT NULL DEFAULT 'DRAFT',
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_to" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "soft_limit_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_scans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "media_item_id" UUID NOT NULL,
    "scanner" "ScanKind" NOT NULL,
    "provider" TEXT NOT NULL,
    "model_version" TEXT NOT NULL,
    "hash_list_version" TEXT,
    "verdict" "ScanVerdict" NOT NULL,
    "category_scores" JSONB,
    "latency_ms" INTEGER NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "scanned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_scans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "influencer_social_profiles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "influencer_id" UUID NOT NULL,
    "platform" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "handle_normalised" CITEXT NOT NULL,
    "url" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "declared_followers" INTEGER,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "influencer_social_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "influencer_verifications" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "influencer_id" UUID NOT NULL,
    "attempt_no" INTEGER NOT NULL,
    "status" "InfluencerVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "trigger" TEXT NOT NULL,
    "pan_hash" BYTEA NOT NULL,
    "pan_masked" TEXT NOT NULL,
    "pan_ciphertext" BYTEA NOT NULL,
    "pan_key_id" TEXT NOT NULL,
    "pan_name" TEXT,
    "destination_kind" "PayoutDestinationKind" NOT NULL,
    "destination_token" TEXT NOT NULL,
    "destination_provider" "PaymentProvider" NOT NULL,
    "destination_hash" BYTEA NOT NULL,
    "destination_masked" TEXT NOT NULL,
    "account_holder_name" TEXT,
    "name_match_score_bps" INTEGER,
    "mismatch_reasons" TEXT[],
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_note" TEXT,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "influencer_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_evidence" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "verification_id" UUID NOT NULL,
    "check_kind" "VerificationCheckKind" NOT NULL,
    "result" "CheckResult" NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_reference_id" TEXT,
    "evidence_ciphertext" BYTEA NOT NULL,
    "evidence_key_id" TEXT NOT NULL,
    "evidence_sha256" TEXT NOT NULL,
    "checked_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "verification_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collab_campaigns" (
    "id" UUID NOT NULL,
    "key" CITEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brief_i18n" JSONB NOT NULL,
    "target_platforms" TEXT[],
    "target_accounts" JSONB NOT NULL,
    "reward_paise" BIGINT NOT NULL DEFAULT 0,
    "max_submissions" INTEGER,
    "per_influencer_limit" INTEGER NOT NULL DEFAULT 1,
    "requires_disclosure" BOOLEAN NOT NULL DEFAULT true,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6),
    "status" "CollabCampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "collab_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collab_submissions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "influencer_id" UUID NOT NULL,
    "platform" TEXT NOT NULL,
    "post_url" TEXT NOT NULL,
    "disclosure_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "status" "CollabSubmissionStatus" NOT NULL DEFAULT 'SUBMITTED',
    "reward_paise" BIGINT NOT NULL,
    "journal_id" UUID,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "collab_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_fee_rules" (
    "id" UUID NOT NULL,
    "method" "PayoutMethod",
    "provider" "PaymentProvider",
    "scope_key" TEXT NOT NULL,
    "fee_paise" BIGINT NOT NULL,
    "bearer" "FeeBearer" NOT NULL DEFAULT 'PAYEE',
    "version" INTEGER NOT NULL,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_to" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_fee_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "languages" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name_english" TEXT NOT NULL,
    "name_native" TEXT NOT NULL,
    "script" TEXT NOT NULL,
    "direction" "TextDirection" NOT NULL DEFAULT 'LTR',
    "fallback_code" TEXT,
    "status" "LanguageStatus" NOT NULL DEFAULT 'HIDDEN',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "font_stack_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "languages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "translation_entries" (
    "id" UUID NOT NULL,
    "namespace" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "language_code" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "TranslationStatus" NOT NULL DEFAULT 'DRAFT',
    "origin" "TranslationOrigin" NOT NULL,
    "source_hash" TEXT NOT NULL,
    "created_by" UUID NOT NULL,
    "reviewed_by" UUID,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "translation_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "name_transliterations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "guest_id" UUID,
    "field_key" TEXT,
    "source_text" TEXT NOT NULL,
    "source_script" TEXT NOT NULL,
    "target_script" TEXT NOT NULL,
    "target_language_code" TEXT NOT NULL,
    "output_text" TEXT NOT NULL,
    "method" "TransliterationMethod" NOT NULL,
    "ai_model" TEXT,
    "confidence_bps" INTEGER,
    "overridden_by" UUID,
    "overridden_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "name_transliterations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "music_tracks" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "artist" TEXT,
    "duration_ms" INTEGER NOT NULL,
    "storage_key" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "bytes" BIGINT NOT NULL,
    "mime" TEXT NOT NULL,
    "license_id" UUID NOT NULL,
    "licence_evidence_key" TEXT NOT NULL,
    "licence_checked_at" TIMESTAMPTZ(6),
    "licence_check_result" TEXT,
    "status" "MusicTrackStatus" NOT NULL DEFAULT 'PENDING_CHECK',
    "mood_tags" TEXT[],
    "language_code" TEXT,
    "bpm" INTEGER,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "music_tracks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_music_defaults" (
    "template_version_id" UUID NOT NULL,
    "music_track_id" UUID NOT NULL,
    "start_offset_ms" INTEGER NOT NULL DEFAULT 0,
    "volume_bps" INTEGER NOT NULL DEFAULT 8000,
    "fade_in_ms" INTEGER NOT NULL DEFAULT 1500,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "template_music_defaults_pkey" PRIMARY KEY ("template_version_id")
);

-- CreateTable
CREATE TABLE "event_music" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "music_track_id" UUID,
    "source" "EventMusicSource" NOT NULL,
    "start_offset_ms" INTEGER NOT NULL DEFAULT 0,
    "volume_bps" INTEGER NOT NULL DEFAULT 8000,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "event_music_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reminder_schedules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "ceremony_id" UUID,
    "kind" "ReminderKind" NOT NULL,
    "audience" "ReminderAudience" NOT NULL,
    "delivery" "ReminderDelivery" NOT NULL,
    "message_template_id" UUID,
    "send_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "ReminderStatus" NOT NULL DEFAULT 'SCHEDULED',
    "last_run_at" TIMESTAMPTZ(6),
    "run_count" INTEGER NOT NULL DEFAULT 0,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reminder_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "thank_you_dispatches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "trigger" "ThankYouTrigger" NOT NULL,
    "channel" "ThankYouChannel" NOT NULL,
    "consent_record_id" UUID,
    "message_template_id" UUID,
    "status" "DispatchStatus" NOT NULL DEFAULT 'PENDING',
    "provider_message_id" TEXT,
    "sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "thank_you_dispatches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_configs" (
    "id" UUID NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "role" "ProviderRole" NOT NULL,
    "state" "ProviderState" NOT NULL DEFAULT 'DISABLED',
    "capabilities" TEXT[],
    "credentials_secret_ref" TEXT NOT NULL,
    "webhook_secret_ref" TEXT NOT NULL,
    "merchant_ref_masked" TEXT,
    "zero_fee_quote_ref" TEXT,
    "changed_by" UUID NOT NULL,
    "approved_by" UUID,
    "kill_switch_by" UUID,
    "kill_switch_at" TIMESTAMPTZ(6),
    "kill_switch_review_due_at" TIMESTAMPTZ(6),
    "kill_switch_reviewed_by" UUID,
    "kill_switch_reviewed_at" TIMESTAMPTZ(6),
    "reason" TEXT NOT NULL,
    "lock_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "provider_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routing_rules" (
    "id" UUID NOT NULL,
    "purpose" "RoutingPurpose" NOT NULL,
    "method" "PaymentMethodClass" NOT NULL,
    "priority" INTEGER NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "weight_bps" INTEGER NOT NULL DEFAULT 10000,
    "min_amount_paise" BIGINT,
    "max_amount_paise" BIGINT,
    "failover_enabled" BOOLEAN NOT NULL DEFAULT true,
    "status" "RuleStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_to" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "routing_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_health" (
    "provider" "PaymentProvider" NOT NULL,
    "method" "PaymentMethodClass" NOT NULL,
    "source" "HealthSource" NOT NULL,
    "window_start" TIMESTAMPTZ(6) NOT NULL,
    "window_seconds" INTEGER NOT NULL,
    "attempts" INTEGER NOT NULL,
    "successes" INTEGER NOT NULL,
    "error_rate_bps" INTEGER NOT NULL,
    "p95_latency_ms" INTEGER,
    "status" "ProviderHealthStatus" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_health_pkey" PRIMARY KEY ("provider","method","source","window_start")
);

-- CreateTable
CREATE TABLE "host_upi_payees" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "vpa_ciphertext" BYTEA NOT NULL,
    "vpa_key_id" TEXT NOT NULL,
    "vpa_hash" BYTEA NOT NULL,
    "vpa_masked" TEXT NOT NULL,
    "verified_payee_name" TEXT,
    "name_verified_at" TIMESTAMPTZ(6),
    "verification_provider" "PaymentProvider",
    "verification_ref" TEXT,
    "name_matches_host" BOOLEAN,
    "status" "HostUpiPayeeStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "step_up_auth_at" TIMESTAMPTZ(6) NOT NULL,
    "changed_at" TIMESTAMPTZ(6) NOT NULL,
    "cooling_until" TIMESTAMPTZ(6) NOT NULL,
    "alerts_sent_at" TIMESTAMPTZ(6),
    "previous_payee_id" UUID,
    "provider_linked_account_id" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "host_upi_payees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shagun_ledger" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "guest_id" UUID,
    "host_upi_payee_id" UUID NOT NULL,
    "sender_display_name" TEXT NOT NULL,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "show_name_publicly" BOOLEAN NOT NULL DEFAULT false,
    "show_message_publicly" BOOLEAN NOT NULL DEFAULT false,
    "message" TEXT,
    "declared_amount_paise" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "guest_upi_ref" TEXT,
    "declared_at" TIMESTAMPTZ(6) NOT NULL,
    "host_confirmation" "ShagunConfirmation" NOT NULL DEFAULT 'UNCONFIRMED',
    "host_confirmed_at" TIMESTAMPTZ(6),
    "host_confirmed_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "shagun_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_scopes" (
    "id" UUID NOT NULL,
    "kind" "PriceScopeKind" NOT NULL,
    "code" TEXT NOT NULL,
    "label" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_scopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scoped_prices" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "scope_id" UUID NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "version" INTEGER NOT NULL,
    "base_paise" BIGINT NOT NULL,
    "sale_paise" BIGINT,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_to" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scoped_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bundle_items" (
    "id" UUID NOT NULL,
    "bundle_product_id" UUID NOT NULL,
    "component_product_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "bundle_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_qa_runs" (
    "id" UUID NOT NULL,
    "template_version_id" UUID NOT NULL,
    "matrix" JSONB NOT NULL,
    "status" "TemplateQaRunStatus" NOT NULL DEFAULT 'QUEUED',
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "triggered_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "template_qa_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_qa_findings" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "check_type" TEXT NOT NULL,
    "context" JSONB NOT NULL,
    "severity" "QaSeverity" NOT NULL,
    "message" TEXT NOT NULL,
    "artifacts" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "template_qa_findings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "uploader_kind" "UploaderKind" NOT NULL,
    "uploader_guest_id" UUID,
    "uploader_user_id" UUID,
    "kind" "MediaKind" NOT NULL DEFAULT 'IMAGE',
    "status" "MediaItemStatus" NOT NULL DEFAULT 'UPLOADING',
    "moderation_status" "MediaModerationStatus" NOT NULL DEFAULT 'PENDING',
    "storage_key" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "mime" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "duration_ms" INTEGER,
    "sha256" TEXT NOT NULL,
    "phash" TEXT,
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "c2pa_manifest_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "media_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_derivatives" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "media_item_id" UUID NOT NULL,
    "kind" "MediaDerivativeKind" NOT NULL,
    "storage_key" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_derivatives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_moderation_actions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "media_item_id" UUID NOT NULL,
    "action" "MediaModerationActionKind" NOT NULL,
    "actor_kind" "ActorKind" NOT NULL,
    "actor_id" UUID,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_likes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "media_item_id" UUID NOT NULL,
    "liker_guest_id" UUID,
    "liker_user_id" UUID,
    "display_name_snapshot" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_likes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_access_log" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "media_item_id" UUID NOT NULL,
    "purchase_id" UUID,
    "viewer_ref_hash" BYTEA NOT NULL,
    "action" "MediaAccessAction" NOT NULL,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_prefix_hash" BYTEA,

    CONSTRAINT "media_access_log_pkey" PRIMARY KEY ("issued_at","id")
);

-- CreateTable
CREATE TABLE "media_download_purchases" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "buyer_user_id" UUID NOT NULL,
    "scope" "DownloadScope" NOT NULL,
    "item_count" INTEGER NOT NULL,
    "status" "DownloadPurchaseStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "export_storage_key" TEXT,
    "expires_at" TIMESTAMPTZ(6),
    "download_count" INTEGER NOT NULL DEFAULT 0,
    "download_limit" INTEGER,
    "exported_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "media_download_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_download_purchase_items" (
    "tenant_id" UUID NOT NULL,
    "purchase_id" UUID NOT NULL,
    "media_item_id" UUID NOT NULL,

    CONSTRAINT "media_download_purchase_items_pkey" PRIMARY KEY ("purchase_id","media_item_id")
);

-- CreateTable
CREATE TABLE "content_reports" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "target_type" "ReportTargetType" NOT NULL,
    "target_id" UUID NOT NULL,
    "reporter_kind" "ReporterKind" NOT NULL,
    "reporter_ref_hash" BYTEA,
    "category" "ReportCategory" NOT NULL,
    "details" TEXT,
    "sla_due_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "resolved_by" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "content_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "takedown_actions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "report_id" UUID,
    "target_type" "ReportTargetType" NOT NULL,
    "target_id" UUID NOT NULL,
    "action" "TakedownActionKind" NOT NULL,
    "basis" "TakedownBasis" NOT NULL,
    "order_ref" TEXT,
    "executed_by" UUID,
    "executed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sla_met" BOOLEAN,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "takedown_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "takedown_preservations" (
    "id" UUID NOT NULL,
    "takedown_action_id" UUID NOT NULL,
    "target_type" "ReportTargetType" NOT NULL,
    "target_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "preserved_until" TIMESTAMPTZ(6) NOT NULL,
    "legal_hold" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "takedown_preservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "influencers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "InfluencerStatus" NOT NULL DEFAULT 'ACTIVE',
    "verification_status" "InfluencerVerificationStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
    "tier_code" TEXT,
    "agreement_version" INTEGER,
    "agreement_accepted_at" TIMESTAMPTZ(6),
    "payee_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "influencers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_links" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "influencer_id" UUID NOT NULL,
    "code" CITEXT NOT NULL,
    "campaign_id" UUID,
    "template_id" UUID,
    "destination_path" TEXT NOT NULL DEFAULT '/',
    "status" "ReferralLinkStatus" NOT NULL DEFAULT 'ACTIVE',
    "valid_from" TIMESTAMPTZ(6),
    "valid_to" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "referral_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_clicks" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "referral_link_id" UUID NOT NULL,
    "anon_id" TEXT,
    "session_id" TEXT,
    "landing_path" TEXT NOT NULL,
    "utm" JSONB,
    "is_bot" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "referral_clicks_pkey" PRIMARY KEY ("occurred_at","id")
);

-- CreateTable
CREATE TABLE "attributions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "referral_link_id" UUID,
    "influencer_id" UUID NOT NULL,
    "model" "AttributionModel" NOT NULL DEFAULT 'LAST_TOUCH',
    "touch_type" "TouchType" NOT NULL,
    "touched_at" TIMESTAMPTZ(6) NOT NULL,
    "window_days" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_agreements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "influencer_id" UUID,
    "scope" "AgreementScope" NOT NULL,
    "template_id" UUID,
    "campaign_id" UUID,
    "version" INTEGER NOT NULL,
    "rate_bps" INTEGER,
    "flat_paise" BIGINT,
    "base" "CommissionBase" NOT NULL DEFAULT 'NET_EX_TAX',
    "hold_days" INTEGER NOT NULL,
    "cap_paise" BIGINT,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_to" TIMESTAMPTZ(6),
    "status" "RuleStatus" NOT NULL DEFAULT 'DRAFT',
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_agreements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commissions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "influencer_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "attribution_id" UUID NOT NULL,
    "agreement_id" UUID NOT NULL,
    "base_paise" BIGINT NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "CommissionStatus" NOT NULL DEFAULT 'PENDING',
    "eligible_at" TIMESTAMPTZ(6),
    "held_reason" TEXT,
    "accrual_journal_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_adjustments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "commission_id" UUID NOT NULL,
    "kind" "CommissionAdjustmentKind" NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "journal_id" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_rules_tds" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "section_ref" TEXT NOT NULL,
    "rate_bps" INTEGER NOT NULL,
    "rate_no_pan_bps" INTEGER NOT NULL,
    "threshold_paise" BIGINT NOT NULL,
    "timing" "TdsTiming" NOT NULL,
    "version" INTEGER NOT NULL,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_to" TIMESTAMPTZ(6),
    "created_by" UUID,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_rules_tds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payee_tds_ledger" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "payee_id" UUID NOT NULL,
    "financial_year" TEXT NOT NULL,
    "tds_rule_id" UUID NOT NULL,
    "cumulative_paise" BIGINT NOT NULL DEFAULT 0,
    "tds_deducted_paise" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payee_tds_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payees" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "kind" "PayeeKind" NOT NULL DEFAULT 'INFLUENCER',
    "user_id" UUID NOT NULL,
    "influencer_verification_id" UUID NOT NULL,
    "destination_kind" "PayoutDestinationKind" NOT NULL,
    "destination_token" TEXT NOT NULL,
    "tds_rule_code" TEXT NOT NULL,
    "status" "PayeeStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "payee_id" UUID NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "mode" "PayoutMode" NOT NULL,
    "status" "PayoutRequestStatus" NOT NULL DEFAULT 'REQUESTED',
    "idempotency_key" TEXT NOT NULL,
    "requested_by" UUID NOT NULL,
    "reviewed_by" UUID,
    "second_approver_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payout_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payouts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "payout_request_id" UUID NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "provider_payout_id" TEXT,
    "utr" TEXT,
    "status" "PayoutStatus" NOT NULL DEFAULT 'INITIATED',
    "currency" CHAR(3) NOT NULL,
    "gross_paise" BIGINT NOT NULL,
    "tds_paise" BIGINT NOT NULL,
    "transfer_fee_paise" BIGINT NOT NULL,
    "payout_fee_rule_id" UUID,
    "net_paise" BIGINT NOT NULL,
    "proof_bundle_key" TEXT,
    "proof_bundle_sha256" TEXT,
    "checks_passed_at" TIMESTAMPTZ(6),
    "processed_at" TIMESTAMPTZ(6),
    "failure_reason" TEXT,
    "journal_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "payout_id" UUID NOT NULL,
    "commission_id" UUID,
    "collab_submission_id" UUID,
    "amount_paise" BIGINT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "payload" JSONB NOT NULL,
    "dedupe_key" TEXT,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "sent_at" TIMESTAMPTZ(6),
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "endpoint_hash" BYTEA NOT NULL,
    "subscription_ciphertext" BYTEA NOT NULL,
    "key_id" TEXT NOT NULL,
    "ua_family" TEXT,
    "expires_at" TIMESTAMPTZ(6),
    "last_success_at" TIMESTAMPTZ(6),
    "failure_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rights_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "type" "RightsRequestType" NOT NULL,
    "requester_contact_hash" BYTEA NOT NULL,
    "user_id" UUID,
    "status" "RightsRequestStatus" NOT NULL DEFAULT 'RECEIVED',
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "target_at" TIMESTAMPTZ(6) NOT NULL,
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "identity_verified_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "handled_by" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rights_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retention_runs" (
    "id" UUID NOT NULL,
    "class" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),
    "counts" JSONB,
    "settings_snapshot" JSONB NOT NULL,
    "status" "RetentionRunStatus" NOT NULL DEFAULT 'RUNNING',
    "error" TEXT,

    CONSTRAINT "retention_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_notes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "refund_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "seller_gstin" TEXT NOT NULL,
    "buyer_state_code" CHAR(2) NOT NULL,
    "sac_code" TEXT NOT NULL,
    "taxable_paise" BIGINT NOT NULL,
    "cgst_paise" BIGINT NOT NULL DEFAULT 0,
    "sgst_paise" BIGINT NOT NULL DEFAULT 0,
    "igst_paise" BIGINT NOT NULL DEFAULT 0,
    "issued_at" TIMESTAMPTZ(6) NOT NULL,
    "pdf_storage_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_daily_balances" (
    "account_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "debit_paise" BIGINT NOT NULL DEFAULT 0,
    "credit_paise" BIGINT NOT NULL DEFAULT 0,
    "computed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_daily_balances_pkey" PRIMARY KEY ("account_id","date")
);

-- CreateTable
CREATE TABLE "reconciliation_runs" (
    "id" UUID NOT NULL,
    "run_date" DATE NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "status" "ReconciliationRunStatus" NOT NULL DEFAULT 'RUNNING',
    "report_storage_key" TEXT,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),
    "matched_count" INTEGER NOT NULL DEFAULT 0,
    "mismatch_count" INTEGER NOT NULL DEFAULT 0,
    "started_by" UUID,

    CONSTRAINT "reconciliation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reconciliation_items" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "provider_ref" TEXT NOT NULL,
    "kind" "ReconciliationItemKind" NOT NULL,
    "expected_paise" BIGINT,
    "actual_paise" BIGINT,
    "payment_id" UUID,
    "refund_id" UUID,
    "payout_id" UUID,
    "resolution" "ReconciliationResolution" NOT NULL DEFAULT 'PENDING',
    "resolved_by" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reconciliation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "user_id" UUID,
    "event_id" UUID,
    "feature" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "cost_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seo_pages" (
    "id" UUID NOT NULL,
    "path" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "canonical" TEXT,
    "robots" TEXT,
    "og" JSONB,
    "structured_data" JSONB,
    "published_version_id" UUID,
    "status" "SeoPageStatus" NOT NULL DEFAULT 'DRAFT',
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "seo_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seo_page_versions" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "canonical" TEXT,
    "robots" TEXT,
    "og" JSONB,
    "structured_data" JSONB,
    "status" "SeoPageStatus" NOT NULL DEFAULT 'DRAFT',
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seo_page_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "redirects" (
    "id" UUID NOT NULL,
    "from_path" TEXT NOT NULL,
    "to_path" TEXT NOT NULL,
    "status_code" INTEGER NOT NULL DEFAULT 301,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "redirects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "search_console_snapshots" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'google_search_console',
    "query" TEXT NOT NULL,
    "page" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL,
    "impressions" INTEGER NOT NULL,
    "ctr_bps" INTEGER NOT NULL,
    "position_x100" INTEGER NOT NULL,
    "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_console_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_case_links" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" TEXT,
    "external_ref" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "SupportCaseStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "support_case_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

-- CreateIndex
CREATE INDEX "workspaces_tenant_id_owner_user_id_idx" ON "workspaces"("tenant_id", "owner_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_tenant_id_id_key" ON "workspaces"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_e164_key" ON "users"("phone_e164");

-- CreateIndex
CREATE INDEX "memberships_workspace_id_user_id_idx" ON "memberships"("workspace_id", "user_id");

-- CreateIndex
CREATE INDEX "memberships_event_id_idx" ON "memberships"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_invites_token_hash_key" ON "membership_invites"("token_hash");

-- CreateIndex
CREATE INDEX "membership_invites_event_id_status_idx" ON "membership_invites"("event_id", "status");

-- CreateIndex
CREATE INDEX "membership_invites_expires_at_idx" ON "membership_invites"("expires_at");

-- CreateIndex
CREATE INDEX "staff_role_grants_user_id_idx" ON "staff_role_grants"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "template_categories_slug_key" ON "template_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "templates_slug_key" ON "templates"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "templates_current_version_id_key" ON "templates"("current_version_id");

-- CreateIndex
CREATE INDEX "templates_status_featured_rank_idx" ON "templates"("status", "featured_rank");

-- CreateIndex
CREATE UNIQUE INDEX "template_versions_template_id_semver_key" ON "template_versions"("template_id", "semver");

-- CreateIndex
CREATE UNIQUE INDEX "template_assets_template_version_id_storage_key_key" ON "template_assets"("template_version_id", "storage_key");

-- CreateIndex
CREATE INDEX "licenses_expires_at_idx" ON "licenses"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "products_template_id_key" ON "products"("template_id");

-- CreateIndex
CREATE INDEX "product_prices_product_id_currency_valid_from_idx" ON "product_prices"("product_id", "currency", "valid_from");

-- CreateIndex
CREATE UNIQUE INDEX "product_prices_product_id_currency_version_key" ON "product_prices"("product_id", "currency", "version");

-- CreateIndex
CREATE UNIQUE INDEX "tax_rules_gst_code_version_key" ON "tax_rules_gst"("code", "version");

-- CreateIndex
CREATE INDEX "promotions_tenant_id_status_starts_at_idx" ON "promotions"("tenant_id", "status", "starts_at");

-- CreateIndex
CREATE INDEX "promotion_scopes_promotion_id_idx" ON "promotion_scopes"("promotion_id");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "redemptions_promotion_id_user_id_status_idx" ON "redemptions"("promotion_id", "user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "redemptions_promotion_id_order_id_key" ON "redemptions"("promotion_id", "order_id");

-- CreateIndex
CREATE INDEX "orders_tenant_id_user_id_created_at_idx" ON "orders"("tenant_id", "user_id", "created_at");

-- CreateIndex
CREATE INDEX "orders_status_quote_expires_at_idx" ON "orders"("status", "quote_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_tenant_id_id_key" ON "orders"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_user_id_idempotency_key_key" ON "orders"("user_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_order_id_key" ON "invoices"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_number_key" ON "invoices"("number");

-- CreateIndex
CREATE UNIQUE INDEX "entitlements_source_order_item_id_key" ON "entitlements"("source_order_item_id");

-- CreateIndex
CREATE INDEX "entitlements_tenant_id_workspace_id_kind_status_idx" ON "entitlements"("tenant_id", "workspace_id", "kind", "status");

-- CreateIndex
CREATE INDEX "payments_tenant_id_order_id_idx" ON "payments"("tenant_id", "order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_provider_order_id_key" ON "payments"("provider", "provider_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_provider_payment_id_key" ON "payment_attempts"("provider_payment_id");

-- CreateIndex
CREATE INDEX "payment_attempts_tenant_id_payment_id_idx" ON "payment_attempts"("tenant_id", "payment_id");

-- CreateIndex
CREATE INDEX "webhook_events_processing_status_received_at_idx" ON "webhook_events"("processing_status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_provider_event_id_key" ON "webhook_events"("provider", "provider_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_provider_refund_id_key" ON "refunds"("provider_refund_id");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_idempotency_key_key" ON "refunds"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_journals_idempotency_key_key" ON "ledger_journals"("idempotency_key");

-- CreateIndex
CREATE INDEX "ledger_journals_source_type_source_id_idx" ON "ledger_journals"("source_type", "source_id");

-- CreateIndex
CREATE INDEX "ledger_entries_account_id_journal_id_idx" ON "ledger_entries"("account_id", "journal_id");

-- CreateIndex
CREATE INDEX "ledger_entries_journal_id_idx" ON "ledger_entries"("journal_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_types_slug_key" ON "event_types"("slug");

-- CreateIndex
CREATE INDEX "events_tenant_id_workspace_id_status_idx" ON "events"("tenant_id", "workspace_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "events_tenant_id_id_key" ON "events"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "events_tenant_id_slug_key" ON "events"("tenant_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "event_slug_history_tenant_id_slug_key" ON "event_slug_history"("tenant_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "venues_tenant_id_id_key" ON "venues"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "ceremonies_event_id_starts_at_idx" ON "ceremonies"("event_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "ceremonies_tenant_id_id_key" ON "ceremonies"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_published_version_id_key" ON "invitations"("published_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_tenant_id_id_key" ON "invitations"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_tenant_id_event_id_key" ON "invitations"("tenant_id", "event_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_event_id_key" ON "invitations"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitation_drafts_invitation_id_key" ON "invitation_drafts"("invitation_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitation_drafts_tenant_id_invitation_id_key" ON "invitation_drafts"("tenant_id", "invitation_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitation_versions_tenant_id_id_key" ON "invitation_versions"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "invitation_versions_invitation_id_version_no_key" ON "invitation_versions"("invitation_id", "version_no");

-- CreateIndex
CREATE UNIQUE INDEX "guest_groups_tenant_id_id_key" ON "guest_groups"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "guest_groups_event_id_name_key" ON "guest_groups"("event_id", "name");

-- CreateIndex
CREATE INDEX "guests_tenant_id_event_id_status_idx" ON "guests"("tenant_id", "event_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "guests_tenant_id_id_key" ON "guests"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "guest_links_token_hash_key" ON "guest_links"("token_hash");

-- CreateIndex
CREATE INDEX "guest_links_event_id_status_idx" ON "guest_links"("event_id", "status");

-- CreateIndex
CREATE INDEX "link_events_link_id_occurred_at_idx" ON "link_events"("link_id", "occurred_at");

-- CreateIndex
CREATE INDEX "rsvps_event_id_is_current_response_idx" ON "rsvps"("event_id", "is_current", "response");

-- CreateIndex
CREATE INDEX "blessings_event_id_visibility_created_at_idx" ON "blessings"("event_id", "visibility", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "message_templates_channel_name_locale_version_key" ON "message_templates"("channel", "name", "locale", "version");

-- CreateIndex
CREATE INDEX "share_batches_event_id_created_at_idx" ON "share_batches"("event_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "share_messages_provider_message_id_key" ON "share_messages"("provider_message_id");

-- CreateIndex
CREATE UNIQUE INDEX "share_messages_batch_id_guest_id_key" ON "share_messages"("batch_id", "guest_id");

-- CreateIndex
CREATE INDEX "suppression_entries_contact_hash_idx" ON "suppression_entries"("contact_hash");

-- CreateIndex
CREATE UNIQUE INDEX "privacy_notices_audience_locale_version_key" ON "privacy_notices"("audience", "locale", "version");

-- CreateIndex
CREATE INDEX "consent_records_subject_ref_hash_purpose_occurred_at_idx" ON "consent_records"("subject_ref_hash", "purpose", "occurred_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "host_import_attestations_import_batch_id_key" ON "host_import_attestations"("import_batch_id");

-- CreateIndex
CREATE INDEX "audit_log_resource_type_resource_id_occurred_at_idx" ON "audit_log"("resource_type", "resource_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_log_actor_id_occurred_at_idx" ON "audit_log"("actor_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "feature_flags_key_key" ON "feature_flags"("key");

-- CreateIndex
CREATE UNIQUE INDEX "feature_flags_published_version_id_key" ON "feature_flags"("published_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "flag_versions_flag_id_version_key" ON "flag_versions"("flag_id", "version");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_scope_key_key" ON "idempotency_keys"("scope", "key");

-- CreateIndex
CREATE INDEX "import_batches_event_id_status_idx" ON "import_batches"("event_id", "status");

-- CreateIndex
CREATE INDEX "import_batches_expires_at_idx" ON "import_batches"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "import_rows_batch_id_row_no_key" ON "import_rows"("batch_id", "row_no");

-- CreateIndex
CREATE INDEX "analytics_events_name_occurred_at_idx" ON "analytics_events"("name", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "platform_settings_key_key" ON "platform_settings"("key");

-- CreateIndex
CREATE INDEX "platform_setting_versions_effective_at_idx" ON "platform_setting_versions"("effective_at");

-- CreateIndex
CREATE UNIQUE INDEX "platform_setting_versions_setting_id_version_key" ON "platform_setting_versions"("setting_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "growth_hooks_key_key" ON "growth_hooks"("key");

-- CreateIndex
CREATE INDEX "growth_hooks_placement_status_idx" ON "growth_hooks"("placement", "status");

-- CreateIndex
CREATE UNIQUE INDEX "growth_hook_variants_hook_id_language_code_variant_key_key" ON "growth_hook_variants"("hook_id", "language_code", "variant_key");

-- CreateIndex
CREATE UNIQUE INDEX "growth_experiments_key_key" ON "growth_experiments"("key");

-- CreateIndex
CREATE INDEX "growth_experiments_status_idx" ON "growth_experiments"("status");

-- CreateIndex
CREATE UNIQUE INDEX "promo_pages_key_key" ON "promo_pages"("key");

-- CreateIndex
CREATE UNIQUE INDEX "promo_page_blocks_promo_page_id_language_code_variant_key_s_key" ON "promo_page_blocks"("promo_page_id", "language_code", "variant_key", "sort");

-- CreateIndex
CREATE UNIQUE INDEX "host_reward_credits_idempotency_key_key" ON "host_reward_credits"("idempotency_key");

-- CreateIndex
CREATE INDEX "host_reward_credits_tenant_id_workspace_id_created_at_idx" ON "host_reward_credits"("tenant_id", "workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "risk_signals_subject_type_subject_id_observed_at_idx" ON "risk_signals"("subject_type", "subject_id", "observed_at");

-- CreateIndex
CREATE INDEX "risk_signals_kind_observed_at_idx" ON "risk_signals"("kind", "observed_at");

-- CreateIndex
CREATE INDEX "risk_scores_band_computed_at_idx" ON "risk_scores"("band", "computed_at");

-- CreateIndex
CREATE INDEX "risk_cases_status_band_at_open_created_at_idx" ON "risk_cases"("status", "band_at_open", "created_at");

-- CreateIndex
CREATE INDEX "risk_case_notes_case_id_created_at_idx" ON "risk_case_notes"("case_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "soft_limit_rules_key_version_key" ON "soft_limit_rules"("key", "version");

-- CreateIndex
CREATE INDEX "moderation_scans_verdict_scanned_at_idx" ON "moderation_scans"("verdict", "scanned_at");

-- CreateIndex
CREATE UNIQUE INDEX "moderation_scans_media_item_id_scanner_attempt_key" ON "moderation_scans"("media_item_id", "scanner", "attempt");

-- CreateIndex
CREATE INDEX "influencer_social_profiles_influencer_id_idx" ON "influencer_social_profiles"("influencer_id");

-- CreateIndex
CREATE INDEX "influencer_verifications_status_submitted_at_idx" ON "influencer_verifications"("status", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "influencer_verifications_influencer_id_attempt_no_key" ON "influencer_verifications"("influencer_id", "attempt_no");

-- CreateIndex
CREATE INDEX "verification_evidence_verification_id_check_kind_idx" ON "verification_evidence"("verification_id", "check_kind");

-- CreateIndex
CREATE UNIQUE INDEX "collab_campaigns_key_key" ON "collab_campaigns"("key");

-- CreateIndex
CREATE INDEX "collab_submissions_influencer_id_status_idx" ON "collab_submissions"("influencer_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "collab_submissions_campaign_id_post_url_key" ON "collab_submissions"("campaign_id", "post_url");

-- CreateIndex
CREATE UNIQUE INDEX "payout_fee_rules_scope_key_version_key" ON "payout_fee_rules"("scope_key", "version");

-- CreateIndex
CREATE UNIQUE INDEX "languages_code_key" ON "languages"("code");

-- CreateIndex
CREATE INDEX "translation_entries_language_code_status_idx" ON "translation_entries"("language_code", "status");

-- CreateIndex
CREATE UNIQUE INDEX "translation_entries_namespace_key_language_code_version_key" ON "translation_entries"("namespace", "key", "language_code", "version");

-- CreateIndex
CREATE INDEX "name_transliterations_event_id_target_script_idx" ON "name_transliterations"("event_id", "target_script");

-- CreateIndex
CREATE UNIQUE INDEX "music_tracks_content_hash_key" ON "music_tracks"("content_hash");

-- CreateIndex
CREATE INDEX "music_tracks_status_idx" ON "music_tracks"("status");

-- CreateIndex
CREATE UNIQUE INDEX "event_music_tenant_id_event_id_key" ON "event_music"("tenant_id", "event_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_music_event_id_key" ON "event_music"("event_id");

-- CreateIndex
CREATE INDEX "reminder_schedules_status_send_at_idx" ON "reminder_schedules"("status", "send_at");

-- CreateIndex
CREATE INDEX "reminder_schedules_event_id_idx" ON "reminder_schedules"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "thank_you_dispatches_provider_message_id_key" ON "thank_you_dispatches"("provider_message_id");

-- CreateIndex
CREATE UNIQUE INDEX "thank_you_dispatches_event_id_guest_id_channel_key" ON "thank_you_dispatches"("event_id", "guest_id", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "provider_configs_provider_key" ON "provider_configs"("provider");

-- CreateIndex
CREATE UNIQUE INDEX "routing_rules_purpose_method_priority_version_key" ON "routing_rules"("purpose", "method", "priority", "version");

-- CreateIndex
CREATE INDEX "provider_health_window_start_idx" ON "provider_health"("window_start");

-- CreateIndex
CREATE INDEX "host_upi_payees_vpa_hash_idx" ON "host_upi_payees"("vpa_hash");

-- CreateIndex
CREATE INDEX "shagun_ledger_tenant_id_event_id_declared_at_idx" ON "shagun_ledger"("tenant_id", "event_id", "declared_at");

-- CreateIndex
CREATE UNIQUE INDEX "price_scopes_kind_code_key" ON "price_scopes"("kind", "code");

-- CreateIndex
CREATE INDEX "scoped_prices_product_id_scope_id_currency_valid_from_idx" ON "scoped_prices"("product_id", "scope_id", "currency", "valid_from");

-- CreateIndex
CREATE UNIQUE INDEX "scoped_prices_product_id_scope_id_currency_version_key" ON "scoped_prices"("product_id", "scope_id", "currency", "version");

-- CreateIndex
CREATE UNIQUE INDEX "bundle_items_bundle_product_id_component_product_id_key" ON "bundle_items"("bundle_product_id", "component_product_id");

-- CreateIndex
CREATE INDEX "template_qa_runs_template_version_id_created_at_idx" ON "template_qa_runs"("template_version_id", "created_at");

-- CreateIndex
CREATE INDEX "template_qa_findings_run_id_severity_idx" ON "template_qa_findings"("run_id", "severity");

-- CreateIndex
CREATE INDEX "media_items_event_id_moderation_status_created_at_idx" ON "media_items"("event_id", "moderation_status", "created_at");

-- CreateIndex
CREATE INDEX "media_items_uploader_guest_id_idx" ON "media_items"("uploader_guest_id");

-- CreateIndex
CREATE UNIQUE INDEX "media_items_tenant_id_id_key" ON "media_items"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "media_items_event_id_sha256_key" ON "media_items"("event_id", "sha256");

-- CreateIndex
CREATE UNIQUE INDEX "media_derivatives_media_item_id_kind_key" ON "media_derivatives"("media_item_id", "kind");

-- CreateIndex
CREATE INDEX "media_moderation_actions_media_item_id_created_at_idx" ON "media_moderation_actions"("media_item_id", "created_at");

-- CreateIndex
CREATE INDEX "media_likes_media_item_id_idx" ON "media_likes"("media_item_id");

-- CreateIndex
CREATE INDEX "media_access_log_media_item_id_issued_at_idx" ON "media_access_log"("media_item_id", "issued_at");

-- CreateIndex
CREATE UNIQUE INDEX "media_download_purchases_order_id_key" ON "media_download_purchases"("order_id");

-- CreateIndex
CREATE INDEX "media_download_purchases_event_id_status_idx" ON "media_download_purchases"("event_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "media_download_purchases_tenant_id_order_id_key" ON "media_download_purchases"("tenant_id", "order_id");

-- CreateIndex
CREATE INDEX "content_reports_status_sla_due_at_idx" ON "content_reports"("status", "sla_due_at");

-- CreateIndex
CREATE INDEX "content_reports_target_type_target_id_idx" ON "content_reports"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "takedown_actions_target_type_target_id_executed_at_idx" ON "takedown_actions"("target_type", "target_id", "executed_at");

-- CreateIndex
CREATE INDEX "takedown_preservations_preserved_until_idx" ON "takedown_preservations"("preserved_until");

-- CreateIndex
CREATE UNIQUE INDEX "influencers_user_id_key" ON "influencers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "influencers_payee_id_key" ON "influencers"("payee_id");

-- CreateIndex
CREATE INDEX "influencers_tenant_id_status_idx" ON "influencers"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "influencers_tenant_id_id_key" ON "influencers"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "referral_links_code_key" ON "referral_links"("code");

-- CreateIndex
CREATE INDEX "referral_links_influencer_id_status_idx" ON "referral_links"("influencer_id", "status");

-- CreateIndex
CREATE INDEX "referral_clicks_referral_link_id_occurred_at_idx" ON "referral_clicks"("referral_link_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "attributions_order_id_key" ON "attributions"("order_id");

-- CreateIndex
CREATE INDEX "attributions_influencer_id_created_at_idx" ON "attributions"("influencer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "attributions_tenant_id_order_id_key" ON "attributions"("tenant_id", "order_id");

-- CreateIndex
CREATE INDEX "commission_agreements_scope_influencer_id_template_id_campa_idx" ON "commission_agreements"("scope", "influencer_id", "template_id", "campaign_id", "valid_from");

-- CreateIndex
CREATE INDEX "commissions_influencer_id_status_idx" ON "commissions"("influencer_id", "status");

-- CreateIndex
CREATE INDEX "commissions_status_eligible_at_idx" ON "commissions"("status", "eligible_at");

-- CreateIndex
CREATE UNIQUE INDEX "commissions_order_item_id_influencer_id_key" ON "commissions"("order_item_id", "influencer_id");

-- CreateIndex
CREATE INDEX "commission_adjustments_commission_id_idx" ON "commission_adjustments"("commission_id");

-- CreateIndex
CREATE UNIQUE INDEX "tax_rules_tds_code_version_key" ON "tax_rules_tds"("code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "payee_tds_ledger_payee_id_financial_year_tds_rule_id_key" ON "payee_tds_ledger"("payee_id", "financial_year", "tds_rule_id");

-- CreateIndex
CREATE UNIQUE INDEX "payees_influencer_verification_id_key" ON "payees"("influencer_verification_id");

-- CreateIndex
CREATE UNIQUE INDEX "payees_kind_user_id_key" ON "payees"("kind", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "payees_tenant_id_id_key" ON "payees"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "payout_requests_idempotency_key_key" ON "payout_requests"("idempotency_key");

-- CreateIndex
CREATE INDEX "payout_requests_payee_id_status_idx" ON "payout_requests"("payee_id", "status");

-- CreateIndex
CREATE INDEX "payout_requests_status_created_at_idx" ON "payout_requests"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_payout_request_id_key" ON "payouts"("payout_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_provider_payout_id_key" ON "payouts"("provider_payout_id");

-- CreateIndex
CREATE INDEX "payouts_status_created_at_idx" ON "payouts"("status", "created_at");

-- CreateIndex
CREATE INDEX "payout_items_payout_id_idx" ON "payout_items"("payout_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "notifications_status_created_at_idx" ON "notifications"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_hash_key" ON "push_subscriptions"("endpoint_hash");

-- CreateIndex
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");

-- CreateIndex
CREATE INDEX "rights_requests_status_due_at_idx" ON "rights_requests"("status", "due_at");

-- CreateIndex
CREATE INDEX "rights_requests_requester_contact_hash_idx" ON "rights_requests"("requester_contact_hash");

-- CreateIndex
CREATE INDEX "retention_runs_class_started_at_idx" ON "retention_runs"("class", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_refund_id_key" ON "credit_notes"("refund_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_number_key" ON "credit_notes"("number");

-- CreateIndex
CREATE INDEX "credit_notes_invoice_id_idx" ON "credit_notes"("invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "reconciliation_runs_run_date_provider_key" ON "reconciliation_runs"("run_date", "provider");

-- CreateIndex
CREATE INDEX "reconciliation_items_run_id_resolution_idx" ON "reconciliation_items"("run_id", "resolution");

-- CreateIndex
CREATE INDEX "ai_usage_tenant_id_occurred_at_idx" ON "ai_usage"("tenant_id", "occurred_at");

-- CreateIndex
CREATE INDEX "ai_usage_user_id_feature_occurred_at_idx" ON "ai_usage"("user_id", "feature", "occurred_at");

-- CreateIndex
CREATE INDEX "ai_usage_event_id_feature_occurred_at_idx" ON "ai_usage"("event_id", "feature", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "seo_pages_path_locale_key" ON "seo_pages"("path", "locale");

-- CreateIndex
CREATE UNIQUE INDEX "seo_page_versions_page_id_version_key" ON "seo_page_versions"("page_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "redirects_from_path_key" ON "redirects"("from_path");

-- CreateIndex
CREATE UNIQUE INDEX "search_console_snapshots_date_source_query_page_key" ON "search_console_snapshots"("date", "source", "query", "page");

-- CreateIndex
CREATE UNIQUE INDEX "support_case_links_external_ref_key" ON "support_case_links"("external_ref");

-- CreateIndex
CREATE INDEX "support_case_links_user_id_idx" ON "support_case_links"("user_id");

-- AddForeignKey
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_tenant_id_workspace_id_fkey" FOREIGN KEY ("tenant_id", "workspace_id") REFERENCES "workspaces"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_invites" ADD CONSTRAINT "membership_invites_tenant_id_workspace_id_fkey" FOREIGN KEY ("tenant_id", "workspace_id") REFERENCES "workspaces"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_invites" ADD CONSTRAINT "membership_invites_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_role_grants" ADD CONSTRAINT "staff_role_grants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_categories" ADD CONSTRAINT "template_categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "template_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_categories" ADD CONSTRAINT "template_categories_event_type_id_fkey" FOREIGN KEY ("event_type_id") REFERENCES "event_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "templates" ADD CONSTRAINT "templates_current_version_id_fkey" FOREIGN KEY ("current_version_id") REFERENCES "template_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_category_links" ADD CONSTRAINT "template_category_links_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_category_links" ADD CONSTRAINT "template_category_links_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "template_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_versions" ADD CONSTRAINT "template_versions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_assets" ADD CONSTRAINT "template_assets_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "template_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_assets" ADD CONSTRAINT "template_assets_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_scopes" ADD CONSTRAINT "promotion_scopes_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_scopes" ADD CONSTRAINT "promotion_scopes_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_usage" ADD CONSTRAINT "promotion_usage_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_tenant_id_workspace_id_fkey" FOREIGN KEY ("tenant_id", "workspace_id") REFERENCES "workspaces"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "orders"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_price_id_fkey" FOREIGN KEY ("product_price_id") REFERENCES "product_prices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_tax_rule_gst_id_fkey" FOREIGN KEY ("tax_rule_gst_id") REFERENCES "tax_rules_gst"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_tenant_id_workspace_id_fkey" FOREIGN KEY ("tenant_id", "workspace_id") REFERENCES "workspaces"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_purchased_template_version_id_fkey" FOREIGN KEY ("purchased_template_version_id") REFERENCES "template_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_source_order_item_id_fkey" FOREIGN KEY ("source_order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "ledger_journals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_types" ADD CONSTRAINT "event_types_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "event_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_tenant_id_workspace_id_fkey" FOREIGN KEY ("tenant_id", "workspace_id") REFERENCES "workspaces"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_event_type_id_fkey" FOREIGN KEY ("event_type_id") REFERENCES "event_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_slug_history" ADD CONSTRAINT "event_slug_history_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venues" ADD CONSTRAINT "venues_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ceremonies" ADD CONSTRAINT "ceremonies_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ceremonies" ADD CONSTRAINT "ceremonies_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_entitlement_id_fkey" FOREIGN KEY ("entitlement_id") REFERENCES "entitlements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_published_version_id_fkey" FOREIGN KEY ("published_version_id") REFERENCES "invitation_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation_drafts" ADD CONSTRAINT "invitation_drafts_tenant_id_invitation_id_fkey" FOREIGN KEY ("tenant_id", "invitation_id") REFERENCES "invitations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation_drafts" ADD CONSTRAINT "invitation_drafts_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "template_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation_versions" ADD CONSTRAINT "invitation_versions_tenant_id_invitation_id_fkey" FOREIGN KEY ("tenant_id", "invitation_id") REFERENCES "invitations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation_versions" ADD CONSTRAINT "invitation_versions_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "template_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_groups" ADD CONSTRAINT "guest_groups_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guests" ADD CONSTRAINT "guests_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guests" ADD CONSTRAINT "guests_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "guest_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_ceremony_access" ADD CONSTRAINT "guest_ceremony_access_tenant_id_guest_id_fkey" FOREIGN KEY ("tenant_id", "guest_id") REFERENCES "guests"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_ceremony_access" ADD CONSTRAINT "guest_ceremony_access_tenant_id_ceremony_id_fkey" FOREIGN KEY ("tenant_id", "ceremony_id") REFERENCES "ceremonies"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_links" ADD CONSTRAINT "guest_links_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_links" ADD CONSTRAINT "guest_links_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_links" ADD CONSTRAINT "guest_links_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "guest_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_links" ADD CONSTRAINT "guest_links_tenant_id_pinned_invitation_version_id_fkey" FOREIGN KEY ("tenant_id", "pinned_invitation_version_id") REFERENCES "invitation_versions"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_links" ADD CONSTRAINT "guest_links_superseded_by_id_fkey" FOREIGN KEY ("superseded_by_id") REFERENCES "guest_links"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_link_stats" ADD CONSTRAINT "guest_link_stats_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "guest_links"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_tenant_id_guest_id_fkey" FOREIGN KEY ("tenant_id", "guest_id") REFERENCES "guests"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_ceremony_id_fkey" FOREIGN KEY ("ceremony_id") REFERENCES "ceremonies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_submitted_via_link_id_fkey" FOREIGN KEY ("submitted_via_link_id") REFERENCES "guest_links"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blessings" ADD CONSTRAINT "blessings_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blessings" ADD CONSTRAINT "blessings_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_batches" ADD CONSTRAINT "share_batches_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_batches" ADD CONSTRAINT "share_batches_message_template_id_fkey" FOREIGN KEY ("message_template_id") REFERENCES "message_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_messages" ADD CONSTRAINT "share_messages_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "share_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_messages" ADD CONSTRAINT "share_messages_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_messages" ADD CONSTRAINT "share_messages_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "guest_links"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_notice_id_fkey" FOREIGN KEY ("notice_id") REFERENCES "privacy_notices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_import_attestations" ADD CONSTRAINT "host_import_attestations_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_import_attestations" ADD CONSTRAINT "host_import_attestations_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feature_flags" ADD CONSTRAINT "feature_flags_published_version_id_fkey" FOREIGN KEY ("published_version_id") REFERENCES "flag_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flag_versions" ADD CONSTRAINT "flag_versions_flag_id_fkey" FOREIGN KEY ("flag_id") REFERENCES "feature_flags"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_setting_versions" ADD CONSTRAINT "platform_setting_versions_setting_id_fkey" FOREIGN KEY ("setting_id") REFERENCES "platform_settings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_hooks" ADD CONSTRAINT "growth_hooks_offer_promotion_id_fkey" FOREIGN KEY ("offer_promotion_id") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_hook_variants" ADD CONSTRAINT "growth_hook_variants_hook_id_fkey" FOREIGN KEY ("hook_id") REFERENCES "growth_hooks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_hook_variants" ADD CONSTRAINT "growth_hook_variants_language_code_fkey" FOREIGN KEY ("language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_experiments" ADD CONSTRAINT "growth_experiments_hook_id_fkey" FOREIGN KEY ("hook_id") REFERENCES "growth_hooks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_experiments" ADD CONSTRAINT "growth_experiments_promo_page_id_fkey" FOREIGN KEY ("promo_page_id") REFERENCES "promo_pages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_page_blocks" ADD CONSTRAINT "promo_page_blocks_promo_page_id_fkey" FOREIGN KEY ("promo_page_id") REFERENCES "promo_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_page_blocks" ADD CONSTRAINT "promo_page_blocks_language_code_fkey" FOREIGN KEY ("language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_page_blocks" ADD CONSTRAINT "promo_page_blocks_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_reward_credits" ADD CONSTRAINT "host_reward_credits_tenant_id_workspace_id_fkey" FOREIGN KEY ("tenant_id", "workspace_id") REFERENCES "workspaces"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_reward_credits" ADD CONSTRAINT "host_reward_credits_source_hook_id_fkey" FOREIGN KEY ("source_hook_id") REFERENCES "growth_hooks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_reward_credits" ADD CONSTRAINT "host_reward_credits_source_order_id_fkey" FOREIGN KEY ("source_order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_reward_credits" ADD CONSTRAINT "host_reward_credits_redeemed_order_id_fkey" FOREIGN KEY ("redeemed_order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_reward_credits" ADD CONSTRAINT "host_reward_credits_reverses_credit_id_fkey" FOREIGN KEY ("reverses_credit_id") REFERENCES "host_reward_credits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_cases" ADD CONSTRAINT "risk_cases_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_case_notes" ADD CONSTRAINT "risk_case_notes_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "risk_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_scans" ADD CONSTRAINT "moderation_scans_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_scans" ADD CONSTRAINT "moderation_scans_tenant_id_media_item_id_fkey" FOREIGN KEY ("tenant_id", "media_item_id") REFERENCES "media_items"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "influencer_social_profiles" ADD CONSTRAINT "influencer_social_profiles_tenant_id_influencer_id_fkey" FOREIGN KEY ("tenant_id", "influencer_id") REFERENCES "influencers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "influencer_verifications" ADD CONSTRAINT "influencer_verifications_tenant_id_influencer_id_fkey" FOREIGN KEY ("tenant_id", "influencer_id") REFERENCES "influencers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_evidence" ADD CONSTRAINT "verification_evidence_verification_id_fkey" FOREIGN KEY ("verification_id") REFERENCES "influencer_verifications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collab_submissions" ADD CONSTRAINT "collab_submissions_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "collab_campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collab_submissions" ADD CONSTRAINT "collab_submissions_tenant_id_influencer_id_fkey" FOREIGN KEY ("tenant_id", "influencer_id") REFERENCES "influencers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "translation_entries" ADD CONSTRAINT "translation_entries_language_code_fkey" FOREIGN KEY ("language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "name_transliterations" ADD CONSTRAINT "name_transliterations_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "name_transliterations" ADD CONSTRAINT "name_transliterations_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "name_transliterations" ADD CONSTRAINT "name_transliterations_target_language_code_fkey" FOREIGN KEY ("target_language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_music_defaults" ADD CONSTRAINT "template_music_defaults_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "template_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_music_defaults" ADD CONSTRAINT "template_music_defaults_music_track_id_fkey" FOREIGN KEY ("music_track_id") REFERENCES "music_tracks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_music" ADD CONSTRAINT "event_music_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_music" ADD CONSTRAINT "event_music_music_track_id_fkey" FOREIGN KEY ("music_track_id") REFERENCES "music_tracks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_schedules" ADD CONSTRAINT "reminder_schedules_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_schedules" ADD CONSTRAINT "reminder_schedules_ceremony_id_fkey" FOREIGN KEY ("ceremony_id") REFERENCES "ceremonies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_schedules" ADD CONSTRAINT "reminder_schedules_message_template_id_fkey" FOREIGN KEY ("message_template_id") REFERENCES "message_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thank_you_dispatches" ADD CONSTRAINT "thank_you_dispatches_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thank_you_dispatches" ADD CONSTRAINT "thank_you_dispatches_tenant_id_guest_id_fkey" FOREIGN KEY ("tenant_id", "guest_id") REFERENCES "guests"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thank_you_dispatches" ADD CONSTRAINT "thank_you_dispatches_consent_record_id_fkey" FOREIGN KEY ("consent_record_id") REFERENCES "consent_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thank_you_dispatches" ADD CONSTRAINT "thank_you_dispatches_message_template_id_fkey" FOREIGN KEY ("message_template_id") REFERENCES "message_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_upi_payees" ADD CONSTRAINT "host_upi_payees_tenant_id_workspace_id_fkey" FOREIGN KEY ("tenant_id", "workspace_id") REFERENCES "workspaces"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "host_upi_payees" ADD CONSTRAINT "host_upi_payees_previous_payee_id_fkey" FOREIGN KEY ("previous_payee_id") REFERENCES "host_upi_payees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shagun_ledger" ADD CONSTRAINT "shagun_ledger_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shagun_ledger" ADD CONSTRAINT "shagun_ledger_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shagun_ledger" ADD CONSTRAINT "shagun_ledger_host_upi_payee_id_fkey" FOREIGN KEY ("host_upi_payee_id") REFERENCES "host_upi_payees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoped_prices" ADD CONSTRAINT "scoped_prices_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoped_prices" ADD CONSTRAINT "scoped_prices_scope_id_fkey" FOREIGN KEY ("scope_id") REFERENCES "price_scopes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_bundle_product_id_fkey" FOREIGN KEY ("bundle_product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_component_product_id_fkey" FOREIGN KEY ("component_product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_qa_runs" ADD CONSTRAINT "template_qa_runs_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "template_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_qa_findings" ADD CONSTRAINT "template_qa_findings_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "template_qa_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_items" ADD CONSTRAINT "media_items_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_items" ADD CONSTRAINT "media_items_uploader_guest_id_fkey" FOREIGN KEY ("uploader_guest_id") REFERENCES "guests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_derivatives" ADD CONSTRAINT "media_derivatives_tenant_id_media_item_id_fkey" FOREIGN KEY ("tenant_id", "media_item_id") REFERENCES "media_items"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_moderation_actions" ADD CONSTRAINT "media_moderation_actions_tenant_id_media_item_id_fkey" FOREIGN KEY ("tenant_id", "media_item_id") REFERENCES "media_items"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_likes" ADD CONSTRAINT "media_likes_tenant_id_media_item_id_fkey" FOREIGN KEY ("tenant_id", "media_item_id") REFERENCES "media_items"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_access_log" ADD CONSTRAINT "media_access_log_tenant_id_media_item_id_fkey" FOREIGN KEY ("tenant_id", "media_item_id") REFERENCES "media_items"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_download_purchases" ADD CONSTRAINT "media_download_purchases_tenant_id_event_id_fkey" FOREIGN KEY ("tenant_id", "event_id") REFERENCES "events"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_download_purchases" ADD CONSTRAINT "media_download_purchases_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "orders"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_download_purchase_items" ADD CONSTRAINT "media_download_purchase_items_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "media_download_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_download_purchase_items" ADD CONSTRAINT "media_download_purchase_items_tenant_id_media_item_id_fkey" FOREIGN KEY ("tenant_id", "media_item_id") REFERENCES "media_items"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "takedown_actions" ADD CONSTRAINT "takedown_actions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "content_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "takedown_preservations" ADD CONSTRAINT "takedown_preservations_takedown_action_id_fkey" FOREIGN KEY ("takedown_action_id") REFERENCES "takedown_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "influencers" ADD CONSTRAINT "influencers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "influencers" ADD CONSTRAINT "influencers_payee_id_fkey" FOREIGN KEY ("payee_id") REFERENCES "payees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_links" ADD CONSTRAINT "referral_links_tenant_id_influencer_id_fkey" FOREIGN KEY ("tenant_id", "influencer_id") REFERENCES "influencers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_links" ADD CONSTRAINT "referral_links_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_links" ADD CONSTRAINT "referral_links_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attributions" ADD CONSTRAINT "attributions_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "orders"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attributions" ADD CONSTRAINT "attributions_referral_link_id_fkey" FOREIGN KEY ("referral_link_id") REFERENCES "referral_links"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attributions" ADD CONSTRAINT "attributions_tenant_id_influencer_id_fkey" FOREIGN KEY ("tenant_id", "influencer_id") REFERENCES "influencers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_agreements" ADD CONSTRAINT "commission_agreements_influencer_id_fkey" FOREIGN KEY ("influencer_id") REFERENCES "influencers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_agreements" ADD CONSTRAINT "commission_agreements_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_agreements" ADD CONSTRAINT "commission_agreements_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_tenant_id_influencer_id_fkey" FOREIGN KEY ("tenant_id", "influencer_id") REFERENCES "influencers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_attribution_id_fkey" FOREIGN KEY ("attribution_id") REFERENCES "attributions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_agreement_id_fkey" FOREIGN KEY ("agreement_id") REFERENCES "commission_agreements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_adjustments" ADD CONSTRAINT "commission_adjustments_commission_id_fkey" FOREIGN KEY ("commission_id") REFERENCES "commissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payee_tds_ledger" ADD CONSTRAINT "payee_tds_ledger_payee_id_fkey" FOREIGN KEY ("payee_id") REFERENCES "payees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payee_tds_ledger" ADD CONSTRAINT "payee_tds_ledger_tds_rule_id_fkey" FOREIGN KEY ("tds_rule_id") REFERENCES "tax_rules_tds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payees" ADD CONSTRAINT "payees_influencer_verification_id_fkey" FOREIGN KEY ("influencer_verification_id") REFERENCES "influencer_verifications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_tenant_id_payee_id_fkey" FOREIGN KEY ("tenant_id", "payee_id") REFERENCES "payees"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_payout_request_id_fkey" FOREIGN KEY ("payout_request_id") REFERENCES "payout_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_payout_fee_rule_id_fkey" FOREIGN KEY ("payout_fee_rule_id") REFERENCES "payout_fee_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_items" ADD CONSTRAINT "payout_items_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_items" ADD CONSTRAINT "payout_items_commission_id_fkey" FOREIGN KEY ("commission_id") REFERENCES "commissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_items" ADD CONSTRAINT "payout_items_collab_submission_id_fkey" FOREIGN KEY ("collab_submission_id") REFERENCES "collab_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_refund_id_fkey" FOREIGN KEY ("refund_id") REFERENCES "refunds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_daily_balances" ADD CONSTRAINT "account_daily_balances_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_items" ADD CONSTRAINT "reconciliation_items_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "reconciliation_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seo_page_versions" ADD CONSTRAINT "seo_page_versions_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "seo_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =============================================================================
-- Foundation access control - hand-added by P5-04 (ADR-021 point 3)
-- Source of policy shape: docs/database/sql/ledger_and_rls.draft.sql section 6.
-- Only the 12 foundation tables get a grant. The other 126 tables are created and
-- unreachable: no grant to app_api / app_worker / app_report until the module card
-- that first uses them adds its RLS and grants (ADR-021).
-- =============================================================================

-- ---- Roles ------------------------------------------------------------------
-- Application roles: DML only, never superuser, never BYPASSRLS, no ownership and
-- no CREATEDB/CREATEROLE. NOLOGIN here; each environment grants LOGIN and
-- credentials out of band (P5-14). Idempotent so a pre-provisioned cluster and a
-- fresh one both work. The migration role needs CREATEROLE on a fresh cluster.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_api') THEN
    CREATE ROLE app_api NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE INHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_worker') THEN
    CREATE ROLE app_worker NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE INHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_report') THEN
    CREATE ROLE app_report NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE INHERIT;
  END IF;
END
$$;

-- ---- Transaction-local session context (SQL draft section 6) ----------------
-- A missing setting yields NULL, so the comparison is never true: a forgotten
-- tenant context fails closed (0 rows), not open. P5-01 proved this on PG 17.12
-- and 18.4 inside a Prisma interactive transaction.
CREATE OR REPLACE FUNCTION app_tenant() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_staff_cross_tenant() RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT coalesce(current_setting('app.staff_cross_tenant', true), 'off') = 'on'
$$;

-- ---- Row-Level Security: exactly the foundation tables section 6 lists -------
-- workspaces and memberships. tenants/users are not in section 6's RLS list;
-- their protection is the policy layer plus grants. No other table gets RLS here.
ALTER TABLE "workspaces" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspaces" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "workspaces"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "memberships"
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());

-- ---- Grants: the 12 foundation tables only ----------------------------------
-- app_api    request path       DML only; RLS applies where enabled
-- app_worker background jobs    DML only; RLS applies where enabled
-- app_report read-only reporting; no users (PII), no append-only audit writes
GRANT USAGE ON SCHEMA public TO app_api, app_worker, app_report;

-- Identity and tenancy: policy layer primary, no RLS (SQL draft section 6).
GRANT SELECT, INSERT, UPDATE ON "tenants" TO app_api;
GRANT SELECT ON "tenants" TO app_worker, app_report;
GRANT SELECT, INSERT, UPDATE ON "workspaces" TO app_api;
GRANT SELECT ON "workspaces" TO app_worker, app_report;
GRANT SELECT, INSERT, UPDATE ON "memberships" TO app_api;
GRANT SELECT ON "memberships" TO app_worker, app_report;
GRANT SELECT, INSERT, UPDATE ON "users" TO app_api;
GRANT SELECT ON "users" TO app_worker;

-- Platform settings: read everywhere in the app; writes are the staff realm's
-- (the app_staff role and its write grant arrive with the staff console card).
GRANT SELECT ON "platform_settings", "platform_setting_versions"
  TO app_api, app_worker, app_report;

-- Feature flags: the flag service writes through the API; workers and reporting read.
GRANT SELECT, INSERT, UPDATE ON "feature_flags", "flag_versions" TO app_api;
GRANT SELECT ON "feature_flags", "flag_versions" TO app_worker, app_report;

-- audit_log: append-only at the grant level too - nobody gets UPDATE or DELETE.
GRANT SELECT, INSERT ON "audit_log" TO app_api, app_worker;

-- Outbox: the API writes, the relay (worker) reads and marks published.
GRANT SELECT, INSERT, UPDATE ON "outbox_events" TO app_api, app_worker;

-- Idempotency: API writes; both worker and API may sweep expired rows.
GRANT SELECT, INSERT, UPDATE, DELETE ON "idempotency_keys" TO app_api, app_worker;

-- Consumer inbox: insert-if-absent, then read.
GRANT SELECT, INSERT ON "processed_events" TO app_api, app_worker;
