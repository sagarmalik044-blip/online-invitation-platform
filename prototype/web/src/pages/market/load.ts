import { config } from '../../app/i18n';

/**
 * The templates marketplace and the template pages (E02) are their own chunk, so the homepage keeps its first-load
 * budget (FRONTEND_ARCHITECTURE §8, P2-21). A link to them fetches the chunk on hover or focus (TLink), and a page
 * change waits for it under its cover (RouteTransition), so the cover never opens on an empty page.
 */
let pending: Promise<typeof import('./index')> | null = null;
export const loadMarket = () => (pending ??= import('./index'));

/** Whether a path without its language prefix (a query or hash may follow) is one of these pages. */
export function isMarketPath(bare: string): boolean {
  const base = config.routes.templates;
  const p = bare.split(/[?#]/)[0] ?? '';
  return p === base || p.startsWith(`${base}/`);
}
