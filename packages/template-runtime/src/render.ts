import { Fragment, createElement as h, type ReactElement, type ReactNode } from 'react';
import type { InvitationFunction, Venue } from './content.ts';
import {
  composeGuestView,
  type ComposeGuestViewInput,
  type ComposedSection,
  type GuestAssetRef,
  type GuestViewPayload,
  type ResolvedTheme,
} from './guest.ts';
import { sectionDefinitionFor, type SectionId } from './registry.ts';
import { buildLookCss, lookKeysOf, LOOK_COMPONENTS } from './looks.ts';
import { SCRIPT_CODES } from './scripts.ts';
import { localDateTimeToUtc, type LocalDateTime } from './time.ts';

/**
 * The invitation renderer (ADR-003 §2 "One renderer"; FR-REN-01/02; P6-03).
 *
 * The same React tree is meant for studio preview, guest runtime, marketplace preview and
 * OG rendering. It is deliberately plain: React elements built with `createElement` (no
 * JSX, so the package type-checks and runs under plain `tsc` / Node), no browser globals,
 * no data fetching, no business logic.
 *
 * "Template = data" (R-1): the renderer names no colour, no font and no user-facing word.
 *  - colours and fonts come from `payload.theme` (manifest theme + chosen variation) and
 *    are emitted as CSS custom properties (`--ih-color-*`, `--ih-font-*`);
 *  - every visible word comes from the template's `strings` bundle for the guest's locale;
 *  - the client content and guest data arrive pre-composed in `GuestViewPayload`.
 *
 * Accessibility: one `<h1>` (the event title), one `<h2>` per section/function card,
 * labelled regions, `<time dateTime>` for dates, external links validated https and marked
 * `rel="noopener noreferrer nofollow ugc"`; axe 0 serious/critical is gated on the fixture.
 */

const MOTION_PRESET_NAMES = ['cover', 'reveal', 'scroll', 'scratch'] as const;

function escapeCssValue(value: string): string {
  // Theme values are contract-validated (hex colours, plain font-family lists); this is
  // belt-and-braces so a hand-built theme can never break out of the custom-property value.
  return value.replace(/[;{}<>]/g, '');
}

/**
 * CSS custom properties + neutral structural layout. Theme tokens v1 (palette roles, the
 * effective per-locale fonts plus every declared script font pair, geometry/spacing tokens
 * and motion presets) are emitted as custom properties. Tokenised in the structural rules:
 * every colour, font family, spacing-scale value, max-width and radius (R-1 — no colour,
 * font or spacing-scale literal in this function). Renderer constants that are identical
 * for every template and not theme tokens: heading/body type sizes, letter-spacing, the
 * gallery grid minimum (`minmax(8rem,1fr)`), the gallery tile min-height/aspect-ratio,
 * border widths and the focus outline (TPL-ENGINE-2R F5).
 * The `prefers-reduced-motion` media block and the `static` tier collapse every motion token
 * (durations and delays) to the template's reduced-motion value and turn every CSS animation
 * and transition off (ADR-015 §6).
 */
