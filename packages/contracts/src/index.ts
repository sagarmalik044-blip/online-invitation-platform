/**
 * `@inv/contracts` — the one source of request/response shapes (Bible §9; API_CONVENTIONS §9).
 *
 * Order matters: `./openapi.ts` applies the zod OpenAPI extension before any schema module is
 * evaluated, so every schema below is referenceable by name in the generated document.
 */
export { z } from './openapi.ts';

// The error registry (P5-05) and the one error envelope (Bible §9).
export { ERROR_CODES, ERROR_REGISTRY, errorDefinition, isErrorCode } from './errors.ts';
export type { ErrorCode, ErrorDefinition } from './errors.ts';

// Shared primitives, then one module per endpoint group.
export {
  browserRealmSchema,
  errorBodySchema,
  errorEnvelopeSchema,
  ERROR_RESPONSE,
  isoDateTimeSchema,
  moneySchema,
  pageSchema,
  requestIdSchema,
} from './schemas/common.ts';
export type { ErrorBody, ErrorEnvelope } from './schemas/common.ts';

export {
  healthResponseSchema,
  livenessResponseSchema,
  readyCheckNameSchema,
  readyCheckSchema,
  readyResponseSchema,
} from './schemas/health.ts';
export type {
  HealthResponse,
  LivenessResponse,
  ReadyCheck,
  ReadyCheckName,
  ReadyResponse,
} from './schemas/health.ts';

export {
  authMethodsResponseSchema,
  loginMethodsSchema,
  authSessionResponseSchema,
  authSessionUserSchema,
} from './schemas/auth.ts';
export type { AuthMethodsResponse, LoginMethods, AuthSessionResponse } from './schemas/auth.ts';

// Events module — the events core (ENDPOINT_CATALOGUE_R1 §5; FR-EVT-01..04, 06..07; L-1; P6-02).
export {
  EVENT_SLUG_RESERVED,
  createEventRequestSchema,
  eventDetailSchema,
  eventListResponseSchema,
  eventReadinessItemSchema,
  eventReadinessSchema,
  eventSchema,
  eventSlugSchema,
  eventStatusSchema,
  linkLifetimeResponseSchema,
  listEventsQuerySchema,
  mapsUrlSchema,
  updateEventRequestSchema,
  venueSchema,
  venueWriteSchema,
} from './schemas/events.ts';
export type {
  CreateEventRequest,
  Event,
  EventDetail,
  EventListResponse,
  EventReadiness,
  EventReadinessItem,
  EventStatus,
  LinkLifetime,
  ListEventsQuery,
  UpdateEventRequest,
  Venue,
  VenueWrite,
} from './schemas/events.ts';

// Events module — functions (ceremonies) (ENDPOINT_CATALOGUE_R1 §5; FR-EVT-03; L-2).
export { isValidTimeZone, localDateTimeSchema, localDateTimeToUtc } from './schemas/local-time.ts';
export type { LocalDateTime } from './schemas/local-time.ts';
export {
  ceremonySchema,
  ceremonyVenueSchema,
  createCeremonyRequestSchema,
  updateCeremonyRequestSchema,
} from './schemas/ceremonies.ts';
export type {
  Ceremony,
  CeremonyVenue,
  CreateCeremonyRequest,
  UpdateCeremonyRequest,
} from './schemas/ceremonies.ts';

// Customization / studio module — the invitation draft, revisions, publish (ENDPOINT_CATALOGUE_R1
// §6; FR-CUST-01..05, 09; FR-REN-07; P6-04).
export {
  invitationAssetSchema,
  invitationDraftPatchSchema,
  invitationDraftSchema,
  invitationRevisionListResponseSchema,
  invitationRevisionSchema,
  invitationStateSchema,
  invitationVersionPublishedPayloadSchema,
  listInvitationRevisionsQuerySchema,
  publishDiffSummarySchema,
  publishInvitationRequestSchema,
  publishInvitationResponseSchema,
} from './schemas/invitations.ts';
export type {
  InvitationAsset,
  InvitationDraft,
  InvitationDraftPatch,
  InvitationRevision,
  InvitationRevisionListResponse,
  InvitationState,
  InvitationVersionPublishedPayload,
  ListInvitationRevisionsQuery,
  PublishDiffSummary,
  PublishInvitationRequest,
  PublishInvitationResponse,
} from './schemas/invitations.ts';

