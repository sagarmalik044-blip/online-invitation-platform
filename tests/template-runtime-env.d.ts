/**
 * Ambient types for the P6-03 fixture specs (`tests/e2e/template-fixture.spec.ts`,
 * `tests/visual/template-fixture.visual.spec.ts`). They import
 * `packages/template-runtime/src/server.ts`, which renders through `react-dom/server`.
 * The repo pins `react` and `react-dom` in `packages/template-runtime` but does not
 * install `@types/react-dom`; `packages/template-runtime/src/react-dom-server.d.ts`
 * carries the same minimal declaration for that package's own typecheck. This file is
 * the tests-program copy (same two functions, no new dependency).
 */
declare module 'react-dom/server' {
  export function renderToStaticMarkup(element: unknown): string;
  export function renderToString(element: unknown): string;
}
