/**
 * Type shim for compiling `@inv/template-runtime`'s server entry from the API project (P6-04).
 *
 * `@inv/template-runtime`'s barrel (`src/index.ts`) re-exports `server.ts`, which imports
 * `renderToStaticMarkup` from `react-dom/server`. The package carries its own ambient
 * declaration (`packages/template-runtime/src/react-dom-server.d.ts`) inside its `tsconfig`
 * `include`, but an ambient `.d.ts` is not loaded when another project compiles the imported
 * source files — so the API program sees `TS7016` (no declaration file) for that one module.
 * Declaring the same two functions here (parameter `unknown`, so no `@types/react` is needed in
 * `apps/api`) fixes the typecheck without touching the template-runtime package (owned by the
 * template engine card) or adding a runtime dependency. `apps/api` never calls
 * `react-dom/server` itself; the runtime imports only the content/validation functions.
 */
declare module 'react-dom/server' {
  export function renderToStaticMarkup(element: unknown): string;
  export function renderToString(element: unknown): string;
}
