# ADR-001: Repository structure and technology stack

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 02 (author), Agent 00 (approver), business owner (hosting budget only, see ADR-013)

## Context

- Two websites must deploy independently but share business logic, auth, APIs and the database.
- A single application would mix the two websites, background work and business logic, and could not deploy or scale them independently.
- The organization is AI-assisted. Agents need strong types, explicit module boundaries and fast feedback.

## Decision

A TypeScript **pnpm + Turborepo monorepo**:

```
apps/
  web/        Customer website: marketing, marketplace, host dashboard, studio, guest invitation runtime, event gallery (Next.js)
  admin/      Administrator + influencer portal (Next.js; served as admin.invitationhub.site and partners.invitationhub.site)
  api/        Central HTTP API (Hono + zod-openapi), the only process that runs business logic against the database
  worker/     Background jobs (BullMQ consumers): imports, AI, media processing, notifications, webhooks, ledger, rollups
packages/
  core/             Domain modules (modular monolith). Imported only by api and worker.
  db/               Prisma schema, migrations, seeds, RLS policies. Imported only by core.
  contracts/        zod schemas + generated OpenAPI + typed API client. Imported by everyone.
  ui/               Design tokens + React components shared by web and admin
  template-runtime/ Template schema, validator and renderer (used by studio, guest runtime, admin preview)
  analytics-client/ Consent-aware browser/server event SDK
  config/           tsconfig, eslint, tailwind presets
infra/              Infrastructure as code
tests/              Cross-app e2e, contract and load tests
```

| Concern | Choice | Version at time of writing (npm, 2026-11-08) |
|---|---|---|
| Runtime | Node.js LTS | 24.x |
| Frontends | Next.js App Router, React | 16.x, 19.x |
| Styling | Tailwind CSS | 4.x |
| API | Hono + @hono/zod-openapi | 4.x / 1.x |
| Validation | zod | 4.x |
| ORM / DB | Prisma ORM on PostgreSQL | 7.x / PostgreSQL 17+ |
| Cache, rate limits, queues | Redis-compatible (Valkey/Redis) + BullMQ | BullMQ 6.x |
| Auth | Better Auth, mounted in `apps/api` (see ADR-014) | 1.x |
| 3D / motion | three.js + React Three Fiber + drei; GSAP; Motion | 0.18x / 9.x / 3.x / 14.x |
| Testing | Vitest, Playwright, k6 (binary) | 5.x / 1.6x |
| Observability | OpenTelemetry SDK, structured JSON logs | 1.x |

Versions are pinned in lockfiles at Phase 5 and upgraded through Renovate pull requests.

## Rules that follow from this decision

1. `apps/web` and `apps/admin` never import `packages/db` or `packages/core`. They call `apps/api` through `packages/contracts`' typed client. This makes "no frontend financial calculations" structural.
2. `packages/core` modules import each other only through `modules/<name>/index.ts`. `dependency-cruiser` enforces this in CI.
3. One language (TypeScript, `strict: true`) across all deployables.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep a single Next.js app with route groups | It fails the requirement that the two websites deploy independently. Admin code would ship in the customer bundle surface, and there is no clean boundary for workers. |
| Next.js apps importing `packages/core` directly (no API service) | Simpler and one less network hop. But business logic would run in three deployables with three sets of DB connections, and authorization would be enforced in more places. Kept as a fallback if API latency on the guest hot path misses budget (measured in Phase 9). |
| Microservices per domain | Rejected by the build rules ("no unnecessary microservices"). The module boundaries keep later extraction cheap. |
| NestJS for the API | Heavier and decorator-driven. Hono + zod gives contract-first OpenAPI with less ceremony and runs on Node or edge runtimes. |
| Drizzle instead of Prisma | Viable. Prisma is chosen for its typed client, migration tooling and wide familiarity among AI coding agents; revisit if the Prisma 7 query-compiler performance misses budget. |

## Consequences

- One extra deployable (`api`) and a network hop for server-rendered pages. Mitigations: co-location in the same region, edge caching of the guest invitation shell (ADR-002), keep-alive connections.

## Amendment 1 (T-020 review, 2026-11-08)

- **Frontend-to-API path.** The browser calls `/api/v1/*` on its own site (www, admin, partners, guest domain). The site's server forwards the request to `apps/api` with a short-lived (60 s) signed service token. The **realm is derived from the hostname**, never from client input. Browsers never call `apps/api` cross-origin.
- **Guest domain.** The guest invitation runtime is served on a guest subdomain `invite.invitationhub.store` (ADR-002 Amendment 4). Initially it comes from `apps/web` with a separate hostname configuration. A separate `apps/invite` deployable is created only if the bundle budget or the 99.95% SLO data justifies it.

## Amendment 2: near-free stage specifics (2026-11-10)

- **Database.** In the near-free production stage, Postgres 17 is self-managed on the Oracle ARM VM, with pgBackRest (ADR-013 Amendment 3). Managed Postgres comes with the M1-HA upgrade. Keep to plain Postgres features so either path works.
- **Container images** are built multi-arch (linux/arm64 + linux/amd64), so the same images run on Oracle ARM, Lightsail or AWS.
- **Rendering.** In the near-free stage, Next.js runs on Node on the VM (not Workers Free), behind Cloudflare caching.
