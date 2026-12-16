import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TemplateKind } from './contract.ts';
import { composeGuestView, type GuestViewPayload } from './guest.ts';
import { KIND_ADAPTERS, selectRenderTier, type DeviceSignals } from './kinds.ts';
import { lookKeysOf } from './looks.ts';
import { buildThemeCss, Invitation, InvitationView, type InvitationProps } from './render.ts';

/**
 * Server-side rendering of the invitation (the `react-dom/server` half).
 *
 * Kept apart from `render.ts` so the client entry (`@inv/template-runtime/client`) never
 * pulls `react-dom/server` into the guest bundle — the bundle-size gate measures that
 * entry against NFR-PF-05 (≤ 150 KB gz).
 */

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function payloadFor(props: InvitationProps): GuestViewPayload {
  return composeGuestView({
    template: props.template,
    content: props.content,
    guest: props.guest,
    ...(props.tier !== undefined ? { tier: props.tier } : {}),
  });
}

/** Theme style block for a payload, including the CSS of the looks the payload uses. */
export function themeStyleForPayload(payload: GuestViewPayload): string {
  return buildThemeCss(payload.theme, lookKeysOf(payload.sections));
}

/** Static markup of `<style>` + `<main>` (for `page.setContent`, previews, snapshots). */
export function renderInvitationToHtml(props: InvitationProps): string {
  const payload = payloadFor(props);
  return (
    `<style>${themeStyleForPayload(payload)}</style>` +
    renderToStaticMarkup(
      h(InvitationView, {
        payload,
        ...(props.assetUrls !== undefined ? { assetUrls: props.assetUrls } : {}),
      }),
    )
  );
}

const DOCUMENT_BASE_CSS =
  'html{color-scheme:light}body{margin:0;background:var(--ih-color-ground)}';

/** Full HTML document (doctype, head with theme style, body with the invitation). */
export function renderInvitationDocument(props: InvitationProps): string {
  const payload = payloadFor(props);
  const css = DOCUMENT_BASE_CSS + themeStyleForPayload(payload);
  return (
    `<!doctype html><html lang="${escapeHtml(payload.locale)}" dir="${payload.direction}">` +
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${escapeHtml(payload.event.title)}</title><style>${css}</style></head>` +
    `<body>${renderToStaticMarkup(
      h(InvitationView, {
        payload,
        ...(props.assetUrls !== undefined ? { assetUrls: props.assetUrls } : {}),
      }),
    )}</body></html>`
  );
}

export type RenderByKindResult =
  | { readonly ok: true; readonly kind: TemplateKind; readonly tier: string; readonly html: string }
  | {
      readonly ok: false;
      readonly code: 'KIND_NOT_IMPLEMENTED';
      readonly kind: TemplateKind;
      readonly extensionPoint: string;
    };

/**
 * The single entry point the studio preview and the guest site call: dispatch on the
 * template's `kind`. `web2d` and `web3d` render the web invitation (tier chosen with
 * `selectRenderTier`); `video` and `pdf` answer `KIND_NOT_IMPLEMENTED` with the named
 * extension point — never a fake render.
 */
export function renderInvitationByKind(
  props: InvitationProps,
  signals: DeviceSignals = {},
): RenderByKindResult {
  const adapter = KIND_ADAPTERS[props.template.manifest.kind];
  if (adapter.renderer !== 'web-invitation') {
    return {
      ok: false,
      code: 'KIND_NOT_IMPLEMENTED',
      kind: adapter.kind,
      extensionPoint: adapter.note,
    };
  }
  const tier = selectRenderTier(adapter.kind, signals);
  return {
    ok: true,
    kind: adapter.kind,
    tier,
    html: renderInvitationToHtml({ ...props, tier }),
  };
}

/** Re-exported for callers that only need the composed-element form. */
export { Invitation };
