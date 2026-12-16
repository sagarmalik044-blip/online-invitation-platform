import { userProfileSchema, type UpdateMeRequest, type UserProfile } from '@inv/contracts';
import {
  AppError,
  withTenantTx,
  type Actor,
  type Clock,
  type SqlPool,
  type TenantId,
} from '@inv/core';

/**
 * The users module's own-profile repository (P6-01; ENDPOINT_CATALOGUE_R1 §2; FR-USER-01).
 *
 * `GET /v1/me` and `PATCH /v1/me` act on the caller's own row only: every statement filters
 * `id = actor.userId AND tenant_id = actor.tenantId`, so even though `users` carries no RLS
 * (migration 001: the identity tables are protected by grants + the policy layer,
 * ADR-021 Amendment 1 Decision 3) a wrong or missing tenant predicate returns 0 rows and the
 * handler refuses with `401 UNAUTHENTICATED` — never another account's profile.
 *
 * `users` is a migration-001 foundation table: `app_api` already holds SELECT, INSERT and
 * UPDATE on it (`\dp` measured in the card comment), so no migration is added. The UPDATE
 * sets `updated_at` from the injected kernel clock (no `new Date()` in product code) and
 * returns the row so the response is the stored profile, not the request echo.
 *
 * `phone_e164` is UNIQUE (migration 001 `users_phone_e164_key`): a second account claiming
 * the same number is `409 DUPLICATE` with `details.field = "phone"`.
 */

export interface UpdateProfileInput {
  readonly actor: Actor;
  readonly body: UpdateMeRequest;
}

export interface UserProfileRepository {
  /** The caller's own profile. `401 UNAUTHENTICATED` when the row is gone (deleted account). */
  getProfile(actor: Actor): Promise<UserProfile>;
  /** Partial update of name / phone / locale on the caller's own row; returns the stored profile. */
  updateProfile(input: UpdateProfileInput): Promise<UserProfile>;
}

export interface UserProfileRepositoryOptions {
  readonly clock: Clock;
}

interface UserProfileRow {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly phone_e164: string | null;
  readonly locale: string;
  readonly email_verified_at: Date | null;
}

const PROFILE_COLUMNS = 'id, email, name, phone_e164, locale, email_verified_at';

function toProfile(row: UserProfileRow): UserProfile {
  return userProfileSchema.parse({
    userId: row.id,
    email: row.email,
    emailVerified: row.email_verified_at !== null,
    name: row.name,
    phone: row.phone_e164,
    locale: row.locale,
  });
}

function actorTenant(actor: Actor): TenantId | null {
  return actor.type === 'user' ? actor.tenantId : null;
}

export function createUserProfileRepository(
  db: SqlPool,
  options: UserProfileRepositoryOptions,
): UserProfileRepository {
  const clock = options.clock;

  return {
    async getProfile(actor) {
      const tenantId = actorTenant(actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');

      const row = await withTenantTx(db, { tenantId, actor, clock }, async (tx) => {
        const result = await tx.query<UserProfileRow>(
          `SELECT ${PROFILE_COLUMNS}
             FROM users
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
          [actor.type === 'user' ? actor.userId : '', tenantId],
        );
        return result.rows[0];
      });
      // A valid session whose user row is gone (deleted account) is an authentication
      // failure, not a 404: there is no other profile to fall back to.
      if (row === undefined) throw new AppError('UNAUTHENTICATED');
      return toProfile(row);
    },

    async updateProfile(input) {
      const tenantId = actorTenant(input.actor);
      if (tenantId === null) throw new AppError('FORBIDDEN');
      const userId = input.actor.type === 'user' ? input.actor.userId : '';
      const { body } = input;

      // Build the SET list from the fields present; `phone: null` clears phone_e164.
      const assignments: string[] = [];
      const values: unknown[] = [];
      const set = (column: string, value: unknown): void => {
        values.push(value);
        assignments.push(`${column} = $${values.length}`);
      };
      if (body.name !== undefined) set('name', body.name);
      if (body.phone !== undefined) set('phone_e164', body.phone);
      if (body.locale !== undefined) set('locale', body.locale);
      set('updated_at', clock.now());

      values.push(userId);
      const userIdParam = values.length;
      values.push(tenantId);
      const tenantParam = values.length;

      try {
        const row = await withTenantTx(db, { tenantId, actor: input.actor, clock }, async (tx) => {
          const result = await tx.query<UserProfileRow>(
            `UPDATE users
                SET ${assignments.join(', ')}
              WHERE id = $${userIdParam} AND tenant_id = $${tenantParam} AND deleted_at IS NULL
              RETURNING ${PROFILE_COLUMNS}`,
            values,
          );
          return result.rows[0];
        });
        if (row === undefined) throw new AppError('UNAUTHENTICATED');
        return toProfile(row);
      } catch (error) {
        if (error instanceof AppError) throw error;
        if (typeof error === 'object' && error !== null) {
          const code = (error as { code?: unknown }).code;
          const constraint = (error as { constraint?: unknown }).constraint;
          if (code === '23505' && constraint === 'users_phone_e164_key') {
            throw new AppError('DUPLICATE', { details: { field: 'phone' } });
          }
        }
        throw error;
      }
    },
  };
}
