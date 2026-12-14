import type { Clock } from './clock.ts';
import type { SqlPool, SqlQueryable } from './db.ts';
import type { EventId, GuestId, InfluencerId, LinkId, TenantId, UserId } from './ids.ts';

/**
 * Request, tenant and actor context (KERNEL.md §2; ADR-005).
 *
 * The context is **passed explicitly** — to the HTTP layer, to services, to jobs — and is
 * never held in a module-level variable or an ambient store. That is the P5-05 card's rule
 * ("carried explicitly, no ambient globals") and it is what makes two concurrent tenants in
 * one process impossible to mix up in kernel code.
 *
 * Tenancy reaches PostgreSQL the way P5-01 proved: inside the transaction, `set_config(…,
 * true)` sets `app.tenant_id` / `app.actor_id` / `app.actor_type` for that transaction only,
 * so a pooled connection never carries one request's tenant into the next.
 */

export type Realm = 'customer' | 'staff' | 'partner' | 'guest' | 'system';

export type WorkspaceRole = 'owner' | 'co_host' | 'viewer';

export type StaffRole =
  'super_admin' | 'admin' | 'finance' | 'marketing' | 'support' | 'template_designer';

export type GuestCapability =
  | 'view_invitation'
  | 'rsvp'
  | 'blessing'
  | 'declare_gift'
  | 'upload_photo'
  | 'delete_own_photo'
  | 'like_photo'
  | 'report_content';

export type Actor =
  | {
      readonly type: 'user';
      readonly userId: UserId;
      readonly tenantId: TenantId;
      readonly workspaceRoles: Readonly<Record<string, WorkspaceRole>>;
    }
  | {
      readonly type: 'staff';
      readonly staffId: UserId;
      readonly roles: readonly StaffRole[];
      readonly mfa: boolean;
      readonly stepUpAt?: Date;
    }
  | {
      readonly type: 'partner';
      readonly influencerId: InfluencerId;
      readonly userId: UserId;
      readonly payoutsEnabled: boolean;
    }
  | {
      readonly type: 'guest';
      readonly linkId: LinkId;
      readonly guestId: GuestId;
      readonly eventId: EventId;
      readonly capabilities: readonly GuestCapability[];
    }
  | { readonly type: 'system'; readonly job: string };

export interface RequestContext {
  /** From `X-Request-Id` (validated) or generated; echoed and put in error bodies. */
  readonly requestId: string;
  /** The requestId or eventId that caused this unit of work (jobs and outbox relays). */
  readonly causationId?: string;
  /** OpenTelemetry trace id. */
  readonly traceId: string;
  readonly realm: Realm;
  readonly actor: Actor;
  /**
   * The tenant the transaction is scoped to. `null` means "no tenant context": RLS
   * policies deny everything, which is the correct behaviour for a system operation that
   * has not resolved its tenant yet.
   */
  readonly tenantId: TenantId | null;
  /** BCP-47 tag; display-time formatting only, never stored timestamps. */
  readonly locale: string;
  readonly clock: Clock;
  /** Coarse, edge-derived location — never the raw IP beyond the rate-limit layer. */
  readonly ipCoarse?: string;
}

/** The fields a transaction needs; a full RequestContext satisfies it. */
export interface TenantScope {
  readonly tenantId: TenantId | null;
  readonly actor: Actor;
  readonly clock: Clock;
}

/** The actor's database identity (`app.actor_id`). */
export function actorIdOf(actor: Actor): string {
  switch (actor.type) {
    case 'user':
      return actor.userId;
    case 'staff':
      return actor.staffId;
    case 'partner':
      return actor.userId;
    case 'guest':
      return actor.guestId;
    case 'system':
      return `system:${actor.job}`;
  }
}

/**
 * Run `fn` inside a transaction on one dedicated connection: BEGIN, `fn`, COMMIT; on a
 * throw it ROLLs BACK and rethrows the original error. The session is always released.
 */
export async function runInTransaction<T>(
  db: SqlPool,
  fn: (tx: SqlQueryable) => Promise<T>,
): Promise<T> {
  const session = await db.connect();
  try {
    await session.query('BEGIN');
    let result: T;
    try {
      result = await fn(session);
    } catch (error) {
      try {
        await session.query('ROLLBACK');
      } catch {
        // The connection died. The original error is the one worth reporting; the pool
        // discards a broken session on release.
      }
      throw error;
    }
    await session.query('COMMIT');
    return result;
  } finally {
    session.release();
  }
}

/**
 * The tenancy helper: a transaction with `app.tenant_id` / `app.actor_id` /
 * `app.actor_type` set transaction-locally (ADR-005 §4; the form P5-01 proved with
 * `set_config(..., true)`). Every statement `fn` runs on `tx` sees the setting; the
 * connection returns to the pool with no tenant attached.
 */
export async function withTenantTx<T>(
  db: SqlPool,
  scope: TenantScope,
  fn: (tx: SqlQueryable) => Promise<T>,
): Promise<T> {
  return runInTransaction(db, async (tx) => {
    await tx.query(
      `SELECT set_config('app.tenant_id', $1, true),
              set_config('app.actor_id', $2, true),
              set_config('app.actor_type', $3, true)`,
      [scope.tenantId ?? '', actorIdOf(scope.actor), scope.actor.type],
    );
    return fn(tx);
  });
}
