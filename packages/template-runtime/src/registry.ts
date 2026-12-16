import { SLOT_LIBRARY, type SlotKey } from './slots.ts';

/**
 * The registered, versioned section library v1 (ADR-003 §1; TPL-ENGINE-2).
 *
 * A template never ships JavaScript: it composes section ids from this registry and themes
 * them with tokens. Every section definition declares its whole contract:
 *
 *   id / version        stable identity; a manifest section may pin `version` (v1 is 1)
 *   allowedSlots        the host-content slots the section may read (`data_schema` keys);
 *                       `sectionPropsSchema(id)` turns this into a JSON Schema
 *   requiredSlots       the subset the section needs for its main content
 *   stringKeys          every user-facing string the component reads from the template's
 *                       `strings` bundle — no literal copy lives in the renderer (R-1)
 *   a11y                the landmark/heading/label contract the component renders
 *   reducedMotion       the section's reduced-motion contract: v1 base sections render static
 *                       markup (no animation), so the note records what the mode means when an
 *                       animation lands — or that none exists yet (TPL-ENGINE-2R F2)
 *   ceremonyBound       true when the section is bound to one function kind through
 *                       `ceremonyKind` (ticked-only support, FR-REN-09)
 *   engineInjected      true only for `functionsEmpty` (never listed in a manifest)
 *
 * The contract (contract.ts) refuses a manifest section whose id is not registered, whose
 * pinned version does not match, that binds `ceremonyKind` on a non-ceremony section, or
 * whose `allowedSlots` its `dataSchema` does not declare. `render.ts` implements exactly one
 * component per id; the per-section snapshot test proves every id renders.
 *
 * Adding a section: (1) add its id to `SECTION_IDS` and a `SectionDefinition` to
 * `SECTION_LIBRARY`; (2) implement its component in `render.ts` and add it to
 * `SECTION_COMPONENTS`; (3) add its string keys to every template language (the contract
 * checks them); (4) add/extend fixtures, snapshots and the registry table in
 * `docs/templates/ENGINE.md`.
 */

export const SECTION_REGISTRY_VERSION = '1' as const;