export function buildThemeCss(theme: ResolvedTheme, lookKeys: readonly string[] = []): string {
  const { palette, paletteExtra, fonts, effectiveFonts, geometry, motion } = theme;
  const scriptVars: string[] = [];
  for (const script of SCRIPT_CODES) {
    const entry = fonts.scripts?.[script];
    if (entry === undefined) continue;
    scriptVars.push(
      `--ih-font-${script}-display:${escapeCssValue(entry.display ?? fonts.display)}`,
      `--ih-font-${script}-body:${escapeCssValue(entry.body ?? fonts.body)}`,
    );
  }
  const extraVars = Object.entries(paletteExtra).map(
    ([key, value]) => `--ih-x-${key}:${escapeCssValue(value)}`,
  );
  // Preset tokens (TPL-ENGINE-2R F3): each preset's duration, delay and easing are all
  // emitted so a schema-accepted `delayMs`/`easing` is never silently ignored. A preset
  // without its own `delayMs` gets 0ms; without its own `easing` it uses the theme easing.
  const presetVars = MOTION_PRESET_NAMES.flatMap((name) => {
    const preset = motion.presets[name];
    return [
      `--ih-motion-${name}-ms:${preset.durationMs}ms`,
      `--ih-motion-${name}-delay:${preset.delayMs ?? 0}ms`,
      `--ih-motion-${name}-easing:${escapeCssValue(preset.easing ?? motion.easing)}`,
    ];
  });
  const vars = [
    `--ih-color-ground:${escapeCssValue(palette.ground)}`,
    `--ih-color-surface:${escapeCssValue(palette.surface)}`,
    `--ih-color-ink:${escapeCssValue(palette.ink)}`,
    `--ih-color-ink-muted:${escapeCssValue(palette.inkMuted)}`,
    `--ih-color-accent:${escapeCssValue(palette.accent)}`,
    `--ih-color-accent-ink:${escapeCssValue(palette.accentInk)}`,
    `--ih-color-border:${escapeCssValue(palette.border)}`,
    ...extraVars,
    `--ih-font-display:${escapeCssValue(effectiveFonts.display)}`,
    `--ih-font-body:${escapeCssValue(effectiveFonts.body)}`,
    `--ih-font-accent:${escapeCssValue(effectiveFonts.accent)}`,
    `--ih-font-ui:${escapeCssValue(effectiveFonts.ui)}`,
    ...scriptVars,
    `--ih-max-width:${geometry.maxWidthRem}rem`,
    `--ih-space-xs:${geometry.spaceRem.xs}rem`,
    `--ih-space-sm:${geometry.spaceRem.sm}rem`,
    `--ih-space-md:${geometry.spaceRem.md}rem`,
    `--ih-space-lg:${geometry.spaceRem.lg}rem`,
    `--ih-space-xl:${geometry.spaceRem.xl}rem`,
    `--ih-radius-sm:${geometry.radiusRem.sm}rem`,
    `--ih-radius-md:${geometry.radiusRem.md}rem`,
    `--ih-radius-lg:${geometry.radiusRem.lg}rem`,
    `--ih-motion-easing:${escapeCssValue(motion.easing)}`,
    `--ih-motion-duration-fast:${motion.durationsMs.fast}ms`,
    `--ih-motion-duration-base:${motion.durationsMs.base}ms`,
    `--ih-motion-duration-slow:${motion.durationsMs.slow}ms`,
    ...presetVars,
  ].join(';');
  const rm = motion.reducedMotion.durationMs;
  const reducedVars = [
    `--ih-motion-duration-fast:${rm}ms`,
    `--ih-motion-duration-base:${rm}ms`,
    `--ih-motion-duration-slow:${rm}ms`,
    ...MOTION_PRESET_NAMES.flatMap((name) => [
      `--ih-motion-${name}-ms:${rm}ms`,
      `--ih-motion-${name}-delay:0ms`,
    ]),
  ].join(';');

  const base =
    `.ih-inv{${vars};background:var(--ih-color-ground);color:var(--ih-color-ink);` +
    `font-family:var(--ih-font-body);line-height:1.6;max-width:var(--ih-max-width);margin:0 auto;padding:var(--ih-space-lg);overflow-wrap:anywhere}` +
    `.ih-inv h1,.ih-inv h2,.ih-inv h3{font-family:var(--ih-font-display);line-height:1.2;margin:0 0 var(--ih-space-sm)}` +
    `.ih-inv h1{font-size:2rem}` +
    `.ih-inv h2{font-size:1.25rem}` +
    `.ih-inv h3{font-size:1rem}` +
    `.ih-inv p{margin:var(--ih-space-xs) 0}` +
    `.ih-inv section,.ih-inv footer{border-top:1px solid var(--ih-color-border);padding:var(--ih-space-lg) 0}` +
    `.ih-inv .ih-cover{border-top:0;padding-top:var(--ih-space-xl)}` +
    `.ih-inv .ih-kicker{color:var(--ih-color-accent);text-transform:uppercase;letter-spacing:.12em;font-size:.75rem}` +
    `.ih-inv .ih-label{color:var(--ih-color-ink-muted);font-size:.75rem;text-transform:uppercase;letter-spacing:.08em}` +
    `.ih-inv .ih-muted{color:var(--ih-color-ink-muted)}` +
    `.ih-inv .ih-card{background:var(--ih-color-surface);border:1px solid var(--ih-color-border);` +
    `border-radius:var(--ih-radius-md);padding:var(--ih-space-md);margin:var(--ih-space-md) 0}` +
    `.ih-inv .ih-gallery{list-style:none;padding:0;margin:var(--ih-space-sm) 0;` +
    `display:grid;grid-template-columns:repeat(auto-fill,minmax(8rem,1fr));gap:var(--ih-space-sm)}` +
    `.ih-inv figure{margin:0}` +
    `.ih-inv .ih-asset{display:block;min-height:6rem;border:1px solid var(--ih-color-border);` +
    `border-radius:var(--ih-radius-sm);background:var(--ih-color-surface)}` +
    // Art layer (TPL-COPY-1): a template asset with a section role paints behind that
    // section through a caller-resolved URL (`assetUrls[contentHash]`); without a URL the
    // wrapper renders exactly as before. The scrim is the template's own ground token, so
    // host text keeps its contrast token pair (no colour literal here — R-1).
    `.ih-inv .ih-gallery-img{display:block;width:100%;aspect-ratio:3/4;object-fit:cover;` +
    `border:1px solid var(--ih-color-border);border-radius:var(--ih-radius-sm)}` +
    `.ih-inv .ih-section{position:relative}` +
    // Art layer (TPL-COPY-1 round 2): a section's role image paints as a framed banner
    // above the section's own content, never as a scrim behind text — the text stays on
    // the template ground with its contrast token pair (owner review 2026-12-15: no
    // text-over-photo unless the reference does it). Designed screens (registered looks)
    // paint their own art parts inside the look component instead.
    `.ih-inv .ih-section.ih-has-art{border-top:1px solid var(--ih-color-border);padding:var(--ih-space-lg) 0}` +
    `.ih-inv .ih-section.ih-has-art>.ih-art{display:block;width:100%;height:auto;aspect-ratio:16/10;` +
    `object-fit:cover;border:1px solid var(--ih-color-border);border-radius:var(--ih-radius-md);` +
    `margin-bottom:var(--ih-space-md)}` +
    `.ih-inv .ih-section.ih-has-art>header,.ih-inv .ih-section.ih-has-art>section,` +
    `.ih-inv .ih-section.ih-has-art>footer{border-top:0;padding:0}` +
    `.ih-inv .ih-timeline{list-style:none;padding:0;margin:0}` +
    `.ih-inv .ih-family-group{margin:var(--ih-space-sm) 0}` +
    `.ih-inv a{color:var(--ih-color-accent);text-decoration:underline}` +
    `.ih-inv a:focus-visible{outline:2px solid var(--ih-color-accent);outline-offset:2px}` +
    `@media (prefers-reduced-motion: reduce){.ih-inv{${reducedVars}}.ih-inv,.ih-inv *{animation:none!important;transition:none!important}}` +
    `.ih-inv[data-tier="static"]{${reducedVars};animation:none!important;transition:none!important}` +
    `.ih-inv[data-tier="static"] *{animation:none!important;transition:none!important}`;
  return base + buildLookCss(lookKeys);
}

