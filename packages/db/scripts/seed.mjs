#!/usr/bin/env node
/**
 * Deterministic development seed for @inv/db (P5-04).
 *
 * Synthetic data only: two tenants, three dev users, two workspaces, memberships,
 * the Phase-5 feature flags and the seeded platform settings from DATA_MODEL
 * section 11, and (P6-02) the `event_types` reference taxonomy (DATA_MODEL §5).
 * No real person, no real email address, no phone number, no money.
 *
 * Idempotent: every row has a fixed UUID and is inserted with
 * `ON CONFLICT (id) DO NOTHING`; re-running the script inserts nothing and leaves
 * the data unchanged. It never deletes or updates existing business rows (the only
 * UPDATE sets feature_flags.published_version_id when it is still NULL).
 *
 * Refuses to run with NODE_ENV=production. Run it as the migration/owner role:
 *
 *   DATABASE_URL=postgresql://... pnpm --dir packages/db seed
 */

import process from 'node:process';
import { Client } from 'pg';

const SEED_TIME = '2026-01-01T00:00:00.000Z';

// Fixed identifiers (UUIDv7-shaped: version 7, variant 8). Never random.
const T = {
  platform: '01900000-0000-7000-8000-000000000001',
  agency: '01900000-0000-7000-8000-000000000002',
};
const U = {
  owner: '01900000-0000-7000-8000-000000000101',
  planner: '01900000-0000-7000-8000-000000000102',
  viewer: '01900000-0000-7000-8000-000000000103',
};
const W = {
  ownerStudio: '01900000-0000-7000-8000-000000000201',
  agencyTeam: '01900000-0000-7000-8000-000000000202',
};
const M = {
  ownerPlatform: '01900000-0000-7000-8000-000000000301',
  plannerAgency: '01900000-0000-7000-8000-000000000302',
  viewerAgency: '01900000-0000-7000-8000-000000000303',
};

const tenants = [
  { id: T.platform, slug: 'platform', name: 'InvitationHub Platform', kind: 'PLATFORM' },
  { id: T.agency, slug: 'dev-agency', name: 'Dev Agency (seed)', kind: 'BUSINESS' },
];

const users = [
  {
    id: U.owner,
    tenantId: T.platform,
    email: 'dev-owner@example.invalid',
    name: 'Dev Owner',
    emailVerifiedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: U.planner,
    tenantId: T.agency,
    email: 'dev-planner@example.invalid',
    name: 'Dev Planner',
    emailVerifiedAt: null,
  },
  {
    id: U.viewer,
    tenantId: T.agency,
    email: 'dev-viewer@example.invalid',
    name: 'Dev Viewer',
    emailVerifiedAt: null,
  },
];

const workspaces = [
  {
    id: W.ownerStudio,
    tenantId: T.platform,
    kind: 'PERSONAL',
    name: 'Dev Owner Studio',
    ownerUserId: U.owner,
  },
  {
    id: W.agencyTeam,
    tenantId: T.agency,
    kind: 'TEAM',
    name: 'Dev Agency Team',
    ownerUserId: U.planner,
  },
];

const memberships = [
  {
    id: M.ownerPlatform,
    tenantId: T.platform,
    workspaceId: W.ownerStudio,
    userId: U.owner,
    role: 'OWNER',
    permissions: [],
  },
  {
    id: M.plannerAgency,
    tenantId: T.agency,
    workspaceId: W.agencyTeam,
    userId: U.planner,
    role: 'OWNER',
    permissions: [],
  },
  {
    id: M.viewerAgency,
    tenantId: T.agency,
    workspaceId: W.agencyTeam,
    userId: U.viewer,
    role: 'VIEWER',
    permissions: [],
  },
];

