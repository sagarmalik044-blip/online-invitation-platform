export type BrowserRealm = 'customer' | 'staff' | 'partner';

/**
 * The realm comes from the hostname (ADR-001 Amendment 1; API_CONVENTIONS §2). The table is
 * the host list ENVIRONMENTS §2 decides (production, staging and the local `*.localhost`
 * hosts), not business configuration: a new hostname is a deployment change.
 */
const STAFF_HOSTS = new Set([
  'admin.invitationhub.site',
  'admin-staging.invitationhub.site',
  'admin.localhost',
]);
const PARTNER_HOSTS = new Set([
  'partners.invitationhub.site',
  'partners-staging.invitationhub.site',
  'partners.localhost',
]);

export function resolveBrowserRealm(hostHeader: string | undefined): BrowserRealm {
  const raw = (hostHeader ?? '').trim().toLowerCase();
  const hostname = raw.startsWith('[') ? raw : (raw.split(':')[0] ?? '');
  if (STAFF_HOSTS.has(hostname)) return 'staff';
  if (PARTNER_HOSTS.has(hostname)) return 'partner';
  return 'customer';
}
