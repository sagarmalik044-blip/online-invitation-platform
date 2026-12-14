/**
 * The `flag_versions` read (P5-10; ADR-012 §2).
 *
 * One query loads every flag with its **published** version. `feature_flags.published_version_id`
 * points at the immutable `flag_versions` row (migration 001; ADR-012 Amendment 3: the version
 * row is the immutable rule set; there is no separate audit table). A flag whose
 * `published_version_id` is NULL has `version: null` — the provider returns the declared safe
 * value for it rather than guessing from `default_value`.
 *
 * The read runs as the calling role: `app_api` and `app_worker` hold SELECT on both tables
 * (migration 001 grants, packages/db/README.md "Grants and RLS actually applied").
 */
import type { FlagType } from '@inv/contracts';
import type { SqlQueryable } from '../db.ts';

export interface PublishedFlagVersion {
  readonly id: string;
  readonly version: number;
  readonly status: string;
  readonly rules: unknown;
}

export interface FlagVersionSnapshot {
  readonly key: string;
  readonly type: FlagType;
  readonly defaultValue: unknown;
  readonly isKillSwitch: boolean;
  /** The published version, or null when the flag has no published version. */
  readonly version: PublishedFlagVersion | null;
}

export interface FlagStore {
  loadFlags(): Promise<readonly FlagVersionSnapshot[]>;
}

interface FlagRow {
  readonly key: string;
  readonly type: string;
  readonly defaultValue: unknown;
  readonly isKillSwitch: boolean;
  readonly versionId: string | null;
  readonly version: number | null;
  readonly status: string | null;
  readonly rules: unknown;
}

/**
 * `published_version_id` is a unique FK to `flag_versions(id)`, so the LEFT JOIN yields at
 * most one version row per flag. Ordered by key so the snapshot map is deterministic.
 */
export const FLAG_SNAPSHOT_SQL = `
  select f.key,
         f.type::text as "type",
         f.default_value as "defaultValue",
         f.is_kill_switch as "isKillSwitch",
         v.id::text as "versionId",
         v.version as "version",
         v.status::text as "status",
         v.rules as "rules"
  from feature_flags f
  left join flag_versions v on v.id = f.published_version_id
  order by f.key
`;

export function createFlagVersionStore(db: SqlQueryable): FlagStore {
  return {
    async loadFlags(): Promise<readonly FlagVersionSnapshot[]> {
      const { rows } = await db.query<FlagRow>(FLAG_SNAPSHOT_SQL);
      return rows.map((row) => ({
        key: row.key,
        type: row.type as FlagType,
        defaultValue: row.defaultValue,
        isKillSwitch: row.isKillSwitch,
        version:
          row.versionId === null
            ? null
            : {
                id: row.versionId,
                version: row.version ?? 0,
                status: row.status ?? '',
                rules: row.rules,
              },
      }));
    },
  };
}
