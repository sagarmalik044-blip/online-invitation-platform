/**
 * @inv/core — the kernel every module and both runtimes sit on (KERNEL.md).
 *
 * Import through this index only: `import { createIdGenerator, withIdempotency } from
 * '@inv/core'`. The kernel imports no domain module, and modules never reach into
 * another module (dependency-cruiser enforces both).
 */
export * from './kernel/clock.ts';
export * from './kernel/context.ts';
export * from './kernel/db.ts';
export * from './kernel/flags/index.ts';
export * from './kernel/ids.ts';
export * from './kernel/idempotency.ts';
export * from './kernel/metrics.ts';
export * from './kernel/money.ts';
export * from './kernel/outbox.ts';
export * from './kernel/result.ts';
export * from './kernel/security/crypto.ts';
export * from './kernel/security/policy.ts';
export * from './kernel/state.ts';
export * from './modules/import-extract/index.ts';
