import {
  errorEnvelopeSchema,
  invitationDraftSchema,
  invitationRevisionListResponseSchema,
  invitationStateSchema,
  publishInvitationResponseSchema,
  type InvitationDraft,
  type InvitationState,
  type PublishInvitationResponse,
} from '@inv/contracts';
import {
  AppError,
  FixedClock,
  idOf,
  type Actor,
  type ResourceRef,
  type TenantId,
  type WorkspaceId,
  type WorkspaceRole,
} from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { AuthHandler, AuthSessionSnapshot } from '../auth/server.ts';
import { createNullLogger } from '../http/logger.ts';
import type { PrincipalResolver } from '../http/policy-guard.ts';
import type { CustomizationRepository } from '../modules/customization/repository.ts';
import type { EventRepository } from '../modules/events/repository.ts';

/**
 * P6-04 unit tests: the six studio routes (ENDPOINT_CATALOGUE_R1 §6 lines 111–116) behind the
 * one policy guard, with a stub auth handler and in-memory repositories (no database). The
 * real PostgreSQL + RLS + If-Match + entitlement + outbox path is
 * `tests/integration/invitations.integration.test.ts`; the generated matrix is
 * `policy.matrix.test.ts`.
 */

const NOW = new Date('2026-12-15T00:00:00.000Z');
const clock = new FixedClock(NOW);

const T1 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000001');
const T2 = idOf<'TenantId'>('01900000-0000-7000-8000-000000000002');
const W1 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000201');
const W2 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000202');
const W3 = idOf<'WorkspaceId'>('01900000-0000-7000-8000-000000000203');
const E1 = '01900000-0000-7000-8000-000000000501';
const E2 = '01900000-0000-7000-8000-000000000502';
const E3 = '01900000-0000-7000-8000-000000000503';
const INVITATION_ID = '01900000-0000-7000-8000-000000000601';
const TEMPLATE_VERSION_ID = '01900000-0000-7000-8000-000000000701';
const TEMPLATE_ID = '01900000-0000-7000-8000-000000000702';
const VERSION_ID = '01900000-0000-7000-8000-000000000801';
const DRAFT_ID = '01900000-0000-7000-8000-000000000802';
const IDEMPOTENCY_KEY = 'p604-idem-key-0001';

function sessionOf(id: string, tenantId: string, email: string): AuthSessionSnapshot {
  return {
    user: { id, email, name: id, emailVerified: true, tenantId },
    session: { id: `sess-${id}`, expiresAt: new Date('2026-12-21T00:00:00Z') },
  };
}

const SESSIONS: Readonly<Record<string, AuthSessionSnapshot>> = {
  alice: sessionOf('alice', T1, 'alice@example.invalid'),
  bob: sessionOf('bob', T1, 'bob@example.invalid'),
  carol: sessionOf('carol', T2, 'carol@example.invalid'),
  dave: sessionOf('dave', T1, 'dave@example.invalid'),
  staff: sessionOf('staff', T1, 'staff@example.invalid'),
};

function stubAuth(): AuthHandler {
  return {
    handler: async () => new Response(null, { status: 404 }),
    getSession: async (headers) => {
      const cookie = headers.get('cookie') ?? '';
      const match = /(?:^|;\s*)sid=([^;]+)/.exec(cookie);
      const key = match?.[1];
      return key === undefined ? null : (SESSIONS[key] ?? null);
    },
  };
}

const PRINCIPALS: Readonly<Record<string, Actor>> = {
  alice: {
    type: 'user',
    userId: idOf<'UserId'>('alice'),
    tenantId: T1,
    workspaceRoles: { [W1]: 'owner' as WorkspaceRole },
  },
  bob: {
    type: 'user',
    userId: idOf<'UserId'>('bob'),
    tenantId: T1,
    workspaceRoles: { [W2]: 'owner' as WorkspaceRole },
  },
  carol: {
    type: 'user',
    userId: idOf<'UserId'>('carol'),
    tenantId: T2,
    workspaceRoles: { [W3]: 'owner' as WorkspaceRole },
  },
  dave: {
    type: 'user',
    userId: idOf<'UserId'>('dave'),
    tenantId: T1,
    workspaceRoles: { [W1]: 'viewer' as WorkspaceRole },
  },
  staff: {
    type: 'staff',
    staffId: idOf<'UserId'>('staff'),
    roles: ['admin'],
    mfa: true,
    stepUpAt: NOW,
  },
};