/** `{name}` / `{kind}` placeholders in template strings; unknown placeholders render empty. */
export function interpolate(template: string, vars: Readonly<Record<string, string>>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, name: string) => vars[name] ?? '');
}

function formatEventDate(
  date: LocalDateTime,
  locale: string,
): { readonly iso: string; readonly label: string } | null {
  const utc = localDateTimeToUtc(date);
  if (utc === null) return null;
  const formatter = new Intl.DateTimeFormat(locale, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: date.timeZone,
  });
  return { iso: utc.toISOString(), label: formatter.format(utc) };
}

function domId(prefix: string, raw: string): string {
  return `${prefix}-${raw
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()}`;
}

interface SectionProps {
  readonly payload: GuestViewPayload;
  readonly section: ComposedSection;
  readonly t: (key: string, vars?: Readonly<Record<string, string>>) => string;
  /** contentHash → URL for the guest's assets (resolved by the caller; never fetched here). */
  readonly assetUrls?: Readonly<Record<string, string>> | undefined;
}

function SectionTitle({ id, text }: { readonly id: string; readonly text: string }): ReactElement {
  return h('h2', { id, className: 'ih-kicker' }, text);
}

function VenueLines({
  venue,
  t,
}: {
  readonly venue: Venue;
  readonly t: SectionProps['t'];
}): ReactElement {
  return h(
    Fragment,
    null,
    h('p', { key: 'name' }, venue.name),
    h('p', { key: 'address' }, venue.address),
    ...(venue.mapsUrl !== undefined
      ? [
          h(
            'p',
            { key: 'maps' },
            h(
              'a',
              { href: venue.mapsUrl, rel: 'noopener noreferrer nofollow ugc' },
              t('venue.maps'),
            ),
          ),
        ]
      : []),
  );
}

