/**
 * Canonical slot vocabulary v1 (TEMPLATES-RESEARCH §3.2; contract v0 + the v1 section
 * registry's `families` and `gallery` slots).
 *
 * Slot keys are stable dotted paths into the host content; the library fixes each slot's
 * value type and its hard ceiling. A template's `dataSchema` can require a slot and can
 * tighten a text slot's `maxLength`, never loosen it. Sections declare the slots they read
 * (`allowedSlots` in `registry.ts`) and the package contract refuses a section whose slots
 * the template's `dataSchema` does not declare.
 *
 * Zod-free so the section registry (and therefore the browser entry) can build the section
 * props schema without importing the zod contract module (TPL1-01). `contract.ts` re-exports
 * these symbols unchanged.
 */
export const SLOT_LIBRARY = {
  'couple.bride.name': { valueType: 'text', maxLength: 80 },
  'couple.groom.name': { valueType: 'text', maxLength: 80 },
  'event.title': { valueType: 'text', maxLength: 120 },
  'event.date': { valueType: 'localDateTime' },
  'venue.name': { valueType: 'text', maxLength: 120 },
  'venue.address': { valueType: 'text', maxLength: 240 },
  'venue.mapsUrl': { valueType: 'httpsUrl', maxLength: 500 },
  functions: { valueType: 'list', maxItems: 30 },
  families: { valueType: 'list', maxItems: 20 },
  gallery: { valueType: 'list', maxItems: 30 },
  story: { valueType: 'list', maxItems: 20 },
  contacts: { valueType: 'list', maxItems: 20 },
  variation: { valueType: 'enum' },
  sections: { valueType: 'sections' },
  music: { valueType: 'music' },
} as const;

export type SlotKey = keyof typeof SLOT_LIBRARY;

export const SLOT_KEYS = Object.keys(SLOT_LIBRARY) as [SlotKey, ...SlotKey[]];