const resolvePrincipal: PrincipalResolver = async ({ session }) =>
  PRINCIPALS[session.user.id] ?? null;

const EVENTS = new Map<string, { tenantId: TenantId; workspaceId: WorkspaceId; ownerId: string }>([
  [E1, { tenantId: T1, workspaceId: W1, ownerId: 'alice' }],
  [E2, { tenantId: T1, workspaceId: W2, ownerId: 'bob' }],
  [E3, { tenantId: T2, workspaceId: W3, ownerId: 'carol' }],
]);

function fakeEventRepository(): EventRepository {
  const unreachable = async (): Promise<never> => {
    throw new Error('not used by the studio route tests');
  };
  return {
    loadCreateWorkspaceResource: async () => null,
    loadEventResource: async (eventId) => {
      const found = EVENTS.get(eventId);
      if (found === undefined) return null;
      const resource: ResourceRef = {
        type: 'event',
        id: eventId,
        tenantId: found.tenantId,
        workspaceId: found.workspaceId,
        eventId: idOf<'EventId'>(eventId),
        ownerId: found.ownerId,
      };
      return resource;
    },
    createEvent: unreachable,
    listEvents: unreachable,
    getEventDetail: unreachable,
    updateEvent: unreachable,
    archiveEvent: unreachable,
    getLinkLifetime: unreachable,
    getCalendar: unreachable,
  };
}

function draftOf(draftVersion: number): InvitationDraft {
  return {
    invitationId: INVITATION_ID,
    draftVersion,
    templateVersionId: TEMPLATE_VERSION_ID,
    variation: 'maroon',
    content: {},
    assets: [],
    etag: `"rev-${draftVersion}"`,
  };
}

interface RepoOverrides {
  readonly getDraft?: CustomizationRepository['getDraft'];
  readonly saveDraft?: CustomizationRepository['saveDraft'];
  readonly listRevisions?: CustomizationRepository['listRevisions'];
  readonly restoreRevision?: CustomizationRepository['restoreRevision'];
  readonly publish?: CustomizationRepository['publish'];
  readonly unpublish?: CustomizationRepository['unpublish'];
}

function fakeRepository(overrides: RepoOverrides = {}): CustomizationRepository {
  const unreachable = async (): Promise<never> => {
    throw new Error('not used by the studio route tests');
  };
  return {
    bindInvitationForEvent: unreachable,
    getDraft: overrides.getDraft ?? (async () => draftOf(2)),
    saveDraft: overrides.saveDraft ?? (async () => ({ draft: draftOf(3), etag: '"rev-3"' })),
    listRevisions:
      overrides.listRevisions ??
      (async () => ({
        data: [
          {
            revisionId: DRAFT_ID,
            kind: 'DRAFT' as const,
            versionNo: null,
            draftVersion: 2,
            templateVersionId: TEMPLATE_VERSION_ID,
            contentHash: 'a'.repeat(64),
            createdAt: NOW.toISOString(),
            createdBy: '01900000-0000-7000-8000-000000000101',
            restoredFromVersionId: null,
          },
        ],
        page: { nextCursor: null, hasMore: false },
      })),
    restoreRevision:
      overrides.restoreRevision ??
      (async () => ({ draft: draftOf(3), etag: '"rev-3"', replayed: false })),
    publish:
      overrides.publish ??
      (async () => ({
        response: {
          invitationVersionId: VERSION_ID,
          versionNo: 1,
          diffSummary: {
            previousVersionId: null,
            changedPaths: [],
            linksWarning: false,
            acknowledgeLinksSent: false,
          },
        },
        replayed: false,
      })),
    unpublish:
      overrides.unpublish ??
      (async () => ({
        invitationId: INVITATION_ID,
        eventId: E1,
        templateId: TEMPLATE_ID,
        publishedVersionId: null,
        publishedVersionNo: null,
        draftVersion: 2,
        lockVersion: 2,
      })),
  };
}

function buildApp(
  options: { customization?: CustomizationRepository | null; events?: EventRepository | null } = {},
) {
  return createApp({
    clock,
    logger: createNullLogger(),
    settings: null,
    probes: {},
    auth: stubAuth(),
    resolvePrincipal,
    events: options.events === undefined ? fakeEventRepository() : options.events,
    customization: options.customization === undefined ? fakeRepository() : options.customization,
    newRequestId: () => '01900000-0000-7000-8000-0000000009ff',
  });
}

function cookieHeader(sid: string): string {
  return `sid=${sid}`;
}

