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

export { eventReadExampleResponseSchema } from './schemas/events.ts';
export type { EventReadExampleResponse } from './schemas/events.ts';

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
