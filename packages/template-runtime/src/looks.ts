import { createElement as h, type ReactElement } from 'react';
import type { ComposedSection, GuestViewPayload } from './guest.ts';
import { localDateTimeToUtc, type LocalDateTime } from './time.ts';

/**
 * Registered design looks (TPL-COPY-1 round 2) — the data-driven screen components the
 * copied premium templates compose by naming `look` on a manifest section (e.g.
 * `{ "id": "cover", "look": "gate" }`).
 *
 * Same rules as every other section component (ADR-003; R-1):
 *  - no user-facing word is written here — every label comes from the template's `strings`
 *    bundle through `t()`;
 *  - no colour and no font literal is written here — values come from the theme tokens
 *    (`--ih-color-*`, `--ih-x-*` named extras, `--ih-font-*`), with token-only fallbacks;
 *  - art is painted only through caller-resolved URLs (`assetUrls[contentHash]`) looked up
 *    by the asset's `role` + `part` (the template keeps content hashes, never URLs);
 *  - decoration (petals, fireflies, frames, sunbursts, keyholes) is our own CSS/SVG from
 *    the measured geometry table below — no third-party HTML/CSS/SVG source is copied.
 *
 * Geometry tables (gate door boxes, Art-Deco frame path coordinates, dust positions) are
 * measurements of the reference design re-expressed as our own static data; the drawing
 * code and the CSS are ours.
 */

export interface LookProps {
  readonly payload: GuestViewPayload;
  readonly section: ComposedSection;
  readonly t: (key: string, vars?: Readonly<Record<string, string>>) => string;
  readonly assetUrls?: Readonly<Record<string, string>> | undefined;
}

// --------------------------------------------------------------------------------- helpers

function partUrl(
  payload: GuestViewPayload,
  role: string,
  part: string,
  assetUrls: Readonly<Record<string, string>> | undefined,
): string | undefined {
  const asset = payload.assets.find(
    (candidate) => candidate.role === role && candidate.part === part,
  );
  return asset !== undefined ? assetUrls?.[asset.contentHash] : undefined;
}

interface DateFormats {
  readonly iso: string;
  readonly long: string;
  readonly caps: string;
}

function formatDate(date: LocalDateTime, locale: string): DateFormats | null {
  const utc = localDateTimeToUtc(date);
  if (utc === null) return null;
  const timeZone = date.timeZone;
  return {
    iso: utc.toISOString(),
    long: new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone,
    }).format(utc),
    caps: new Intl.DateTimeFormat(locale, {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone,
    })
      .format(utc)
      .toUpperCase(),
  };
}

function initialOf(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed[0]!.toUpperCase() : '';
}

// ------------------------------------------------------------------ royal gateway (gate)

/** Firefly dots of the gate cover (left %, animation seconds) — measured from the reference. */
const GATE_DUST: readonly {
  readonly left: string;
  readonly dur: string;
  readonly delay: string;
}[] = [
  { left: '7%', dur: '7s', delay: '0s' },
  { left: '60%', dur: '8.6s', delay: '0.55s' },
  { left: '13%', dur: '10.2s', delay: '1.1s' },
  { left: '66%', dur: '11.8s', delay: '1.65s' },
  { left: '19%', dur: '13.4s', delay: '2.2s' },
  { left: '72%', dur: '7s', delay: '2.75s' },
  { left: '25%', dur: '8.6s', delay: '3.3s' },
  { left: '78%', dur: '10.2s', delay: '3.85s' },
];

export function CoverGateLook({ payload, assetUrls }: LookProps): ReactElement {
  const backdrop = partUrl(payload, 'cover', 'backdrop', assetUrls);
  const doorLeft = partUrl(payload, 'cover', 'doorLeft', assetUrls);
  const doorRight = partUrl(payload, 'cover', 'doorRight', assetUrls);
  return h(
    'header',
    { className: 'ih-look ih-look-gate ih-look-full', 'data-look': 'gate' },
    h(
      'div',
      { className: 'ih-gate-stage', 'aria-hidden': 'true' },
      h(
        'div',
        { className: 'ih-gate-frame' },
        backdrop !== undefined
          ? h('img', { className: 'ih-gate-backdrop', src: backdrop, alt: '' })
          : null,
        doorLeft !== undefined
          ? h('img', { className: 'ih-gate-door ih-gate-door-l', src: doorLeft, alt: '' })
          : null,
        doorRight !== undefined
          ? h('img', { className: 'ih-gate-door ih-gate-door-r', src: doorRight, alt: '' })
          : null,
      ),
      h(
        'div',
        { className: 'ih-gate-dust' },
        ...GATE_DUST.map((dot, index) =>
          h('span', {
            key: `dot-${index}`,
            className: 'ih-gate-dot',
            style: { left: dot.left, animationDuration: dot.dur, animationDelay: dot.delay },
          }),
        ),
      ),
      h('div', { className: 'ih-gate-vignette' }),
      h('div', { className: 'ih-gate-fade' }),
    ),
    h(
      'h1',
      { id: 'ih-title', className: 'ih-sr' },
      `${payload.couple.groom.name} & ${payload.couple.bride.name}`,
    ),
  );
}

// ----------------------------------------------------------------- loveinvite (keyhole)

/** Cover dust dots / petals (left %, top %, size px, kind) — measured from the reference. */
const KEYHOLE_DUST: readonly {
  readonly left: string;
  readonly top: string;
  readonly size: string;
  readonly kind: 'gold' | 'leaf';
}[] = [
  { left: '18%', top: '10%', size: '3px', kind: 'gold' },
  { left: '37%', top: '17%', size: '14px', kind: 'leaf' },
  { left: '62%', top: '9%', size: '14px', kind: 'leaf' },
  { left: '87%', top: '22%', size: '5px', kind: 'gold' },
  { left: '14%', top: '40%', size: '7px', kind: 'gold' },
  { left: '89%', top: '48%', size: '14px', kind: 'leaf' },
  { left: '18%', top: '66%', size: '5px', kind: 'gold' },
  { left: '80%', top: '70%', size: '14px', kind: 'leaf' },
  { left: '22%', top: '86%', size: '3px', kind: 'gold' },
  { left: '72%', top: '90%', size: '5px', kind: 'gold' },
];

const ENVELOPE_ICON = {
  viewBox: '0 0 24 24',
  width: '16',
  height: '16',
  'aria-hidden': 'true',
} as const;

/**
 * Ambient petals of the keyhole page backdrop (TPLC1-10) — measured from the reference
 * 1440×900 cover/hero captures: viewport % position, px radii, colour tone. Painted by our
 * own CSS (soft radial gradients behind the centred column) — no art file is copied.
 */
