/**
 * The in-house OpenFeature provider backed by `flag_versions` (P5-10; ADR-012 §1–§2;
 * KERNEL.md §11).
 *
 * Caching: one full snapshot (every flag + its published version) is held **in-process** for
 * a short TTL — **15 s** by default (KERNEL.md §11) — using the injected `Clock`, so tests can
 * freeze and advance time. Concurrent evaluations share one in-flight read. `invalidate()`
 * drops the snapshot; it is the hook a future `flag.changed` pub/sub invalidation calls (the
 * Redis layer and the write path land with the `features` module).
 *
 * Failure semantics (P5-10 card):
 *  - a failed store read, an unknown flag key, a flag with no published version, a version
 *    that is not PUBLISHED, unparseable rules or a type mismatch all resolve to the caller's
 *    **declared safe value** (`defaultValue` in the OpenFeature call) with `reason: 'ERROR'`
 *    and an `errorCode` — never an exception;
 *  - a snapshot read within its TTL is served without touching the store.
 */
import type { Clock } from '../clock.ts';
import type {
  EvaluationContext,
  OpenFeatureErrorCode,
  OpenFeatureProvider,
  ResolutionDetails,
} from './openfeature.ts';
import { evaluateFlagRules } from './rules.ts';
import type { ExpectedValueType } from './rules.ts';
import type { FlagStore, FlagVersionSnapshot } from './store.ts';

/** KERNEL.md §11: evaluated flag versions are cached in-process for 15 s. */
export const DEFAULT_FLAG_CACHE_TTL_MS = 15_000;

export const FLAG_PROVIDER_NAME = 'invitationhub-flag-versions';

/** An evaluation failure, reported for logs/metrics. Never contains context values or PII. */
export interface FlagEvaluationFailure {
  readonly flagKey: string;
  readonly errorCode: OpenFeatureErrorCode;
  readonly errorMessage: string;
}

export interface FlagProviderOptions {
  readonly store: FlagStore;
  readonly clock: Clock;
  /** Override the 15 s in-process TTL (tests). */
  readonly ttlMs?: number;
  /** Observability hook: called once per failed evaluation (a failed store read is one per attempt). */
  readonly onError?: (failure: FlagEvaluationFailure) => void;
}

export interface FlagProvider extends OpenFeatureProvider {
  readonly metadata: { readonly name: string };
  /** Drop the cached snapshot so the next evaluation re-reads `flag_versions`. */
  invalidate(): void;
  /** Metadata of the cached snapshot for the boot log (ENVIRONMENTS §4: flag snapshot version). */
  snapshotInfo(): {
    readonly loadedAtMs: number | null;
    readonly flagVersions: Readonly<Record<string, number>>;
  };
}

interface CachedSnapshot {
  readonly at: number;
  readonly flags: ReadonlyMap<string, FlagVersionSnapshot>;
}

export function createFlagProvider(options: FlagProviderOptions): FlagProvider {
  const ttlMs = options.ttlMs ?? DEFAULT_FLAG_CACHE_TTL_MS;
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new TypeError('flag cache ttlMs must be a positive number of milliseconds');
  }
  const name = FLAG_PROVIDER_NAME;

  let cache: CachedSnapshot | null = null;
  let loading: Promise<ReadonlyMap<string, FlagVersionSnapshot> | null> | null = null;

  const report = (flagKey: string, errorCode: OpenFeatureErrorCode, errorMessage: string): void => {
    try {
      options.onError?.({ flagKey, errorCode, errorMessage });
    } catch {
      // An observer must never turn a flag check into a request failure.
    }
  };

  const loadSnapshot = (): Promise<ReadonlyMap<string, FlagVersionSnapshot> | null> => {
    if (loading !== null) return loading;
    const pending = (async () => {
      try {
        const flags = await Promise.resolve().then(() => options.store.loadFlags());
        const map = new Map<string, FlagVersionSnapshot>();
        for (const flag of flags) map.set(flag.key, flag);
        cache = { at: options.clock.now().getTime(), flags: map };
        return map as ReadonlyMap<string, FlagVersionSnapshot>;
      } catch {
        // A failed read does not throw: the snapshot is dropped and the caller's declared
        // safe value is returned. The next evaluation retries the store.
        cache = null;
        return null;
      } finally {
        loading = null;
      }
    })();
    loading = pending;
    return pending;
  };

  const currentSnapshot = (): Promise<ReadonlyMap<string, FlagVersionSnapshot> | null> => {
    const now = options.clock.now().getTime();
    if (cache !== null && now - cache.at < ttlMs) return Promise.resolve(cache.flags);
    return loadSnapshot();
  };

  async function resolve<T>(
    flagKey: string,
    defaultValue: T,
    context: EvaluationContext,
    expects: ExpectedValueType,
  ): Promise<ResolutionDetails<T>> {
    const failed = (
      errorCode: OpenFeatureErrorCode,
      errorMessage: string,
    ): ResolutionDetails<T> => {
      report(flagKey, errorCode, errorMessage);
      return { value: defaultValue, reason: 'ERROR', errorCode, errorMessage };
    };

    try {
      const flags = await currentSnapshot();
      if (flags === null) return failed('GENERAL', 'flag store read failed');

      const flag = flags.get(flagKey);
      if (flag === undefined)
        return failed('FLAG_NOT_FOUND', 'flag is not declared in feature_flags');
      if (flag.version === null) return failed('GENERAL', 'flag has no published version');
      if (flag.version.status !== 'PUBLISHED') {
        return failed('GENERAL', 'flag version is not PUBLISHED');
      }

      const outcome = evaluateFlagRules({
        flagKey,
        flagType: flag.type,
        defaultValue: flag.defaultValue,
        rules: flag.version.rules,
        context,
        expects,
      });
      if (!outcome.ok) return failed(outcome.errorCode, outcome.errorMessage);

      return {
        value: outcome.value as T,
        variant: outcome.variant,
        reason: outcome.reason,
        flagMetadata: { flagVersion: flag.version.version },
      };
    } catch {
      return failed('GENERAL', 'flag evaluation failed');
    }
  }

  return {
    metadata: Object.freeze({ name }),
    invalidate(): void {
      cache = null;
    },
    snapshotInfo() {
      if (cache === null) return { loadedAtMs: null, flagVersions: {} };
      const flagVersions: Record<string, number> = {};
      for (const [key, flag] of cache.flags) {
        if (flag.version !== null) flagVersions[key] = flag.version.version;
      }
      return { loadedAtMs: cache.at, flagVersions };
    },
    resolveBooleanEvaluation(flagKey, defaultValue, context) {
      return resolve<boolean>(flagKey, defaultValue, context, 'boolean');
    },
    resolveStringEvaluation(flagKey, defaultValue, context) {
      return resolve<string>(flagKey, defaultValue, context, 'string');
    },
    resolveNumberEvaluation(flagKey, defaultValue, context) {
      return resolve<number>(flagKey, defaultValue, context, 'number');
    },
    resolveObjectEvaluation<T>(flagKey: string, defaultValue: T, context: EvaluationContext) {
      return resolve<T>(flagKey, defaultValue, context, 'object');
    },
  };
}
