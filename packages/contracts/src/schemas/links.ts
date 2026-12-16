import { isoDateTimeSchema } from './common.ts';
import { z } from '../openapi.ts';

/**
 * Personal links, the public link and the internal link resolver — P6-06
 * (ENDPOINT_CATALOGUE_R1 §9 lines 153–158 and §10 line 171; PHASE6-PLAN §P6-06; FR-INV-01..04,
 * 07, 10; BR-70…78; ADR-002 §1, §5; DATA_MODEL §6 `guest_links`).
 *
 * Seven canonical operations:
 *
 *   POST /events/{eventId}/links:generate                (K)   → {generated, jobId?}
 *   GET  /events/{eventId}/guests/{guestId}/link                → {linkId, url, state, createdAt, invitationVersionId}
 *   POST /events/{eventId}/guests/{guestId}/link/revoke  (N)   → {linkId, state: REVOKED, revokedAt}
 *   POST /events/{eventId}/guests/{guestId}/link/regenerate (K) → new link (old → SUPERSEDED)
 *   GET  /events/{eventId}/public-link                          → {url, enabled}
 *   PUT  /events/{eventId}/public-link                   (N)   → {url, enabled}
 *   GET  /internal/links/{token}/resolve                 (Svc) → resolve body, or a 410 variant
 *
 * The link URL is returned **only** by the dedicated endpoints (`/guests/{guestId}/link`, and
 * the public-link endpoints for the generic link) — the guest list and every other shape carry
 * no token, hash or URL field (catalogue §16; P6-05 contract).
 *
 * The `state` union is the resolver's vocabulary (ADR-002 §5): ACTIVE, REVOKED, SUPERSEDED,
 * ENDED (the live lifetime has passed — evaluated at request time, never stored, L-1) and
 * SUSPENDED (the event was stopped by a staff admin, L-18). The `guest_links.status` column
 * holds only ACTIVE, REVOKED, SUPERSEDED; ENDED and SUSPENDED are computed.
 */

// --------------------------------------------------------------------------- enums

/** Link state as seen by the resolver and the host link view (ADR-002 §5; L-1; L-18). */
export const linkStateSchema = z
  .enum(['ACTIVE', 'REVOKED', 'SUPERSEDED', 'ENDED', 'SUSPENDED'])
  .openapi('LinkState');

export type LinkState = z.infer<typeof linkStateSchema>;

// --------------------------------------------------------------------------- generate

const generateGuestIdsSchema = z.array(z.uuid()).min(1).max(5000);

/**
 * `POST /events/{eventId}/links:generate` body (catalogue §9 line 153):
 * `{guestIds? (default all without active link)}`. An empty body creates links for every live
 * guest of the event that has no ACTIVE personal link yet. More than 500 guests to generate is
 * asynchronous (`202 {generated: 0, jobId}` on the `links` queue, job `links.generate-bulk`);
 * 500 or fewer are created synchronously in the request transaction (`201 {generated}`).
 */
export const generateLinksRequestSchema = z
  .strictObject({
    guestIds: generateGuestIdsSchema.optional(),
  })
  .openapi('GenerateLinksRequest');

export type GenerateLinksRequest = z.infer<typeof generateLinksRequestSchema>;

export const generateLinksResponseSchema = z
  .strictObject({
    generated: z.number().int().min(0),
    jobId: z.string().min(1).optional(),
  })
  .openapi('GenerateLinksResponse');

export type GenerateLinksResponse = z.infer<typeof generateLinksResponseSchema>;

// --------------------------------------------------------------------------- host link

/**
 * `GET /events/{eventId}/guests/{guestId}/link` response (catalogue §9 line 154):
 * `{linkId, url, state, createdAt, invitationVersionId}`. `url` is the canonical guest link
 * `https://invite.invitationhub.store/{event-slug}/{token}` (ADR-002 Amendment 4; the slug is
 * decorative, the token is the identity); the token is decrypted for the host from
 * `token_ciphertext` and every read is access-logged. `state` is evaluated live (ENDED when
 * the lifetime has passed, SUSPENDED when the event is stopped).
 */