function FunctionCard({
  fn,
  payload,
  sectionKey,
  t,
}: {
  readonly fn: InvitationFunction;
  readonly payload: GuestViewPayload;
  readonly sectionKey: string;
  readonly t: SectionProps['t'];
}): ReactElement {
  // The heading id includes the section instance key so a template that lists both a
  // ceremonyCard and a ceremonyScroll for the same kind never emits a duplicate id.
  const headingId = domId('ih-function', `${sectionKey}-${fn.id}`);
  const date = formatEventDate(fn.startsAt, payload.locale);
  const children: ReactNode[] = [h('h2', { key: 'name', id: headingId }, fn.name)];
  if (date !== null) {
    children.push(
      h(
        'p',
        { key: 'when' },
        h('span', { className: 'ih-label' }, t('ceremony.when')),
        ' ',
        h('time', { dateTime: date.iso }, date.label),
      ),
    );
  }
  if (fn.venue !== undefined) {
    children.push(
      h(
        'div',
        { key: 'venue' },
        h('span', { className: 'ih-label' }, t('ceremony.venue')),
        h(VenueLines, { venue: fn.venue, t }),
      ),
    );
  }
  if (fn.dressCode !== undefined) {
    children.push(
      h(
        'p',
        { key: 'dress' },
        h('span', { className: 'ih-label' }, t('ceremony.dressCode')),
        ' ',
        fn.dressCode,
      ),
    );
  }
  return h('article', { className: 'ih-card', 'aria-labelledby': headingId }, ...children);
}

function CoverSection({ payload, t }: SectionProps): ReactElement {
  return h(
    'header',
    { className: 'ih-cover' },
    h('p', { className: 'ih-kicker' }, t('cover.kicker')),
    h('h1', { id: 'ih-title' }, payload.event.title),
    h(
      'p',
      { className: 'ih-names' },
      h('span', null, payload.couple.groom.name),
      h('span', { 'aria-hidden': 'true' }, ' \u00b7 '),
      h('span', null, payload.couple.bride.name),
    ),
  );
}

function LetterSection({ payload, t }: SectionProps): ReactElement {
  const children: ReactNode[] = [
    h(SectionTitle, { key: 'heading', id: 'ih-letter', text: t('letter.label') }),
  ];
  if (payload.guest.salutation !== undefined) {
    children.push(h('p', { key: 'salutation', className: 'ih-kicker' }, payload.guest.salutation));
  }
  children.push(
    h(
      'p',
      { key: 'line' },
      interpolate(t('letter.line'), {
        name: payload.guest.name,
        bride: payload.couple.bride.name,
        groom: payload.couple.groom.name,
      }),
    ),
  );
  return h('section', { 'aria-labelledby': 'ih-letter' }, ...children);
}

function HeroSection({ payload, t }: SectionProps): ReactElement {
  const date = formatEventDate(payload.event.date, payload.locale);
  return h(
    'section',
    { 'aria-labelledby': 'ih-hero' },
    h(SectionTitle, { id: 'ih-hero', text: t('hero.invited') }),
    ...(date !== null
      ? [h('p', { key: 'date' }, h('time', { dateTime: date.iso }, date.label))]
      : []),
  );
}

