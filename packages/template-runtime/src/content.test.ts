import { describe, expect, it } from 'vitest';
import { parseTemplatePackage, validateHostContent, type TemplatePackage } from './index.ts';
import { loadFixtureContentJson, loadFixturePackageJson } from './testing.ts';

/**
 * Host content validation tests (P6-03; FR-CUST-01; DATA_MODEL §6 invitation content):
 * the template's `dataSchema`, the manifest's variations/sections and the music rule.
 */

type Json = Record<string, unknown>;

function fixtureTemplate(): TemplatePackage {
  const parsed = parseTemplatePackage(loadFixturePackageJson());
  if (!parsed.ok) throw new Error('fixture package must parse');
  return parsed.value;
}

function content(mutate?: (draft: Json) => void): Json {
  const draft = loadFixtureContentJson();
  mutate?.(draft);
  return draft;
}

function codes(result: ReturnType<typeof validateHostContent>): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.code);
}

function paths(result: ReturnType<typeof validateHostContent>): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.path);
}

describe('valid host content', () => {
  it('accepts the fixture content against the fixture package', () => {
    const result = validateHostContent(fixtureTemplate(), content());
    expect(result.ok).toBe(true);
  });

  it('accepts long, short, Indic and emoji names inside the slot limit', () => {
    for (const name of ['A', 'आशा', '🌸🌼', 'A'.repeat(60)]) {
      const result = validateHostContent(
        fixtureTemplate(),
        content((draft) => {
          (draft['couple'] as Json)['bride'] = { name };
        }),
      );
      expect(result.ok, name).toBe(true);
    }
  });
});

describe('templateId / variation', () => {
  it('rejects content built for another template', () => {
    const result = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['templateId'] = 'other-template';
      }),
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('TEMPLATE_ID_MISMATCH');
    expect(paths(result)).toContain('templateId');
  });

  it('rejects a variation the template does not declare', () => {
    const result = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['variation'] = 'emerald';
      }),
    );
    expect(codes(result)).toContain('UNKNOWN_VARIATION');
    expect(paths(result)).toContain('variation');
  });

  it('accepts the other declared variation', () => {
    const result = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['variation'] = 'sapphire';
      }),
    );
    expect(result.ok).toBe(true);
  });
});

describe('dataSchema slots', () => {
  it('reports a missing required slot with its dotted path', () => {
    const result = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        delete draft['venue'];
      }),
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('REQUIRED_SLOT');
    expect(paths(result)).toContain('venue.name');
    expect(paths(result)).toContain('venue.address');
  });

  it('reports a text slot longer than the template maxLength', () => {
    const result = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        (draft['couple'] as Json)['bride'] = { name: 'B'.repeat(61) };
      }),
    );
    expect(codes(result)).toContain('SLOT_TOO_LONG');
    expect(paths(result)).toContain('couple.bride.name');
  });

  it('reports an empty required list slot (functions)', () => {
    const result = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['functions'] = [];
      }),
    );
    expect(codes(result)).toContain('REQUIRED_SLOT');
    expect(paths(result)).toContain('functions');
  });

  it('rejects a non-https maps URL at the edge', () => {
    const result = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        (draft['venue'] as Json)['mapsUrl'] = 'http://maps.example.com/plain';
      }),
    );
    expect(result.ok).toBe(false);
    expect(paths(result)).toContain('venue.mapsUrl');
  });

  it('rejects an invalid local date and an unknown content field', () => {
    const badDate = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        (draft['event'] as Json)['date'] = { local: '2026-02-30T10:00', timeZone: 'Asia/Kolkata' };
      }),
    );
    expect(badDate.ok).toBe(false);

    const extraField = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['secret'] = 'nope';
      }),
    );
    expect(extraField.ok).toBe(false);
  });
});

describe('section rules', () => {
  it('allows hiding an optional section and rejects hiding a required one', () => {
    const optionalHidden = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['sections'] = { hidden: ['story', 'shagun'] };
      }),
    );
    expect(optionalHidden.ok).toBe(true);

    const requiredHidden = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['sections'] = { hidden: ['cover'] };
      }),
    );
    expect(codes(requiredHidden)).toContain('REQUIRED_SECTION_HIDDEN');
    expect(paths(requiredHidden)).toContain('sections.hidden');
  });

  it('rejects an unknown section key and a malformed order list', () => {
    const unknown = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['sections'] = { hidden: ['carousel'] };
      }),
    );
    expect(codes(unknown)).toContain('UNKNOWN_SECTION');

    const badOrder = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['sections'] = { hidden: [], order: ['cover', 'finale'] };
      }),
    );
    expect(codes(badOrder)).toContain('ORDER_INVALID');
    expect(paths(badOrder)).toContain('sections.order');
  });

  it('accepts a complete order permutation of the enabled sections', () => {
    const result = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['sections'] = {
          hidden: ['story'],
          order: [
            'cover',
            'letter',
            'hero',
            'countdown',
            'scratchReveal',
            'couple',
            'family',
            'ceremonyCard:haldi',
            'ceremonyCard:sangeet',
            'ceremonyCard:reception',
            'ceremonyScroll:wedding',
            'gallery',
            'venue',
            'rsvp',
            'blessings',
            'shagun',
            'contacts',
            'finale',
          ],
        };
      }),
    );
    expect(result.ok).toBe(true);
  });
});

