import config from './config.json';
import { shrinkPhoto as shrinkOnDevice } from '../invite/photo';
import { KEYS, readJSON, writeJSON } from '../invite/storage';
import {
  composeInvitation,
  fill,
  fmtDate,
  readReply,
  SAMPLE_EVENT,
  upgradeEvent,
  type Answer,
  type Declaration,
  type EventData,
  type Lang,
  type Published,
  type Reply,
  type StudioGuest,
} from '../invite/model';

/** A kept version of the draft for the history panel (FR-CUST-04). */
export interface Revision {
  at: number;
  kind: 'draft' | 'published';
  version?: number;
  event: EventData;
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** a guest's link token: random bytes from the browser's secure generator, never a name (FR-INV-01) */
export const newToken = () => b64url(crypto.getRandomValues(new Uint8Array(config.tokenBytes)));
export const newId = (p: string) => `${p}-${b64url(crypto.getRandomValues(new Uint8Array(6)))}`;

/** The host's draft: the one kept on this device, or the template's sample to start from (blessings come from guests). */
export function initialDraft(): EventData {
  const saved = readJSON<EventData | null>(KEYS.draft, null);
  if (saved) return upgradeEvent(saved);
  const ev = structuredClone(SAMPLE_EVENT);
  return { ...ev, id: newId('ev'), blessingApproval: 'host', blessings: [], gallery: [] };
}

/** the latest published version, its event brought up to date (a version kept before a field existed, such as langs) */
export const readPublished = (): Published | null => {
  const p = readJSON<Published | null>(KEYS.published, null);
  return p ? { ...p, event: upgradeEvent(p.event) } : null;
};
export const readHistory = () => readJSON<Revision[]>(KEYS.history, []);
export const readGuests = () => readJSON<StudioGuest[]>(KEYS.guests, []);
export const saveGuests = (g: StudioGuest[]) => writeJSON(KEYS.guests, g);

/** keeps a revision of the draft if the last one is older than `revisionEveryMs` (or on publish) */
export function keepRevision(ev: EventData, kind: Revision['kind'], version?: number) {
  const list = readHistory();
  const last = list[0];
  if (kind === 'draft' && last && Date.now() - last.at < config.revisionEveryMs) return;
  if (kind === 'draft' && last && JSON.stringify(last.event) === JSON.stringify(ev)) return;
  list.unshift({ at: Date.now(), kind, version, event: ev });
  writeJSON(KEYS.history, list.slice(0, config.revisionsKept));
}

export function publish(ev: EventData): Published {
  const was = readPublished();
  const pub: Published = { version: (was?.version ?? 0) + 1, at: Date.now(), event: ev };
  writeJSON(KEYS.published, pub);
  keepRevision(ev, 'published', pub.version);
  return pub;
}

/** what changed since the last publish, as the studio's group names (for the publish dialog, FR-CUST-05) */
export function changedGroups(a: EventData, b: EventData): string[] {
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const out: string[] = [];
  if (!same([a.groom.name, a.groom.fullName, a.groom.parents, a.bride.name, a.bride.fullName, a.bride.parents, a.initials], [b.groom.name, b.groom.fullName, b.groom.parents, b.bride.name, b.bride.fullName, b.bride.parents, b.initials])) out.push('gCouple');
  if (!same([a.families, a.city], [b.families, b.city])) out.push('gWords');
  if (!same(a.familyMembers, b.familyMembers)) out.push('gFamilies');
  if (!same(a.story, b.story)) out.push('gStory');
  if (!same([a.events, a.main], [b.events, b.main])) out.push('gFunctions');
  if (!same(a.venues, b.venues)) out.push('gVenues');
  if (!same([a.groom.photo, a.bride.photo, a.gallery], [b.groom.photo, b.bride.photo, b.gallery])) out.push('gPhotos');
  if (!same(a.shagun, b.shagun)) out.push('gShagun');
  if (!same(a.contacts, b.contacts)) out.push('gContacts');
  if (!same([a.variation, a.hidden, a.order, a.blessingApproval, a.music, a.guestUploads, a.privacy, a.passcode], [b.variation, b.hidden, b.order, b.blessingApproval, b.music, b.guestUploads, b.privacy, b.passcode])) out.push('gLook');
  if (!same([a.rsvpBy, a.lifetimeHours, a.thankYou], [b.rsvpBy, b.lifetimeHours, b.thankYou])) out.push('gSettings');
  if (!same(a.i18n, b.i18n)) out.push('gHindi');
  return out;
}

export const UPI_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;
/** the shared link's passcode (FR-EVT-04) */
export const PASS_RE = /^[A-Za-z0-9]{4,12}$/;

/** what must be filled in before publishing (FR-CUST-01), as word keys with values */
export function validate(ev: EventData): { key: string; vals?: Record<string, string> }[] {
  const out: { key: string; vals?: Record<string, string> }[] = [];
  if (!ev.groom.name.trim()) out.push({ key: 'vGroom' });
  if (!ev.bride.name.trim()) out.push({ key: 'vBride' });
  if (ev.events.length === 0) out.push({ key: 'vFn' });
  for (const e of ev.events) {
    if (!e.name.trim()) out.push({ key: 'vFnName' });
    else {
      if (!e.start) out.push({ key: 'vFnDate', vals: { fn: e.name } });
      if (!ev.venues.some((v) => v.id === e.venue)) out.push({ key: 'vFnVenue', vals: { fn: e.name } });
    }
  }
  if (ev.venues.some((v) => !v.name.trim())) out.push({ key: 'vVenue' });
  if (!ev.hidden.includes('shagun') && !UPI_RE.test(ev.shagun.upi.trim())) out.push({ key: 'vUpi' });
  if (ev.privacy === 'passcode' && !PASS_RE.test(ev.passcode)) out.push({ key: 'vPasscode' });
  return out;
}

/**
 * A phone number in E.164 (FR-GST-06): "98765 43210", "+91-9876543210" and "09876543210" all become
 * "+919876543210". An empty field stays empty (the host then copies the message instead); null means not valid.
 */
export function normalisePhone(raw: string, cc = config.phoneCountry): string | null {
  const s = raw.trim();
  if (!s) return '';
  let d = s.replace(/[\s\-().]/g, '');
  if (d.startsWith('00')) d = `+${d.slice(2)}`;
  if (d.startsWith('+')) {
    if (!/^\+\d+$/.test(d)) return null;
  } else {
    if (!/^\d+$/.test(d)) return null;
    d = d.replace(/^0+/, '');
    if (d.length === 10) d = `+${cc}${d}`;
    else if (d.startsWith(cc) && d.length === cc.length + 10) d = `+${d}`;
    else return null;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(d)) return null;
  if (d.startsWith('+91') && !/^\+91[6-9]\d{9}$/.test(d)) return null;
  return d;
}

/** A small CSV reader (RFC 4180: quotes, doubled quotes, commas and line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (q) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** a CSV file the host can open in Excel (UTF-8 with its byte-order mark) */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const text = `﻿${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** the event's shared link (FR-INV-10), when the host allows one */
export const publicLinkFor = (eventId: string) => `${window.location.origin}${config.inviteBase}?p=${encodeURIComponent(eventId)}`;

/** a name made comparable: lower case, single spaces, no dots (FR-RSVP-06 name matching) */
export const plainName = (n: string) => n.toLowerCase().replace(/[.]/g, '').replace(/\s+/g, ' ').trim();

/** the guest's working link in the prototype (the product's form is `config.productLink`) */
export const linkFor = (token: string) => `${window.location.origin}${config.inviteBase}?g=${token}`;

export type GuestStatus = 'new' | 'sent' | 'opened' | 'replied';
export interface GuestView {
  guest: StudioGuest;
  status: GuestStatus;
  reply: Reply | null;
  opened: { first: number; last: number; count: number } | null;
}
/** each guest with what happened to their link, newest step first */
export function guestViews(list: StudioGuest[]): GuestView[] {
  return list.map((g) => {
    const reply = readReply(g.token, g.events);
    const opened = readJSON<GuestView['opened']>(KEYS.opened(g.token), null);
    const status: GuestStatus = reply ? 'replied' : opened ? 'opened' : g.shared ? 'sent' : 'new';
    return { guest: g, status, reply, opened };
  });
}

/** the message for one guest, in the guest's language, with their personal link (FR-INV-07) */
export function guestMessage(ev: EventData, g: StudioGuest, template: string): string {
  const inv = composeInvitation(ev, g, g.lang, 'studio');
  return fill(template, { name: inv.guest.name, couple: `${inv.groom.name} & ${inv.bride.name}`, date: fmtDate(inv.main.start, g.lang), link: linkFor(g.token) });
}

/** every shagun declaration from the host's guests, newest first (FR-GIFT-06) */
export interface LedgerRow {
  guest: StudioGuest;
  index: number;
  d: Declaration;
}
export function ledger(list: StudioGuest[]): LedgerRow[] {
  const rows: LedgerRow[] = [];
  for (const g of list) readJSON<Declaration[]>(KEYS.shagun(g.token), []).forEach((d, index) => rows.push({ guest: g, index, d }));
  return rows.sort((a, b) => b.d.at - a.d.at);
}
/** the host's mark on one declaration: received or not (a record only, never a balance) */
export function markShagun(row: LedgerRow, status: Declaration['status']) {
  const list = readJSON<Declaration[]>(KEYS.shagun(row.guest.token), []);
  if (!list[row.index]) return;
  list[row.index] = { ...list[row.index]!, status };
  writeJSON(KEYS.shagun(row.guest.token), list);
}

/** WhatsApp click-to-chat with the message filled in (ADR-006); without a number the host picks the chat */
export const whatsAppUrl = (phone: string, text: string) => `https://wa.me/${phone.replace(/^\+/, '')}?text=${encodeURIComponent(text)}`;

export type Messages = Record<Lang, { invite: string; remind: string }>;
export const readMessages = (fallback: Messages) => readJSON<Messages>(KEYS.messages, fallback);

/** replies counted per function (FR-RSVP-03, FR-EVT-07): answers and people */
export function countReplies(ev: EventData, views: GuestView[]) {
  return ev.events.map((e) => {
    const invited = views.filter((v) => v.guest.events.includes(e.id));
    const n = (a: Answer) => invited.filter((v) => v.reply?.answers[e.id] === a);
    const people = (l: GuestView[]) => l.reduce((s, v) => s + (v.reply?.party || 0), 0);
    return {
      fn: e,
      invited: invited.length,
      yes: n('yes').length,
      yesPeople: people(n('yes')),
      maybe: n('maybe').length,
      no: n('no').length,
      none: invited.filter((v) => !v.reply?.answers[e.id]).length,
    };
  });
}

/** a photo made smaller on this device before it is kept (`src/invite/photo.ts`), at the studio's settings */
export const shrinkPhoto = (file: File) => shrinkOnDevice(file, config.photo.maxPx, config.photo.quality);
