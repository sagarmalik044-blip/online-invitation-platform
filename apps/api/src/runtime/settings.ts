/**
 * The settings seam (owner rule R-1: business settings are data, never code).
 *
 * `GET /v1/auth/methods` reads login-method switches from `platform_settings`. P5-10 builds the
 * full versioned config registry on top of this shape; P5-08/P5-09 consume it with an actor
 * context. For the skeleton the reader is deliberately dumb: one query, strict types.
 */
import { asDependencyError } from './db-errors.ts';

export interface SettingsReader {
  /** Only rows that exist come back; the caller applies the documented default. */
  getBooleans(keys: readonly string[]): Promise<ReadonlyMap<string, boolean>>;
  /**
   * JSON-typed settings (`value_type = JSON`), e.g. `money.supported_currencies` (CODE-1 /
   * G-02). Only rows that exist come back; the caller applies the registry default and
   * validates the stored shape.
   */
  getJson(keys: readonly string[]): Promise<ReadonlyMap<string, unknown>>;
}

/** The structural slice of `@inv/db`'s `DbClient` this reader needs. */
export interface SqlReader {
  query<T>(text: string, values?: unknown[]): Promise<{ rows: T[] }>;
}

interface SettingRow {
  readonly key: string;
  readonly value: unknown;
}

async function readSettingRows(db: SqlReader, keys: readonly string[]): Promise<SettingRow[]> {
  if (keys.length === 0) return [];
  try {
    const { rows } = await db.query<SettingRow>(
      'select key, value from platform_settings where key = any($1::text[])',
      [[...keys]],
    );
    return rows;
  } catch (error) {
    // A database that is down or restarting is a dependency failure (503), not a bug (500).
    const dependencyError = asDependencyError(error);
    if (dependencyError !== undefined) throw dependencyError;
    throw error;
  }
}

export function createSettingsReader(db: SqlReader): SettingsReader {
  return {
    async getBooleans(keys) {
      const values = new Map<string, boolean>();
      for (const row of await readSettingRows(db, keys)) {
        if (typeof row.value !== 'boolean') {
          // A setting whose stored type contradicts its value_type is data corruption: an
          // unexpected server-side failure, not a client error. It becomes INTERNAL (500) and
          // the message never reaches the caller (Bible §9).
          throw new TypeError(`platform_settings.${row.key} is not a boolean setting`);
        }
        values.set(row.key, row.value);
      }
      return values;
    },
    async getJson(keys) {
      const values = new Map<string, unknown>();
      for (const row of await readSettingRows(db, keys)) {
        values.set(row.key, row.value);
      }
      return values;
    },
  };
}
