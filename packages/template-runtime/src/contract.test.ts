import { describe, expect, it } from 'vitest';
import {
  parseTemplatePackage,
  SLOT_LIBRARY,
  templateManifestSchema,
  templatePackageSchema,
} from './index.ts';
import { loadFixturePackageJson } from './testing.ts';

/**
 * Contract tests for the template package v0 (ADR-003; FR-REN-01; P6-03) — valid and
 * invalid manifests, slot declarations and the per-language strings bundle.
 */

type Json = Record<string, unknown>;

function pkg(mutate: (draft: Json) => void): unknown {
  const draft = loadFixturePackageJson();
  mutate(draft);
  return draft;
}

function manifestOf(draft: Json): Json {
  return draft['manifest'] as Json;
}

function stringsOf(draft: Json): Record<string, Record<string, string>> {
  return draft['strings'] as Record<string, Record<string, string>>;
}

function stringsFor(draft: Json, locale: string): Record<string, string> {
  const bundle = stringsOf(draft)[locale];
  if (bundle === undefined) throw new Error(`fixture has no strings bundle for ${locale}`);
  return bundle;
}

function dataSchemaOf(draft: Json): Json {
  return draft['dataSchema'] as Json;
}

function describeIssues(result: ReturnType<typeof parseTemplatePackage>): string[] {
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}:${issue.code}`);
}

describe('template package contract v0 — the fixture package is valid', () => {
  it('parses the fixture package and keeps manifest, dataSchema and strings', () => {
    const result = parseTemplatePackage(loadFixturePackageJson());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.manifest.id).toBe('fixture-web2d');
      expect(result.value.manifest.kind).toBe('web2d');
      expect(result.value.manifest.languages).toEqual(['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te']);
      expect(result.value.dataSchema.slots.length).toBeGreaterThan(0);
      expect(Object.keys(result.value.strings)).toEqual(['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te']);
    }
  });

  it('accepts all four owner-named kinds: web2d, web3d, video, pdf (L-39 / OD-35)', () => {
    for (const kind of ['web2d', 'web3d', 'video', 'pdf']) {
      const result = parseTemplatePackage(pkg((draft) => (manifestOf(draft)['kind'] = kind)));
      expect(result.ok, kind).toBe(true);
    }
    expect(parseTemplatePackage(pkg((draft) => (manifestOf(draft)['kind'] = 'hybrid'))).ok).toBe(
      false,
    );
  });
});

describe('invalid manifests are rejected', () => {
  it('rejects an unknown kind, a bad id, a bad semver and an unknown manifest field', () => {
    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['kind'] = 'carousel'))).ok).toBe(false);
    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['id'] = 'Not Kebab'))).ok).toBe(false);
    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['version'] = 'v1'))).ok).toBe(false);
    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['extraField'] = true))).ok).toBe(false);
  });

  it('rejects empty, duplicated or mismatched languages', () => {
    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['languages'] = []))).ok).toBe(false);
    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['languages'] = ['en', 'en']))).ok).toBe(
      false,
    );
    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['defaultLocale'] = 'fr'))).ok).toBe(
      false,
    );
    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['languages'] = ['English']))).ok).toBe(
      false,
    );
  });

  it('rejects a section that is not in the registered section library, and duplicate sections', () => {
    const unknown = parseTemplatePackage(
      pkg((d) => {
        const sections = manifestOf(d)['sections'] as Json[];
        sections.push({ id: 'carousel', optional: true });
      }),
    );
    expect(unknown.ok).toBe(false);

    const duplicate = parseTemplatePackage(
      pkg((d) => {
        const sections = manifestOf(d)['sections'] as Json[];
        sections.push({ id: 'ceremonyCard', optional: true, ceremonyKind: 'sangeet' });
      }),
    );
    expect(duplicate.ok).toBe(false);
    expect(describeIssues(duplicate).some((line) => line.includes('sections.19'))).toBe(true);
  });

  it('rejects the engine-injected functionsEmpty section in manifest.sections (TPL1-02)', () => {
    const result = parseTemplatePackage(
      pkg((d) => {
        const sections = manifestOf(d)['sections'] as Json[];
        sections.push({ id: 'functionsEmpty', optional: true });
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const issue = result.issues.find((candidate) => candidate.path === 'manifest.sections.19.id');
    expect(issue, describeIssues(result).join(', ')).toBeDefined();
    expect(issue?.message).toContain('engine-injected');
    expect(issue?.message).toContain('functionsEmpty');
  });

  it('requires a ceremonyKind on every ceremony-bound section', () => {
    const result = parseTemplatePackage(
      pkg((d) => {
        const sections = manifestOf(d)['sections'] as Json[];
        const index = sections.findIndex((section) => section['id'] === 'ceremonyCard');
        delete (sections[index] as Json)['ceremonyKind'];
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const fixture = pkg(() => {}) as Json;
    const index = (manifestOf(fixture)['sections'] as Json[]).findIndex(
      (section) => section['id'] === 'ceremonyCard',
    );
    const issue = result.issues.find(
      (candidate) => candidate.path === `manifest.sections.${index}.ceremonyKind`,
    );
    expect(issue, describeIssues(result).join(', ')).toBeDefined();
    expect(issue?.message).toContain('ceremonyKind');
  });

  it('rejects theme tokens that are not six-digit hex and variations that do not resolve', () => {
    expect(
      parseTemplatePackage(
        pkg((d) => {
          ((manifestOf(d)['theme'] as Json)['palette'] as Json)['accent'] = 'maroon';
        }),
      ).ok,
    ).toBe(false);

    expect(
      parseTemplatePackage(
        pkg((d) => {
          (manifestOf(d)['variations'] as Json[]).push({
            id: 'maroon',
            palette: { accent: '#000000' },
          });
        }),
      ).ok,
    ).toBe(false);

    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['defaultVariation'] = 'gold'))).ok).toBe(
      false,
    );

    expect(
      parseTemplatePackage(
        pkg((d) => {
          (manifestOf(d)['variations'] as Json[]).push({ id: 'empty', palette: {} });
        }),
      ).ok,
    ).toBe(false);

    expect(
      parseTemplatePackage(
        pkg((d) => {
          ((manifestOf(d)['theme'] as Json)['fonts'] as Json)['display'] =
            'Arial; } body{display:none';
        }),
      ).ok,
    ).toBe(false);
  });

  it('rejects bad asset references: hash, mime, bytes, duplicate id', () => {
    const base = {
      id: 'cover-art',
      kind: 'image',
      contentHash: 'a'.repeat(64),
      mime: 'image/webp',
      bytes: 1024,
    };
    const valid = parseTemplatePackage(pkg((d) => (manifestOf(d)['assets'] = [base])));
    expect(valid.ok).toBe(true);

    expect(
      parseTemplatePackage(
        pkg((d) => (manifestOf(d)['assets'] = [{ ...base, contentHash: 'xyz' }])),
      ).ok,
    ).toBe(false);
    expect(
      parseTemplatePackage(pkg((d) => (manifestOf(d)['assets'] = [{ ...base, mime: 'IMG' }]))).ok,
    ).toBe(false);
    expect(
      parseTemplatePackage(pkg((d) => (manifestOf(d)['assets'] = [{ ...base, bytes: 0 }]))).ok,
    ).toBe(false);
    expect(parseTemplatePackage(pkg((d) => (manifestOf(d)['assets'] = [base, base]))).ok).toBe(
      false,
    );

    // TPL-ENGINE-4: an asset may be bound to a ceremony kind (slug); a bad slug is rejected.
    const ceremonyBound = parseTemplatePackage(
      pkg((d) => (manifestOf(d)['assets'] = [{ ...base, ceremonyKind: 'haldi' }])),
    );
    expect(ceremonyBound.ok).toBe(true);
    expect(
      parseTemplatePackage(
        pkg((d) => (manifestOf(d)['assets'] = [{ ...base, ceremonyKind: 'Haldi Night' }])),
      ).ok,
    ).toBe(false);
  });

  it('rejects a performance budget above the decided NFR ceilings (NFR-PF-05 / NFR-PF-01)', () => {
    expect(
      parseTemplatePackage(
        pkg((d) => ((manifestOf(d)['perfBudget'] as Json)['guestJsGzipKb'] = 151)),
      ).ok,
    ).toBe(false);
    expect(
      parseTemplatePackage(pkg((d) => ((manifestOf(d)['perfBudget'] as Json)['lcpMs'] = 2501))).ok,
    ).toBe(false);
    expect(
      parseTemplatePackage(
        pkg((d) => (manifestOf(d)['perfBudget'] = { guestJsGzipKb: 90, lcpMs: 2000 })),
      ).ok,
    ).toBe(true);
  });

  it('rejects a missing strings bundle, a mismatched key set, an unknown locale and a missing section key', () => {
    expect(
      parseTemplatePackage(
        pkg((d) => {
          delete stringsOf(d)['hi'];
        }),
      ).ok,
    ).toBe(false);

    expect(
      parseTemplatePackage(
        pkg((d) => {
          stringsFor(d, 'hi')['cover.kicker'] = 'x';
          delete stringsFor(d, 'hi')['finale.thanks'];
        }),
      ).ok,
    ).toBe(false);

    expect(
      parseTemplatePackage(
        pkg((d) => {
          stringsOf(d)['fr'] = stringsFor(d, 'en');
        }),
      ).ok,
    ).toBe(false);

    for (const locale of ['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te']) {
      expect(
        parseTemplatePackage(
          pkg((d) => {
            delete stringsFor(d, locale)['functions.none'];
          }),
        ).ok,
        `functions.none missing in ${locale}`,
      ).toBe(false);
      expect(
        parseTemplatePackage(
          pkg((d) => {
            delete stringsFor(d, locale)['ceremony.when'];
          }),
        ).ok,
        `ceremony.when missing in ${locale}`,
      ).toBe(false);
    }
  });

  it('rejects bad string keys and blank strings', () => {
    expect(
      parseTemplatePackage(
        pkg((d) => {
          stringsFor(d, 'en')['Bad Key'] = 'x';
        }),
      ).ok,
    ).toBe(false);
    expect(
      parseTemplatePackage(
        pkg((d) => {
          stringsFor(d, 'en')['cover.kicker'] = '';
        }),
      ).ok,
    ).toBe(false);
  });
});

describe('dataSchema slot declarations', () => {
  it('accepts a tighter text maxLength and rejects one above the library ceiling', () => {
    expect(
      parseTemplatePackage(
        pkg((d) => {
          (dataSchemaOf(d)['slots'] as Json[])[0]!['maxLength'] = 59;
        }),
      ).ok,
    ).toBe(true);
    expect(
      parseTemplatePackage(
        pkg((d) => {
          (dataSchemaOf(d)['slots'] as Json[])[0]!['maxLength'] = 81;
        }),
      ).ok,
    ).toBe(false);
  });

  it('rejects an unknown slot key, a duplicate slot and maxLength on a non-text slot', () => {
    expect(
      parseTemplatePackage(
        pkg((d) => {
          (dataSchemaOf(d)['slots'] as Json[]).push({ key: 'couple.dog.name', required: false });
        }),
      ).ok,
    ).toBe(false);

    expect(
      parseTemplatePackage(
        pkg((d) => {
          (dataSchemaOf(d)['slots'] as Json[]).push({ key: 'variation', required: false });
        }),
      ).ok,
    ).toBe(false);

    expect(
      parseTemplatePackage(
        pkg((d) => {
          (dataSchemaOf(d)['slots'] as Json[]).push({
            key: 'functions',
            required: false,
            maxLength: 10,
          });
        }),
      ).ok,
    ).toBe(false);
  });

  it('exposes the canonical slot library for the v0 host vocabulary', () => {
    expect(SLOT_LIBRARY['couple.bride.name']).toEqual({ valueType: 'text', maxLength: 80 });
    expect(SLOT_LIBRARY['event.date'].valueType).toBe('localDateTime');
    expect(SLOT_LIBRARY['functions'].valueType).toBe('list');
    expect(SLOT_LIBRARY['venue.mapsUrl'].valueType).toBe('httpsUrl');
  });
});

describe('schema-level invariants', () => {
  it('manifest schema alone refuses a package-shaped object', () => {
    const draft = loadFixturePackageJson();
    expect(templateManifestSchema.safeParse(draft['manifest']).success).toBe(true);
    expect(templatePackageSchema.safeParse(draft).success).toBe(true);
    expect(templateManifestSchema.safeParse({ manifest: draft['manifest'] }).success).toBe(false);
  });
});

describe('section registry v1 contract rules (TPL-ENGINE-2)', () => {
  it('accepts a pinned registered section version and rejects an unregistered one', () => {
    const ok = parseTemplatePackage(
      pkg((d) => {
        (manifestOf(d)['sections'] as Json[])[0]!['version'] = 1;
      }),
    );
    expect(ok.ok).toBe(true);

    const bad = parseTemplatePackage(
      pkg((d) => {
        (manifestOf(d)['sections'] as Json[])[0]!['version'] = 2;
      }),
    );
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    const issue = bad.issues.find((candidate) => candidate.path === 'manifest.sections.0.version');
    expect(issue).toBeDefined();
    expect(issue?.message).toContain('not registered');
  });

  it('requires ceremonyKind on ceremonyScroll and refuses ceremonyKind on non-ceremony sections', () => {
    const missing = parseTemplatePackage(
      pkg((d) => {
        const sections = manifestOf(d)['sections'] as Json[];
        const index = sections.findIndex((section) => section['id'] === 'ceremonyScroll');
        delete (sections[index] as Json)['ceremonyKind'];
      }),
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      const fixture = pkg(() => {}) as Json;
      const manifest = manifestOf(fixture) as Json;
      const scrollIndex = (manifest['sections'] as Json[]).findIndex(
        (s) => s['id'] === 'ceremonyScroll',
      );
      expect(
        missing.issues.some(
          (candidate) =>
            candidate.path === `manifest.sections.${scrollIndex}.ceremonyKind` &&
            candidate.message.includes('ceremony-bound'),
        ),
      ).toBe(true);
    }

    const bound = parseTemplatePackage(
      pkg((d) => {
        (manifestOf(d)['sections'] as Json[])[0]!['ceremonyKind'] = 'haldi';
      }),
    );
    expect(bound.ok).toBe(false);
    if (!bound.ok) {
      const issue = bound.issues.find(
        (candidate) => candidate.path === 'manifest.sections.0.ceremonyKind',
      );
      expect(issue?.message).toContain('not ceremony-bound');
    }
  });

  it('rejects a section whose allowedSlots the dataSchema does not declare', () => {
    const result = parseTemplatePackage(
      pkg((d) => {
        const dataSchema = dataSchemaOf(d);
        dataSchema['slots'] = (dataSchema['slots'] as Json[]).filter(
          (slot) => slot['key'] !== 'gallery',
        );
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const fixture = pkg(() => {}) as Json;
    const galleryIndex = (manifestOf(fixture)['sections'] as Json[]).findIndex(
      (section) => section['id'] === 'gallery',
    );
    const issue = result.issues.find(
      (candidate) => candidate.path === `manifest.sections.${galleryIndex}.id`,
    );
    expect(issue, describeIssues(result).join(', ')).toBeDefined();
    expect(issue?.message).toContain("reads slot 'gallery'");
    expect(issue?.message).toContain('dataSchema does not declare');
  });
});
