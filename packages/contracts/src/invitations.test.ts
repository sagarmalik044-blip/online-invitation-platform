import { describe, expect, it } from 'vitest';
import {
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
} from './index.ts';

/**
 * P6-04 studio contracts (ENDPOINT_CATALOGUE_R1 §6 lines 111–116; FR-CUST-01, 03, 04, 05, 09;
 * FR-REN-07): the draft, the revision list, the publish request/response and diff summary,
 * the `invitation.version_published` outbox payload and the unpublish state.
 */

const uuidA = '01900000-0000-7000-8000-000000000601';
const uuidB = '01900000-0000-7000-8000-000000000701';
const uuidC = '01900000-0000-7000-8000-000000000801';
const uuidD = '01900000-0000-7000-8000-000000000101';
const hash = 'a'.repeat(64);

describe('invitation draft (GET /draft, PUT /draft answers)', () => {
  const draft = {
    invitationId: uuidA,
    draftVersion: 2,
    templateVersionId: uuidB,
    variation: 'maroon',
    content: {},
    assets: [],
    etag: '"rev-2"',
  };

  it('accepts the catalogue shape + additive invitationId/etag', () => {
    expect(invitationDraftSchema.parse(draft)).toEqual(draft);
    expect(invitationDraftSchema.safeParse({ ...draft, draftVersion: -1 }).success).toBe(false);
    expect(invitationDraftSchema.safeParse({ ...draft, invitationId: 'nope' }).success).toBe(false);
  });

  it('rejects unknown members (strict)', () => {
    expect(invitationDraftSchema.safeParse({ ...draft, extra: true }).success).toBe(false);
  });

  it('the PUT body is an open JSON object (validated by the template runtime)', () => {
    expect(invitationDraftPatchSchema.safeParse({ couple: {}, variation: 'maroon' }).success).toBe(
      true,
    );
    expect(invitationDraftPatchSchema.safeParse([]).success).toBe(false);
  });
});

describe('invitation revisions (GET /revisions)', () => {
  it('parses a cursor list of DRAFT and PUBLISHED entries', () => {
    const body = {
      data: [
        {
          revisionId: uuidC,
          kind: 'PUBLISHED',
          versionNo: 2,
          draftVersion: null,
          templateVersionId: uuidB,
          contentHash: hash,
          createdAt: '2026-12-15T10:00:00.000Z',
          createdBy: uuidD,
          restoredFromVersionId: null,
        },
        {
          revisionId: uuidA,
          kind: 'DRAFT',
          versionNo: null,
          draftVersion: 3,
          templateVersionId: uuidB,
          contentHash: hash,
          createdAt: '2026-12-15T10:05:00.000Z',
          createdBy: uuidD,
          restoredFromVersionId: uuidC,
        },
      ],
      page: { nextCursor: null, hasMore: false },
    };
    expect(invitationRevisionListResponseSchema.parse(body)).toEqual(body);
    expect(
      invitationRevisionSchema.safeParse({ ...body.data[0], kind: 'CHECKPOINT' }).success,
    ).toBe(false);
    expect(
      invitationRevisionSchema.safeParse({ ...body.data[0], contentHash: 'xyz' }).success,
    ).toBe(false);
  });

  it('query: limit is 1..200, unknown parameters rejected', () => {
    expect(
      listInvitationRevisionsQuerySchema.safeParse({ limit: '10', cursor: 'abc' }).success,
    ).toBe(true);
    expect(listInvitationRevisionsQuerySchema.safeParse({ limit: '201' }).success).toBe(false);
    expect(listInvitationRevisionsQuerySchema.safeParse({ sort: 'asc' }).success).toBe(false);
  });
});

describe('publish (POST /publish, Idempotency-Key)', () => {
  const response = {
    invitationVersionId: uuidC,
    versionNo: 1,
    diffSummary: {
      previousVersionId: null,
      changedPaths: [],
      linksWarning: false,
      acknowledgeLinksSent: false,
    },
  };

  it('request accepts an empty object or acknowledgeLinksSent; unknown fields rejected', () => {
    expect(publishInvitationRequestSchema.parse({})).toEqual({});
    expect(publishInvitationRequestSchema.parse({ acknowledgeLinksSent: true })).toEqual({
      acknowledgeLinksSent: true,
    });
    expect(publishInvitationRequestSchema.safeParse({ force: true }).success).toBe(false);
    expect(publishInvitationRequestSchema.safeParse({ acknowledgeLinksSent: 'yes' }).success).toBe(
      false,
    );
  });

  it('response + diffSummary parse; a republish names changed paths and warns', () => {
    expect(publishInvitationResponseSchema.parse(response)).toEqual(response);
    const republish = {
      previousVersionId: uuidB,
      changedPaths: ['couple.bride.name', 'functions'],
      linksWarning: true,
      acknowledgeLinksSent: true,
    };
    expect(publishDiffSummarySchema.parse(republish)).toEqual(republish);
    expect(publishInvitationResponseSchema.safeParse({ ...response, versionNo: 0 }).success).toBe(
      false,
    );
  });

  it('invitation.version_published outbox payload: ids, hash, title, couple, externalLinks', () => {
    const payload = {
      invitationVersionId: uuidC,
      invitationId: uuidA,
      eventId: uuidD,
      versionNo: 1,
      contentHash: hash,
      eventTitle: 'Aarav weds Meher',
      couple: { bride: 'Meera', groom: 'Aarav' },
      externalLinks: ['https://maps.example.com/x'],
    };
    expect(invitationVersionPublishedPayloadSchema.parse(payload)).toEqual(payload);
    expect(
      invitationVersionPublishedPayloadSchema.safeParse({ ...payload, versionNo: 0 }).success,
    ).toBe(false);
    expect(
      invitationVersionPublishedPayloadSchema.safeParse({ ...payload, externalLinks: [1] }).success,
    ).toBe(false);
    expect(
      invitationVersionPublishedPayloadSchema.safeParse({ ...payload, secretToken: 'x' }).success,
    ).toBe(false);
    // No arbitrary array cap: host content (30 functions + long story text) may carry more
    // than 100 distinct allow-listed URLs and must not fail the publish transaction on it.
    const manyLinks = Array.from(
      { length: 150 },
      (_, index) => `https://maps.example.com/${index}`,
    );
    expect(
      invitationVersionPublishedPayloadSchema.parse({ ...payload, externalLinks: manyLinks })
        .externalLinks,
    ).toHaveLength(150);
  });
});

describe('unpublish state (POST /unpublish)', () => {
  it('parses the published state with publishedVersionId null', () => {
    const state = {
      invitationId: uuidA,
      eventId: uuidD,
      templateId: uuidB,
      publishedVersionId: null,
      publishedVersionNo: null,
      draftVersion: 2,
      lockVersion: 2,
    };
    expect(invitationStateSchema.parse(state)).toEqual(state);
    expect(invitationStateSchema.safeParse({ ...state, lockVersion: -1 }).success).toBe(false);
  });
});
