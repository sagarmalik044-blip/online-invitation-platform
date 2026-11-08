# ADR-014: Authentication and authorization

- Status: **Proposed**
- Date: 2026-11-08
- Deciders: Agent 05, Agent 10, Agent 02, Agent 00

## Context

Today the app uses NextAuth v4 credentials with 30-day JWTs. That setup has:

- no revocation;
- no login throttling;
- no MFA;
- no email verification;
- a role fixed at login;
- synchronous scrypt on the request thread.

The target needs several kinds of actor:

- hosts (B2C) and co-hosts;
- guests, who never sign up;
- influencers;
- six platform staff roles;
- MFA for privileged accounts;
- two independently deployed websites.

## Decision

1. **Better Auth mounted in `apps/api`**, the single authority for identity.
   - Database-backed sessions (revocable) with HTTP-only, Secure, SameSite=Lax cookies.
   - Separate cookie names and domains per realm.
2. **Realms.**
   - **Customer** (`www`): email + password (argon2id), email OTP / magic link, phone OTP (P2, needs a DLT-registered SMS provider), Google sign-in.
   - **Staff** (`admin.`): SSO or email + password with **mandatory TOTP or passkey**, short idle timeout (30 min), IP allow-list option. No self-signup.
   - **Partner** (`partners.`): influencer accounts, created only by self-registration followed by admin approval. MFA is required before payouts are enabled.
   - **Guest:** no account. The invitation token (ADR-002) is a scoped capability: view the invitation, RSVP, gift, upload media and like, for that event only.
3. **Authorization.**
   - A policy engine in `kernel/security`: `can(actor, action, resource)`.
   - Rules are role-based (platform roles, workspace roles) plus resource ownership (tenant, workspace, event).
   - Every module ships its `policy.ts` and tests for allow and deny cases.
   - Staff access to customer data needs a permission, and it is audit-logged with a reason.
4. **Abuse controls.**
   - Login, OTP and password-reset are rate-limited per account, per IP and per device cookie, in Redis.
   - Generic error messages, so responses don't reveal whether an account exists.
   - Breached-password check (k-anonymity API) at signup and password change.
   - Bot protection on signup (Cloudflare Turnstile).
5. **Migrating existing users.** Existing scrypt hashes are verified with a compatible verifier on first login, then re-hashed with argon2id.
6. **Sensitive actions** need step-up re-authentication: payout bank-detail change, refund approval, commission-rule change, role grants.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep NextAuth/Auth.js in each Next app | Auth would be split across two frontends. Auth.js development has moved under the Better Auth team, which makes it a weaker long-term base. |
| Hosted IdP (Auth0, Clerk, Cognito, Supabase Auth) | Faster to start, but adds per-MAU cost at millions of users and makes data residency a vendor matter. Kept as an alternative if the owner prefers managed identity (part of OD-20). |

## Consequences

- The admin app needs its own login flow and a session check through the API.
- Session reads hit the database or Redis cache. Sessions are cached with a short TTL.