async function errorCodeOf(res: Response): Promise<string> {
  const body = errorEnvelopeSchema.parse(await res.json());
  return body.error.code;
}

const validDraftBody = {
  schemaVersion: '0',
  templateId: 'fixture-web2d',
  couple: { bride: { name: 'Meera Kapoor' }, groom: { name: 'Aarav Sethi' } },
  event: {
    title: 'Fixture Wedding Celebration',
    date: { local: '2026-12-18T19:30', timeZone: 'Asia/Kolkata' },
  },
  venue: { name: 'Fixture Garden Hall', address: '12 Test Lane, Jaipur' },
  functions: [
    {
      id: 'haldi',
      name: 'Haldi',
      kind: 'haldi',
      startsAt: { local: '2026-12-16T10:00', timeZone: 'Asia/Kolkata' },
    },
  ],
  variation: 'maroon',
  music: { source: 'templateDefault' },
};

describe('P6-04 studio routes — the policy guard in front', () => {
  it('401 UNAUTHENTICATED without a session on every studio route', async () => {
    const app = buildApp();
    for (const [method, path] of [
      ['GET', `/v1/events/${E1}/invitation/draft`],
      ['PUT', `/v1/events/${E1}/invitation/draft`],
      ['GET', `/v1/events/${E1}/invitation/revisions`],
      ['POST', `/v1/events/${E1}/invitation/revisions/${VERSION_ID}/restore`],
      ['POST', `/v1/events/${E1}/invitation/publish`],
      ['POST', `/v1/events/${E1}/invitation/unpublish`],
    ] as const) {
      const res = await app.request(path, { method });
      expect(res.status, `${method} ${path}`).toBe(401);
      expect(await errorCodeOf(res), `${method} ${path}`).toBe('UNAUTHENTICATED');
    }
  });

  it('403 FORBIDDEN for another host’s event, another tenant’s event, a viewer and staff', async () => {
    const app = buildApp();
    for (const sid of ['bob', 'carol', 'dave', 'staff']) {
      const res = await app.request(`/v1/events/${E1}/invitation/draft`, {
        headers: { cookie: cookieHeader(sid) },
      });
      expect(res.status, sid).toBe(403);
      expect(await errorCodeOf(res), sid).toBe('FORBIDDEN');
    }
  });

  it('403 FORBIDDEN when the actor only holds a non-owner role (co-host permissions arrive with P6-17)', async () => {
    const app = buildApp();
    const res = await app.request(`/v1/events/${E1}/invitation/publish`, {
      method: 'POST',
      headers: {
        cookie: cookieHeader('dave'),
        'content-type': 'application/json',
        origin: 'http://app.localhost',
        'idempotency-key': IDEMPOTENCY_KEY,
      },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(403);
    expect(await errorCodeOf(res)).toBe('FORBIDDEN');
  });
});

describe('GET /v1/events/{eventId}/invitation/draft', () => {
  it('200 with the draft and the ETag header `"rev-<n>"`', async () => {
    const app = buildApp();
    const res = await app.request(`/v1/events/${E1}/invitation/draft`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).toBe('"rev-2"');
    const draft = invitationDraftSchema.parse(await res.json());
    expect(draft).toMatchObject({
      invitationId: INVITATION_ID,
      draftVersion: 2,
      etag: '"rev-2"',
    });
  });

  it('404 NOT_FOUND when the event has no invitation yet', async () => {
    const app = buildApp({ customization: fakeRepository({ getDraft: async () => null }) });
    const res = await app.request(`/v1/events/${E1}/invitation/draft`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(res.status).toBe(404);
    expect(await errorCodeOf(res)).toBe('NOT_FOUND');
  });

  it('503 DEPENDENCY_UNAVAILABLE when the repository is not wired', async () => {
    const app = buildApp({ customization: null });
    const res = await app.request(`/v1/events/${E1}/invitation/draft`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(res.status).toBe(503);
    expect(await errorCodeOf(res)).toBe('DEPENDENCY_UNAVAILABLE');
  });
});

describe('PUT /v1/events/{eventId}/invitation/draft', () => {
  it('200 with the new ETag after a valid save (full draft body)', async () => {
    const app = buildApp();
    const res = await app.request(`/v1/events/${E1}/invitation/draft`, {
      method: 'PUT',
      headers: {
        cookie: cookieHeader('alice'),
        'content-type': 'application/json',
        origin: 'http://app.localhost',
        'if-match': '"rev-2"',
      },
      body: JSON.stringify(validDraftBody),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).toBe('"rev-3"');
    const draft = invitationDraftSchema.parse(await res.json());
    expect(draft.draftVersion).toBe(3);
    expect(draft.etag).toBe('"rev-3"');
  });

  it('400 VALIDATION_FAILED when If-Match is missing', async () => {
    const app = buildApp();
    const res = await app.request(`/v1/events/${E1}/invitation/draft`, {
      method: 'PUT',
      headers: {
        cookie: cookieHeader('alice'),
        'content-type': 'application/json',
        origin: 'http://app.localhost',
      },
      body: JSON.stringify(validDraftBody),
    });
    expect(res.status).toBe(400);
    expect(await errorCodeOf(res)).toBe('VALIDATION_FAILED');
  });

  it('412 VERSION_MISMATCH with details.currentVersion from the repository', async () => {
    const app = buildApp({
      customization: fakeRepository({
        saveDraft: async () => {
          throw new AppError('VERSION_MISMATCH', { details: { currentVersion: '"rev-5"' } });
        },
      }),
    });
    const res = await app.request(`/v1/events/${E1}/invitation/draft`, {
      method: 'PUT',
      headers: {
        cookie: cookieHeader('alice'),
        'content-type': 'application/json',
        origin: 'http://app.localhost',
        'if-match': '"rev-2"',
      },
      body: JSON.stringify(validDraftBody),
    });
    expect(res.status).toBe(412);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('VERSION_MISMATCH');
    expect(body.error.details).toEqual({ currentVersion: '"rev-5"' });
  });

  it('422 LINK_NOT_ALLOWED passes the blocked links through details', async () => {
    const app = buildApp({
      customization: fakeRepository({
        saveDraft: async () => {
          throw new AppError('LINK_NOT_ALLOWED', {
            message: 'An external link in the invitation is not on the admin allow-list.',
            details: { links: [{ url: 'https://evil.example/x', host: 'evil.example' }] },
          });
        },
      }),
    });
    const res = await app.request(`/v1/events/${E1}/invitation/draft`, {
      method: 'PUT',
      headers: {
        cookie: cookieHeader('alice'),
        'content-type': 'application/json',
        origin: 'http://app.localhost',
        'if-match': '"rev-2"',
      },
      body: JSON.stringify(validDraftBody),
    });
    expect(res.status).toBe(422);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('LINK_NOT_ALLOWED');
    expect(body.error.details).toEqual({
      links: [{ url: 'https://evil.example/x', host: 'evil.example' }],
    });
  });
});

describe('GET /v1/events/{eventId}/invitation/revisions', () => {
  it('200 cursor list newest first', async () => {
    const app = buildApp();
    const res = await app.request(`/v1/events/${E1}/invitation/revisions?limit=10`, {
      headers: { cookie: cookieHeader('alice') },
    });
    expect(res.status).toBe(200);
    const body = invitationRevisionListResponseSchema.parse(await res.json());
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({ revisionId: DRAFT_ID, kind: 'DRAFT' });
    expect(body.page).toEqual({ nextCursor: null, hasMore: false });
  });

  it('400 when an undeclared query parameter or limit > 200 is sent', async () => {
    const app = buildApp();
    for (const query of ['?limit=201', '?sort=asc']) {
      const res = await app.request(`/v1/events/${E1}/invitation/revisions${query}`, {
        headers: { cookie: cookieHeader('alice') },
      });
      expect(res.status, query).toBe(400);
      expect(await errorCodeOf(res), query).toBe('VALIDATION_FAILED');
    }
  });
});

describe('POST /v1/events/{eventId}/invitation/revisions/{revisionId}/restore', () => {
  it('400 when the Idempotency-Key header is missing', async () => {
    const app = buildApp();
    const res = await app.request(`/v1/events/${E1}/invitation/revisions/${VERSION_ID}/restore`, {
      method: 'POST',
      headers: { cookie: cookieHeader('alice'), origin: 'http://app.localhost' },
    });
    expect(res.status).toBe(400);
    expect(await errorCodeOf(res)).toBe('VALIDATION_FAILED');
  });

  it('200 with the new draft ETag, and Idempotent-Replayed: true on a replay', async () => {
    const replayed = buildApp({
      customization: fakeRepository({
        restoreRevision: async () => ({
          draft: draftOf(3),
          etag: '"rev-3"',
          replayed: true,
        }),
      }),
    });
    const res = await replayed.request(
      `/v1/events/${E1}/invitation/revisions/${VERSION_ID}/restore`,
      {
        method: 'POST',
        headers: {
          cookie: cookieHeader('alice'),
          origin: 'http://app.localhost',
          'idempotency-key': IDEMPOTENCY_KEY,
        },
      },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).toBe('"rev-3"');
    expect(res.headers.get('idempotent-replayed')).toBe('true');
    expect(invitationDraftSchema.parse(await res.json()).draftVersion).toBe(3);
  });
});

describe('POST /v1/events/{eventId}/invitation/publish', () => {
  it('400 when the Idempotency-Key header is missing', async () => {
    const app = buildApp();
    const res = await app.request(`/v1/events/${E1}/invitation/publish`, {
      method: 'POST',
      headers: {
        cookie: cookieHeader('alice'),
        'content-type': 'application/json',
        origin: 'http://app.localhost',
      },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    expect(await errorCodeOf(res)).toBe('VALIDATION_FAILED');
  });

  it('200 with the version + diffSummary and Idempotent-Replayed: true on a replay', async () => {
    const response: PublishInvitationResponse = {
      invitationVersionId: VERSION_ID,
      versionNo: 1,
      diffSummary: {
        previousVersionId: null,
        changedPaths: [],
        linksWarning: false,
        acknowledgeLinksSent: false,
      },
    };
    const app = buildApp({
      customization: fakeRepository({
        publish: async () => ({ response, replayed: true }),
      }),
    });
    const res = await app.request(`/v1/events/${E1}/invitation/publish`, {
      method: 'POST',
      headers: {
        cookie: cookieHeader('alice'),
        'content-type': 'application/json',
        origin: 'http://app.localhost',
        'idempotency-key': IDEMPOTENCY_KEY,
      },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('idempotent-replayed')).toBe('true');
    expect(publishInvitationResponseSchema.parse(await res.json())).toEqual(response);
  });

  it('403 ENTITLEMENT_REQUIRED when the event holds no TEMPLATE_LICENSE entitlement', async () => {
    const app = buildApp({
      customization: fakeRepository({
        publish: async () => {
          throw new AppError('ENTITLEMENT_REQUIRED', { details: { kind: 'TEMPLATE_LICENSE' } });
        },
      }),
    });
    const res = await app.request(`/v1/events/${E1}/invitation/publish`, {
      method: 'POST',
      headers: {
        cookie: cookieHeader('alice'),
        'content-type': 'application/json',
        origin: 'http://app.localhost',
        'idempotency-key': IDEMPOTENCY_KEY,
      },
      body: JSON.stringify({ acknowledgeLinksSent: true }),
    });
    expect(res.status).toBe(403);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('ENTITLEMENT_REQUIRED');
    expect(body.error.details).toEqual({ kind: 'TEMPLATE_LICENSE' });
  });

  it('422 PUBLISH_VALIDATION_FAILED carries details.fields[]', async () => {
    const app = buildApp({
      customization: fakeRepository({
        publish: async () => {
          throw new AppError('PUBLISH_VALIDATION_FAILED', {
            details: {
              fields: [{ path: 'couple.bride.name', issue: 'required', code: 'REQUIRED_SLOT' }],
            },
          });
        },
      }),
    });
    const res = await app.request(`/v1/events/${E1}/invitation/publish`, {
      method: 'POST',
      headers: {
        cookie: cookieHeader('alice'),
        'content-type': 'application/json',
        origin: 'http://app.localhost',
        'idempotency-key': IDEMPOTENCY_KEY,
      },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(422);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('PUBLISH_VALIDATION_FAILED');
    expect(body.error.details).toEqual({
      fields: [{ path: 'couple.bride.name', issue: 'required', code: 'REQUIRED_SLOT' }],
    });
  });
});

describe('POST /v1/events/{eventId}/invitation/unpublish', () => {
  it('200 with the invitation state (publishedVersionId: null)', async () => {
    const state: InvitationState = {
      invitationId: INVITATION_ID,
      eventId: E1,
      templateId: TEMPLATE_ID,
      publishedVersionId: null,
      publishedVersionNo: null,
      draftVersion: 2,
      lockVersion: 2,
    };
    const app = buildApp({
      customization: fakeRepository({ unpublish: async () => state }),
    });
    const res = await app.request(`/v1/events/${E1}/invitation/unpublish`, {
      method: 'POST',
      headers: { cookie: cookieHeader('alice'), origin: 'http://app.localhost' },
    });
    expect(res.status).toBe(200);
    expect(invitationStateSchema.parse(await res.json())).toEqual(state);
  });
});
