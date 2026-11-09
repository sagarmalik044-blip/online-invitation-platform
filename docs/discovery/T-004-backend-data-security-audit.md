# T-004 Backend, Data and Security Audit

> **Out of scope (ADR-017, 2026-11-09).** This audit describes the pre-existing Katha app, which the owner ruled out of scope. It is kept as a historical record of the investigation only. Nothing in it is a requirement, a design input or a task for this project.


Agents 05 + 06 + 10. Date: 2026-11-08. A read-only audit; nothing was modified and `.env` was not printed. Local `.env` has `DEMO_MODE=true`. `REDIS_URL`, `FEATURE_FLAGS` and `ANTHROPIC_API_KEY` are defined, but no code uses them.

## 1. Security findings

| # | Severity | Where | Exploit | Fix direction |
|---|---|---|---|---|
| S-1 | **Critical (compliance)** | `app/api/gifts/checkout:25-46`, `lib/razorpay.ts:32-78` | Shagun is pooled in the platform's merchant account, with no split, payout or ledger. This is regulated payment-aggregator-like activity. `lib/faq.ts:62` also claims the money is "settled to the host". | Audit's original suggestion was Razorpay Route. **Superseded:** compliance research T-007 found Route likely ineligible for shagun. See ADR-007 staged gifting (G0 off, G1 direct UPI, G2 gated). |
| S-2 | High | `lib/env.ts:8`, `checkout:31-46`, `payments/verify:35-43` | Demo mode is on unless `DEMO_MODE=false`. A production deploy that forgets the flag, or has dummy keys, lets `POST /api/payments/verify` upgrade plans for free. | Demo is impossible when `NODE_ENV=production`, and the app fails to start without keys |
| S-3 | **High (stored XSS)** | `lib/validation.ts:75,137,184`, rendered at `invite-experience.tsx:177,691`, `pass-actions.tsx:30`, `wishes-moderation.tsx:295` | zod v3 `.url()` accepts `javascript:` URLs. A host sets `mapUrl: "javascript:…"`. A guest or host who clicks it runs script on the app origin, which can call owner APIs (guest lists, tokens). An anonymous wish `mediaUrl` targets the host's moderation screen. The CSP has `script-src 'unsafe-inline'`. | Require `^https://`, sanitise on render, nonce CSP, serve guest invites from a separate origin |
| S-4 | High | `lib/auth.ts:23-36` | Login has no rate limit, so passwords can be guessed without limit. `scryptSync` blocks the event loop, so a login flood is also a denial of service. | Redis throttle per account and IP; async argon2id/scrypt |
| S-5 | Medium | `lib/api.ts:14-18`, `lib/rate-limit.ts:3` | Rotating `X-Forwarded-For` bypasses every rate limit; the limiter is also in-process only. | Take the IP from the trusted proxy hop; shared store |
| S-6 | Medium | `app/api/rsvp:48-57,77,88-113` | Anyone with the public link and a guest's phone number can overwrite that guest's RSVP. Open RSVP auto-creates guests with 4 plus-ones up to the plan cap. | Token required for existing guests; optional OTP; host "open RSVP" switch |
| S-7 | Medium | `payments/verify:31-46`, `webhook:39` | A partial failure leaves the order PAID while the plan stays FREE, and the webhook then skips it. | One transaction, a state machine, a webhook inbox |
| S-8 | Medium | `lib/crypto.ts:32`, `app/checkin/[token]` | The invitation token is also the entry pass, so forwarding the invite forwards the pass. Tokens cannot be revoked and never expire. | A separate pass credential; revoke/regenerate; expiry |
| S-9 | Medium | `lib/env.ts:61-73`, `.env.example` | A placeholder `NEXTAUTH_SECRET` makes sessions forgeable. The token key silently falls back to SHA-256 of the secret or a literal string. | Validate config at startup; KMS keys with key IDs |
| S-10 | Medium | `schema.prisma:150,182`, `events/[id]:127` | Hard-deleting an event cascades and erases records of paid gifts. | Restrict deletes; soft delete; immutable ledger |
| S-11 | Medium | `lib/slug.ts:33-40` | The share slug's random suffix comes from `Math.random` (~30 bits), and the slug is the only gate on the venue, gifting and open RSVP. | CSPRNG suffix of 10+ characters |
| S-12 | Low | `checkout:25` | The server allows paying for a downgrade; the plan rank is checked only in the client. | Check rank on the server |
| S-13 | Low | `events/[id]:92-94` | Publishing via PATCH skips the guest-limit check that the publish route does. | One publish path |
| S-14 | Low | `checkout:31` | No idempotency key: a double click can create a double charge. | Idempotency keys |
| S-15 | Low | `guests/[guestId]:47-50` | `tokenHash` is returned to the client. | Explicit `select` |
| S-16 | Low | `signup:21-23`, `health:25-30` | Responses reveal whether an email is registered, and whether each integration is live or demo. | Generic messages; protect health details |
| S-17 | Low | `profile:76-79` | JWTs (30 days) survive a password change. | Session table or token version |
| S-18 | Low | `lib/invite.ts:155-200` | Link-preview bots flip guests to OPENED and corrupt analytics. The owner is counted unless `?preview=1` is set. | Bot filter; record opens asynchronously |
| S-19 | Low | `next.config.mjs:29` | No HSTS; `unsafe-inline` scripts; `img-src https:` allows any host. | HSTS; nonce CSP |
| S-20 | Low | Repo root, `prisma/seed.ts:8,125,657` | There is **no `.gitignore`**, so `.env` and `dev.db` would be committed. The seed has fixed passwords and a fixed guest token, and production can run it via `SEED_DEMO=true`. | `.gitignore`; seed for development only |