describe('function kinds match the manifest ceremony sections (TPL1-03)', () => {
  it('rejects a function kind that has no ceremonyCard section in the manifest', () => {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    manifest['sections'] = (manifest['sections'] as Json[]).filter(
      (section) => section['ceremonyKind'] !== 'haldi',
    );
    const parsed = parseTemplatePackage(draft);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const result = validateHostContent(parsed.value, content());
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('UNSUPPORTED_FUNCTION_KIND');
    expect(paths(result)).toContain('functions.0.kind');
    if (!result.ok) {
      const issue = result.issues.find(
        (candidate) => candidate.code === 'UNSUPPORTED_FUNCTION_KIND',
      );
      expect(issue?.message).toContain("'haldi'");
      expect(issue?.message).toContain('ceremonyCard');
    }
  });

  it('accepts the same manifest once the content drops the unmatched function', () => {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    manifest['sections'] = (manifest['sections'] as Json[]).filter(
      (section) => section['ceremonyKind'] !== 'haldi',
    );
    const parsed = parseTemplatePackage(draft);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const reduced = content((d) => {
      d['functions'] = (d['functions'] as Json[]).filter((fn) => fn['kind'] !== 'haldi');
    });
    expect(validateHostContent(parsed.value, reduced).ok).toBe(true);
  });

  it('rejects an added host function whose kind no ceremonyCard renders', () => {
    const result = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        (draft['functions'] as Json[]).push({
          id: 'mehendi',
          name: 'Mehendi',
          kind: 'mehendi',
          startsAt: { local: '2026-12-15T11:00', timeZone: 'Asia/Kolkata' },
        });
      }),
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('UNSUPPORTED_FUNCTION_KIND');
    expect(paths(result)).toContain('functions.4.kind');
  });
});

describe('music choice', () => {
  it("requires a trackId for source 'track' and forbids one otherwise", () => {
    const missing = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['music'] = { source: 'track' };
      }),
    );
    expect(codes(missing)).toContain('MUSIC_TRACK_REQUIRED');
    expect(paths(missing)).toContain('music.trackId');

    const extra = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['music'] = { source: 'none', trackId: 'track-1' };
      }),
    );
    expect(codes(extra)).toContain('MUSIC_TRACK_NOT_ALLOWED');

    const ok = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['music'] = { source: 'track', trackId: 'track-1' };
      }),
    );
    expect(ok.ok).toBe(true);
  });

  it("refuses 'templateDefault' when the template declares no default track", () => {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    manifest['music'] = { defaultTrackId: null };
    const parsed = parseTemplatePackage(draft);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const result = validateHostContent(parsed.value, content());
    expect(codes(result)).toContain('NO_TEMPLATE_DEFAULT_MUSIC');
    expect(paths(result)).toContain('music.source');
  });
});

describe('gallery alt-text slots, families and ceremonyScroll (TPL-ENGINE-2)', () => {
  it('rejects blank alt text, an unknown asset id and a non-image asset', () => {
    const blank = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['gallery'] = [{ assetId: 'fixture-gallery-1', alt: '   ' }];
      }),
    );
    expect(blank.ok).toBe(false);
    expect(paths(blank)).toContain('gallery.0.alt');

    const unknown = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['gallery'] = [{ assetId: 'ghost-asset', alt: 'A photo' }];
      }),
    );
    expect(unknown.ok).toBe(false);
    expect(codes(unknown)).toContain('UNKNOWN_ASSET');
    expect(paths(unknown)).toContain('gallery.0.assetId');

    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    (manifest['assets'] as Json[])[0]!['kind'] = 'audio';
    const parsed = parseTemplatePackage(draft);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const wrongKind = validateHostContent(parsed.value, content());
    expect(wrongKind.ok).toBe(false);
    expect(codes(wrongKind)).toContain('ASSET_KIND_INVALID');
    expect(paths(wrongKind)).toContain('gallery.0.assetId');
  });

  it('validates family groups (side is bride or groom, names not blank)', () => {
    const badSide = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['families'] = [{ side: 'uncle', role: 'Parents', names: 'Some Names' }];
      }),
    );
    expect(badSide.ok).toBe(false);
    expect(paths(badSide)).toContain('families.0.side');

    const good = validateHostContent(
      fixtureTemplate(),
      content((draft) => {
        draft['families'] = [
          { side: 'bride', role: 'Parents', names: 'Bride Parents' },
          { side: 'groom', role: 'Grandparents', names: 'Groom Grandparents' },
        ];
      }),
    );
    expect(good.ok).toBe(true);
  });

  it('accepts a function kind carried by a ceremonyScroll section and reports it by name when missing', () => {
    const draft = loadFixturePackageJson();
    const manifest = draft['manifest'] as Json;
    manifest['sections'] = (manifest['sections'] as Json[]).filter(
      (section) => section['id'] !== 'ceremonyScroll',
    );
    const parsed = parseTemplatePackage(draft);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const result = validateHostContent(parsed.value, content());
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('UNSUPPORTED_FUNCTION_KIND');
    expect(paths(result)).toContain('functions.2.kind');
    if (!result.ok) {
      const issue = result.issues.find(
        (candidate) => candidate.code === 'UNSUPPORTED_FUNCTION_KIND',
      );
      expect(issue?.message).toContain("'wedding'");
      expect(issue?.message).toContain('ceremonyScroll');
    }
  });
});
