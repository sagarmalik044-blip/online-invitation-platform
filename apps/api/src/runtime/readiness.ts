import type { ReadyCheck, ReadyCheckName } from '@inv/contracts';

/**
 * `/health/ready` (ENVIRONMENTS §4; ENDPOINT_CATALOGUE_R1 §14).
 *
 * Three probes and no more: PostgreSQL, Valkey and the queue. A third party is never called
 * from a health endpoint. A probe that is missing, throws, or does not answer inside the
 * timeout is `down` — readiness **fails closed**: an unconfigured dependency is not "ready".
 */

export type Probe = () => Promise<void>;

export interface ReadinessProbes {
  readonly database?: Probe;
  readonly cache?: Probe;
  readonly queue?: Probe;
}

export interface ReadinessResult {
  readonly ready: boolean;
  readonly checks: readonly ReadyCheck[];
}

const PROBE_ORDER: readonly ReadyCheckName[] = ['database', 'cache', 'queue'];

const TIMEOUT = Symbol('probe-timeout');

async function probeStatus(probe: Probe | undefined, timeoutMs: number): Promise<'up' | 'down'> {
  if (probe === undefined) return 'down';

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      probe(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(TIMEOUT);
        }, timeoutMs);
      }),
    ]);
    return 'up';
  } catch {
    return 'down';
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function runReadiness(
  probes: ReadinessProbes,
  timeoutMs: number,
): Promise<ReadinessResult> {
  const checks = await Promise.all(
    PROBE_ORDER.map(async (name): Promise<ReadyCheck> => ({
      name,
      status: await probeStatus(probes[name], timeoutMs),
    })),
  );
  return { ready: checks.every((check) => check.status === 'up'), checks };
}
