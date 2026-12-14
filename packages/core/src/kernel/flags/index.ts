/**
 * `kernel/flags` — the feature-flag client (KERNEL.md §11; ADR-012; P5-10).
 * Import through `@inv/core` only.
 */
export type {
  EvaluationContext,
  OpenFeatureErrorCode,
  OpenFeatureProvider,
  ProviderMetadata,
  ResolutionDetails,
  StandardResolutionReason,
} from './openfeature.ts';

export { evaluateFlagRules, flagRulesSchema, rolloutBucket } from './rules.ts';
export type { EvaluateFlagRulesInput, ExpectedValueType, FlagRules, RuleOutcome } from './rules.ts';

export { createFlagVersionStore, FLAG_SNAPSHOT_SQL } from './store.ts';
export type { FlagStore, FlagVersionSnapshot, PublishedFlagVersion } from './store.ts';

export { createFlagProvider, DEFAULT_FLAG_CACHE_TTL_MS, FLAG_PROVIDER_NAME } from './provider.ts';
export type { FlagEvaluationFailure, FlagProvider, FlagProviderOptions } from './provider.ts';

export { createFlagClient } from './client.ts';
export type { FlagClient, FlagClientOptions } from './client.ts';