const KH_PETALS: readonly {
  readonly x: string;
  readonly y: string;
  readonly w: string;
  readonly h: string;
  readonly tone: 'pink' | 'warm';
}[] = [
  { x: '23.8%', y: '1.2%', w: '19px', h: '26px', tone: 'warm' },
  { x: '14.4%', y: '14.9%', w: '15px', h: '21px', tone: 'warm' },
  { x: '29.0%', y: '15.6%', w: '19px', h: '23px', tone: 'warm' },
  { x: '73.5%', y: '13.8%', w: '12px', h: '13px', tone: 'warm' },
  { x: '76.7%', y: '14.1%', w: '16px', h: '20px', tone: 'pink' },
  { x: '95.6%', y: '27.9%', w: '21px', h: '18px', tone: 'warm' },
  { x: '5.2%', y: '29.0%', w: '17px', h: '13px', tone: 'warm' },
  { x: '83.5%', y: '31.0%', w: '13px', h: '15px', tone: 'pink' },
  { x: '78.0%', y: '30.3%', w: '20px', h: '16px', tone: 'pink' },
  { x: '76.5%', y: '36.0%', w: '21px', h: '15px', tone: 'pink' },
  { x: '85.6%', y: '47.8%', w: '21px', h: '19px', tone: 'pink' },
  { x: '25.9%', y: '48.8%', w: '25px', h: '20px', tone: 'pink' },
  { x: '66.3%', y: '54.3%', w: '15px', h: '21px', tone: 'warm' },
  { x: '13.5%', y: '57.1%', w: '19px', h: '16px', tone: 'warm' },
  { x: '28.1%', y: '62.6%', w: '17px', h: '25px', tone: 'pink' },
  { x: '71.8%', y: '72.9%', w: '15px', h: '10px', tone: 'warm' },
  { x: '82.7%', y: '76.4%', w: '11px', h: '16px', tone: 'pink' },
  { x: '5.3%', y: '77.3%', w: '16px', h: '13px', tone: 'warm' },
  { x: '77.2%', y: '84.1%', w: '20px', h: '17px', tone: 'warm' },
  { x: '94.2%', y: '87.6%', w: '21px', h: '17px', tone: 'pink' },
  { x: '84.3%', y: '88.4%', w: '25px', h: '17px', tone: 'warm' },
  { x: '76.7%', y: '90.1%', w: '19px', h: '15px', tone: 'pink' },
];

const KH_PETAL_GRADIENTS = KH_PETALS.map((petal) => {
  const colour =
    petal.tone === 'pink'
      ? 'var(--ih-x-khPetal,var(--ih-color-accent))'
      : 'var(--ih-x-khPetalWarm,var(--ih-color-accent))';
  return `radial-gradient(${petal.w} ${petal.h} at ${petal.x} ${petal.y},color-mix(in srgb,${colour} 80%,transparent) 0%,color-mix(in srgb,${colour} 55%,transparent) 45%,transparent 72%)`;
}).join(',');

export function CoverKeyholeLook({ payload, t }: LookProps): ReactElement {
  return h(
    'header',
    { className: 'ih-look ih-look-keyhole', 'data-look': 'keyhole' },
    h(
      'div',
      { className: 'ih-kh-halves', 'aria-hidden': 'true' },
      h(
        'div',
        { className: 'ih-kh-half ih-kh-half-l' },
        h(
          'div',
          { className: 'ih-kh-frame ih-kh-frame-l' },
          h('span', { className: 'ih-kh-corner ih-kh-corner-tl' }),
          h('span', { className: 'ih-kh-corner ih-kh-corner-bl' }),
        ),
        h('span', { className: 'ih-kh-seam' }),
      ),
      h(
        'div',
        { className: 'ih-kh-half ih-kh-half-r' },
        h(
          'div',
          { className: 'ih-kh-frame ih-kh-frame-r' },
          h('span', { className: 'ih-kh-corner ih-kh-corner-tr' }),
          h('span', { className: 'ih-kh-corner ih-kh-corner-br' }),
        ),
        h('span', { className: 'ih-kh-seam' }),
      ),
    ),
    h(
      'div',
      { className: 'ih-kh-dust', 'aria-hidden': 'true' },
      ...KEYHOLE_DUST.map((dot, index) =>
        h('span', {
          key: `kh-dust-${index}`,
          className: dot.kind === 'gold' ? 'ih-kh-dot' : 'ih-kh-leaf',
          style: { left: dot.left, top: dot.top, width: dot.size, height: dot.size },
        }),
      ),
    ),
    h(
      'div',
      { className: 'ih-kh-content' },
      h('p', { className: 'ih-kh-kicker' }, t('keyhole.kicker')),
      h(
        'h1',
        { id: 'ih-title', className: 'ih-kh-names' },
        h('span', null, payload.couple.groom.name),
        h('span', { className: 'ih-kh-amp', 'aria-hidden': 'true' }, ' & '),
        h('span', null, payload.couple.bride.name),
      ),
      h(
        'div',
        { className: 'ih-kh-keyhole', 'aria-hidden': 'true' },
        h('span', { className: 'ih-kh-keyhole-ring' }),
        h(
          'svg',
          { className: 'ih-kh-glyph', viewBox: '0 0 24 32', width: '22', height: '29' },
          h('circle', { cx: 12, cy: 10, r: 5, fill: 'currentColor' }),
          h('path', {
            d: 'M9 15 L15 15 L17 28 L7 28 Z',
            fill: 'currentColor',
            stroke: 'currentColor',
            strokeWidth: 1,
            strokeLinejoin: 'round',
          }),
        ),
      ),
      h('p', { className: 'ih-kh-dear' }, t('keyhole.dear'), h('br'), t('keyhole.line')),
      h(
        'p',
        { className: 'ih-kh-tap' },
        h(
          'svg',
          ENVELOPE_ICON,
          h('rect', {
            x: 3,
            y: 5,
            width: 18,
            height: 14,
            rx: 2,
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.6,
          }),
          h('path', {
            d: 'M3.5 7 L12 13 L20.5 7',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.6,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          }),
        ),
        h('span', null, t('keyhole.tap')),
      ),
    ),
  );
}

// ------------------------------------------------------------ taptopromise (Art-Deco)

/**
 * Line-art Art-Deco gate (viewBox 0 0 400 720) — the measured path geometry of the
 * reference gate: stepped double frame, arched triple opening with sunburst rays,
 * side columns and rules, top sun crest and the diamond monogram frame.
 */
