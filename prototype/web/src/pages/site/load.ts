/**
 * The site's further pages (E03 to E07: About, How it works, the Playground, Pricing, FAQ, Contact, Start, Partners
 * and the occasion pages) are one chunk, loaded on demand, so the homepage keeps its first-load budget
 * (FRONTEND_ARCHITECTURE §8). As with the templates pages, a link fetches it on hover or focus (TLink) and a page
 * change waits for it under its cover (RouteTransition).
 */
let pending: Promise<typeof import('./index')> | null = null;
export const loadSite = () => (pending ??= import('./index'));
