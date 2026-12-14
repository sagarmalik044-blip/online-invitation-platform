import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Repository root (`tests/harness/paths.ts` -> two levels up). */
export const repoRoot = path.resolve(here, '..', '..');

/**
 * Evidence never lives in the repo (TEST-PLAN §4.5, G-20). Default is a sibling
 * checkout outside the repository; any environment can override it.
 */
export const evidenceDir =
  process.env['IH_QA_OUT'] ?? path.resolve(repoRoot, '..', 'ih-worktrees', 'p5-12-evidence');

/** One port per layer so a run never collides with another layer or the prototype preview. */
export function harnessPort(layer: 'e2e' | 'lighthouse' | 'k6'): number {
  const base = { e2e: 4310, lighthouse: 4311, k6: 4312 } as const;
  return Number(process.env['HARNESS_PORT'] ?? base[layer]);
}
