# ADR-014: Authentication and authorization

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 05, Agent 10, Agent 02, Agent 00

## Context

The platform needs several kinds of actor:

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
   - **Partner** (`partners.`): influencer accounts, created by instant self-registration with no admin approval (Amendment 3, ADR-020). Verification and MFA are required before payouts are enabled.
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
5. **No user migration.** There is no existing user base to migrate (ADR-017). Passwords are hashed with argon2id from the start.
6. **Sensitive actions** need step-up re-authentication: payout bank-detail change, refund approval, commission-rule change, role grants.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep NextAuth/Auth.js in each Next app | Auth would be split across two frontends. Auth.js development has moved under the Better Auth team, which makes it a weaker long-term base. |
| Hosted IdP (Auth0, Clerk, Cognito, Supabase Auth) | Faster to start, but adds per-MAU cost at millions of users and makes data residency a vendor matter. Kept as an alternative if the owner prefers managed identity (part of OD-20). |

## Consequences

- The admin app needs its own login flow and a session check through the API.
- Session reads hit the database or Redis cache. Sessions are cached with a short TTL.

## Amendment 2: login methods (owner decision, 2026-11-10)

- **Customer and partner realms:**
  - At launch the login methods are email (password or magic link) and Facebook Login.
  - Phone OTP is not used.
  - Google sign-in and phone OTP stay implemented as provider options that the admin can switch on later (owner rule R-1).
- **Staff realm:** unchanged, with mandatory MFA.
- **Bot protection:** Cloudflare Turnstile on signup, login, RSVP and report forms.

## Amendment 3: instant partner signup (2026-11-10)

Partner (influencer) accounts are created by instant self-registration (email or Facebook) with **no admin approval**. A promo code and referral link are issued at once. Just-in-time verification (PAN + bank/UPI) and MFA are required before the first payout (ADR-020). Mismatch and risk cases go to admin tabs.
