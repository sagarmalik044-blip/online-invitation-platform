import { createHash } from 'node:crypto';
import type { SqlPool, SqlQueryable } from './db.ts';
import type { Clock } from './clock.ts';
import type { IdGenerator } from './ids.ts';
import { AppError } from './result.ts';

/**
 * The idempotency store (KERNEL.md §4) on the `idempotency_keys` table P5-04 created.
 *
 * Semantics, exactly:
 *  1. first call → the key is reserved `IN_PROGRESS` with a 30 s lock, the work runs in one
 *     transaction and the key becomes `COMPLETED` with the response stored in the same
 *     transaction;
 *  2. same key, same request hash, `COMPLETED` → the **stored response** is returned
 *     unchanged (`replayed: true`; the HTTP layer adds `Idempotent-Replayed: true`);
 *  3. same key, **different** request hash → `409 IDEMPOTENCY_KEY_REUSED`;
 *  4. same key, `IN_PROGRESS`, lock held → `409 IDEMPOTENCY_IN_PROGRESS` (retry after 2 s);
 *  5. lock expired, or the previous attempt `FAILED` → the key is taken over and the work
 *     runs again.
 *
 * The table's unique key is `(scope, key)` — the actor is part of `scope` because the
 * schema comment specifies it (`POST /v1/orders:user:<id>`), so `idempotencyScope()` builds
 * that string instead of trusting the caller to remember.
 */

export const IDEMPOTENCY_LOCK_MS = 30_000;

/** KERNEL.md §4: 24 h by default, 7 days for money scopes. Callers pass the value. */
export const IDEMPOTENCY_TTL_MS = Object.freeze({
  default: 24 * 60 * 60 * 1000,
  money: 7 * 24 * 60 * 60 * 1000,
});

/** `orders.create` + actor → `orders.create:user:<uuid>` (the table's scope column). */
export function idempotencyScope(action: string, actorId: string, actorType: string): string {
  if (action.length === 0) {
    throw new AppError('INTERNAL', { message: 'idempotencyScope: empty action' });
  }
  return `${action}:${actorType}:${actorId}`;
}

/**
 * Canonical JSON: object keys sorted recursively, `undefined` members dropped, array order
 * kept. Two request bodies that mean the same thing hash the same; a changed byte does not.
 */