function CountdownSection({ payload, t }: SectionProps): ReactElement {
  const date = formatEventDate(payload.event.date, payload.locale);
  return h(
    'section',
    { 'aria-labelledby': 'ih-countdown' },
    h(SectionTitle, { id: 'ih-countdown', text: t('countdown.label') }),
    ...(date !== null
      ? [h('p', { key: 'date' }, h('time', { dateTime: date.iso }, date.label))]
      : []),
  );
}

function ScratchRevealSection({ payload, t }: SectionProps): ReactElement {
  const date = formatEventDate(payload.event.date, payload.locale);
  return h(
    'section',
    { 'aria-labelledby': 'ih-scratch' },
    h(SectionTitle, { id: 'ih-scratch', text: t('scratch.label') }),
    h('p', { className: 'ih-muted' }, t('scratch.hint')),
    ...(date !== null
      ? [h('p', { key: 'date' }, h('time', { dateTime: date.iso }, date.label))]
      : []),
  );
}

function CoupleSection({ payload, t }: SectionProps): ReactElement {
  return h(
    'section',
    { 'aria-labelledby': 'ih-couple' },
    h(SectionTitle, { id: 'ih-couple', text: t('couple.label') }),
    h(
      'p',
      { className: 'ih-names' },
      h('span', null, payload.couple.groom.name),
      h('span', { 'aria-hidden': 'true' }, ' \u00b7 '),
      h('span', null, payload.couple.bride.name),
    ),
  );
}

function FamilySection({ payload, t }: SectionProps): ReactElement {
  const families = payload.families ?? [];
  const groups: ReactNode[] = [];
  const sides = [
    { side: 'groom', labelKey: 'family.groom' },
    { side: 'bride', labelKey: 'family.bride' },
  ] as const;
  for (const { side, labelKey } of sides) {
    const entries = families.filter((entry) => entry.side === side);
    if (entries.length === 0) continue;
    const headingId = `ih-family-${side}`;
    groups.push(
      h(
        'div',
        { key: side, className: 'ih-family-group' },
        h('h3', { id: headingId }, t(labelKey)),
        h(
          'ul',
          { 'aria-labelledby': headingId },
          ...entries.map((entry, index) =>
            h(
              'li',
              { key: `${side}-${index}` },
              h('span', { className: 'ih-label' }, entry.role),
              ' ',
              entry.names,
            ),
          ),
        ),
      ),
    );
  }
  return h(
    'section',
    { 'aria-labelledby': 'ih-family' },
    h(SectionTitle, { id: 'ih-family', text: t('family.label') }),
    ...groups,
  );
}

function CeremonyCardSection({ payload, section, t }: SectionProps): ReactElement {
  const kind = section.ceremonyKind ?? '';
  const functions = payload.functions.filter((fn) => fn.kind === kind);
  return h(
    'section',
    { 'aria-label': t('ceremony.heading'), 'data-ceremony-kind': kind },
    ...functions.map((fn) =>
      h(FunctionCard, { key: fn.id, fn, payload, sectionKey: section.key, t }),
    ),
  );
}

function CeremonyScrollSection({ payload, section, t }: SectionProps): ReactElement {
  const kind = section.ceremonyKind ?? '';
  const functions = payload.functions.filter((fn) => fn.kind === kind);
  return h(
    'section',
    { 'aria-label': t('ceremony.heading'), 'data-ceremony-kind': kind, 'data-layout': 'scroll' },
    h(
      'ol',
      { className: 'ih-timeline' },
      ...functions.map((fn) =>
        h('li', { key: fn.id }, h(FunctionCard, { fn, payload, sectionKey: section.key, t })),
      ),
    ),
  );
}

function FunctionsEmptySection({ t }: SectionProps): ReactElement {
  return h(
    'section',
    { className: 'ih-empty' },
    h('p', { className: 'ih-muted' }, t('functions.none')),
  );
}

function VenueSection({ payload, t }: SectionProps): ReactElement {
  const venue = payload.venue;
  return h(
    'section',
    { 'aria-labelledby': 'ih-venue' },
    h(SectionTitle, { id: 'ih-venue', text: t('venue.label') }),
    ...(venue !== undefined ? [h(VenueLines, { key: 'venue', venue, t })] : []),
  );
}

