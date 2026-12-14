import type { BetterAuthOptions } from 'better-auth';

/**
 * The Better Auth storage mapping for InvitationHub (ADR-021 point 2; DATA_MODEL §1).
 *
 * Better Auth's own model names are `user`, `session`, `account`, `verification` and — with the
 * two-factor plugin — `twoFactor`. InvitationHub already owns `users` (the 139-model schema);
 * the four tables ADR-021 deferred to P5-08 are `auth_session`, `auth_account`,
 * `auth_verification` and `auth_two_factor`. This module maps Better Auth's model/field names
 * to those tables and to the schema's snake_case columns, so the runtime adapter and the
 * Prisma generator (the Better Auth CLI) read the same definition.
 *
 * Two mappings are not one-to-one and are deliberate:
 *
 * 1. `users.email_verified_at` is a `timestamptz`, but Better Auth's `emailVerified` is a
 *    boolean. It is overridden through `additionalFields` (which, by Better Auth's merge order
 *    in `get-tables`, replaces the built-in field) with `type: "date"` and a transform:
 *    a boolean written by Better Auth becomes a timestamp (or NULL), and the column read back
 *    becomes a boolean again. The API therefore still reports `emailVerified: boolean`.
 * 2. `users.tenant_id` is NOT NULL with no default and Better Auth does not know about it. It
 *    is an additional field whose `defaultValue` returns the deployment's default (PLATFORM)
 *    tenant, so every sign-up lands in the B2C tenant.
 *
 * `users.status`, `users.locale`, `users.created_at`/`updated_at` and the nullable columns are
 * left to the database defaults or to Better Auth's own values.
 */
export interface AuthModelOptions {
  readonly defaultTenantId: string;
  /**
   * The kernel clock (P5-05: `new Date()` is banned in product code). It is used only when
   * Better Auth writes `emailVerified: true` — the schema stores a timestamp, not a boolean.
   */
  readonly now: () => Date;
}

export function authModelOptions(
  input: AuthModelOptions,
): Pick<BetterAuthOptions, 'user' | 'session' | 'account' | 'verification'> {
  const { defaultTenantId, now } = input;

  return {
    user: {
      modelName: 'users',
      // Column names for the fields whose Prisma name is camelCase. `name`, `email` and `id`
      // are single words and already match their columns.
      fields: {
        emailVerified: 'email_verified_at',
        image: 'image_url',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
      additionalFields: {
        // Every sign-up belongs to the default B2C tenant (DATA_MODEL §1: "tenant_id (home)").
        // `input: false`: a client can never choose its own tenant.
        tenantId: {
          type: 'string',
          required: true,
          fieldName: 'tenant_id',
          input: false,
          defaultValue: () => defaultTenantId,
        },
        /**
         * Replaces Better Auth's boolean `emailVerified` with the schema's timestamp column.
         * `transform.input` runs before the value reaches the database; `transform.output`
         * runs on every row read, so callers of the auth API keep seeing a boolean.
         */
        emailVerified: {
          type: 'date',
          required: false,
          fieldName: 'email_verified_at',
          input: false,
          transform: {
            input: (value: unknown): Date | null => {
              if (value === true) return now();
              if (value === false || value === null || value === undefined) return null;
              return value instanceof Date ? value : new Date(String(value));
            },
            output: (value: unknown): boolean => value !== null && value !== undefined,
          },
        },
      },
    },
    session: {
      modelName: 'auth_session',
      fields: {
        expiresAt: 'expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        ipAddress: 'ip_address',
        userAgent: 'user_agent',
        userId: 'user_id',
      },
    },
    account: {
      modelName: 'auth_account',
      fields: {
        accountId: 'account_id',
        providerId: 'provider_id',
        userId: 'user_id',
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
        idToken: 'id_token',
        accessTokenExpiresAt: 'access_token_expires_at',
        refreshTokenExpiresAt: 'refresh_token_expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
    verification: {
      modelName: 'auth_verification',
      fields: {
        expiresAt: 'expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
  };
}
