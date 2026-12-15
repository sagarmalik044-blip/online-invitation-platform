import { localDateTimeSchema, z } from '@inv/contracts';
import { SECTION_LIBRARY } from './registry.ts';
import {
  issuesFromZodError,
  sectionInstanceKey,
  SLOT_LIBRARY,
  templateIdSchema,
  type SlotKey,
  type TemplatePackage,
  type ValidationIssue,
  type ValidationResult,
} from './contract.ts';

/**
 * `invitation_versions.content` / `invitation_drafts.content` — the host-filled content v0
 * (DATA_MODEL §6 `invitation_drafts.content`, `invitation_versions.content`; P6-04).
 *
 * The shape is the same for every template version: the template's `dataSchema` says which
 * slots it needs (and may tighten text lengths), the manifest says which colour variations
 * and sections exist. `validateHostContent` checks all three together and reports every
 * problem with a dotted path, so the studio can show field errors.
 *
 * The content is pure data: names, date, venue, functions, story, contacts, variation,
 * section visibility/order and the music choice. Nothing executable and no business logic
 * (ADR-003; OD-35: the customisation layer is ours).
 */

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.length > 0;
  } catch {
    return false;
  }
}

const httpsUrlSchema = z
  .string()
  .min(8)
  .max(500)
  .refine(isHttpsUrl, { message: 'must be an https URL' });

const nameSchema = z.string().min(1).max(80).regex(/\S/, 'must not be blank');

export const venueSchema = z.strictObject({
  name: z.string().min(1).max(120),
  address: z.string().min(1).max(240),
  mapsUrl: httpsUrlSchema.optional(),
});

export type Venue = z.infer<typeof venueSchema>;

export const invitationFunctionSchema = z.strictObject({
  id: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'function id must be a slug or a UUID'),
  name: z.string().min(1).max(120),
  kind: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'function kind must be lower-case kebab'),
  startsAt: localDateTimeSchema,
  venue: venueSchema.optional(),
  dressCode: z.string().min(1).max(200).optional(),
});

export type InvitationFunction = z.infer<typeof invitationFunctionSchema>;

export const storyEntrySchema = z.strictObject({
  title: z.string().min(1).max(120).optional(),
  text: z.string().min(1).max(600),
});

export type StoryEntry = z.infer<typeof storyEntrySchema>;

export const contactSchema = z.strictObject({
  name: z.string().min(1).max(120),
  role: z.string().min(1).max(80).optional(),
  phone: z.string().min(3).max(32).optional(),
});

export type Contact = z.infer<typeof contactSchema>;

/** One family group (bride side or groom side): a role line and the names in it. */
export const familyGroupSchema = z.strictObject({
  side: z.enum(['bride', 'groom']),
  role: z.string().min(1).max(80),
  names: z.string().min(1).max(200),
});

export type FamilyGroup = z.infer<typeof familyGroupSchema>;

/**
 * One gallery image: a content-addressed `assetId` (resolved to a manifest `assets[]` image
 * or previewImage entry) plus the required alt-text slot. The alt text is a required slot —
 * no gallery image may render without its accessible name (TPL-ENGINE-2 a11y contract).
 */
export const galleryImageSchema = z.strictObject({
  assetId: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'assetId must be a lower-case kebab asset id'),
  alt: z.string().min(1).max(200).regex(/\S/, 'alt text must not be blank'),
});

export type GalleryImage = z.infer<typeof galleryImageSchema>;

export const hostContentSchema = z.strictObject({
  schemaVersion: z.literal('0'),
  templateId: templateIdSchema,
  couple: z.strictObject({
    bride: z.strictObject({ name: nameSchema }),
    groom: z.strictObject({ name: nameSchema }),
  }),
  event: z.strictObject({
    title: z.string().min(1).max(120),
    date: localDateTimeSchema,
  }),
  venue: venueSchema.optional(),
  functions: z.array(invitationFunctionSchema).max(30),
  families: z.array(familyGroupSchema).max(20).optional(),
  gallery: z.array(galleryImageSchema).max(30).optional(),
  story: z.array(storyEntrySchema).max(20).optional(),
  contacts: z.array(contactSchema).max(20).optional(),
  variation: z.string().min(1).max(40),
  sections: z
    .strictObject({
      hidden: z.array(z.string().min(1).max(80)).max(50),
      order: z.array(z.string().min(1).max(80)).max(50).optional(),
    })
    .optional(),
  music: z.strictObject({
    source: z.enum(['templateDefault', 'track', 'none']),
    trackId: z.string().min(1).max(64).optional(),
  }),
});