export function canonicalJson(value: unknown): string {
  const normalise = (input: unknown): unknown => {
    if (input === null || typeof input === 'string' || typeof input === 'boolean') {
      return input;
    }
    if (typeof input === 'number') {
      if (!Number.isFinite(input)) {
        throw new AppError('VALIDATION_FAILED', {
          message: 'Request body contains a non-finite number',
        });
      }
      return input;
    }
    if (typeof input === 'bigint') {
      throw new AppError('VALIDATION_FAILED', {
        message: 'Request body must not contain bigint; money travels as a string',
      });
    }
    if (Array.isArray(input)) {
      return input.map((item) => (item === undefined ? null : normalise(item)));
    }
    if (typeof input === 'object') {
      const record = input as Record<string, unknown>;
      const sorted: Record<string, unknown> = {};
      for (const key of Object.keys(record).sort()) {
        const member = record[key];
        if (member === undefined) {
          continue;
        }
        sorted[key] = normalise(member);
      }
      return sorted;
    }
    throw new AppError('VALIDATION_FAILED', {
      message: `Request body contains an unserialisable ${typeof input}`,
    });
  };

  return JSON.stringify(normalise(value));
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export interface IdempotencyRequest {
  /** Action scope; build it with `idempotencyScope()`. */
  readonly scope: string;
  /** The client `Idempotency-Key` or a derived key (KERNEL.md §4 table). */
  readonly key: string;
  /** The request body to hash for the reuse check. */
  readonly requestBody: unknown;
  /** Row lifetime; defaults to 24 h (7 days for money scopes — caller passes it). */
  readonly ttlMs?: number;
  /** Reservation lock; defaults to 30 s. */
  readonly lockMs?: number;
}

export interface HandlerResponse {
  readonly status: number;
  readonly body: unknown;
}

export interface IdempotentResponse {
  /** True when a stored response was replayed instead of running the work again. */
  readonly replayed: boolean;
  readonly responseStatus: number;
  readonly responseBody: unknown;
}

export interface IdempotencyDeps {
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

interface IdempotencyRow {
  readonly id: string;
  readonly request_sha256: string;
  readonly status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  readonly response_status: number | null;
  readonly response_body: unknown;
  readonly locked_until: Date | null;
  readonly expires_at: Date;
}

const SELECT_ROW = `SELECT id, request_sha256, status, response_status, response_body, locked_until, expires_at
                     FROM idempotency_keys WHERE scope = $1 AND key = $2`;

/**
 * Run `work` under an idempotency key. `work` receives the business transaction and must
 * do everything (state change + outbox append) inside it.
 */
export async function withIdempotency(
  db: SqlPool,
  deps: IdempotencyDeps,
  request: IdempotencyRequest,
  work: (tx: SqlQueryable) => Promise<HandlerResponse>,
): Promise<IdempotentResponse> {
  const ttlMs = request.ttlMs ?? IDEMPOTENCY_TTL_MS.default;
  const lockMs = request.lockMs ?? IDEMPOTENCY_LOCK_MS;
  const requestSha256 = sha256Hex(canonicalJson(request.requestBody));

  const session = await db.connect();
  try {
    const now = deps.clock.now();
    const lockedUntil = new Date(now.getTime() + lockMs);
    const expiresAt = new Date(now.getTime() + ttlMs);
    const reservedId = deps.ids.uuidv7();

    // 1. Reserve. The insert is its own committed statement so a crashed process leaves an
    //    IN_PROGRESS row that later expires, instead of a lost reservation.
    const reserved = await session.query<{ id: string }>(
      `INSERT INTO idempotency_keys
         (id, scope, key, request_sha256, status, locked_until, created_at, expires_at)
       VALUES ($1, $2, $3, $4, 'IN_PROGRESS', $5, $6, $7)
       ON CONFLICT (scope, key) DO NOTHING
       RETURNING id`,
      [reservedId, request.scope, request.key, requestSha256, lockedUntil, now, expiresAt],
    );

    let rowId = reserved.rows[0]?.id;

    if (rowId === undefined) {
      const existing = await session.query<IdempotencyRow>(SELECT_ROW, [
        request.scope,
        request.key,
      ]);
      const row = existing.rows[0];
      if (row === undefined) {
        // The row vanished between INSERT and SELECT (retention purge) — treat as a
        // transient internal race; the caller retries with the same key.
        throw new AppError('INTERNAL', {
          message: 'Idempotency reservation disappeared; retry',
        });
      }

      if (row.expires_at.getTime() <= now.getTime()) {
        // Expired rows are equivalent to absent; take the key over as a fresh reservation.
        await session.query(
          `UPDATE idempotency_keys
              SET request_sha256 = $2, status = 'IN_PROGRESS', response_status = NULL,
                  response_body = NULL, locked_until = $3, created_at = $4, expires_at = $5
            WHERE id = $1`,
          [row.id, requestSha256, lockedUntil, now, expiresAt],
        );
        rowId = row.id;
      } else if (row.request_sha256 !== requestSha256) {
        throw new AppError('IDEMPOTENCY_KEY_REUSED', {
          message: 'This idempotency key was already used for a different request',
          details: { scope: request.scope, key: request.key },
        });
      } else if (row.status === 'COMPLETED') {
        if (row.response_status === null) {
          throw new AppError('INTERNAL', { message: 'Completed idempotency row without a status' });
        }
        return {
          replayed: true,
          responseStatus: row.response_status,
          responseBody: row.response_body,
        };
      } else if (
        row.status === 'IN_PROGRESS' &&
        row.locked_until !== null &&
        row.locked_until.getTime() > now.getTime()
      ) {
        throw new AppError('IDEMPOTENCY_IN_PROGRESS', {
          message: 'A request with this idempotency key is still in progress',
          details: { scope: request.scope, key: request.key },
          retryAfterSeconds: 2,
        });
      } else {
        // FAILED, or IN_PROGRESS with an expired lock: take over.
        await session.query(
          `UPDATE idempotency_keys
              SET status = 'IN_PROGRESS', locked_until = $2
            WHERE id = $1`,
          [row.id, lockedUntil],
        );
        rowId = row.id;
      }
    }

    // 2. Run the work and store its response in the same transaction.
    try {
      await session.query('BEGIN');
      const response = await work(session);
      const stored = await session.query<{ response_status: number; response_body: unknown }>(
        `UPDATE idempotency_keys
            SET status = 'COMPLETED', response_status = $2, response_body = $3::jsonb,
                locked_until = NULL
          WHERE id = $1
          RETURNING response_status, response_body`,
        [rowId, response.status, JSON.stringify(response.body)],
      );
      await session.query('COMMIT');

      const storedRow = stored.rows[0];
      if (storedRow === undefined) {
        throw new AppError('INTERNAL', { message: 'Idempotency row disappeared while completing' });
      }
      return {
        replayed: false,
        responseStatus: storedRow.response_status,
        responseBody: storedRow.response_body,
      };
    } catch (error) {
      try {
        await session.query('ROLLBACK');
      } catch {
        // Connection gone; the FAILED marker below is best-effort, the error still surfaces.
      }
      try {
        await session.query(
          `UPDATE idempotency_keys SET status = 'FAILED', locked_until = NULL WHERE id = $1`,
          [rowId],
        );
      } catch {
        // The row keeps its lock and expires; a later call takes it over.
      }
      throw error;
    }
  } finally {
    session.release();
  }
}