function GallerySection({ payload, t, assetUrls }: SectionProps): ReactElement {
  const gallery = payload.gallery ?? [];
  return h(
    'section',
    { 'aria-labelledby': 'ih-gallery' },
    h(SectionTitle, { id: 'ih-gallery', text: t('gallery.label') }),
    h(
      'ul',
      { className: 'ih-gallery' },
      ...gallery.map((image, index) => {
        const asset = payload.assets.find((candidate) => candidate.id === image.assetId);
        const url = asset !== undefined ? assetUrls?.[asset.contentHash] : undefined;
        return h(
          'li',
          { key: `gallery-${index}` },
          h(
            'figure',
            { className: 'ih-gallery-item' },
            url !== undefined
              ? h('img', {
                  className: 'ih-gallery-img',
                  src: url,
                  alt: image.alt,
                  'data-asset-id': image.assetId,
                })
              : h('span', {
                  role: 'img',
                  'aria-label': image.alt,
                  'data-asset-id': image.assetId,
                  className: 'ih-asset',
                }),
          ),
        );
      }),
    ),
  );
}

function StorySection({ payload, t }: SectionProps): ReactElement {
  const story = payload.story ?? [];
  return h(
    'section',
    { 'aria-labelledby': 'ih-story' },
    h(SectionTitle, { id: 'ih-story', text: t('story.label') }),
    ...story.map((entry, index) =>
      h(
        'article',
        { key: `story-${index}`, className: 'ih-card' },
        ...(entry.title !== undefined ? [h('h3', { key: 'title' }, entry.title)] : []),
        h('p', { key: 'text' }, entry.text),
      ),
    ),
  );
}

function RsvpSection({ t }: SectionProps): ReactElement {
  return h(
    'section',
    { 'aria-labelledby': 'ih-rsvp' },
    h(SectionTitle, { id: 'ih-rsvp', text: t('rsvp.label') }),
    h('p', null, t('rsvp.body')),
  );
}

function BlessingsSection({ t }: SectionProps): ReactElement {
  return h(
    'section',
    { 'aria-labelledby': 'ih-blessings' },
    h(SectionTitle, { id: 'ih-blessings', text: t('blessings.label') }),
    h('p', null, t('blessings.body')),
  );
}

function ShagunSection({ t }: SectionProps): ReactElement {
  return h(
    'section',
    { 'aria-labelledby': 'ih-shagun' },
    h(SectionTitle, { id: 'ih-shagun', text: t('shagun.label') }),
    h('p', null, t('shagun.body')),
  );
}

function ContactsSection({ payload, t }: SectionProps): ReactElement {
  const contacts = payload.contacts ?? [];
  return h(
    'section',
    { 'aria-labelledby': 'ih-contacts' },
    h(SectionTitle, { id: 'ih-contacts', text: t('contacts.label') }),
    h(
      'ul',
      null,
      ...contacts.map((contact, index) =>
        h(
          'li',
          { key: `contact-${index}` },
          contact.name,
          ...(contact.role !== undefined ? [` \u2014 ${contact.role}`] : []),
        ),
      ),
    ),
  );
}

function FinaleSection({ t }: SectionProps): ReactElement {
  return h('footer', null, h('p', null, t('finale.thanks')));
}

const SECTION_COMPONENTS: Readonly<Record<SectionId, (props: SectionProps) => ReactElement>> = {
  cover: CoverSection,
  letter: LetterSection,
  hero: HeroSection,
  countdown: CountdownSection,
  scratchReveal: ScratchRevealSection,
  couple: CoupleSection,
  family: FamilySection,
  story: StorySection,
  ceremonyCard: CeremonyCardSection,
  ceremonyScroll: CeremonyScrollSection,
  gallery: GallerySection,
  venue: VenueSection,
  rsvp: RsvpSection,
  blessings: BlessingsSection,
  shagun: ShagunSection,
  contacts: ContactsSection,
  finale: FinaleSection,
  functionsEmpty: FunctionsEmptySection,
};