export type HostContent = z.infer<typeof hostContentSchema>;

/**
 * A host edit is a partial of the content. Objects merge, arrays replace, `null` clears an
 * optional subtree (`venue`, `story`, `contacts`, `sections`, `sections.order`, a music track).
 * Unknown keys fail — the studio sends only the fields a host may change.
 */
export const hostContentPatchSchema = z.strictObject({
  couple: z
    .strictObject({
      bride: z.strictObject({ name: nameSchema.optional() }).optional(),
      groom: z.strictObject({ name: nameSchema.optional() }).optional(),
    })
    .optional(),
  event: z
    .strictObject({
      title: z.string().min(1).max(120).optional(),
      date: localDateTimeSchema.optional(),
    })
    .optional(),
  venue: venueSchema.nullable().optional(),
  functions: z.array(invitationFunctionSchema).max(30).optional(),
  families: z.array(familyGroupSchema).max(20).nullable().optional(),
  gallery: z.array(galleryImageSchema).max(30).nullable().optional(),
  story: z.array(storyEntrySchema).max(20).nullable().optional(),
  contacts: z.array(contactSchema).max(20).nullable().optional(),
  variation: z.string().min(1).max(40).optional(),
  sections: z
    .strictObject({
      hidden: z.array(z.string().min(1).max(80)).max(50).optional(),
      order: z.array(z.string().min(1).max(80)).max(50).nullable().optional(),
    })
    .nullable()
    .optional(),
  music: z
    .strictObject({
      source: z.enum(['templateDefault', 'track', 'none']),
      trackId: z.string().min(1).max(64).nullable().optional(),
    })
    .optional(),
});

export type HostContentPatch = z.infer<typeof hostContentPatchSchema>;

function slotValue(content: HostContent, key: SlotKey): unknown {
  switch (key) {
    case 'couple.bride.name':
      return content.couple.bride.name;
    case 'couple.groom.name':
      return content.couple.groom.name;
    case 'event.title':
      return content.event.title;
    case 'event.date':
      return content.event.date;
    case 'venue.name':
      return content.venue?.name;
    case 'venue.address':
      return content.venue?.address;
    case 'venue.mapsUrl':
      return content.venue?.mapsUrl;
    case 'functions':
      return content.functions;
    case 'families':
      return content.families;
    case 'gallery':
      return content.gallery;
    case 'story':
      return content.story;
    case 'contacts':
      return content.contacts;
    case 'variation':
      return content.variation;
    case 'sections':
      return content.sections;
    case 'music':
      return content.music;
  }
}