export const hostLinkSchema = z
  .strictObject({
    linkId: z.uuid(),
    url: z.url(),
    state: linkStateSchema,
    createdAt: isoDateTimeSchema,
    invitationVersionId: z.uuid(),
  })
  .openapi('HostLink');

export type HostLink = z.infer<typeof hostLinkSchema>;

/** `POST /events/{eventId}/guests/{guestId}/link/revoke` response (catalogue §9 line 155). */
export const revokeLinkResponseSchema = z
  .strictObject({
    linkId: z.uuid(),
    state: z.literal('REVOKED'),
    revokedAt: isoDateTimeSchema,
  })
  .openapi('RevokeLinkResponse');

export type RevokeLinkResponse = z.infer<typeof revokeLinkResponseSchema>;

// --------------------------------------------------------------------------- public link

/**
 * The generic greeting link (FR-INV-10; catalogue §9 lines 157–158): `{url, enabled}`.
 * `url` is `https://invite.invitationhub.store/e/{token}` — the `/e/[publicCode]` route of
 * FRONTEND_ARCHITECTURE §2.3 — where the token is the PUBLIC `guest_links` row of the event;
 * `null` while the public link is disabled.
 */
export const publicLinkSchema = z
  .strictObject({
    url: z.url().nullable(),
    enabled: z.boolean(),
  })
  .openapi('PublicLink');

export type PublicLink = z.infer<typeof publicLinkSchema>;

/** `PUT /events/{eventId}/public-link` body (catalogue §9 line 158): `{enabled}`. */
export const updatePublicLinkRequestSchema = z
  .strictObject({
    enabled: z.boolean(),
  })
  .openapi('UpdatePublicLinkRequest');

export type UpdatePublicLinkRequest = z.infer<typeof updatePublicLinkRequestSchema>;

// --------------------------------------------------------------------------- resolver

/**
 * Open Graph data of a resolved link (ADR-002 §8: the guest's first name and the event title
 * only — "No phone numbers, emails or full addresses"). `firstName` is null for the PUBLIC
 * link; `imageUrl` is the rendered preview card (the `links.og-image` job, P6-08) and
 * `brandLine` the admin-managed `preview_card_brand` (growth, P6-31) — both null until those
 * modules land.
 */
export const resolveLinkOgSchema = z
  .strictObject({
    firstName: z.string().min(1).nullable(),
    eventTitle: z.string().min(1),
    imageUrl: z.url().nullable(),
    brandLine: z.string().min(1).nullable(),
  })
  .openapi('ResolveLinkOg');

export type ResolveLinkOg = z.infer<typeof resolveLinkOgSchema>;

/**
 * `GET /internal/links/{token}/resolve` 200 body (catalogue §10 line 171; Svc realm):
 * `{state, eventId, invitationVersionId, og{firstName, eventTitle, imageUrl, brandLine},
 * locale, promoPageKey}` — and nothing else (no tenant, guest, hash or ciphertext field).
 * The endpoint returns this body only for an ACTIVE link; the other four states answer 410
 * with their variant code and `details {state, eventId, invitationVersionId, promoPageKey}`:
 * REVOKED → LINK_REVOKED, SUPERSEDED → LINK_SUPERSEDED, ENDED → LINK_EXPIRED (the promo page
 * variant), SUSPENDED → EVENT_ENDED. Unknown or malformed tokens are the uniform
 * `404 NOT_FOUND`.
 */
export const resolveLinkResponseSchema = z
  .strictObject({
    state: linkStateSchema,
    eventId: z.uuid(),
    invitationVersionId: z.uuid(),
    og: resolveLinkOgSchema,
    locale: z.string().min(1),
    promoPageKey: z.string().min(1).nullable(),
  })
  .openapi('ResolveLinkResponse');

export type ResolveLinkResponse = z.infer<typeof resolveLinkResponseSchema>;