const DECO_PATHS: readonly { readonly d: string; readonly w: 'thick' | 'thin' | 'line' }[] = [
  {
    d: 'M 40 14 L 360 14 L 360 27 L 373 27 L 373 40 L 386 40 L 386 680 L 373 680 L 373 693 L 360 693 L 360 706 L 40 706 L 40 693 L 27 693 L 27 680 L 14 680 L 14 40 L 27 40 L 27 27 L 40 27 Z',
    w: 'thick',
  },
  {
    d: 'M 48 22 L 352 22 L 352 35 L 365 35 L 365 48 L 378 48 L 378 672 L 365 672 L 365 685 L 352 685 L 352 698 L 48 698 L 48 685 L 35 685 L 35 672 L 22 672 L 22 48 L 35 48 L 35 35 L 48 35 Z',
    w: 'line',
  },
  { d: 'M 104 600 V 300 A 96 96 0 0 1 296 300 V 600', w: 'thick' },
  { d: 'M 90 600 V 300 A 110 110 0 0 1 310 300 V 600', w: 'line' },
  { d: 'M 76 600 V 300 A 124 124 0 0 1 324 300 V 600', w: 'line' },
  { d: 'M 64 330 V 600', w: 'line' },
  { d: 'M 56 330 V 600', w: 'line' },
  { d: 'M 68 330 H 52 M 66 324 H 54', w: 'line' },
  { d: 'M 336 330 V 600', w: 'line' },
  { d: 'M 344 330 V 600', w: 'line' },
  { d: 'M 332 330 H 348 M 334 324 H 346', w: 'line' },
  { d: 'M 70 600 H 330', w: 'line' },
  { d: 'M 90 612 H 310', w: 'line' },
  { d: 'M 110 624 H 290', w: 'line' },
  { d: 'M 200 634 L 206 640 L 200 646 L 194 640 Z', w: 'line' },
  { d: 'M 182.3 296.9 L 117.3 285.4', w: 'line' },
  { d: 'M 183.1 293.8 L 141.7 278.8', w: 'thin' },
  { d: 'M 184.4 291 L 127.3 258', w: 'line' },
  { d: 'M 186.2 288.4 L 152.5 260.1', w: 'thin' },
  { d: 'M 188.4 286.2 L 146 235.7', w: 'line' },
  { d: 'M 191 284.4 L 169 246.3', w: 'thin' },
  { d: 'M 193.8 283.1 L 171.3 221.1', w: 'line' },
  { d: 'M 196.9 282.3 L 189.2 238.9', w: 'thin' },
  { d: 'M 200 282 L 200 216', w: 'line' },
  { d: 'M 203.1 282.3 L 210.8 238.9', w: 'thin' },
  { d: 'M 206.2 283.1 L 228.7 221.1', w: 'line' },
  { d: 'M 209 284.4 L 231 246.3', w: 'thin' },
  { d: 'M 211.6 286.2 L 254 235.7', w: 'line' },
  { d: 'M 213.8 288.4 L 247.5 260.1', w: 'thin' },
  { d: 'M 215.6 291 L 272.7 258', w: 'line' },
  { d: 'M 225.9 293.8 L 258.3 278.8', w: 'thin' },
  { d: 'M 217.7 296.9 L 282.7 285.4', w: 'line' },
  { d: 'M 186 154 A 14 14 0 0 1 214 154', w: 'line' },
  { d: 'M 178 154 A 22 22 0 0 1 222 154', w: 'line' },
  { d: 'M 173.7 144.4 L 156.8 138.3', w: 'line' },
  { d: 'M 178.6 136 L 164.8 124.4', w: 'line' },
  { d: 'M 186 129.8 L 177 114.2', w: 'line' },
  { d: 'M 195.1 126.4 L 192 108.7', w: 'line' },
  { d: 'M 204.9 126.4 L 208 108.7', w: 'line' },
  { d: 'M 214 129.8 L 223 114.2', w: 'line' },
  { d: 'M 221.4 136 L 235.2 124.4', w: 'line' },
  { d: 'M 226.3 144.4 L 243.2 138.3', w: 'line' },
  { d: 'M 140 154 H 260', w: 'line' },
  { d: 'M 200 348 L 252 400 L 200 452 L 148 400 Z', w: 'thick' },
  { d: 'M 200 355 L 245 400 L 200 445 L 155 400 Z', w: 'line' },
];

/** Twinkling star dots inside the gate (cx, cy, r) — measured from the reference. */
const DECO_STARS: readonly (readonly [number, number, number])[] = [
  [52, 70, 1.4],
  [112, 104, 0.9],
  [318, 82, 1.2],
  [352, 150, 0.8],
  [70, 190, 1],
  [338, 236, 1.3],
  [46, 300, 0.8],
  [362, 330, 1],
  [58, 420, 1.2],
  [350, 430, 0.9],
  [44, 520, 1],
  [356, 540, 1.3],
  [96, 664, 0.9],
  [300, 668, 1.1],
  [150, 60, 0.8],
  [256, 56, 1],
];

export function CoverDecoLook({ payload, t, assetUrls }: LookProps): ReactElement {
  const backdrop = partUrl(payload, 'cover', 'backdrop', assetUrls);
  const date = formatDate(payload.event.date, payload.locale);
  const groom = payload.couple.groom.name;
  const bride = payload.couple.bride.name;
  return h(
    'header',
    { className: 'ih-look ih-look-deco ih-look-full', 'data-look': 'deco' },
    backdrop !== undefined
      ? h('img', { className: 'ih-deco-marble', src: backdrop, alt: '', 'aria-hidden': 'true' })
      : null,
    h(
      'div',
      { className: 'ih-deco-stage' },
      h(
        'svg',
        { className: 'ih-deco-gate', viewBox: '0 0 400 720', 'aria-hidden': 'true' },
        h(
          'g',
          { className: 'ih-deco-art' },
          ...DECO_PATHS.map((path, index) =>
            h('path', {
              key: `deco-path-${index}`,
              d: path.d,
              className:
                path.w === 'thick'
                  ? 'ih-deco-line ih-deco-thick'
                  : path.w === 'thin'
                    ? 'ih-deco-line ih-deco-thin'
                    : 'ih-deco-line',
            }),
          ),
        ),
        h(
          'g',
          { className: 'ih-deco-stars' },
          ...DECO_STARS.map(([cx, cy, r], index) =>
            h('circle', { key: `deco-star-${index}`, cx, cy, r }),
          ),
        ),
        h(
          'text',
          { className: 'ih-deco-mono', x: 187, y: 413, textAnchor: 'end' },
          initialOf(bride),
        ),
        h('text', { className: 'ih-deco-amp', x: 200, y: 407, textAnchor: 'middle' }, '&'),
        h(
          'text',
          { className: 'ih-deco-mono', x: 213, y: 413, textAnchor: 'start' },
          initialOf(groom),
        ),
        h(
          'text',
          { className: 'ih-deco-caps', x: 200, y: 492, textAnchor: 'middle' },
          t('deco.eyebrow'),
        ),
        date !== null
          ? h(
              'text',
              { className: 'ih-deco-caps ih-deco-date', x: 200, y: 530, textAnchor: 'middle' },
              date.caps,
            )
          : null,
      ),
    ),
    h('h1', { id: 'ih-title', className: 'ih-sr' }, `${bride} & ${groom}`),
    date !== null
      ? h('p', { className: 'ih-sr' }, h('time', { dateTime: date.iso }, date.long))
      : null,
    h('p', { className: 'ih-deco-tap' }, t('deco.tap')),
  );
}