**No IDOR was found:** every owner route filters by `ownerId` or an ownership relation. All mutating routes check same-origin, but a request with no `Origin` header is allowed.

## 2. Data model issues

- **Migration drift.** The only migration contains the legacy schema, while the app runs on `prisma db push`, which also runs on every container start. `migrate deploy` would build the wrong database.
- **Loose types.** Statuses are free strings, and drift has started (`'DEMO'` is not in the documented set). JSON is stored in strings (`hosts`, `design`, `invitedEvents`).
- **Missing foreign keys:** `Wish.guestId`, `Gift.guestId`, `InviteView.guestId`. Nothing enforces that `CheckIn.eventId` matches `Guest.eventId`.
- **Missing unique constraints:** `(eventId, phone)` on Guest, `providerPaymentId`. There is no webhook-event table.
- **Missing indexes:** Guest `(eventId, phone)`, Wish `(eventId, approved, createdAt)`, Gift `(eventId, status)`, InviteView `(invitationId, viewedAt)`, MessageLog `guestId`.
- **Missing structure:** no tenancy, no co-hosts, no soft delete, no audit columns, no token `revokedAt`/`expiresAt`, no key version on `tokenEnc`. `viewCount` is a hot single-row counter.
- **Seed:** it deletes and recreates instead of upserting.

## 3. API surface

There are 21 route handlers. The error shape is `{ error, details }`, with no error codes or request IDs. No route has an idempotency key. Login has no rate limit. Event and guest GETs have no pagination; guests are capped at 500, although Atelier allows 3,000. The full per-route table is in the agent report summarised in `AGENT_COMMUNICATION_LOG.md`.

## 4. Reusability

- **Carry forward, with fixes:**
  - `crypto.ts`: the token, hash and AES-GCM design. Add key IDs, AAD and an async KDF.
  - Razorpay HMAC and timing-safe helpers, behind a provider interface.
  - Zod schemas, after fixing the URL and date rules.
  - Email and WhatsApp builders and `escapeHtml`.
  - Format, calendar and CSV helpers (after fixing formula injection).
  - The owner-scoping discipline.
- **Rewrite:**
  - schema and migrations (Postgres, enums, jsonb, tenancy, ledger, audit);
  - rate limiting and IP detection;
  - auth and session (RBAC, admin realm with MFA, revocation, throttling);
  - all payment and gift flows;
  - `invite.ts` (cacheable read model plus asynchronous analytics);
  - share (queue plus WhatsApp templates and delivery webhooks);
  - `env.ts` (validated, fail-closed);
  - plans and templates (moved from code into the database).

## 5. Scale blockers

1. SQLite on a single volume.
2. `prisma db push` on every container start: replicas race, and there is no migration history.
3. In-memory rate limiter.
4. An invite view costs 3 writes and 5 reads, with `force-dynamic` and no cache, and every view hits one counter row.
5. Synchronous sends (up to 100 WhatsApp calls inside one request); the fire-and-forget email is dropped on serverless.
6. Guest import inserts row by row; guest list GET decrypts 500 tokens with no pagination.
7. `scryptSync` on the request thread.
8. The OG route fetches its own API over HTTP.
9. Guest-limit checks can race.
10. No queue, outbox, idempotency keys or object storage; monitoring is `console.error` only.
11. Case-insensitive `contains` search relies on SQLite LIKE semantics.
12. Tests cover `lib/` only. No API route or payment flow has a test.
