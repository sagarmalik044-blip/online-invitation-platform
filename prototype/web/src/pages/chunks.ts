import { routeOf, type RouteKey } from '../app/routes';
import { loadMarket } from './market/load';
import { loadSite } from './site/load';

/** the routes whose pages are in the site chunk (pages/site); the templates pages are in the market chunk */
const SITE: RouteKey[] = ['about', 'how', 'playground', 'pricing', 'faq', 'contact', 'start', 'partners', 'occasions'];

/**
 * Starts fetching the chunk a page needs and returns it (null: the homepage, which comes with the first load).
 * `bare` is a path without its language prefix.
 */
export function chunkFor(bare: string): Promise<unknown> | null {
  const r = routeOf(bare);
  if (r === 'templates') return loadMarket();
  if (r && SITE.includes(r)) return loadSite();
  return null;
}
