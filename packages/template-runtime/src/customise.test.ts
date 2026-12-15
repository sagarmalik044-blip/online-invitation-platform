import { describe, expect, it } from 'vitest';
import {
  applyHostEdit,
  createHostDraft,
  etagForRevision,
  parseTemplatePackage,
  type HostDraft,
  type TemplatePackage,
} from './index.ts';
import { loadFixture, loadFixturePackageJson } from './testing.ts';

/**
 * Host customisation layer tests (OD-35; P6-03 / P6-04 contract): editing names, date,
 * colour, sections and music with schema validation, `If-Match` and a monotonically
 * increasing revision.
 */

function fixtureTemplate(): TemplatePackage {
  const parsed = parseTemplatePackage(loadFixturePackageJson());
  if (!parsed.ok) throw new Error('fixture package must parse');
  return parsed.value;
}

function fixtureDraft(): HostDraft {
  const { content } = loadFixture();
  const created = createHostDraft(fixtureTemplate(), content);
  if (!created.ok) throw new Error(JSON.stringify(created.issues));
  return created.draft;
}

describe('draft creation', () => {
  it('starts at revision 0 with a strong ETag and rejects invalid initial content', () => {
    const draft = fixtureDraft();
    expect(draft.revision).toBe(0);
    expect(etagForRevision(draft.revision)).toBe('"rev-0"');
    expect(etagForRevision(3)).toBe('"rev-3"');
    expect(draft.templateId).toBe('fixture-web2d');

    const bad = createHostDraft(fixtureTemplate(), { schemaVersion: '0' });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.issues.length).toBeGreaterThan(0);
  });
});