/** The one art asset a composed section may paint (role + ceremonyKind); none → no art. */
function artAssetFor(
  payload: GuestViewPayload,
  section: ComposedSection,
): GuestAssetRef | undefined {
  return payload.assets.find(
    (asset) =>
      asset.role === section.id &&
      (section.ceremonyKind === undefined
        ? asset.ceremonyKind === undefined
        : asset.ceremonyKind === section.ceremonyKind),
  );
}

/** The composed page body for one guest. Exported for React consumers (studio, guest app). */
export function InvitationView({
  payload,
  assetUrls,
}: {
  readonly payload: GuestViewPayload;
  readonly assetUrls?: Readonly<Record<string, string>> | undefined;
}): ReactElement {
  const t: SectionProps['t'] = (key, vars) => {
    const template = payload.strings[key] ?? key;
    return vars === undefined ? template : interpolate(template, vars);
  };
  const hasLooks = payload.sections.some((section) => section.look !== undefined);
  return h(
    'main',
    {
      className: hasLooks ? 'ih-inv ih-inv-looks' : 'ih-inv',
      lang: payload.locale,
      dir: payload.direction,
      'data-template-id': payload.template.id,
      'data-template-kind': payload.template.kind,
      'data-template-version': payload.template.version,
      'data-variation': payload.variation,
      'data-tier': payload.tier,
      'data-tokens-version': '1',
      'data-script': payload.theme.effectiveFonts.script ?? 'latin',
    },
    ...payload.sections.map((section) => {
      const definition = sectionDefinitionFor(section);
      const lookKey = section.look !== undefined ? `${section.id}:${section.look}` : undefined;
      const LookComponent = lookKey !== undefined ? LOOK_COMPONENTS[lookKey] : undefined;
      const Component = LookComponent ?? SECTION_COMPONENTS[section.id];
      // A registered look paints its own art parts from `payload.assets`; the generic
      // single role image only applies to plain sections.
      const art = LookComponent === undefined ? artAssetFor(payload, section) : undefined;
      const artUrl = art !== undefined ? assetUrls?.[art.contentHash] : undefined;
      const wrapperClasses = ['ih-section'];
      if (artUrl !== undefined) wrapperClasses.push('ih-has-art');
      if (LookComponent !== undefined) wrapperClasses.push('ih-section-look');
      return h(
        'div',
        {
          key: section.key,
          className: wrapperClasses.join(' '),
          'data-section': section.id,
          ...(section.look !== undefined ? { 'data-section-look': section.look } : {}),
          'data-section-version': String(section.version),
          'data-reduced-motion': definition.reducedMotion.mode,
        },
        ...(artUrl !== undefined
          ? [
              h('img', {
                key: 'art',
                className: 'ih-art',
                src: artUrl,
                alt: '',
                'aria-hidden': 'true',
              }),
            ]
          : []),
        h(Component, {
          payload,
          section,
          t,
          ...(assetUrls !== undefined ? { assetUrls } : {}),
        }),
      );
    }),
  );
}

export interface InvitationProps extends ComposeGuestViewInput {
  /** contentHash → URL for this guest's assets (storage/signed URLs are the caller's job). */
  readonly assetUrls?: Readonly<Record<string, string>> | undefined;
}

/**
 * `<style>` (theme tokens) + `<main>` — the invitation page body as one React element.
 * The renderer never fetches or computes business state; `composeGuestView` did the
 * per-guest filtering before any element was built.
 */
export function Invitation(props: InvitationProps): ReactElement {
  const payload = composeGuestView({
    template: props.template,
    content: props.content,
    guest: props.guest,
    ...(props.tier !== undefined ? { tier: props.tier } : {}),
  });
  return h(
    Fragment,
    null,
    h('style', {
      key: 'theme',
      dangerouslySetInnerHTML: {
        __html: buildThemeCss(payload.theme, lookKeysOf(payload.sections)),
      },
    }),
    h(InvitationView, {
      key: 'invitation',
      payload,
      ...(props.assetUrls !== undefined ? { assetUrls: props.assetUrls } : {}),
    }),
  );
}
