import type { TemplateKind } from './contract.ts';
import type { TemplateTier } from './guest.ts';

/**
 * Template kind adapters and the device-tier hook (ADR-003; ADR-015; P6-03).
 *
 * Kinds v0 are the four the owner named (L-39 / OD-35): `web2d`, `web3d`, `video`, `pdf`.
 * This card builds ONE renderer — the web invitation (`web2d`). The other kinds are
 * declared here as extension points, with their status and the input they will consume,
 * and NOT implemented:
 *
 *   - `web3d`: the same web renderer; today it renders its 2D fallback (ADR-015 §1: the
 *     guest invitation defaults to `2d`, and 3D needs a capability check). A later card
 *     adds the WebGL scene layer behind the `tier` hook without touching this contract.
 *   - `video`: an offline worker adapter will consume the composed `GuestViewPayload`
 *     and render 9:16 media (queue/worker pipeline, L-39a open) — not built.
 *   - `pdf`: a static print adapter will consume the same content JSON and produce a
 *     print-ready document (L-39a open) — not built.
 *
 * `selectRenderTier` is the pure capability rule of ADR-015 §1/§3/§6: in-app browsers and
 * reduced motion fall back to 2D/static; a `web2d` template never climbs above `2d`; a
 * `web3d` template reaches 3D only when the capability check passes.
 */

export interface DeviceSignals {
  /** The tier the page asked for (e.g. a studio preview toggle). Never exceeds capability. */
  readonly requestedTier?: TemplateTier | undefined;
  readonly reducedMotion?: boolean | undefined;
  readonly inAppBrowser?: boolean | undefined;
  /** Result of the capability check (WebGL2 context creation succeeded). */
  readonly webglAvailable?: boolean | undefined;
}

const TIER_RANK: Readonly<Record<TemplateTier, number>> = {
  static: 0,
  '2d': 1,
  '3d-low': 2,
  '3d-high': 3,
};

export function selectRenderTier(kind: TemplateKind, signals: DeviceSignals = {}): TemplateTier {
  const requested = signals.requestedTier;
  const threeDAllowed =
    kind === 'web3d' &&
    signals.webglAvailable === true &&
    signals.inAppBrowser !== true &&
    signals.reducedMotion !== true;

  let tier: TemplateTier;
  if (threeDAllowed) {
    tier = requested ?? '3d-low';
  } else if (requested === '2d' || requested === undefined) {
    tier = '2d';
  } else if (requested === 'static') {
    tier = 'static';
  } else {
    // A 3D request without capability (or for a 2D template) falls back to 2D.
    tier = '2d';
  }

  if (signals.reducedMotion === true) tier = 'static';

  if (kind !== 'web3d' && TIER_RANK[tier] > TIER_RANK['2d']) tier = '2d';
  if (signals.inAppBrowser === true && TIER_RANK[tier] > TIER_RANK['2d']) tier = '2d';
  if (signals.webglAvailable === false && TIER_RANK[tier] > TIER_RANK['2d']) tier = '2d';
  return tier;
}

export type KindSupport = 'implemented' | 'partial' | 'not-implemented';
export type RendererFamily = 'web-invitation' | 'media-render' | 'print-document';

export interface TemplateKindAdapterDefinition {
  readonly kind: TemplateKind;
  readonly support: KindSupport;
  readonly renderer: RendererFamily;
  /** What the adapter consumes and what it will produce when a later card builds it. */
  readonly consumes: 'guest-view-payload' | 'host-content';
  readonly produces: string;
  readonly note: string;
}

export const KIND_ADAPTERS: Readonly<Record<TemplateKind, TemplateKindAdapterDefinition>> = {
  web2d: {
    kind: 'web2d',
    support: 'implemented',
    renderer: 'web-invitation',
    consumes: 'guest-view-payload',
    produces: 'html',
    note: 'InvitationView / renderInvitationDocument in this package (tier 2d / static).',
  },
  web3d: {
    kind: 'web3d',
    support: 'partial',
    renderer: 'web-invitation',
    consumes: 'guest-view-payload',
    produces: 'html',
    note: '2D fallback of the web renderer today; the WebGL scene layer plugs in behind the tier hook in a later card (L-39a).',
  },
  video: {
    kind: 'video',
    support: 'not-implemented',
    renderer: 'media-render',
    consumes: 'guest-view-payload',
    produces: 'video/mp4',
    note: 'Extension point only: an offline worker adapter will render a 9:16 MP4 from the composed GuestViewPayload (L-39a open).',
  },
  pdf: {
    kind: 'pdf',
    support: 'not-implemented',
    renderer: 'print-document',
    consumes: 'host-content',
    produces: 'application/pdf',
    note: 'Extension point only: a static print adapter will render the host content JSON to a print-ready document (L-39a open).',
  },
};

export function kindAdapterFor(kind: TemplateKind): TemplateKindAdapterDefinition {
  return KIND_ADAPTERS[kind];
}