// ------------------------------------------------------------------- royal gateway (hero)

/** Rose petals of the royal hero (left %, top %, rotation deg, size px). */
const ROYAL_PETALS: readonly {
  readonly left: string;
  readonly top: string;
  readonly rotate: string;
  readonly size: string;
}[] = [
  { left: '9%', top: '28%', rotate: '25deg', size: '18px' },
  { left: '67%', top: '39%', rotate: '-40deg', size: '20px' },
  { left: '82%', top: '47%', rotate: '60deg', size: '22px' },
  { left: '36%', top: '19%', rotate: '-15deg', size: '16px' },
  { left: '88%', top: '57%', rotate: '20deg', size: '20px' },
  { left: '13%', top: '58%', rotate: '70deg', size: '16px' },
  { left: '78%', top: '83%', rotate: '-60deg', size: '18px' },
  { left: '92%', top: '93%', rotate: '35deg', size: '18px' },
];

export function HeroRoyalLook({ payload, t, assetUrls }: LookProps): ReactElement {
  const sky = partUrl(payload, 'hero', 'sky', assetUrls);
  const palace = partUrl(payload, 'hero', 'palace', assetUrls);
  const ganesh = partUrl(payload, 'hero', 'ganesh', assetUrls);
  return h(
    'section',
    {
      className: 'ih-look ih-look-royal ih-look-full',
      'aria-labelledby': 'ih-hero',
      'data-look': 'royal',
    },
    h(
      'div',
      { className: 'ih-royal-bg', 'aria-hidden': 'true' },
      sky !== undefined
        ? h('div', { className: 'ih-royal-sky' }, h('img', { src: sky, alt: '' }))
        : null,
      h('div', { className: 'ih-royal-lattice' }),
      h('div', { className: 'ih-royal-rays' }),
      h('div', { className: 'ih-royal-glow' }),
    ),
    h(
      'div',
      { className: 'ih-royal-inner' },
      ganesh !== undefined
        ? h('img', { className: 'ih-royal-ganesh', src: ganesh, alt: '', 'aria-hidden': 'true' })
        : null,
      h('p', { className: 'ih-royal-blessing' }, t('royal.blessing')),
      h(
        'h2',
        { id: 'ih-hero', className: 'ih-royal-names' },
        h('span', { className: 'ih-royal-name' }, payload.couple.groom.name),
        h('span', { className: 'ih-royal-amp', 'aria-hidden': 'true' }, '&'),
        h('span', { className: 'ih-royal-name' }, payload.couple.bride.name),
      ),
    ),
    palace !== undefined
      ? h(
          'div',
          { className: 'ih-royal-palace', 'aria-hidden': 'true' },
          h('img', { src: palace, alt: '' }),
        )
      : null,
    h(
      'div',
      { className: 'ih-royal-petals', 'aria-hidden': 'true' },
      ...ROYAL_PETALS.map((petal, index) =>
        h('span', {
          key: `royal-petal-${index}`,
          className: 'ih-royal-petal',
          style: {
            left: petal.left,
            top: petal.top,
            width: petal.size,
            height: `calc(${petal.size} * 0.62)`,
            rotate: petal.rotate,
          },
        }),
      ),
    ),
    h(
      'div',
      { className: 'ih-royal-cue' },
      h('span', null, t('royal.scroll')),
      h(
        'svg',
        {
          className: 'ih-royal-chev',
          width: '16',
          height: '16',
          viewBox: '0 0 24 24',
          'aria-hidden': 'true',
        },
        h('path', {
          d: 'M6 9l6 6 6-6',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      ),
    ),
  );
}

// ------------------------------------------------------------------ loveinvite (hero)

/** Falling leaves of the keyhole hero (left %, top %, rotation deg, size px). */
const KEYHOLE_LEAVES: readonly {
  readonly left: string;
  readonly top: string;
  readonly rotate: string;
  readonly size: string;
}[] = [
  { left: '12%', top: '8%', rotate: '35deg', size: '12px' },
  { left: '82%', top: '14%', rotate: '-30deg', size: '10px' },
  { left: '90%', top: '33%', rotate: '55deg', size: '12px' },
  { left: '8%', top: '48%', rotate: '-20deg', size: '10px' },
  { left: '20%', top: '62%', rotate: '40deg', size: '12px' },
  { left: '84%', top: '70%', rotate: '15deg', size: '12px' },
];

export function HeroKeyholeLook({ payload, t, assetUrls }: LookProps): ReactElement {
  const art = partUrl(payload, 'hero', 'backdrop', assetUrls);
  return h(
    'section',
    { className: 'ih-look ih-look-kh-hero', 'aria-labelledby': 'ih-hero', 'data-look': 'keyhole' },
    art !== undefined
      ? h(
          'div',
          { className: 'ih-kh-hero-bg', 'aria-hidden': 'true' },
          h('img', { src: art, alt: '' }),
        )
      : null,
    h(
      'div',
      { className: 'ih-kh-hero-inner' },
      h(
        'h2',
        { id: 'ih-hero', className: 'ih-kh-hero-names' },
        h('span', { className: 'ih-kh-hero-name' }, payload.couple.groom.name),
        h('span', { className: 'ih-kh-hero-amp', 'aria-hidden': 'true' }, '&'),
        h('span', { className: 'ih-kh-hero-name' }, payload.couple.bride.name),
      ),
      h('p', { className: 'ih-kh-hero-day' }, t('keyhole.day')),
      h(
        'p',
        { className: 'ih-kh-hero-divider', 'aria-hidden': 'true' },
        h('span', { className: 'ih-kh-hero-rule' }),
        h('span', { className: 'ih-kh-hero-diamond' }),
        h('span', { className: 'ih-kh-hero-rule' }),
      ),
      h('p', { className: 'ih-kh-hero-join' }, t('keyhole.join')),
    ),
    h(
      'div',
      { className: 'ih-kh-hero-leaves', 'aria-hidden': 'true' },
      ...KEYHOLE_LEAVES.map((leaf, index) =>
        h('span', {
          key: `kh-leaf-${index}`,
          className: 'ih-kh-hero-leaf',
          style: {
            left: leaf.left,
            top: leaf.top,
            width: leaf.size,
            height: leaf.size,
            rotate: leaf.rotate,
          },
        }),
      ),
    ),
  );
}

// --------------------------------------------------------------- taptopromise (hero)

export function HeroDecoLook({ payload, t, assetUrls }: LookProps): ReactElement {
  const frame = partUrl(payload, 'hero', 'frame', assetUrls);
  const photo = partUrl(payload, 'hero', 'photo', assetUrls);
  const date = formatDate(payload.event.date, payload.locale);
  const venueName = payload.venue?.name;
  return h(
    'section',
    {
      className: 'ih-look ih-look-deco-hero ih-look-full',
      'aria-labelledby': 'ih-hero',
      'data-look': 'deco',
    },
    h(
      'div',
      { className: 'ih-dh-first' },
      h('p', { className: 'ih-dh-tagline' }, t('deco.tagline')),
      h(
        'div',
        { className: 'ih-dh-stage' },
        photo !== undefined
          ? h(
              'div',
              { className: 'ih-dh-photo', 'aria-hidden': 'true' },
              h('img', { src: photo, alt: '' }),
            )
          : null,
        frame !== undefined
          ? h('img', { className: 'ih-dh-frame', src: frame, alt: '', 'aria-hidden': 'true' })
          : null,
      ),
    ),
    h(
      'h2',
      { id: 'ih-hero', className: 'ih-dh-names' },
      h('span', null, payload.couple.bride.name),
      h('span', { className: 'ih-dh-amp', 'aria-hidden': 'true' }, ' & '),
      h('span', null, payload.couple.groom.name),
    ),
    date !== null
      ? h('p', { className: 'ih-dh-date' }, h('time', { dateTime: date.iso }, date.long))
      : null,
    venueName !== undefined ? h('p', { className: 'ih-dh-city' }, venueName) : null,
    h('p', { className: 'ih-dh-guest' }, t('deco.guest', { name: payload.guest.name })),
  );
}

// ---------------------------------------------------------------------------- registry

export const LOOK_COMPONENTS: Readonly<Record<string, (props: LookProps) => ReactElement>> = {
  'cover:gate': CoverGateLook,
  'cover:keyhole': CoverKeyholeLook,
  'cover:deco': CoverDecoLook,
  'hero:royal': HeroRoyalLook,
  'hero:keyhole': HeroKeyholeLook,
  'hero:deco': HeroDecoLook,
};

/** The look keys used by a payload's composed sections (`cover:gate`, …). */
export function lookKeysOf(
  sections: readonly { readonly id: string; readonly look?: string | undefined }[],
): string[] {
  const keys: string[] = [];
  for (const section of sections) {
    if (section.look === undefined) continue;
    const key = `${section.id}:${section.look}`;
    if (!keys.includes(key)) keys.push(key);
  }
  return keys;
}

// ---------------------------------------------------------------------------------- CSS

const LOOK_BASE_CSS =
  `.ih-inv.ih-inv-looks{padding:0;margin:0 auto;max-width:var(--ih-max-width)}` +
  `.ih-inv.ih-inv-looks>.ih-section{padding:0}` +
  `.ih-inv.ih-inv-looks>.ih-section:not(.ih-section-look){padding:0 var(--ih-space-lg)}` +
  `.ih-inv .ih-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;padding:0;margin:-1px;border:0}` +
  `.ih-inv .ih-look{position:relative;border-top:0;padding:0;max-width:none}` +
  `.ih-inv .ih-look,.ih-inv .ih-look *{box-sizing:border-box}` +
  `.ih-inv .ih-look :where(p){margin:0}` +
  `.ih-inv .ih-look :where(h1,h2){margin:0;font-family:var(--ih-font-display);line-height:1.1}` +
  `.ih-inv .ih-look.ih-look-full{width:100vw;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw)}` +
  `.ih-inv .ih-section-look{overflow:visible}`;

const LOOK_GATE_CSS =
  `.ih-inv .ih-look-gate{min-height:100svh;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden;background:var(--ih-x-night,var(--ih-color-ink));color:var(--ih-x-nightInk,var(--ih-color-accentInk))}` +
  `.ih-inv .ih-gate-stage{position:absolute;inset:0;overflow:hidden;isolation:isolate}` +
  `.ih-inv .ih-gate-frame{position:absolute;left:50%;top:50%;width:max(100%,calc(100svh * 1.776833156));aspect-ratio:1.776833156;transform:translate(-50%,-50%) scale(1.12);transform-origin:50.12% 69.18%;opacity:.135}` +
  `.ih-inv .ih-gate-frame img{position:absolute;display:block}` +
  `.ih-inv .ih-gate-backdrop{inset:0;width:100%;height:100%;object-fit:cover}` +
  `.ih-inv .ih-gate-door{top:46.759%;height:44.846%;width:8.014%;object-fit:fill}` +
  `.ih-inv .ih-gate-door-l{left:42.105%}` +
  `.ih-inv .ih-gate-door-r{left:50.12%}` +
  `.ih-inv .ih-gate-dust{position:absolute;inset:0}` +
  `.ih-inv .ih-gate-dot{position:absolute;bottom:0;width:6px;height:6px;border-radius:50%;background:var(--ih-x-gold,var(--ih-color-border));opacity:.7;animation:ih-gate-dust 7s linear infinite}` +
  `.ih-inv .ih-gate-vignette{position:absolute;inset:0;opacity:.55;background:radial-gradient(ellipse at center,transparent 45%,color-mix(in srgb,var(--ih-x-vignette,var(--ih-color-ink)) 75%,transparent))}` +
  `.ih-inv .ih-gate-fade{position:absolute;left:0;right:0;bottom:0;height:27vh;background:linear-gradient(to top,color-mix(in srgb,var(--ih-x-night,var(--ih-color-ink)) 85%,transparent),color-mix(in srgb,var(--ih-x-night,var(--ih-color-ink)) 45%,transparent) 50%,transparent)}` +
  `@keyframes ih-gate-dust{0%{transform:translateY(0);opacity:0}15%{opacity:.85}100%{transform:translateY(-105vh);opacity:0}}` +
  `@media (min-width:768px){.ih-inv .ih-gate-frame{opacity:.166}}`;

const KEYHOLE_BACKDROP_CSS =
  `.ih-inv.ih-inv-looks:has(.ih-look-keyhole,.ih-look-kh-hero){background:transparent}` +
  `.ih-inv.ih-inv-looks:has(.ih-look-keyhole,.ih-look-kh-hero)::before{content:"";position:fixed;inset:0;z-index:-1;background:${KH_PETAL_GRADIENTS},radial-gradient(circle,var(--ih-x-ambientSoft,var(--ih-color-surface)) 0%,var(--ih-x-ambient,var(--ih-color-ground)) 100%)}`;

const LOOK_KEYHOLE_CSS =
  `.ih-inv .ih-look-keyhole{position:relative;min-height:100svh;display:flex;align-items:center;justify-content:center;overflow:hidden;background:var(--ih-x-khEm3,var(--ih-color-accent));color:var(--ih-x-khInk,var(--ih-color-accentInk))}` +
  `.ih-inv .ih-kh-halves{position:absolute;inset:0;display:flex;z-index:1}` +
  `.ih-inv .ih-kh-half{position:relative;width:50%;height:100%;background:linear-gradient(135deg,var(--ih-x-khEm1,var(--ih-color-accent)) 0%,var(--ih-x-khEm2,var(--ih-color-accent)) 50%,var(--ih-x-khEm3,var(--ih-color-accent)) 100%)}` +
  `.ih-inv .ih-kh-frame{position:absolute;inset:1rem;border:1px solid color-mix(in srgb,var(--ih-color-border) 20%,transparent);pointer-events:none}` +
  `.ih-inv .ih-kh-frame-l{border-right:0;border-radius:1rem 0 0 1rem}` +
  `.ih-inv .ih-kh-frame-r{border-left:0;border-radius:0 1rem 1rem 0}` +
  `.ih-inv .ih-kh-corner{position:absolute;width:1.5rem;height:1.5rem;border:0 solid color-mix(in srgb,var(--ih-color-border) 40%,transparent)}` +
  `.ih-inv .ih-kh-corner-tl{top:1rem;left:1rem;border-top-width:1px;border-left-width:1px}` +
  `.ih-inv .ih-kh-corner-bl{bottom:1rem;left:1rem;border-bottom-width:1px;border-left-width:1px}` +
  `.ih-inv .ih-kh-corner-tr{top:1rem;right:1rem;border-top-width:1px;border-right-width:1px}` +
  `.ih-inv .ih-kh-corner-br{bottom:1rem;right:1rem;border-bottom-width:1px;border-right-width:1px}` +
  `.ih-inv .ih-kh-seam{position:absolute;top:0;bottom:0;width:1.5px;background:linear-gradient(to bottom,color-mix(in srgb,var(--ih-x-khGoldSoft,var(--ih-color-border)) 10%,transparent),var(--ih-color-border),color-mix(in srgb,var(--ih-x-khGoldSoft,var(--ih-color-border)) 10%,transparent))}` +
  `.ih-inv .ih-kh-half-l .ih-kh-seam{right:0}` +
  `.ih-inv .ih-kh-half-r .ih-kh-seam{left:0}` +
  `.ih-inv .ih-kh-dust{position:absolute;inset:0;z-index:2;pointer-events:none}` +
  `.ih-inv .ih-kh-dot{position:absolute;border-radius:50%;background:var(--ih-color-border);box-shadow:0 0 6px color-mix(in srgb,var(--ih-color-border) 60%,transparent);opacity:.75}` +
  `.ih-inv .ih-kh-leaf{position:absolute;border-radius:50% 0 50% 50%;background:linear-gradient(to top right,var(--ih-x-khLeaf1,var(--ih-color-accent)),var(--ih-x-khLeaf2,var(--ih-color-border)));opacity:.85}` +
  `.ih-inv .ih-kh-content{position:relative;z-index:3;display:flex;flex-direction:column;align-items:center;max-width:28rem;padding:0 1.5rem;text-align:center}` +
  `.ih-inv .ih-kh-kicker{font-family:var(--ih-font-body);font-size:.625rem;font-weight:600;letter-spacing:.4em;text-transform:uppercase;color:var(--ih-color-border)}` +
  `.ih-inv .ih-kh-names{margin-top:1.5rem;font-family:var(--ih-font-accent,var(--ih-font-display));font-weight:400;font-size:2.25rem;line-height:1.25;color:var(--ih-x-khInk,var(--ih-color-accentInk));letter-spacing:0;text-wrap:balance}` +
  `.ih-inv .ih-kh-amp{color:var(--ih-x-khInk,var(--ih-color-accentInk))}` +
  `.ih-inv .ih-kh-keyhole{margin-top:5.25rem;position:relative;width:7rem;height:7rem;display:flex;align-items:center;justify-content:center;border-radius:1.75rem;border:3px solid var(--ih-color-border);background:var(--ih-x-khBox,var(--ih-color-accent));color:var(--ih-color-border);box-shadow:0 0 26px color-mix(in srgb,var(--ih-color-border) 30%,transparent)}` +
  `.ih-inv .ih-kh-keyhole-ring{position:absolute;width:4rem;height:4rem;border-radius:50%;border:1.5px dashed var(--ih-x-khGoldSoft,var(--ih-color-border))}` +
  `.ih-inv .ih-kh-glyph{position:relative;display:block}` +
  `.ih-inv .ih-kh-dear{margin-top:1.75rem;font-family:var(--ih-font-ui,var(--ih-font-body));font-weight:300;font-size:.875rem;line-height:1.6;color:color-mix(in srgb,var(--ih-x-khInk,var(--ih-color-accentInk)) 80%,transparent)}` +
  `.ih-inv .ih-kh-tap{margin-top:3rem;display:inline-flex;align-items:center;gap:.75rem;padding:.875rem 2rem;border:1px solid color-mix(in srgb,var(--ih-color-border) 50%,transparent);border-radius:999px;background:color-mix(in srgb,var(--ih-color-accent) 95%,transparent);color:var(--ih-color-border);font-family:var(--ih-font-ui,var(--ih-font-body));font-size:.625rem;font-weight:700;letter-spacing:.3em;text-transform:uppercase;box-shadow:0 0 24px color-mix(in srgb,var(--ih-color-border) 25%,transparent)}` +
  `.ih-inv .ih-kh-tap svg{display:block}`;

const LOOK_KH_HERO_CSS =
  `.ih-inv .ih-look-kh-hero{position:relative;min-height:100svh;display:flex;flex-direction:column;align-items:center;overflow:hidden;text-align:center;background:var(--ih-color-ground);color:var(--ih-color-ink)}` +
  `.ih-inv .ih-kh-hero-bg{position:absolute;inset:0;z-index:0}` +
  `.ih-inv .ih-kh-hero-bg img{width:100%;height:100%;object-fit:cover;object-position:center}` +
  `.ih-inv .ih-kh-hero-inner{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;width:100%;padding:8.5rem 1.5rem 0}` +
  `.ih-inv .ih-kh-hero-names{display:flex;flex-direction:column;align-items:center;font-family:var(--ih-font-accent,var(--ih-font-display));font-weight:400;line-height:.85;color:var(--ih-color-ink);letter-spacing:0}` +
  `.ih-inv .ih-kh-hero-name{display:block;font-size:3.5rem;line-height:1;text-wrap:balance}` +
  `.ih-inv .ih-kh-hero-amp{display:block;margin:.25rem 0;font-family:var(--ih-font-display);font-style:italic;font-weight:300;font-size:1.25rem;line-height:1.4;color:color-mix(in srgb,var(--ih-color-border) 90%,transparent)}` +
  `.ih-inv .ih-kh-hero-day{margin-top:.75rem;font-family:var(--ih-font-display);font-size:.9rem;font-weight:500;letter-spacing:.3em;text-transform:uppercase;color:var(--ih-color-ink)}` +
  `.ih-inv .ih-kh-hero-divider{display:flex;align-items:center;justify-content:center;gap:.5rem;margin-top:.75rem}` +
  `.ih-inv .ih-kh-hero-rule{display:block;width:3rem;height:1px;background:var(--ih-color-border)}` +
  `.ih-inv .ih-kh-hero-diamond{display:block;width:.5rem;height:.5rem;rotate:45deg;background:var(--ih-color-border)}` +
  `.ih-inv .ih-kh-hero-join{margin-top:.5rem;font-family:var(--ih-font-display);font-size:.8rem;font-weight:600;letter-spacing:.25em;text-transform:uppercase;color:var(--ih-color-ink);text-wrap:balance}` +
  `.ih-inv .ih-kh-hero-leaves{position:absolute;inset:0;z-index:1;pointer-events:none}` +
  `.ih-inv .ih-kh-hero-leaf{position:absolute;display:block;border-radius:50% 0 50% 50%;background:var(--ih-color-accent);opacity:.85}`;

const LOOK_ROYAL_CSS =
  `.ih-inv .ih-look-royal{position:relative;min-height:100svh;display:flex;flex-direction:column;align-items:center;overflow:hidden;text-align:center;color:var(--ih-color-ink);background:linear-gradient(to bottom,var(--ih-x-heroTop,var(--ih-color-ground)) 0%,var(--ih-x-heroMid,var(--ih-color-surface)) 48%,var(--ih-x-heroBottom,var(--ih-color-accentInk)) 100%)}` +
  `.ih-inv .ih-royal-bg{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none}` +
  `.ih-inv .ih-royal-sky{position:absolute;left:0;right:0;top:0;height:80%;display:none;-webkit-mask-image:linear-gradient(var(--ih-color-ink) 78%,transparent);mask-image:linear-gradient(var(--ih-color-ink) 78%,transparent)}` +
  `.ih-inv .ih-royal-sky img{width:100%;height:100%;object-fit:cover;object-position:50% 80%}` +
  `.ih-inv .ih-royal-lattice{position:absolute;inset:0;opacity:.11;background-image:linear-gradient(45deg,transparent 48%,color-mix(in srgb,var(--ih-x-heroLattice,var(--ih-color-border)) 45%,transparent) 48% 52%,transparent 52%),linear-gradient(-45deg,transparent 48%,color-mix(in srgb,var(--ih-x-heroLattice,var(--ih-color-border)) 45%,transparent) 48% 52%,transparent 52%);background-size:5rem 5rem}` +
  `.ih-inv .ih-royal-rays{position:absolute;inset:0;background:repeating-conic-gradient(at 50% 70%,color-mix(in srgb,var(--ih-x-heroRay,var(--ih-color-border)) 26%,transparent) 0deg,color-mix(in srgb,var(--ih-x-heroRay,var(--ih-color-border)) 26%,transparent) 4deg,transparent 4deg,transparent 13deg);-webkit-mask-image:radial-gradient(circle at 50% 70%,var(--ih-color-ink) 0%,transparent 60vmax);mask-image:radial-gradient(circle at 50% 70%,var(--ih-color-ink) 0%,transparent 60vmax)}` +
  `.ih-inv .ih-royal-glow{position:absolute;inset:0;background:radial-gradient(55% 42% at 50% 24%,color-mix(in srgb,var(--ih-x-glow,var(--ih-color-accentInk)) 62%,transparent),transparent 75%)}` +
  `.ih-inv .ih-royal-inner{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;width:100%;padding:5.25rem 1rem 0}` +
  `.ih-inv .ih-royal-ganesh{width:2.25rem;height:auto;filter:drop-shadow(0 1px 6px color-mix(in srgb,var(--ih-x-nightInk,var(--ih-color-accentInk)) 80%,transparent))}` +
  `.ih-inv .ih-royal-blessing{margin-top:.25rem;font-family:var(--ih-font-accent,var(--ih-font-display));font-size:1.875rem;line-height:1.2;color:var(--ih-x-goldDeep,var(--ih-color-accent))}` +
  `.ih-inv .ih-royal-names{margin-top:1.25rem;display:flex;flex-direction:column;align-items:center;font-family:var(--ih-font-display);font-weight:700;line-height:1;letter-spacing:.05em;color:var(--ih-color-accent)}` +
  `.ih-inv .ih-royal-name{display:block;font-size:3rem;line-height:1.05;text-wrap:balance}` +
  `.ih-inv .ih-royal-amp{display:block;font-family:var(--ih-font-accent,var(--ih-font-display));font-weight:400;font-size:3rem;line-height:.9;color:var(--ih-x-goldDeep,var(--ih-color-accent));letter-spacing:0}` +
  `.ih-inv .ih-royal-palace{position:relative;z-index:1;width:150%;max-width:none;margin-top:auto;display:none}` +
  `.ih-inv .ih-royal-palace img{display:block;width:100%;height:auto}` +
  `.ih-inv .ih-royal-petals{position:absolute;inset:0;z-index:3;pointer-events:none}` +
  `.ih-inv .ih-royal-petal{position:absolute;display:block;border-radius:65% 35% 60% 40%;background:var(--ih-color-accent);opacity:.85;animation:ih-royal-fall 12s linear infinite}` +
  `@keyframes ih-royal-fall{0%{transform:translateY(-2rem) rotate(0deg)}100%{transform:translateY(60vh) rotate(140deg)}}` +
  `.ih-inv .ih-royal-cue{position:absolute;left:50%;top:calc(100svh - 3.5rem);transform:translateX(-50%);z-index:4;display:inline-flex;align-items:center;gap:.4rem;padding:.5rem 1rem;border-radius:999px;background:color-mix(in srgb,var(--ih-x-cue,var(--ih-color-ink)) 62%,transparent);color:var(--ih-color-accentInk);font-family:var(--ih-font-ui,var(--ih-font-body));font-size:.75rem;font-weight:600;letter-spacing:.24em;text-transform:uppercase;white-space:nowrap}` +
  `.ih-inv .ih-royal-chev{display:block;flex:0 0 auto}` +
  `@media (min-width:768px){` +
  `.ih-inv .ih-royal-sky{display:block}` +
  `.ih-inv .ih-royal-lattice{display:none}` +
  `.ih-inv .ih-royal-palace{display:block;width:112%}` +
  `.ih-inv .ih-royal-ganesh{width:2.75rem}` +
  `.ih-inv .ih-royal-blessing{font-size:2.25rem}` +
  `.ih-inv .ih-royal-name,.ih-inv .ih-royal-amp{font-size:6rem}` +
  `}`;

const LOOK_DECO_CSS =
  `.ih-inv .ih-look-deco{position:relative;min-height:100svh;height:100svh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.625rem;padding:1.125rem .75rem 1.375rem;overflow:hidden;color:var(--ih-color-ink);background:radial-gradient(ellipse at 50% 55%,var(--ih-x-decoWarm,var(--ih-color-surface)) 0%,var(--ih-color-ground) 70%),var(--ih-color-ground)}` +
  `.ih-inv .ih-deco-marble{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.55;mix-blend-mode:screen;pointer-events:none;z-index:0}` +
  `.ih-inv .ih-deco-stage{position:relative;z-index:1;flex:1 1 0%;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}` +
  `.ih-inv .ih-deco-gate{width:100%;height:100%;max-width:100%;max-height:100%;overflow:visible}` +
  `.ih-inv .ih-deco-art{fill:none;stroke:var(--ih-color-accent);stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 3px color-mix(in srgb,var(--ih-color-accent) 40%,transparent))}` +
  `.ih-inv .ih-deco-line{stroke-width:1.4}` +
  `.ih-inv .ih-deco-thick{stroke-width:2.4}` +
  `.ih-inv .ih-deco-thin{stroke-width:.9}` +
  `.ih-inv .ih-deco-stars circle{fill:var(--ih-x-goldSoft,var(--ih-color-accent));opacity:.75}` +
  `.ih-inv .ih-deco-mono{fill:var(--ih-color-accent);font-family:var(--ih-font-display);font-style:italic;font-weight:500;font-size:38px}` +
  `.ih-inv .ih-deco-amp{fill:var(--ih-color-accent);font-family:var(--ih-font-display);font-style:italic;font-size:19px}` +
  `.ih-inv .ih-deco-caps{fill:var(--ih-color-accent);font-family:var(--ih-font-body);font-weight:500;font-size:11px;letter-spacing:.32em;text-transform:uppercase}` +
  `.ih-inv .ih-deco-date{font-size:13px;letter-spacing:.22em}` +
  `.ih-inv .ih-deco-tap{position:relative;z-index:1;padding:.625rem 1.375rem;border:1px solid color-mix(in srgb,var(--ih-color-accent) 50%,transparent);font-family:var(--ih-font-body);font-size:.8125rem;font-weight:500;letter-spacing:.34em;text-transform:uppercase;color:var(--ih-color-accent);background:none}`;

const LOOK_DECO_HERO_CSS =
  `.ih-inv .ih-look-deco-hero{position:relative;min-height:100svh;display:flex;flex-direction:column;align-items:center;overflow:hidden;text-align:center;color:var(--ih-color-ink);background:radial-gradient(ellipse at 50% 55%,var(--ih-x-decoWarm,var(--ih-color-surface)) 0%,var(--ih-color-ground) 70%),var(--ih-color-ground)}` +
  `.ih-inv .ih-dh-first{position:relative;z-index:1;width:100%;min-height:100svh;display:flex;flex-direction:column;align-items:center}` +
  `.ih-inv .ih-dh-tagline{position:relative;z-index:2;margin:4.75rem 0 0;padding:0 1.25rem;font-family:var(--ih-font-body);font-size:.75rem;font-weight:500;letter-spacing:.32em;text-transform:uppercase;color:var(--ih-color-accent);line-height:1.5;max-width:19rem}` +
  `.ih-inv .ih-dh-stage{position:relative;z-index:1;width:min(89.74vw,23.75rem);margin-top:.625rem;aspect-ratio:719/1200}` +
  `.ih-inv .ih-dh-photo{position:absolute;left:6.4%;right:6.4%;top:17.9%;bottom:3.5%;background:var(--ih-x-decoPhoto,var(--ih-color-surface));overflow:hidden}` +
  `.ih-inv .ih-dh-photo img{width:100%;height:100%;object-fit:cover;display:block;filter:grayscale(1) contrast(1.08) brightness(0.78)}` +
  `.ih-inv .ih-dh-frame{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;filter:drop-shadow(0 18px 30px color-mix(in srgb,var(--ih-color-ground) 70%,transparent))}` +
  `.ih-inv .ih-dh-names{position:relative;z-index:2;margin-top:.75rem;padding:0 1.25rem;font-family:var(--ih-font-body);font-size:.7875rem;font-weight:500;letter-spacing:.24em;text-transform:uppercase;color:var(--ih-color-accent);text-wrap:balance}` +
  `.ih-inv .ih-dh-amp{color:var(--ih-color-accent)}` +
  `.ih-inv .ih-dh-date{position:relative;z-index:2;margin-top:.25rem;font-family:var(--ih-font-body);font-size:1.1875rem;color:var(--ih-color-ink)}` +
  `.ih-inv .ih-dh-city{margin-top:.25rem;font-family:var(--ih-font-body);font-size:.75rem;letter-spacing:.32em;text-transform:uppercase;color:var(--ih-color-inkMuted)}` +
  `.ih-inv .ih-dh-guest{margin-top:.5rem;font-family:var(--ih-font-display);font-style:italic;font-size:.9rem;color:var(--ih-color-inkMuted)}` +
  `@media (min-width:768px){.ih-inv .ih-dh-tagline{margin-top:3.625rem}}`;

const LOOK_CSS_BY_KEY: Readonly<Record<string, string>> = {
  'cover:gate': LOOK_GATE_CSS,
  'cover:keyhole': LOOK_KEYHOLE_CSS,
  'cover:deco': LOOK_DECO_CSS,
  'hero:royal': LOOK_ROYAL_CSS,
  'hero:keyhole': LOOK_KH_HERO_CSS,
  'hero:deco': LOOK_DECO_HERO_CSS,
};

/**
 * CSS for the looks a payload actually uses (plus the small look base). Data-driven:
 * written with tokens only (`var(--ih-color-*)`, `var(--ih-x-*)`, `var(--ih-font-*)`),
 * so every colour and font stays in the template manifest.
 */
export function buildLookCss(lookKeys: readonly string[]): string {
  if (lookKeys.length === 0) return '';
  let css = LOOK_BASE_CSS;
  for (const key of lookKeys) css += LOOK_CSS_BY_KEY[key] ?? '';
  if (lookKeys.includes('cover:keyhole') || lookKeys.includes('hero:keyhole')) {
    css += KEYHOLE_BACKDROP_CSS;
  }
  return css;
}