function isMissing(value: unknown): boolean {
  if (value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * Validate host content against the package: the canonical content shape, the template's
 * `dataSchema` (required slots + stricter text lengths), the manifest's variations and
 * section rules, and the music choice.
 */
export function validateHostContent(
  pkg: TemplatePackage,
  input: unknown,
): ValidationResult<HostContent> {
  const parsed = hostContentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: issuesFromZodError(parsed.error) };

  const content = parsed.data;
  const { manifest, dataSchema } = pkg;
  const issues: ValidationIssue[] = [];

  if (content.templateId !== manifest.id) {
    issues.push({
      path: 'templateId',
      code: 'TEMPLATE_ID_MISMATCH',
      message: `content.templateId '${content.templateId}' does not match the template id '${manifest.id}'`,
    });
  }

  const variationIds = manifest.variations.map((variation) => variation.id);
  if (!variationIds.includes(content.variation)) {
    issues.push({
      path: 'variation',
      code: 'UNKNOWN_VARIATION',
      message: `variation '${content.variation}' is not one of ${variationIds.join(', ')}`,
    });
  }

  for (const slot of dataSchema.slots) {
    const value = slotValue(content, slot.key);
    if (slot.required && isMissing(value)) {
      issues.push({
        path: slot.key,
        code: 'REQUIRED_SLOT',
        message: `slot '${slot.key}' is required by this template`,
      });
      continue;
    }
    const definition = SLOT_LIBRARY[slot.key];
    if (
      slot.maxLength !== undefined &&
      definition.valueType === 'text' &&
      typeof value === 'string'
    ) {
      if (value.length > slot.maxLength) {
        issues.push({
          path: slot.key,
          code: 'SLOT_TOO_LONG',
          message: `slot '${slot.key}' is ${value.length} characters; this template allows ${slot.maxLength}`,
        });
      }
    }
  }

  const manifestSections = manifest.sections;
  if (content.sections !== undefined) {
    const hidden = new Set(content.sections.hidden);
    for (const key of hidden) {
      const section = manifestSections.find((candidate) => sectionInstanceKey(candidate) === key);
      if (section === undefined) {
        issues.push({
          path: 'sections.hidden',
          code: 'UNKNOWN_SECTION',
          message: `section '${key}' is not part of this template`,
        });
      } else if (!section.optional) {
        issues.push({
          path: 'sections.hidden',
          code: 'REQUIRED_SECTION_HIDDEN',
          message: `section '${key}' is not optional and cannot be hidden`,
        });
      }
    }
    if (content.sections.order !== undefined) {
      const enabled = manifestSections
        .map((candidate) => sectionInstanceKey(candidate))
        .filter((key) => !hidden.has(key));
      const order = content.sections.order;
      const orderSet = new Set(order);
      const sameSet =
        order.length === enabled.length &&
        orderSet.size === order.length &&
        enabled.every((key) => orderSet.has(key));
      if (!sameSet) {
        issues.push({
          path: 'sections.order',
          code: 'ORDER_INVALID',
          message: 'sections.order must list every enabled section exactly once',
        });
      }
    }
  }

  if (content.music.source === 'track') {
    if (content.music.trackId === undefined) {
      issues.push({
        path: 'music.trackId',
        code: 'MUSIC_TRACK_REQUIRED',
        message: "music.source 'track' needs a trackId",
      });
    }
  } else if (content.music.trackId !== undefined) {
    issues.push({
      path: 'music.trackId',
      code: 'MUSIC_TRACK_NOT_ALLOWED',
      message: `music.trackId is only allowed when music.source is 'track'`,
    });
  }
  if (content.music.source === 'templateDefault' && manifest.music.defaultTrackId === null) {
    issues.push({
      path: 'music.source',
      code: 'NO_TEMPLATE_DEFAULT_MUSIC',
      message: 'this template ships no default track; choose a track or none',
    });
  }

  // TPL1-03 / TPL-ENGINE-2: every function kind in the content must have a ceremony
  // section (ceremonyCard or ceremonyScroll) in the manifest with that ceremonyKind.
  // Those are the only sections that render `payload.functions`, so a function kind
  // without one would validate and then silently disappear for a guest who is ticked to it.
  const ceremonyKinds = new Set<string>();
  for (const section of manifestSections) {
    if (SECTION_LIBRARY[section.id].ceremonyBound && section.ceremonyKind !== undefined) {
      ceremonyKinds.add(section.ceremonyKind);
    }
  }
  content.functions.forEach((fn, index) => {
    if (!ceremonyKinds.has(fn.kind)) {
      issues.push({
        path: `functions.${index}.kind`,
        code: 'UNSUPPORTED_FUNCTION_KIND',
        message: `template has no ceremonyCard or ceremonyScroll section for function kind '${fn.kind}'`,
      });
    }
  });

  // Gallery alt-text slots: every gallery image references a declared image asset and
  // carries its alt text (the schema already requires a non-blank alt).
  (content.gallery ?? []).forEach((image, index) => {
    const asset = manifest.assets.find((candidate) => candidate.id === image.assetId);
    if (asset === undefined) {
      issues.push({
        path: `gallery.${index}.assetId`,
        code: 'UNKNOWN_ASSET',
        message: `gallery image '${image.assetId}' is not declared in manifest.assets`,
      });
    } else if (asset.kind !== 'image' && asset.kind !== 'previewImage') {
      issues.push({
        path: `gallery.${index}.assetId`,
        code: 'ASSET_KIND_INVALID',
        message: `gallery image '${image.assetId}' is a '${asset.kind}' asset; gallery needs an image`,
      });
    }
  });

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, value: content };
}
