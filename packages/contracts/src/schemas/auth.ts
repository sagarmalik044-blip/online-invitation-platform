import { browserRealmSchema } from './common.ts';
import { z } from '../openapi.ts';

/**
 * Auth contracts (ENDPOINT_CATALOGUE_R1 §1; API_CONVENTIONS §2 "Login methods", L-15).
 *
 * `GET /v1/auth/methods` is the public, admin-driven answer to "which login methods exist for
 * this realm". Frontends never hard-code the list (owner rule R-1): every method is a boolean
 * the server controls, and a method that is switched off stays present as `false`.
 */

/**
 * The login methods of R1. `phoneOtp` is deliberately absent: phone OTP has no endpoint in
 * the R1 contract (L-15) and arrives only with a DLT-registered SMS provider.
 */
export const loginMethodsSchema = z
  .strictObject({
    emailPassword: z.boolean(),
    magicLink: z.boolean(),
    facebook: z.boolean(),
    google: z.boolean(),
  })
  .openapi('LoginMethods');

export type LoginMethods = z.infer<typeof loginMethodsSchema>;

export const authMethodsResponseSchema = z
  .strictObject({
    realm: browserRealmSchema,
    methods: loginMethodsSchema,
    /** Cloudflare Turnstile site key — public by nature; the form widget needs it (L-16). */
    turnstileSiteKey: z.string().min(1),
  })
  .openapi('AuthMethodsResponse');

export type AuthMethodsResponse = z.infer<typeof authMethodsResponseSchema>;

/**
 * `GET /v1/auth/session` (ENDPOINT_CATALOGUE_R1 §1, AUTH-05): who the calling cookie belongs
 * to, in the realm of the calling host. `roles` is empty for a self-service host account —
 * staff roles arrive with the staff realm (ADR-014 §2); `mfa` is false until the staff/partner
 * MFA card turns the two-factor plugin on.
 */
export const authSessionUserSchema = z
  .strictObject({
    id: z.string().min(1),
    email: z.email(),
    name: z.string().min(1),
    emailVerified: z.boolean(),
  })
  .openapi('AuthSessionUser');

export const authSessionResponseSchema = z
  .strictObject({
    user: authSessionUserSchema,
    realm: browserRealmSchema,
    roles: z.array(z.string().min(1)),
    mfa: z.boolean(),
  })
  .openapi('AuthSessionResponse');

export type AuthSessionResponse = z.infer<typeof authSessionResponseSchema>;