export const SECTION_IDS = [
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
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

/**
 * Stable identity of a section instance inside one template: `id`, or `id:ceremonyKind`
 * when the section is ceremony-bound. Lives in this zod-free module so the client entry can
 * import it without touching the zod contract module.
 */
export function sectionInstanceKey(section: {
  readonly id: string;
  readonly ceremonyKind?: string | undefined;
}): string {
  return section.ceremonyKind === undefined ? section.id : `${section.id}:${section.ceremonyKind}`;
}

export type SectionReducedMotionMode = 'none' | 'instant' | 'static-fallback';

export interface SectionA11yContract {
  /** Element that carries the section's landmark: header, section or footer. */
  readonly region: 'header' | 'section' | 'footer';
  /** The heading level the section renders itself, or none. */
  readonly heading: 'h1' | 'h2' | 'none';
  /** How the section is named: by its own heading id, aria-label, or not at all. */
  readonly labelledBy: 'heading' | 'aria-label' | 'none';
  /** True when the section can contain focusable controls (links). */
  readonly focusable: boolean;
  readonly note: string;
}

export interface SectionReducedMotion {
  readonly mode: SectionReducedMotionMode;
  readonly note: string;
}

export interface SectionDefinition {
  readonly id: SectionId;
  readonly version: 1;
  readonly summary: string;
  readonly allowedSlots: readonly SlotKey[];
  readonly requiredSlots: readonly SlotKey[];
  readonly stringKeys: readonly string[];
  readonly a11y: SectionA11yContract;
  readonly reducedMotion: SectionReducedMotion;
  readonly ceremonyBound: boolean;
  readonly engineInjected: boolean;
  /**
   * Registered design looks for this section (TPL-COPY-1 round 2). A manifest section may
   * name `look`; the look's own definition (slots, string keys, a11y, reduced motion)
   * replaces the base one for that instance, and `render.ts` renders the matching
   * look component. Looks are data-driven components in the registry — never code in a
   * template (ADR-003).
   */
  readonly looks?: Readonly<Record<string, SectionLookDefinition>>;
}

/** One registered design look of a section (e.g. `cover:gate`, `hero:royal`). */
export interface SectionLookDefinition {
  readonly id: string;
  readonly version: 1;
  readonly summary: string;
  readonly allowedSlots: readonly SlotKey[];
  readonly requiredSlots: readonly SlotKey[];
  readonly stringKeys: readonly string[];
  readonly a11y: SectionA11yContract;
  readonly reducedMotion: SectionReducedMotion;
}

/** The definition that applies to one manifest section instance (look when named). */
export interface ResolvedSectionDefinition {
  readonly id: SectionId;
  readonly look?: string | undefined;
  readonly version: 1;
  readonly summary: string;
  readonly allowedSlots: readonly SlotKey[];
  readonly requiredSlots: readonly SlotKey[];
  readonly stringKeys: readonly string[];
  readonly a11y: SectionA11yContract;
  readonly reducedMotion: SectionReducedMotion;
  readonly ceremonyBound: boolean;
  readonly engineInjected: boolean;
}

/**
 * Resolve one section instance to its effective definition: the registered look when the
 * instance names one, else the base section definition.
 */
export function sectionDefinitionFor(section: {
  readonly id: SectionId;
  readonly look?: string | undefined;
}): ResolvedSectionDefinition {
  const base = SECTION_LIBRARY[section.id];
  const look = section.look === undefined ? undefined : base.looks?.[section.look];
  if (section.look !== undefined && look !== undefined) {
    return {
      id: base.id,
      look: look.id,
      version: look.version,
      summary: look.summary,
      allowedSlots: look.allowedSlots,
      requiredSlots: look.requiredSlots,
      stringKeys: look.stringKeys,
      a11y: look.a11y,
      reducedMotion: look.reducedMotion,
      ceremonyBound: base.ceremonyBound,
      engineInjected: base.engineInjected,
    };
  }
  return {
    id: base.id,
    version: base.version,
    summary: base.summary,
    allowedSlots: base.allowedSlots,
    requiredSlots: base.requiredSlots,
    stringKeys: base.stringKeys,
    a11y: base.a11y,
    reducedMotion: base.reducedMotion,
    ceremonyBound: base.ceremonyBound,
    engineInjected: base.engineInjected,
  };
}

/** Every registered look key (`<section>:<look>`), for tests and the engine docs. */
export function registeredLookKeys(): string[] {
  const keys: string[] = [];
  for (const id of SECTION_IDS) {
    const looks = SECTION_LIBRARY[id].looks;
    if (looks === undefined) continue;
    for (const look of Object.keys(looks)) keys.push(`${id}:${look}`);
  }
  return keys;
}

export const SECTION_LIBRARY: Readonly<Record<SectionId, SectionDefinition>> = {
  cover: {
    id: 'cover',
    version: 1,
    summary: 'Cover / gateway: kicker line, event title (the page h1) and the couple names',
    allowedSlots: ['event.title', 'couple.bride.name', 'couple.groom.name'],
    requiredSlots: ['event.title', 'couple.bride.name', 'couple.groom.name'],
    stringKeys: ['cover.kicker'],
    a11y: {
      region: 'header',
      heading: 'h1',
      labelledBy: 'none',
      focusable: false,
      note: 'The page h1 is the event title; the header landmark is not given an aria-label',
    },
    reducedMotion: {
      mode: 'static-fallback',
      note: 'v1 renders a static cover (no gateway animation yet, no tap gate); a gateway animation would resolve straight to this static cover',
    },
    ceremonyBound: false,
    engineInjected: false,
    looks: {
      gate: {
        id: 'gate',
        version: 1,
        summary:
          'Full-screen night peacock gate cover: gate art parts (backdrop, doorLeft, doorRight, doorMask), gold fireflies and the vignette — the captured reference frame of the opening screen',
        allowedSlots: ['couple.bride.name', 'couple.groom.name'],
        requiredSlots: ['couple.bride.name', 'couple.groom.name'],
        stringKeys: [],
        a11y: {
          region: 'header',
          heading: 'h1',
          labelledBy: 'none',
          focusable: false,
          note: 'The h1 is the couple names (visually hidden — the gate screen is painted art with no visible words in the reference capture); the tap-to-open gate interaction is the guest runtime (P6-08)',
        },
        reducedMotion: {
          mode: 'static-fallback',
          note: 'The firefly drift (ih-gate-dust keyframes) is turned off; the static gate screen is the whole fallback (no tap gate)',
        },
      },
      keyhole: {
        id: 'keyhole',
        version: 1,
        summary:
          'Emerald double-door cover: two gradient halves with gold hairline frames and corner marks, centre seam, gold keyhole emblem, kicker, script names, invitation lines and a gold TAP TO OPEN pill',
        allowedSlots: ['couple.bride.name', 'couple.groom.name'],
        requiredSlots: ['couple.bride.name', 'couple.groom.name'],
        stringKeys: ['keyhole.kicker', 'keyhole.dear', 'keyhole.line', 'keyhole.tap'],
        a11y: {
          region: 'header',
          heading: 'h1',
          labelledBy: 'none',
          focusable: false,
          note: 'The h1 is the couple names; the keyhole emblem and the tap pill are visual (static cover until the guest runtime gate lands)',
        },
        reducedMotion: {
          mode: 'static-fallback',
          note: 'v1 dust and leaf dots are static (no falling animation yet); the static cover screen is shown in full',
        },
      },
      deco: {
        id: 'deco',
        version: 1,
        summary:
          'Art-Deco gateway cover: marble ground, line-art stepped frame, sunburst arch, diamond initials monogram, tracked caps eyebrow + date and a TAP TO OPEN button',
        allowedSlots: ['couple.bride.name', 'couple.groom.name', 'event.date'],
        requiredSlots: ['couple.bride.name', 'couple.groom.name', 'event.date'],
        stringKeys: ['deco.eyebrow', 'deco.tap'],
        a11y: {
          region: 'header',
          heading: 'h1',
          labelledBy: 'none',
          focusable: false,
          note: 'The h1 is the couple names (visually hidden — the gate drawing carries the initials monogram); the date is a <time dateTime>',
        },
        reducedMotion: {
          mode: 'static-fallback',
          note: 'v1 gate drawing is static (no shine/twinkle animation yet); it is shown fully drawn',
        },
      },
    },
  },
  letter: {
    id: 'letter',
    version: 1,
    summary: 'Invitation letter: salutation, heading and the invitation line with the guest name',
    allowedSlots: ['couple.bride.name', 'couple.groom.name'],
    requiredSlots: ['couple.bride.name', 'couple.groom.name'],
    stringKeys: ['letter.label', 'letter.line'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'Section is named by its own h2 id; the salutation is a paragraph, not a heading',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: false,
  },
  hero: {
    id: 'hero',
    version: 1,
    summary: 'Hero: invitation line with the event date (<time dateTime>)',
    allowedSlots: ['event.date'],
    requiredSlots: ['event.date'],
    stringKeys: ['hero.invited'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'The date renders inside <time dateTime> so assistive tech gets a machine date',
    },
    reducedMotion: {
      mode: 'instant',
      note: 'v1 renders static (no reveal transition yet); a reveal animation would collapse to instant',
    },
    ceremonyBound: false,
    engineInjected: false,
    looks: {
      royal: {
        id: 'royal',
        version: 1,
        summary:
          'Royal hero: sunset sky art behind a sunburst, Ganesh emblem and blessing line, the couple names in the display serif with a script ampersand, falling rose petals, the palace art band and a scroll cue',
        allowedSlots: ['couple.bride.name', 'couple.groom.name'],
        requiredSlots: ['couple.bride.name', 'couple.groom.name'],
        stringKeys: ['royal.blessing', 'royal.scroll'],
        a11y: {
          region: 'section',
          heading: 'h2',
          labelledBy: 'heading',
          focusable: false,
          note: 'Section is named by its h2 (the couple names); the Ganesh emblem is decorative; the scroll cue is a visual span until the guest runtime scrolls',
        },
        reducedMotion: {
          mode: 'static-fallback',
          note: 'The falling petals (ih-royal-fall keyframes) stay still and the reveal is instant; the static sky, names and palace remain',
        },
      },
      keyhole: {
        id: 'keyhole',
        version: 1,
        summary:
          'Watercolour hero: the couple artwork full-bleed, script names stacked with an ampersand, WEDDING DAY caps, a gold hairline divider with a diamond and the joined caps line',
        allowedSlots: ['couple.bride.name', 'couple.groom.name'],
        requiredSlots: ['couple.bride.name', 'couple.groom.name'],
        stringKeys: ['keyhole.day', 'keyhole.join'],
        a11y: {
          region: 'section',
          heading: 'h2',
          labelledBy: 'heading',
          focusable: false,
          note: 'Section is named by its h2 (the couple names); the artwork behind the text is decorative (alt empty)',
        },
        reducedMotion: {
          mode: 'static-fallback',
          note: 'v1 leaves are static (no falling animation yet); the watercolour and the names are unchanged',
        },
      },
      deco: {
        id: 'deco',
        version: 1,
        summary:
          'Chandelier hero: two-line tracked caps tagline, the Art-Deco gold frame art with the couple photo inside, names in tracked caps, the full date and the city',
        allowedSlots: ['couple.bride.name', 'couple.groom.name', 'event.date', 'venue.name'],
        requiredSlots: ['couple.bride.name', 'couple.groom.name', 'event.date'],
        stringKeys: ['deco.tagline', 'deco.guest'],
        a11y: {
          region: 'section',
          heading: 'h2',
          labelledBy: 'heading',
          focusable: false,
          note: 'Section is named by its h2 (the couple names); the date renders in <time dateTime>; the frame and photo are decorative',
        },
        reducedMotion: {
          mode: 'instant',
          note: 'v1 renders static (no reveal transition yet); a reveal animation would collapse to instant',
        },
      },
    },
  },
  countdown: {
    id: 'countdown',
    version: 1,
    summary: 'Countdown: the event date as text (static equivalent of the ticking counter)',
    allowedSlots: ['event.date'],
    requiredSlots: ['event.date'],
    stringKeys: ['countdown.label'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'Ticks are never announced; the date is static text inside <time dateTime>',
    },
    reducedMotion: { mode: 'none', note: 'No animation in the server-rendered equivalent' },
    ceremonyBound: false,
    engineInjected: false,
  },
  scratchReveal: {
    id: 'scratchReveal',
    version: 1,
    summary: 'Scratch-reveal date: hint line plus the revealed date as text',
    allowedSlots: ['event.date'],
    requiredSlots: ['event.date'],
    stringKeys: ['scratch.label', 'scratch.hint'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'The date is always in the DOM as text — the scratch surface is decorative, never the only path to the date',
    },
    reducedMotion: {
      mode: 'static-fallback',
      note: 'v1 shows the date directly (no scratch surface yet); a scratch gesture would be replaced by this static date',
    },
    ceremonyBound: false,
    engineInjected: false,
  },
  couple: {
    id: 'couple',
    version: 1,
    summary: 'Couple: bride and groom names under a section heading',
    allowedSlots: ['couple.bride.name', 'couple.groom.name'],
    requiredSlots: ['couple.bride.name', 'couple.groom.name'],
    stringKeys: ['couple.label'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'The separator between the two names is aria-hidden so it is not read aloud',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: false,
  },
  family: {
    id: 'family',
    version: 1,
    summary: 'Family: bride-side and groom-side groups (role + names) with per-side subheadings',
    allowedSlots: ['families'],
    requiredSlots: [],
    stringKeys: ['family.label', 'family.bride', 'family.groom'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'Each side is an h3 + ul named by that h3; a side with no entries is not rendered',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: false,
  },
  story: {
    id: 'story',
    version: 1,
    summary: 'Story: one card per story entry with an optional h3 title and its text',
    allowedSlots: ['story'],
    requiredSlots: [],
    stringKeys: ['story.label'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'Entry titles are h3 under the section h2; an entry without a title has no heading',
    },
    reducedMotion: {
      mode: 'instant',
      note: 'v1 renders static (no entry reveal yet); an entry reveal animation would collapse to instant',
    },
    ceremonyBound: false,
    engineInjected: false,
  },
  ceremonyCard: {
    id: 'ceremonyCard',
    version: 1,
    summary:
      'Ceremony card: one article per ticked function of the section ceremonyKind (card layout)',
    allowedSlots: ['functions'],
    requiredSlots: ['functions'],
    stringKeys: [
      'ceremony.heading',
      'ceremony.when',
      'ceremony.venue',
      'ceremony.dressCode',
      'ceremony.maps',
    ],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'aria-label',
      focusable: true,
      note: 'Section named by aria-label (localised ceremony.heading); each card is an article named by its h2; map links are keyboard reachable',
    },
    reducedMotion: { mode: 'none', note: 'No animation in the server-rendered equivalent' },
    ceremonyBound: true,
    engineInjected: false,
  },
  ceremonyScroll: {
    id: 'ceremonyScroll',
    version: 1,
    summary:
      'Ceremony scroll: the ticked functions of the section ceremonyKind as an ordered timeline (scroll layout)',
    allowedSlots: ['functions'],
    requiredSlots: ['functions'],
    stringKeys: [
      'ceremony.heading',
      'ceremony.when',
      'ceremony.venue',
      'ceremony.dressCode',
      'ceremony.maps',
    ],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'aria-label',
      focusable: true,
      note: 'Section named by aria-label; the timeline is an ol of li cards, each card named by its h2; map links are keyboard reachable',
    },
    reducedMotion: {
      mode: 'static-fallback',
      note: 'v1 renders the timeline as a static list (no unroll/scroll choreography yet); a scroll choreography would be dropped in favour of this static list',
    },
    ceremonyBound: true,
    engineInjected: false,
  },
  gallery: {
    id: 'gallery',
    version: 1,
    summary: 'Gallery: one tile per gallery image; the alt text slot is the tile accessible name',
    allowedSlots: ['gallery'],
    requiredSlots: [],
    stringKeys: ['gallery.label'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'Each tile is role=img with aria-label from the host alt text slot and data-asset-id for the later storage resolver',
    },
    reducedMotion: {
      mode: 'instant',
      note: 'v1 renders static tiles (no tile reveal yet); a tile reveal animation would collapse to instant',
    },
    ceremonyBound: false,
    engineInjected: false,
  },
  venue: {
    id: 'venue',
    version: 1,
    summary: 'Venues / map: venue name, address and the https-only map link',
    allowedSlots: ['venue.name', 'venue.address', 'venue.mapsUrl'],
    requiredSlots: ['venue.name', 'venue.address'],
    stringKeys: ['venue.label', 'venue.maps'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: true,
      note: 'The map link is an https link with rel=noopener noreferrer nofollow ugc and a visible text label',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: false,
  },
  rsvp: {
    id: 'rsvp',
    version: 1,
    summary: 'RSVP: heading and the reply instruction body',
    allowedSlots: [],
    requiredSlots: [],
    stringKeys: ['rsvp.label', 'rsvp.body'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'Text only in the engine contract; the interactive RSVP form arrives with P6-11',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: false,
  },
  blessings: {
    id: 'blessings',
    version: 1,
    summary: 'Blessings: heading and the blessings instruction body',
    allowedSlots: [],
    requiredSlots: [],
    stringKeys: ['blessings.label', 'blessings.body'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'Text only in the engine contract; the moderated blessings form arrives with P6-11',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: false,
  },
  shagun: {
    id: 'shagun',
    version: 1,
    summary: 'Shagun: heading and the truthful gift instruction body',
    allowedSlots: [],
    requiredSlots: [],
    stringKeys: ['shagun.label', 'shagun.body'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'Text only in the engine contract; the UPI sheet arrives with P6-16',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: false,
  },
  contacts: {
    id: 'contacts',
    version: 1,
    summary: 'Contacts: heading and a list of contact name (role) entries',
    allowedSlots: ['contacts'],
    requiredSlots: [],
    stringKeys: ['contacts.label'],
    a11y: {
      region: 'section',
      heading: 'h2',
      labelledBy: 'heading',
      focusable: false,
      note: 'Contacts are a plain ul; phone numbers are not rendered by the engine',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: false,
  },
  finale: {
    id: 'finale',
    version: 1,
    summary: 'Finale: closing thank-you line in a footer landmark',
    allowedSlots: [],
    requiredSlots: [],
    stringKeys: ['finale.thanks'],
    a11y: {
      region: 'footer',
      heading: 'none',
      labelledBy: 'none',
      focusable: false,
      note: 'A single closing paragraph; no heading, so the heading outline ends at the last section',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: false,
  },
  functionsEmpty: {
    id: 'functionsEmpty',
    version: 1,
    summary:
      'Functions empty: the engine-injected neutral line shown when a guest has zero ticked functions',
    allowedSlots: [],
    requiredSlots: [],
    stringKeys: ['functions.none'],
    a11y: {
      region: 'section',
      heading: 'none',
      labelledBy: 'none',
      focusable: false,
      note: 'One muted paragraph; a live region is added with the real guest runtime (P6-08), not in the static engine',
    },
    reducedMotion: { mode: 'none', note: 'No animation in this section' },
    ceremonyBound: false,
    engineInjected: true,
  },
};

// ----------------------------------------------------------------------- section props schema

export interface SectionPropSchema {
  readonly type: 'string' | 'array' | 'object';
  readonly maxLength?: number;
  readonly maxItems?: number;
  readonly format?: string;
  readonly 'x-ih-slot': SlotKey;
}

/**
 * The props schema of one section, derived from `data_schema` (`SLOT_LIBRARY`) — the
 * machine-readable form of `allowedSlots`/`requiredSlots`. Property keys are the canonical
 * slot keys; `required` lists the slots without which the section has no main content.
 */
export interface SectionPropsSchema {
  readonly $schema: 'https://json-schema.org/draft/2020-12/schema';
  readonly title: string;
  readonly type: 'object';
  readonly properties: Readonly<Partial<Record<SlotKey, SectionPropSchema>>>;
  readonly required: readonly SlotKey[];
}

function propForSlot(slot: SlotKey): SectionPropSchema {
  const definition = SLOT_LIBRARY[slot];
  switch (definition.valueType) {
    case 'text':
      return { type: 'string', maxLength: definition.maxLength, 'x-ih-slot': slot };
    case 'httpsUrl':
      return {
        type: 'string',
        maxLength: definition.maxLength,
        format: 'uri',
        'x-ih-slot': slot,
      };
    case 'list':
      return { type: 'array', maxItems: definition.maxItems, 'x-ih-slot': slot };
    case 'localDateTime':
    case 'sections':
    case 'music':
      return { type: 'object', 'x-ih-slot': slot };
    case 'enum':
      return { type: 'string', 'x-ih-slot': slot };
  }
}

export function sectionPropsSchema(id: SectionId): SectionPropsSchema {
  const definition = SECTION_LIBRARY[id];
  const properties: Partial<Record<SlotKey, SectionPropSchema>> = {};
  for (const slot of definition.allowedSlots) {
    properties[slot] = propForSlot(slot);
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: `section:${definition.id}@v${definition.version}`,
    type: 'object',
    properties,
    required: definition.requiredSlots,
  };
}
