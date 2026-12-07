import { config } from './i18n';

/** A page of the site (config `routes`; each has its name in content `nav` and its colours in themes.json `sections`). */
export type RouteKey = keyof typeof config.routes;

const ENTRIES = Object.entries(config.routes) as [RouteKey, string][];

/**
 * The page a path belongs to (without its language prefix; a query or hash may follow): the route it equals, else
 * the longest route it sits under (a template's page under templates, an occasion's page under occasions).
 */
export function routeOf(bare: string): RouteKey | undefined {
  let p = (bare.split(/[?#]/)[0] ?? '') || '/';
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  let best: RouteKey | undefined;
  let len = 0;
  for (const [k, v] of ENTRIES) {
    if (p === v) return k;
    if (v !== '/' && p.startsWith(`${v}/`) && v.length > len) {
      best = k;
      len = v.length;
    }
  }
  return best;
}
