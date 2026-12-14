/**
 * Flag rule-set validation and evaluation (ADR-012 §2; KERNEL.md §11; P5-10).
 *
 * Evaluation order (P5-10 card): **tenant override → rollout → declared default**.
 *
 * `flag_versions.rules` is a validated JSON document. The shape accepted in this phase is:
 *
 * ```json
 * {
 *   "tenants": { "<tenantId>": true | false },
 *   "rollout": { "percentage": 0..100 }
 * }
 * ```
 *
 *  - `tenants` — an explicit per-tenant override; it wins over rollout and default.
 *  - `rollout` — deterministic percentage split for boolean flags: the subject is bucketed
 *    by SHA-256 of `flagKey + subjectId` (KERNEL.md §11) into 0–99; inside the percentage
 *    the flag is ON (`true`), outside it is OFF (`false`). A context with no subject key
 *    (targetingKey / userId / tenantId) is outside the rollout.
 *  - anything else (no matching override, no rollout) — the flag's declared default
 *    (`feature_flags.default_value`).
 *
 * An unrecognised rule field or a value of the wrong type is **not** ignored: it fails
 * evaluation and the provider returns the caller's declared safe value. Segment, user-group,
 * entitlement and environment rules are named by ADR-012/FR-FF-01 but have no producer yet;
 * they join this schema with the `features` module's publish action.
 */
import { createHash } from 'node:crypto';
import { z } from '@inv/contracts';
import type { FlagType } from '@inv/contracts';
import type {
  EvaluationContext,
  OpenFeatureErrorCode,
  StandardResolutionReason,
} from './openfeature.ts';

const ruleValueSchema = z.union([z.boolean(), z.string(), z.number()]);

export const flagRulesSchema = z.strictObject({
  tenants: z.record(z.string().min(1), ruleValueSchema).optional(),
  rollout: z
    .strictObject({
      /** Share of subjects (0–100) for whom the boolean flag is ON. */
      percentage: z.number().min(0).max(100),
    })
    .optional(),
});

export type FlagRules = z.infer<typeof flagRulesSchema>;

export type ExpectedValueType = 'boolean' | 'string' | 'number' | 'object';

/**
 * Deterministic 0–99 bucket of `flagKey + subjectId` (KERNEL.md §11). Stable for the same
 * flag and subject, so a rollout never re-buckets a visitor.
 */
export function rolloutBucket(flagKey: string, subjectId: string): number {
  const digest = createHash('sha256').update(`${flagKey}${subjectId}`, 'utf8').digest();
  return digest.readUInt32BE(0) % 100;
}

function valueMatches(value: unknown, expects: ExpectedValueType): boolean {
  if (expects === 'object') return typeof value === 'object' && value !== null;
  return typeof value === expects;
}

function flagTypeSupports(flagType: FlagType, expects: ExpectedValueType): boolean {
  if (expects === 'boolean') return flagType === 'BOOLEAN';
  if (expects === 'number') return flagType === 'NUMBER';
  // VARIANT carries string variant keys (and object payloads).
  return flagType === 'VARIANT';
}

export type RuleOutcome =
  | {
      readonly ok: true;
      readonly value: unknown;
      readonly variant: string;
      readonly reason: StandardResolutionReason;
    }
  | { readonly ok: false; readonly errorCode: OpenFeatureErrorCode; readonly errorMessage: string };

function mismatch(message: string): RuleOutcome {
  return { ok: false, errorCode: 'TYPE_MISMATCH', errorMessage: message };
}

export interface EvaluateFlagRulesInput {
  readonly flagKey: string;
  readonly flagType: FlagType;
  readonly defaultValue: unknown;
  readonly rules: unknown;
  readonly context: EvaluationContext;
  readonly expects: ExpectedValueType;
}

export function evaluateFlagRules(input: EvaluateFlagRulesInput): RuleOutcome {
  if (!flagTypeSupports(input.flagType, input.expects)) {
    return mismatch(`flag type ${input.flagType} does not resolve as ${input.expects}`);
  }

  const parsed = flagRulesSchema.safeParse(input.rules);
  if (!parsed.success) {
    return {
      ok: false,
      errorCode: 'PARSE_ERROR',
      errorMessage: 'flag version rules are not a recognised rule set',
    };
  }
  const rules = parsed.data;

  // 1. Tenant override.
  const tenantId = input.context.tenantId;
  if (
    tenantId !== undefined &&
    rules.tenants !== undefined &&
    Object.prototype.hasOwnProperty.call(rules.tenants, tenantId)
  ) {
    const override = rules.tenants[tenantId];
    if (!valueMatches(override, input.expects)) {
      return mismatch('tenant override value does not match the requested flag type');
    }
    return { ok: true, value: override, variant: 'tenant-override', reason: 'TARGETING_MATCH' };
  }

  // 2. Rollout (boolean flags only: inside the percentage is ON, outside is OFF).
  if (rules.rollout !== undefined) {
    if (input.expects !== 'boolean') {
      return mismatch('percentage rollout applies to boolean flags only');
    }
    const subjectId = input.context.targetingKey ?? input.context.userId ?? input.context.tenantId;
    if (subjectId === undefined) {
      return { ok: true, value: false, variant: 'rollout:off', reason: 'SPLIT' };
    }
    const bucket = rolloutBucket(input.flagKey, subjectId);
    const inside = bucket < rules.rollout.percentage;
    return {
      ok: true,
      value: inside,
      variant: inside ? 'rollout:on' : 'rollout:off',
      reason: 'SPLIT',
    };
  }

  // 3. Declared default (`feature_flags.default_value`).
  if (!valueMatches(input.defaultValue, input.expects)) {
    return mismatch('declared default value does not match the requested flag type');
  }
  return { ok: true, value: input.defaultValue, variant: 'default', reason: 'DEFAULT' };
}