// ADR-012 point 6: a kill switch for every external dependency and the 3D tier.
// Keys are seed data (R-1): the flag catalogue is P5-10's, not a schema object.
const flags = [
  { key: 'payments.enabled', owner: 'payments', value: true, kill: true },
  { key: 'gifts.enabled', owner: 'gifts', value: true, kill: true },
  // OQ-08 (2026-12-15): AI is optional and OFF by default — the R1 flow runs with no AI.
  { key: 'ai.enabled', owner: 'ai', value: false, kill: true },
  { key: 'uploads.enabled', owner: 'media', value: true, kill: true },
  { key: 'three_d.enabled', owner: 'templates', value: true, kill: true },
  // The platform WhatsApp API is not built at launch (OD-14, Bible section 25).
  { key: 'whatsapp_api.enabled', owner: 'notifications', value: false, kill: true },
  // P5-10: kill switch for the third-party Facebook login (MODULE_SPECS §5: every launch
  // feature, including each login method, has a flag and a kill switch; ADR-012 §6: a kill
  // switch for every external dependency). Appended last so existing flag ids do not shift.
  // CODE-1 (L-15/X-6): no Facebook provider exists yet, so the seeded default is OFF until
  // the Facebook login provider card lands; the admin turns it on then.
  { key: 'auth.facebook.enabled', owner: 'auth', value: false, kill: true },
];

// DATA_MODEL section 11 "Seeded settings": only keys with a documented concrete
// default. Keys whose default is "owner to set" are deliberately absent.
const settings = [
  {
    key: 'events.link_lifetime_hours_after_event_day',
    owner: 'events',
    type: 'INTEGER',
    value: 24,
    min: 0,
    max: 8760,
    description: 'Guest link lifetime after the local event day (L-1).',
  },
  {
    key: 'retention.guest_days_after_event',
    owner: 'privacy',
    type: 'INTEGER',
    value: 180,
    min: null,
    max: 730,
    description: 'Guest PII retention after the event (OD-12).',
  },
  {
    key: 'gallery.lock_for_host_on_guest_link',
    owner: 'media-sales',
    type: 'BOOLEAN',
    value: true,
    min: null,
    max: null,
    description: 'Locked host gallery view on a host-detected guest link (L-27).',
  },
  {
    key: 'notifications.in_app_enabled',
    owner: 'notifications',
    type: 'BOOLEAN',
    value: true,
    min: null,
    max: null,
    description: 'In-app host notifications at launch (L-30).',
  },
  {
    key: 'notifications.email_enabled',
    owner: 'notifications',
    type: 'BOOLEAN',
    value: true,
    min: null,
    max: null,
    description: 'Email host notifications at launch (L-30).',
  },
  {
    key: 'notifications.web_push_enabled',
    owner: 'notifications',
    type: 'BOOLEAN',
    value: true,
    min: null,
    max: null,
    description: 'Browser web-push host notifications at launch (L-30).',
  },
  {
    key: 'retention.analytics_raw_months',
    owner: 'analytics',
    type: 'INTEGER',
    value: 13,
    min: null,
    max: 25,
    description: 'Raw analytics retention in months (OD-19).',
  },
  {
    key: 'retention.log_min_days',
    owner: 'privacy',
    type: 'INTEGER',
    value: 365,
    min: 365,
    max: null,
    description: 'Minimum log retention.',
    legalBasis: 'DPDP Rule 8(3): logs kept at least 1 year.',
  },
  {
    key: 'orders.template_refund_window_days',
    owner: 'orders',
    type: 'INTEGER',
    value: 7,
    min: 0,
    max: 30,
    description: 'Template refund window when no guest link was sent (OD-15).',
  },
  {
    key: 'gifts.upi_change_cooling_hours',
    owner: 'gifts',
    type: 'INTEGER',
    value: 24,
    min: 24,
    max: null,
    description: 'Cooling period before a changed host UPI payee becomes active (OD-04a).',
  },
  {
    key: 'payouts.mode',
    owner: 'payouts',
    type: 'STRING',
    value: 'MANUAL',
    min: null,
    max: null,
    description: 'Influencer payout mode, AUTO or MANUAL (OD-09a).',
  },
  {
    key: 'influencers.verification_trigger',
    owner: 'influencers',
    type: 'STRING',
    value: 'FIRST_PAYOUT_REQUEST',
    min: null,
    max: null,
    description: 'Just-in-time influencer verification trigger (L-12).',
  },
  {
    key: 'trust_safety.hide_on_report',
    owner: 'trust-safety',
    type: 'BOOLEAN',
    value: true,
    min: null,
    max: null,
    description: 'Hide reported media pending staff review (L-28).',
  },
  {
    key: 'seo.ai_crawlers_marketing_pages',
    owner: 'seo',
    type: 'BOOLEAN',
    value: true,
    min: null,
    max: null,
    description: 'Allow AI crawlers on marketing pages (OD-21).',
  },
  {
    key: 'auth.google_enabled',
    owner: 'auth',
    type: 'BOOLEAN',
    value: false,
    min: null,
    max: null,
    description: 'Google login toggle, off at launch (L-15).',
  },
  {
    key: 'auth.phone_otp_enabled',
    owner: 'auth',
    type: 'BOOLEAN',
    value: false,
    min: null,
    max: null,
    description: 'Phone OTP login toggle, off at launch (L-15).',
  },
  // P5-10: the three login-method toggles `GET /v1/auth/methods` reads (the fourth,
  // auth.google_enabled, is above). Appended last so existing setting ids do not shift.
  {
    key: 'auth.email_password_enabled',
    owner: 'auth',
    type: 'BOOLEAN',
    value: true,
    min: null,
    max: null,
    description: 'Email + password login toggle (L-15; ADR-014 Amendment 2).',
  },
  {
    key: 'auth.magic_link_enabled',
    owner: 'auth',
    type: 'BOOLEAN',
    value: true,
    min: null,
    max: null,
    description: 'Magic-link login toggle (L-15; ADR-014 Amendment 2).',
  },
  // CODE-1 (L-15/X-6): default OFF until the Facebook provider exists (no provider today).
  {
    key: 'auth.facebook_enabled',
    owner: 'auth',
    type: 'BOOLEAN',
    value: false,
    min: null,
    max: null,
    description:
      'Facebook login toggle (L-15); default off until the Facebook provider exists (X-6); the kill switch flag is auth.facebook.enabled.',
  },
  // CODE-1 (G-02; PRD A-01; R-1): the supported-currency allow-list is configuration data.
  // Appended last so existing setting ids do not shift.
  {
    key: 'money.supported_currencies',
    owner: 'payments',
    type: 'JSON',
    value: ['INR'],
    min: null,
    max: null,
    description:
      'Supported-currency allow-list: JSON array of ISO-4217 alpha-3 codes the kernel money helpers accept (PRD A-01; R-1).',
  },
];

