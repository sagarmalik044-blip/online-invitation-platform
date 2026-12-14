import type { Actor, ResourceRef } from '@inv/core';
import type { AuthSessionSnapshot } from '../auth/server.ts';

/** Hono context variables shared by every route (P5-06; P5-09 adds the policy outcome). */
export interface ApiVariables {
  /** Validated `X-Request-Id` from the caller, or one the server generated. */
  requestId: string;
  /** Set by the policy guard on an allowed request. */
  policyActor?: Actor;
  /** Set by the policy guard: the resource the decision was made on. */
  policyResource?: ResourceRef;
  /** Set by the policy guard: the session the actor was resolved from. */
  policySession?: AuthSessionSnapshot;
}

export type ApiEnv = { Variables: ApiVariables };
