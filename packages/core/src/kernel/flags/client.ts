/**
 * The flag client every module and runtime calls (P5-10; KERNEL.md §11).
 *
 * ```
 * flags.bool(key, ctx, fallback)   // boolean flag, code-declared safe fallback
 * flags.variant<T>(key, ctx, fallback)
 * ```
 *
 * The only read path is the flag registry-backed provider (`createFlagProvider`): there is
 * no hand-written `if` on a settings row anywhere. `fallback` is the **declared safe value**
 * — `false` (OFF / deny) for kill switches — returned when the flag is unknown, the store
 * read fails, the flag has no published version or the rules cannot be evaluated. The client
 * adds one last belt-and-braces `catch` so a provider that still throws (or a third-party
 * provider dropped in later) cannot turn a flag check into a request failure.
 */
import type { FlagKey } from '@inv/contracts';
import type { EvaluationContext, OpenFeatureProvider } from './openfeature.ts';

export interface FlagClientOptions {
  readonly provider: OpenFeatureProvider & { invalidate?(): void };
}

export interface FlagClient {
  /** The OpenFeature-compatible provider behind the client (swappable for a vendor one). */
  readonly provider: OpenFeatureProvider;
  /** KERNEL.md §11: `flags.bool(key: FlagKey, ctx, fallback: boolean): Promise<boolean>`. */
  bool(key: FlagKey, context: EvaluationContext, fallback: boolean): Promise<boolean>;
  /** KERNEL.md §11: `flags.variant<T>(key: FlagKey, ctx, fallback: T): Promise<T>`. */
  variant<T>(key: FlagKey, context: EvaluationContext, fallback: T): Promise<T>;
  /** Drop the cached snapshot (in-process cache; the future `flag.changed` hook). */
  invalidate(): void;
}

async function valueOr<T>(
  operation: () => Promise<{ readonly value: T }>,
  fallback: T,
): Promise<T> {
  try {
    return (await operation()).value;
  } catch {
    return fallback;
  }
}

export function createFlagClient(options: FlagClientOptions): FlagClient {
  const provider = options.provider;

  return {
    provider,
    bool(key: FlagKey, context: EvaluationContext, fallback: boolean): Promise<boolean> {
      return valueOr(() => provider.resolveBooleanEvaluation(key, fallback, context), fallback);
    },
    async variant<T>(key: FlagKey, context: EvaluationContext, fallback: T): Promise<T> {
      try {
        let value: unknown;
        if (typeof fallback === 'boolean') {
          value = (await provider.resolveBooleanEvaluation(key, fallback, context)).value;
        } else if (typeof fallback === 'string') {
          value = (await provider.resolveStringEvaluation(key, fallback, context)).value;
        } else if (typeof fallback === 'number') {
          value = (await provider.resolveNumberEvaluation(key, fallback, context)).value;
        } else {
          value = (await provider.resolveObjectEvaluation<unknown>(key, fallback, context)).value;
        }
        return value as T;
      } catch {
        return fallback;
      }
    },
    invalidate(): void {
      options.provider.invalidate?.();
    },
  };
}
