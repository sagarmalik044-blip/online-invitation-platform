-- Migration 003 — grants for the Better Auth tables (ADR-021 Amendment 1, card AR-2).
-- No RLS: the exception and its reasons are in the ADR. No FK: users is parity-locked and
-- the users deletion workflow deletes these rows in the same transaction (migration 002 header).

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "auth_session" TO app_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "auth_account" TO app_api;
GRANT SELECT, INSERT, DELETE ON TABLE "auth_verification" TO app_api;

-- auth_two_factor: intentionally no grant here. The two-factor plugin is not mounted
-- (apps/api/src/auth/options.ts mounts only magicLink). The staff-realm MFA card runs:
--   GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "auth_two_factor" TO app_api;
