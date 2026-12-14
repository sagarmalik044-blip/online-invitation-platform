/**
 * dependency-cruiser preset (P5-03; ADR-001 rules 1–2; PHASE5-READINESS §3).
 *
 * Run from the repository root:  pnpm boundary
 *
 * Rules that are configured but cannot yet be exercised because the packages do not exist:
 * `no-app-to-db-or-core` (apps/web, apps/admin) and `core-modules-import-through-index-only`
 * (packages/core). They start enforcing the moment those packages land; this card claims only
 * that the preset loads and that `no-prototype-imports` fails on a planted import (probe removed
 * after the proof).
 *
 * @type {import('dependency-cruiser').IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: 'no-prototype-imports',
      comment:
        'The product workspace must never import prototype/ — the Phase 4 prototype is a design ' +
        'reference, not a library (PHASE5-READINESS §3 rule 4; Bible §25.1 "fresh code, no migration").',
      severity: 'error',
      from: { path: '^(apps|packages|tooling)/' },
      to: { path: '^prototype/' },
    },
    {
      name: 'no-app-to-db-or-core',
      comment:
        'ADR-001 rule 1: apps/web and apps/admin never import packages/db or packages/core. They ' +
        'call apps/api through packages/contracts — this makes "no frontend financial logic" structural.',
      severity: 'error',
      from: { path: '^apps/(web|admin)/' },
      to: { path: '^packages/(db|core)/' },
    },
    {
      name: 'core-modules-import-through-index-only',
      comment:
        'ADR-001 rule 2: one packages/core module imports another only through modules/<name>/index.ts. ' +
        'Imports inside the same module and its own index are allowed.',
      severity: 'error',
      from: { path: '^packages/core/src/modules/([^/]+)/' },
      to: {
        path: '^packages/core/src/modules/',
        pathNot: '^packages/core/src/modules/($1/|[^/]+/index\\.ts$)',
      },
    },
    {
      name: 'no-circular',
      comment: 'Circular imports make module boundaries and test isolation meaningless.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-unresolvable',
      comment: 'An import that does not resolve is a broken build waiting to happen.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    // Do not walk into dependencies or the prototype: the product graph ends at the
    // workspace packages. An import edge *into* prototype/ is still recorded and the
    // `no-prototype-imports` rule matches it (proven by the P5-03 probe).
    doNotFollow: { path: 'node_modules|^prototype/' },
    exclude: { path: '(^|/)(node_modules|\\.turbo|dist|coverage)(/|$)' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
    reporterOptions: {
      dot: { collapsePattern: 'node_modules/(?:@[^/]+/[^/]+|[^/]+)' },
      text: { highlightFocused: true },
    },
  },
};