// P6-02: the `event_types` reference taxonomy (DATA_MODEL §5: "Seeded from the prompt's
// categories: wedding, birthday, anniversary, baby announcement, engagement, party,
// religious-cultural, other"). Reference data, not an enum (T-020). `default_features_minor`
// pre-sets the children flag for birthday / baby announcement (ADR-009; DATA_GOVERNANCE).
// Appended idempotently; fixed ids so a re-run inserts nothing.
const eventTypes = [
  { slug: 'wedding', name: 'Wedding', defaultFeaturesMinor: false, sort: 0 },
  { slug: 'birthday', name: 'Birthday', defaultFeaturesMinor: true, sort: 1 },
  { slug: 'anniversary', name: 'Anniversary', defaultFeaturesMinor: false, sort: 2 },
  { slug: 'baby-announcement', name: 'Baby announcement', defaultFeaturesMinor: true, sort: 3 },
  { slug: 'engagement', name: 'Engagement', defaultFeaturesMinor: false, sort: 4 },
  { slug: 'party', name: 'Party', defaultFeaturesMinor: false, sort: 5 },
  {
    slug: 'religious-cultural',
    name: 'Religious / cultural',
    defaultFeaturesMinor: false,
    sort: 6,
  },
  { slug: 'other', name: 'Other', defaultFeaturesMinor: false, sort: 7 },
];