describe('accepted edits', () => {
  it('edits names, date, colour, sections and music; bumps revision and ETag; never mutates the draft', () => {
    const template = fixtureTemplate();
    const draft = fixtureDraft();
    const before = JSON.stringify(draft);

    const result = applyHostEdit({
      template,
      draft,
      ifMatch: '"rev-0"',
      patch: {
        couple: { bride: { name: 'New Bride' }, groom: { name: 'New Groom' } },
        event: {
          title: 'Renamed Fixture Event',
          date: { local: '2027-01-02T18:00', timeZone: 'Asia/Kolkata' },
        },
        variation: 'sapphire',
        sections: { hidden: ['story'] },
        music: { source: 'track', trackId: 'track-9' },
      },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.revision).toBe(1);
    expect(result.etag).toBe('"rev-1"');
    expect(result.draft.content.couple.bride.name).toBe('New Bride');
    expect(result.draft.content.couple.groom.name).toBe('New Groom');
    expect(result.draft.content.event.title).toBe('Renamed Fixture Event');
    expect(result.draft.content.event.date.local).toBe('2027-01-02T18:00');
    expect(result.draft.content.variation).toBe('sapphire');
    expect(result.draft.content.sections?.hidden).toEqual(['story']);
    expect(result.draft.content.music).toEqual({ source: 'track', trackId: 'track-9' });

    // The input draft object is untouched (pure function).
    expect(JSON.stringify(draft)).toBe(before);
    expect(draft.revision).toBe(0);
  });

  it('chains edits using the new ETag (revision 1 → 2)', () => {
    const template = fixtureTemplate();
    const first = applyHostEdit({
      template,
      draft: fixtureDraft(),
      ifMatch: '"rev-0"',
      patch: { event: { title: 'First Edit' } },
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = applyHostEdit({
      template,
      draft: first.draft,
      ifMatch: first.etag,
      patch: { event: { title: 'Second Edit' } },
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.draft.revision).toBe(2);
    expect(second.etag).toBe('"rev-2"');
    expect(second.draft.content.event.title).toBe('Second Edit');
  });

  it('clears optional subtrees with null and clears the track when music goes to none', () => {
    const template = fixtureTemplate();
    const withTrack = applyHostEdit({
      template,
      draft: fixtureDraft(),
      ifMatch: '"rev-0"',
      patch: { music: { source: 'track', trackId: 'track-9' } },
    });
    expect(withTrack.ok).toBe(true);
    if (!withTrack.ok) return;

    const cleared = applyHostEdit({
      template,
      draft: withTrack.draft,
      ifMatch: withTrack.etag,
      patch: { story: null, contacts: null, music: { source: 'none' } },
    });
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(cleared.draft.content.story).toBeUndefined();
    expect(cleared.draft.content.contacts).toBeUndefined();
    expect(cleared.draft.content.music).toEqual({ source: 'none' });
  });

  it('replaces array fields wholesale (functions)', () => {
    const template = fixtureTemplate();
    const result = applyHostEdit({
      template,
      draft: fixtureDraft(),
      ifMatch: '"rev-0"',
      patch: {
        functions: [
          {
            id: 'wedding',
            name: 'Wedding Only',
            kind: 'wedding',
            startsAt: { local: '2026-12-18T19:30', timeZone: 'Asia/Kolkata' },
          },
        ],
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.content.functions).toHaveLength(1);
    expect(result.draft.content.functions[0]?.name).toBe('Wedding Only');
  });

  it('replaces families and gallery wholesale and clears them with null (TPL-ENGINE-2)', () => {
    const template = fixtureTemplate();
    const replaced = applyHostEdit({
      template,
      draft: fixtureDraft(),
      ifMatch: '"rev-0"',
      patch: {
        families: [{ side: 'bride', role: 'Parents', names: 'Only Bride Parents' }],
        gallery: [{ assetId: 'fixture-gallery-2', alt: 'One photo only' }],
      },
    });
    expect(replaced.ok).toBe(true);
    if (!replaced.ok) return;
    expect(replaced.draft.content.families).toEqual([
      { side: 'bride', role: 'Parents', names: 'Only Bride Parents' },
    ]);
    expect(replaced.draft.content.gallery).toEqual([
      { assetId: 'fixture-gallery-2', alt: 'One photo only' },
    ]);

    const cleared = applyHostEdit({
      template,
      draft: replaced.draft,
      ifMatch: replaced.etag,
      patch: { families: null, gallery: null },
    });
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(cleared.draft.content.families).toBeUndefined();
    expect(cleared.draft.content.gallery).toBeUndefined();
  });
});

describe('If-Match / revision conflicts', () => {
  it('returns VERSION_MISMATCH with the current ETag for stale, weak, missing or empty If-Match', () => {
    const template = fixtureTemplate();
    const draft = fixtureDraft();
    for (const ifMatch of ['"rev-1"', '"rev-99"', 'W/"rev-0"', 'rev-0', '', undefined, null]) {
      const result = applyHostEdit({ template, draft, ifMatch, patch: { variation: 'sapphire' } });
      expect(result.ok).toBe(false);
      if (!result.ok && result.code === 'VERSION_MISMATCH') {
        expect(result.currentVersion).toBe('"rev-0"');
      } else {
        throw new Error(`expected VERSION_MISMATCH for ${String(ifMatch)}`);
      }
    }
  });

  it('a conflict never changes the revision', () => {
    const template = fixtureTemplate();
    const draft = fixtureDraft();
    const stale = applyHostEdit({
      template,
      draft,
      ifMatch: '"rev-0"',
      patch: { event: { title: 'One' } },
    });
    expect(stale.ok).toBe(true);
    if (!stale.ok) return;

    const conflict = applyHostEdit({
      template,
      draft: stale.draft,
      ifMatch: '"rev-0"',
      patch: { event: { title: 'Two' } },
    });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.code).toBe('VERSION_MISMATCH');
    expect(stale.draft.content.event.title).toBe('One');
  });
});

describe('schema validation of edits', () => {
  it('rejects a text slot that exceeds the template maxLength', () => {
    const result = applyHostEdit({
      template: fixtureTemplate(),
      draft: fixtureDraft(),
      ifMatch: '"rev-0"',
      patch: { couple: { bride: { name: 'X'.repeat(61) } } },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('VALIDATION_FAILED');
    if (result.code !== 'VALIDATION_FAILED') return;
    expect(result.issues.map((issue) => issue.code)).toContain('SLOT_TOO_LONG');
    expect(result.issues.map((issue) => issue.path)).toContain('couple.bride.name');
  });

  it('rejects an unknown variation, hiding a required section, an invalid date and a bad music choice', () => {
    const template = fixtureTemplate();
    const draft = fixtureDraft();

    const variation = applyHostEdit({
      template,
      draft,
      ifMatch: '"rev-0"',
      patch: { variation: 'neon' },
    });
    expect(variation.ok).toBe(false);
    if (!variation.ok && variation.code === 'VALIDATION_FAILED') {
      expect(variation.issues.map((issue) => issue.code)).toContain('UNKNOWN_VARIATION');
    }

    const hidden = applyHostEdit({
      template,
      draft,
      ifMatch: '"rev-0"',
      patch: { sections: { hidden: ['cover'] } },
    });
    expect(hidden.ok).toBe(false);
    if (!hidden.ok && hidden.code === 'VALIDATION_FAILED') {
      expect(hidden.issues.map((issue) => issue.code)).toContain('REQUIRED_SECTION_HIDDEN');
    }

    const date = applyHostEdit({
      template,
      draft,
      ifMatch: '"rev-0"',
      patch: { event: { date: { local: '2026-02-30T10:00', timeZone: 'Asia/Kolkata' } } },
    });
    expect(date.ok).toBe(false);
    if (!date.ok) expect(date.code).toBe('VALIDATION_FAILED');

    const music = applyHostEdit({
      template,
      draft,
      ifMatch: '"rev-0"',
      patch: { music: { source: 'track' } },
    });
    expect(music.ok).toBe(false);
    if (!music.ok && music.code === 'VALIDATION_FAILED') {
      expect(music.issues.map((issue) => issue.code)).toContain('MUSIC_TRACK_REQUIRED');
    }
  });

  it('rejects unknown patch keys (the studio cannot rewrite templateId, templateVersion, schemaVersion)', () => {
    for (const patch of [
      { templateId: 'evil-template' },
      { schemaVersion: '1' },
      { couple: { bride: { name: 'Ok' }, extra: true } },
    ]) {
      const result = applyHostEdit({
        template: fixtureTemplate(),
        draft: fixtureDraft(),
        ifMatch: '"rev-0"',
        patch,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('VALIDATION_FAILED');
    }
  });

  it('rejects clearing a required venue because the template requires its slots', () => {
    const result = applyHostEdit({
      template: fixtureTemplate(),
      draft: fixtureDraft(),
      ifMatch: '"rev-0"',
      patch: { venue: null },
    });
    expect(result.ok).toBe(false);
    if (!result.ok && result.code === 'VALIDATION_FAILED') {
      expect(result.issues.map((issue) => issue.code)).toContain('REQUIRED_SLOT');
      expect(result.issues.map((issue) => issue.path)).toContain('venue.name');
    }
  });
});
