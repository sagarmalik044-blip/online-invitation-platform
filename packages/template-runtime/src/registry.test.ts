import { describe, expect, it } from 'vitest';
import {
  SECTION_IDS,
  SECTION_LIBRARY,
  SECTION_REGISTRY_VERSION,
  sectionInstanceKey,
  sectionPropsSchema,
  SLOT_LIBRARY,
  type SectionId,
} from './index.ts';

/**
 * Section registry v1 contract tests (TPL-ENGINE-2): every registered section declares its
 * id, version, props (slots from `data_schema`), a11y contract, reduced-motion behaviour and
 * ceremony binding — and a template can only compose sections the registry lists.
 */

/** The section components the card names, in the registry's registration order. */
const EXPECTED_SECTIONS = [
  'cover',
  'letter',
  'hero',
  'countdown',
  'scratchReveal',
  'couple',
  'family',
  'story',
  'ceremonyCard',
  'ceremonyScroll',
  'gallery',
  'venue',
  'rsvp',
  'blessings',
  'shagun',
  'contacts',
  'finale',
  'functionsEmpty',
] as const satisfies readonly SectionId[];

describe('section registry v1', () => {
  it('is versioned and registers every section the card names', () => {
    expect(SECTION_REGISTRY_VERSION).toBe('1');
    expect([...SECTION_IDS]).toEqual([...EXPECTED_SECTIONS]);
    for (const id of EXPECTED_SECTIONS) {
      expect(SECTION_LIBRARY[id], id).toBeDefined();
      expect(SECTION_LIBRARY[id].id).toBe(id);
    }
  });

  it('every section is version 1 and declares props, a11y, reduced motion and binding flags', () => {
    for (const id of SECTION_IDS) {
      const definition = SECTION_LIBRARY[id];
      expect(definition.version, id).toBe(1);
      expect(definition.summary.length, id).toBeGreaterThan(0);
      expect(definition.stringKeys.length, id).toBeGreaterThan(0);
      for (const key of definition.allowedSlots) {
        expect(SLOT_LIBRARY[key], `${id} slot ${key}`).toBeDefined();
      }
      for (const slot of definition.requiredSlots) {
        expect(definition.allowedSlots, `${id} required ${slot}`).toContain(slot);
      }
      expect(['header', 'section', 'footer'], id).toContain(definition.a11y.region);
      expect(['h1', 'h2', 'none'], id).toContain(definition.a11y.heading);
      expect(['heading', 'aria-label', 'none'], id).toContain(definition.a11y.labelledBy);
      expect(typeof definition.a11y.focusable, id).toBe('boolean');
      expect(definition.a11y.note.length, id).toBeGreaterThan(0);
      expect(['none', 'instant', 'static-fallback'], id).toContain(definition.reducedMotion.mode);
      expect(definition.reducedMotion.note.length, id).toBeGreaterThan(0);
    }
  });

  it('binds ceremonyKind only to ceremony sections and marks only functionsEmpty as engine-injected', () => {
    const ceremonyBound = SECTION_IDS.filter((id) => SECTION_LIBRARY[id].ceremonyBound);
    expect(ceremonyBound).toEqual(['ceremonyCard', 'ceremonyScroll']);
    const injected = SECTION_IDS.filter((id) => SECTION_LIBRARY[id].engineInjected);
    expect(injected).toEqual(['functionsEmpty']);
    expect(SECTION_LIBRARY.ceremonyScroll.allowedSlots).toEqual(['functions']);
    expect(SECTION_LIBRARY.gallery.allowedSlots).toEqual(['gallery']);
    expect(SECTION_LIBRARY.family.allowedSlots).toEqual(['families']);
  });

  it('builds a props schema from data_schema slots (SLOT_LIBRARY) for every section', () => {
    for (const id of SECTION_IDS) {
      const definition = SECTION_LIBRARY[id];
      const schema = sectionPropsSchema(id);
      expect(schema.title).toBe(`section:${id}@v1`);
      expect(schema.type).toBe('object');
      expect(Object.keys(schema.properties).sort()).toEqual([...definition.allowedSlots].sort());
      expect(schema.required).toEqual(definition.requiredSlots);
      for (const slot of definition.allowedSlots) {
        const prop = schema.properties[slot];
        expect(prop, `${id}.${slot}`).toBeDefined();
        expect(prop?.['x-ih-slot']).toBe(slot);
      }
    }

    const venueSchema = sectionPropsSchema('venue');
    expect(venueSchema.properties['venue.name']).toEqual({
      type: 'string',
      maxLength: 120,
      'x-ih-slot': 'venue.name',
    });
    expect(venueSchema.properties['venue.mapsUrl']).toEqual({
      type: 'string',
      maxLength: 500,
      format: 'uri',
      'x-ih-slot': 'venue.mapsUrl',
    });
    expect(venueSchema.required).toEqual(['venue.name', 'venue.address']);

    const functionsSchema = sectionPropsSchema('ceremonyScroll');
    expect(functionsSchema.properties['functions']).toEqual({
      type: 'array',
      maxItems: 30,
      'x-ih-slot': 'functions',
    });

    const gallerySchema = sectionPropsSchema('gallery');
    expect(gallerySchema.properties['gallery']).toEqual({
      type: 'array',
      maxItems: 30,
      'x-ih-slot': 'gallery',
    });
    expect(gallerySchema.required).toEqual([]);

    expect(sectionPropsSchema('rsvp').properties).toEqual({});
    expect(sectionPropsSchema('rsvp').required).toEqual([]);
  });

  it('sectionInstanceKey stays id or id:ceremonyKind (content hidden/order keys unchanged)', () => {
    expect(sectionInstanceKey({ id: 'cover' })).toBe('cover');
    expect(sectionInstanceKey({ id: 'ceremonyScroll', ceremonyKind: 'wedding' })).toBe(
      'ceremonyScroll:wedding',
    );
  });
});