const flagId = (i) => `01900000-0000-7000-8000-0000000004${String(i + 1).padStart(2, '0')}`;
const flagVersionId = (i) => `01900000-0000-7000-8000-0000000005${String(i + 1).padStart(2, '0')}`;
const settingId = (i) => `01900000-0000-7000-8000-0000000006${String(i + 1).padStart(2, '0')}`;
const settingVersionId = (i) =>
  `01900000-0000-7000-8000-0000000007${String(i + 1).padStart(2, '0')}`;
const eventTypeId = (i) => `01900000-0000-7000-8000-0000000009${String(i + 1).padStart(2, '0')}`;
const json = (value) => JSON.stringify(value);

function target(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}${parsed.pathname}`;
  } catch {
    return '(unparseable DATABASE_URL)';
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('REFUSED: the dev seed never runs against production.');
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is required (owner/migration role, throwaway local database).');
    process.exit(1);
  }

  const client = new Client({ connectionString: url });
  await client.connect();
  const inserted = {};
  const bump = (table, n) => {
    inserted[table] = (inserted[table] ?? 0) + (n ?? 0);
  };

  try {
    await client.query('BEGIN');

    for (const t of tenants) {
      const r = await client.query(
        `INSERT INTO "tenants" (id, slug, name, kind, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $5) ON CONFLICT (id) DO NOTHING`,
        [t.id, t.slug, t.name, t.kind, SEED_TIME],
      );
      bump('tenants', r.rowCount);
    }

    for (const u of users) {
      const r = await client.query(
        `INSERT INTO "users" (id, tenant_id, email, email_verified_at, name, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6) ON CONFLICT (id) DO NOTHING`,
        [u.id, u.tenantId, u.email, u.emailVerifiedAt, u.name, SEED_TIME],
      );
      bump('users', r.rowCount);
    }

    for (const w of workspaces) {
      const r = await client.query(
        `INSERT INTO "workspaces" (id, tenant_id, kind, name, owner_user_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6) ON CONFLICT (id) DO NOTHING`,
        [w.id, w.tenantId, w.kind, w.name, w.ownerUserId, SEED_TIME],
      );
      bump('workspaces', r.rowCount);
    }

    for (const m of memberships) {
      const r = await client.query(
        `INSERT INTO "memberships" (id, tenant_id, workspace_id, user_id, role, permissions, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
        [m.id, m.tenantId, m.workspaceId, m.userId, m.role, m.permissions, SEED_TIME],
      );
      bump('memberships', r.rowCount);
    }

    for (const [i, f] of flags.entries()) {
      const id = flagId(i);
      const versionId = flagVersionId(i);
      const r = await client.query(
        `INSERT INTO "feature_flags"
           (id, key, type, owner_module, description, default_value, published_version_id, is_kill_switch, created_at)
         VALUES ($1, $2, 'BOOLEAN', $3, $4, $5::jsonb, NULL, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [id, f.key, f.owner, `Dev seed kill switch: ${f.key}`, json(f.value), f.kill, SEED_TIME],
      );
      bump('feature_flags', r.rowCount);
      const rv = await client.query(
        `INSERT INTO "flag_versions"
           (id, flag_id, version, rules, status, published_by, published_at, reason, created_at)
         VALUES ($1, $2, 1, '{}'::jsonb, 'PUBLISHED', $3, $4, $5, $4)
         ON CONFLICT (id) DO NOTHING`,
        [versionId, id, U.owner, SEED_TIME, 'P5-04 deterministic dev seed'],
      );
      bump('flag_versions', rv.rowCount);
      await client.query(
        `UPDATE "feature_flags" SET published_version_id = $2
         WHERE id = $1 AND published_version_id IS NULL`,
        [id, versionId],
      );
    }

    for (const [i, s] of settings.entries()) {
      const id = settingId(i);
      const versionId = settingVersionId(i);
      const r = await client.query(
        `INSERT INTO "platform_settings"
           (id, key, owner_module, value_type, value, default_value, min_value, max_value,
            legal_basis, requires_approval, apply_delay_hours, version, description,
            updated_by, approved_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $5::jsonb, $6::jsonb, $7::jsonb,
                 $8, true, 0, 1, $9, $10, $11, $12, $12)
         ON CONFLICT (id) DO NOTHING`,
        [
          id,
          s.key,
          s.owner,
          s.type,
          json(s.value),
          s.min === null ? null : json(s.min),
          s.max === null ? null : json(s.max),
          s.legalBasis ?? null,
          s.description,
          U.owner,
          U.planner,
          SEED_TIME,
        ],
      );
      bump('platform_settings', r.rowCount);
      const rv = await client.query(
        `INSERT INTO "platform_setting_versions"
           (id, setting_id, version, value, effective_at, changed_by, approved_by, reason, created_at)
         VALUES ($1, $2, 1, $3::jsonb, $4, $5, $6, $7, $4)
         ON CONFLICT (id) DO NOTHING`,
        [
          versionId,
          id,
          json(s.value),
          SEED_TIME,
          U.owner,
          U.planner,
          'P5-04 deterministic dev seed',
        ],
      );
      bump('platform_setting_versions', rv.rowCount);
    }

    for (const [i, et] of eventTypes.entries()) {
      const r = await client.query(
        `INSERT INTO "event_types"
           (id, slug, name_i18n, default_features_minor, sort, status, created_at)
         VALUES ($1, $2, $3::jsonb, $4, $5, 'ACTIVE', $6)
         ON CONFLICT (id) DO NOTHING`,
        [
          eventTypeId(i),
          et.slug,
          json({ en: et.name }),
          et.defaultFeaturesMinor,
          et.sort,
          SEED_TIME,
        ],
      );
      bump('event_types', r.rowCount);
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }

  // Verify every fixed row exists, then print the state the next reader can check.
  const expected = [
    ['tenants', Object.values(T)],
    ['users', Object.values(U)],
    ['workspaces', Object.values(W)],
    ['memberships', Object.values(M)],
    ['feature_flags', flags.map((_, i) => flagId(i))],
    ['flag_versions', flags.map((_, i) => flagVersionId(i))],
    ['platform_settings', settings.map((_, i) => settingId(i))],
    ['platform_setting_versions', settings.map((_, i) => settingVersionId(i))],
    ['event_types', eventTypes.map((_, i) => eventTypeId(i))],
  ];
  let missing = 0;
  for (const [table, ids] of expected) {
    const r = await client.query(
      `SELECT count(*)::int AS n FROM "${table}" WHERE id = ANY($1::uuid[])`,
      [ids],
    );
    if (r.rows[0].n !== ids.length) {
      console.error(`MISSING: ${table} has ${r.rows[0].n}/${ids.length} seed rows`);
      missing += 1;
    }
  }

  console.log(`dev seed -> ${target(url)}`);
  for (const [table, ids] of expected) {
    console.log(
      `  ${table.padEnd(26)} ${ids.length} rows (${inserted[table] ?? 0} inserted this run)`,
    );
  }
  const flagsOn = await client.query(`SELECT key, default_value FROM "feature_flags" ORDER BY key`);
  for (const row of flagsOn.rows) {
    console.log(`  flag ${row.key.padEnd(24)} default=${JSON.stringify(row.default_value)}`);
  }
  await client.end();

  if (missing) {
    console.error(`dev seed FAILED: ${missing} table(s) incomplete`);
    process.exit(1);
  }
  console.log('dev seed OK (idempotent: re-run to see 0 inserted)');
}

main().catch((error) => {
  console.error(`dev seed FAILED: ${error.message}`);
  process.exit(1);
});