// Guests module — manual guest CRUD, E.164 phone, dedupe, soft delete, per-guest ceremony
// ticks and bulk ticks (ENDPOINT_CATALOGUE_R1 §7; FR-GST-01, 06..09; L-2; P6-05).
export {
  bulkDeleteGuestsRequestSchema,
  bulkDeleteGuestsResponseSchema,
  createGuestRequestSchema,
  guestCeremonyTicksSchema,
  guestGroupSchema,
  guestListResponseSchema,
  guestSchema,
  guestSourceSchema,
  guestStatusSchema,
  listGuestsQuerySchema,
  setGuestCeremoniesRequestSchema,
  setGuestsCeremoniesRequestSchema,
  setGuestsCeremoniesResponseSchema,
  updateGuestRequestSchema,
} from './schemas/guests.ts';
export type {
  BulkDeleteGuestsRequest,
  BulkDeleteGuestsResponse,
  CreateGuestRequest,
  Guest,
  GuestCeremonyTicks,
  GuestGroup,
  GuestListResponse,
  GuestSource,
  GuestStatus,
  ListGuestsQuery,
  SetGuestCeremoniesRequest,
  SetGuestsCeremoniesRequest,
  SetGuestsCeremoniesResponse,
  UpdateGuestRequest,
} from './schemas/guests.ts';

// Invitations module — personal links, the public link and the internal resolver
// (ENDPOINT_CATALOGUE_R1 §9, §10; FR-INV-01..04, 07, 10; BR-70…78; P6-06).
export {
  generateLinksRequestSchema,
  generateLinksResponseSchema,
  hostLinkSchema,
  linkStateSchema,
  publicLinkSchema,
  resolveLinkOgSchema,
  resolveLinkResponseSchema,
  revokeLinkResponseSchema,
  updatePublicLinkRequestSchema,
} from './schemas/links.ts';
export type {
  GenerateLinksRequest,
  GenerateLinksResponse,
  HostLink,
  LinkState,
  PublicLink,
  ResolveLinkOg,
  ResolveLinkResponse,
  RevokeLinkResponse,
  UpdatePublicLinkRequest,
} from './schemas/links.ts';

// Users module — the caller's own profile (ENDPOINT_CATALOGUE_R1 §2; FR-USER-01; P6-01).
export {
  BCP47_LOCALE_PATTERN,
  E164_PHONE_PATTERN,
  updateMeRequestSchema,
  userProfileSchema,
} from './schemas/users.ts';
export type { UpdateMeRequest, UserProfile } from './schemas/users.ts';

// Job payload contract (QUEUES_AND_JOBS.md) — the shared envelope every BullMQ job carries.
export { jobEnvelopeSchema, outboxJobDataSchema, outboxJobEnvelopeSchema } from './schemas/jobs.ts';
export type { JobEnvelope, OutboxJobData, OutboxJobEnvelope } from './schemas/jobs.ts';

// The typed client generated from the emitted OpenAPI document (`pnpm contracts:build`).
export { createApiClient } from './client.ts';
export type { ApiClient, ApiClientOptions } from './client.ts';

// The config registry (P5-10; DEVELOPMENT_STANDARDS §13): flag catalogue + login-method
// settings + the supported-currency allow-list (CODE-1). `pnpm config:check` reads this
// file; the API reads flags through `@inv/core`.
export {
  CURRENCY_SETTINGS,
  FLAG_REGISTRY,
  LOGIN_METHOD_SETTINGS,
  SETTING_REGISTRY,
  getFlagDefinition,
  isRegisteredFlagKey,
} from './config-registry.ts';
export type {
  ConfigValue,
  CurrencySettingKey,
  FlagDefinition,
  FlagDefinitionEntry,
  FlagKey,
  FlagType,
  SettingDefinition,
  SettingValueType,
} from './config-registry.ts';
