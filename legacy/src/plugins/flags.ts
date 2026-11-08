import { CORE_PLUGINS } from './types';

// Simple env-backed feature flags for gradual rollout / A-B testing.
// FLAG format: `payments.stripe=true`, or JSON in FEATURE_FLAGS env.
const envFlags: Record<string, boolean> = (() => {
  try {
    return process.env.FEATURE_FLAGS ? JSON.parse(process.env.FEATURE_FLAGS) : {};
  } catch { return {}; }
})();

const DEFAULTS: Record<string, boolean> = Object.fromEntries(
  CORE_PLUGINS.filter((p) => p.flag).map((p) => [p.flag!, p.enabledByDefault])
);

export function isEnabled(flag: string, fallback = true): boolean {
  if (flag in envFlags) return envFlags[flag];
  if (process.env[`FLAG_${flag.replace(/\./g, '_').toUpperCase()}`] !== undefined) {
    return process.env[`FLAG_${flag.replace(/\./g, '_').toUpperCase()}`] !== 'false';
  }
  return DEFAULTS[flag] ?? fallback;
}

export function requireFlag(flag: string) {
  if (!isEnabled(flag)) {
    const err = new Error(`Feature disabled: ${flag}`);
    (err as Error & { status?: number }).status = 503;
    throw err;
  }
}
