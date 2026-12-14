/**
 * OpenFeature-compatible feature-flag interface (KERNEL.md §11; ADR-012 §1).
 *
 * The shapes below mirror the OpenFeature provider contract — `EvaluationContext`,
 * `ResolutionDetails`, the standard resolution reasons and error codes — so the in-house
 * provider can be swapped for a vendor provider or driven by the official
 * `@openfeature/server-sdk` client without touching a call site (ADR-012 §1: "exposed
 * through the OpenFeature interface so a vendor can be swapped in later"). No vendor SDK is
 * imported in this phase: the in-house provider backed by `flag_versions` is the only one.
 *
 * Provider contract that matters here (P5-10): **evaluation never throws**. Every failure is
 * a `ResolutionDetails` carrying `errorCode`/`errorMessage` and the caller's declared safe
 * value in `value`.
 */

/** The targeting context of one evaluation (KERNEL.md §11: tenant, user, segment, environment). */
export interface EvaluationContext {
  /** Stable subject key for percentage bucketing (OpenFeature's `targetingKey`). */
  readonly targetingKey?: string;
  readonly tenantId?: string;
  readonly userId?: string;
  readonly segment?: string;
  readonly environment?: string;
}

/** OpenFeature standard resolution reasons (the subset the in-house provider emits). */
export type StandardResolutionReason =
  | 'STATIC'
  | 'DEFAULT'
  | 'TARGETING_MATCH'
  | 'SPLIT'
  | 'CACHED'
  | 'DISABLED'
  | 'UNKNOWN'
  | 'STALE'
  | 'ERROR';

/** OpenFeature standard error codes (the subset the in-house provider emits). */
export type OpenFeatureErrorCode =
  | 'PROVIDER_NOT_READY'
  | 'FLAG_NOT_FOUND'
  | 'PARSE_ERROR'
  | 'TYPE_MISMATCH'
  | 'TARGETING_KEY_MISSING'
  | 'INVALID_CONTEXT'
  | 'GENERAL';

export interface ResolutionDetails<T> {
  readonly value: T;
  readonly variant?: string;
  readonly reason?: StandardResolutionReason;
  readonly errorCode?: OpenFeatureErrorCode;
  readonly errorMessage?: string;
  readonly flagMetadata?: Readonly<Record<string, string | number | boolean>>;
}

export interface ProviderMetadata {
  readonly name: string;
}

/** The OpenFeature provider interface, as defined by the OpenFeature specification. */
export interface OpenFeatureProvider {
  readonly metadata: ProviderMetadata;
  resolveBooleanEvaluation(
    flagKey: string,
    defaultValue: boolean,
    context: EvaluationContext,
  ): Promise<ResolutionDetails<boolean>>;
  resolveStringEvaluation(
    flagKey: string,
    defaultValue: string,
    context: EvaluationContext,
  ): Promise<ResolutionDetails<string>>;
  resolveNumberEvaluation(
    flagKey: string,
    defaultValue: number,
    context: EvaluationContext,
  ): Promise<ResolutionDetails<number>>;
  resolveObjectEvaluation<T>(
    flagKey: string,
    defaultValue: T,
    context: EvaluationContext,
  ): Promise<ResolutionDetails<T>>;
}
