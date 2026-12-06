/**
 * The prototype's stand-in for the server: the host's studio and the guest's invitation share this browser's
 * storage (same origin). In the product the event, the guest list, the links and the replies live on the server
 * (FR-CUST, FR-GST, FR-INV, FR-RSVP); here they work on this one device only.
 */
export const KEYS = {
  /** the host's draft event (autosaved, FR-CUST-03) */
  draft: 'ih.studio.draft',
  /** the latest published version: guest links show this (FR-CUST-05) */
  published: 'ih.studio.published',
  /** revisions for the history panel (FR-CUST-04) */
  history: 'ih.studio.history',
  /** the host's guest list with each guest's link token (FR-GST, FR-INV-01) */
  guests: 'ih.studio.guests',
  /** the host's message templates per language (FR-INV-07) */
  messages: 'ih.studio.messages',
  /** the host's choice per blessing: shown or hidden on the wall (BR-90) */
  blessings: 'ih.studio.blessings',
  /** the studio's own language */
  uiLang: 'ih.studio.lang',
  /** reports sent from invitations (FR-INV-15; the staff's queue in the product) */
  reports: 'ih.reports',
  /** a guest's reply, by link token */
  reply: (token: string) => `ih.reply.${token}`,
  /** when a guest's link was opened, by link token */
  opened: (token: string) => `ih.opened.${token}`,
  /** the guests' photos of an event, by event id (FR-SOC-01 to 07) */
  memories: (eventId: string) => `ih.memories.${eventId}`,
  /** replies sent from the event's shared link, by event id (FR-INV-10, FR-RSVP-06) */
  publicReplies: (eventId: string) => `ih.public.${eventId}`,
  /** when the host last looked at the replies (the new-replies count on the tab) */
  seen: 'ih.studio.seen',
  /** a guest's shagun declarations, by link token (FR-GIFT-05) */
  shagun: (token: string) => `ih.shagun.${token}`,
};

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** false when the browser refuses (private mode, or full: photos take room) */
export function writeJSON(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* nothing to do */
  }
}
