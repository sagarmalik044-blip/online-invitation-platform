import rajmahal from './templates/rajmahal.json';
import sampleEvent from './data/event.sample.json';
import sampleGuests from './data/guests.sample.json';
import en from './content/en.json';
import hi from './content/hi.json';
import { KEYS, readJSON } from './storage';
import inviteConfig from './config.json';
import languages from '../config/languages.json';

/** A template pack (owner decision L-38): palette, fonts, art, sections and motion, all data (R-1). */
export type Pack = typeof rajmahal;
export type ArtKey = keyof Pack['art'];
export type Words = typeof en;
/** the launch languages (OD-10); which of them the invitation offers is data (src/config/languages.json) */
export type Lang = 'en' | 'hi' | 'mr' | 'gu' | 'bn' | 'ta' | 'te';
export type LangInfo = (typeof languages.languages)[number] & { code: Lang };
export const LANG_INFO = Object.fromEntries(languages.languages.map((l) => [l.code, l])) as Record<Lang, LangInfo>;
export const LANGS = languages.languages.filter((l) => l.invite).map((l) => l.code as Lang);
/** the languages an event offers when its host has not chosen (the events kept before B7) */
export const DEFAULT_LANGS: Lang[] = ['en', 'hi'];
/** a language written in an Indic script: its own type rules and the template's face for it */
export const isIndic = (l: Lang) => LANG_INFO[l]?.script !== 'Latn';

export interface Person {
  name: string;
  fullName: string;
  parents: string;
  photo: string | null;
}
export interface EventItem {
  id: string;
  art: string;
  name: string;
  start: string;
  venue: string;
  dress: string;
}
export interface Venue {
  id: string;
  name: string;
  address: string;
  map: string;
}
export interface Contact {
  id: string;
  name: string;
  role: string;
  phone: string;
}
export interface FamilyMember {
  role: string;
  names: string;
}
/** one moment of the couple's love story (L-38: every template has one) */
export interface StoryItem {
  id: string;
  when: string;
  title: string;
  text: string;
  photo: string | null;
}
export interface Families {
  groom: FamilyMember[];
  bride: FamilyMember[];
}
/** The host's words in another language; anything left out falls back to the event's main language. */
export interface Overrides {
  groom?: Partial<Person>;
  bride?: Partial<Person>;
  families?: string;
  city?: string;
  /** by position in the main language's lists */
  familyMembers?: { groom?: Partial<FamilyMember>[]; bride?: Partial<FamilyMember>[] };
  events?: Record<string, Partial<EventItem>>;
  venues?: Record<string, Partial<Venue>>;
  contacts?: Record<string, Partial<Contact>>;
  story?: Record<string, Partial<StoryItem>>;
  thankYou?: string;
}
/** The host's event: everything the studio edits (FR-CUST-01) and the guest's page shows. */
export interface EventData {
  id: string;
  slug: string;
  template: string;
  /** the template's colour variation the host picked (FR-REN-04) */
  variation: string;
  /** sections the host switched off */
  hidden: string[];
  /** "host": blessings show on the wall after the host's approval; "auto": at once (BR-90) */
  blessingApproval: 'host' | 'auto';
  initials: string;
  groom: Person;
  bride: Person;
  families: string;
  main: string;
  city: string;
  familyMembers: Families;
  /** the couple's love story, in order */
  story: StoryItem[];
  events: EventItem[];
  venues: Venue[];
  gallery: (string | null)[];
  blessings: { text: string; from: string }[];
  contacts: Contact[];
  shagun: { upi: string; payee: string };
  music: string | null;
  /** the last day replies are taken (FR-RSVP-02), as YYYY-MM-DD in the event's time zone; empty: until the link closes */
  rsvpBy: string;
  /** the hosts' thank-you, shown after the event to guests who took part (FR-NTF-07) */
  thankYou: string;
  /** hours the links stay open after the last function's day ends; null: the platform's setting (FR-INV-13) */
  lifetimeHours: number | null;
  /** guests may add their own photos to the event's photos (FR-SOC-02, FR-SOC-05) */
  guestUploads: boolean;
  /** who can open it (FR-EVT-04): personal links only, also a public link, or the public link with a passcode */
  privacy: 'links' | 'public' | 'passcode';
  passcode: string;
  /** the host's order of the sections (empty: the template's order) */
  order: string[];
  /** the languages the invitation offers, the main one first (FR-EXP-05; B7); the guest's language is one of them */
  langs: Lang[];
  i18n: Partial<Record<Lang, Overrides>>;
}

/**
 * An event kept before a field existed gets that field's starting value (drafts and published versions live in the
 * browser in the prototype, so older ones must keep working).
 */
export function upgradeEvent(e: EventData): EventData {
  const langs = (e.langs ?? DEFAULT_LANGS).filter((l) => LANGS.includes(l));
  return { ...e, story: e.story ?? [], rsvpBy: e.rsvpBy ?? '', thankYou: e.thankYou ?? '', lifetimeHours: e.lifetimeHours ?? null, guestUploads: e.guestUploads ?? true, privacy: e.privacy ?? 'links', passcode: e.passcode ?? '', order: e.order ?? [], langs: langs.length ? langs : DEFAULT_LANGS };
}
export interface Guest {
  token: string;
  name: string;
  /** the name in the Hindi script, as the host corrected it (FR-GST-13) */
  nameHi?: string;
  lang: Lang;
  events: string[];
  party: number;
}
/** A guest on the host's list (the studio), with what the host did with their link. */
export interface StudioGuest extends Guest {
  id: string;
  phone: string;
  group: string;
  /** when the host last tapped "send" for this guest (FR-INV-07: shared) */
  shared: number | null;
  /** earlier tokens of this guest, no longer valid (FR-INV-03) */
  revoked: string[];
  /** other ways the host reaches this guest (FR-INV-07, FR-INV-08) */
  email?: string;
  instagram?: string;
  messenger?: string;
  /** when the host last sent this guest a reminder (FR-RSVP-05) */
  reminded?: number | null;
  /** the Hindi name was suggested by the studio and not yet checked by the host (FR-GST-13) */
  nameHiAuto?: boolean;
}
export type Answer = 'yes' | 'maybe' | 'no';
/** A guest's reply: one answer per function they are invited to (FR-RSVP-01, FR-RSVP-03). */
export interface Reply {
  name: string;
  answers: Record<string, Answer>;
  party: number;
  blessing: string;
  at: number;
  /** the guest agreed to get the thank-you and memories by message (FR-NTF-06; unticked by default) */
  consentThanks?: boolean;
}
/** A guest's own note that they sent shagun from their UPI app: a declaration, never a verified payment (FR-GIFT-05). */
export interface Declaration {
  amount: number;
  message: string;
  name: string;
  anonymous: boolean;
  at: number;
  /** the host's mark (FR-GIFT-06): declared, or the host saw it arrive, or the host did not */
  status: 'declared' | 'confirmed' | 'disputed';
}
export interface Published {
  version: number;
  at: number;
  event: EventData;
}

/** The event as the guest reads it: the host's data with the guest's language applied. */
export interface Invitation {
  pack: Pack;
  /** the template's palette with the host's colour variation applied */
  palette: Pack['palette'];
  words: Words;
  lang: Lang;
  guest: Guest;
  /** where the event and the guest came from; 'public': the event's shared link (FR-INV-10) */
  source: 'sample' | 'studio' | 'preview' | 'public';
  sections: string[];
  blessingApproval: 'host' | 'auto';
  initials: string;
  groom: Person;
  bride: Person;
  families: string;
  city: string;
  main: EventItem;
  familyMembers: Families;
  story: StoryItem[];
  /** the functions this guest is invited to, in date order */
  events: EventItem[];
  venues: Venue[];
  gallery: (string | null)[];
  blessings: { text: string; from: string }[];
  contacts: Contact[];
  shagun: { upi: string; payee: string };
  music: string | null;
  rsvpBy: string;
  thankYou: string;
  eventId: string;
  guestUploads: boolean;
}
/** a guest's photo in the event's photos (FR-SOC-01 to 07) */
export interface Memory {
  id: string;
  token: string;
  name: string;
  data: string;
  at: number;
  /** the tokens of the guests who liked it, one like each (FR-SOC-03) */
  likes: { token: string; name: string }[];
  /** reported photos are hidden until the staff checks them (FR-SOC-06, BR-123) */
  reported: boolean;
}

export const PACKS: Record<string, Pack> = { rajmahal };
/**
 * The guest-facing words per language. English and Hindi ship with the page; the others are fetched before the page
 * draws (`loadWords`, from main.tsx), so a guest downloads only their own language. Until then a language reads
 * English, never nothing.
 */
export const WORDS: Record<Lang, Words> = { en, hi: hi as Words, mr: en, gu: en, bn: en, ta: en, te: en };
const LOADERS: Partial<Record<Lang, () => Promise<{ default: unknown }>>> = {
  mr: () => import('./content/mr.json'),
  gu: () => import('./content/gu.json'),
  bn: () => import('./content/bn.json'),
  ta: () => import('./content/ta.json'),
  te: () => import('./content/te.json'),
};
const loaded = new Set<Lang>(['en', 'hi']);
export async function loadWords(lang: Lang): Promise<void> {
  const load = LOADERS[lang];
  if (!load || loaded.has(lang)) return;
  try {
    WORDS[lang] = { ...en, ...((await load()).default as Partial<Words>) };
    loaded.add(lang);
  } catch {
    /* offline or blocked: the page reads English */
  }
}
export const SAMPLE_EVENT = upgradeEvent(sampleEvent as unknown as EventData);
const SAMPLE_GUESTS = sampleGuests.guests as Guest[];

const merge = <T extends object>(base: T, o?: Partial<T>): T => {
  if (!o) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(o)) if (typeof v === 'string' ? v.trim() : v != null) (out as Record<string, unknown>)[k] = v;
  return out;
};

/**
 * The sections in the host's order (wireframe §5): the host's list, then any section the template has that the list
 * does not name (a newer template version), kept before the closing one; the opening, the names and the closing stay
 * where the template puts them.
 */
export function sectionOrder(template: string[], order: string[] | undefined): string[] {
  if (!order?.length) return template;
  const fixedStart = template.slice(0, 2);
  const last = template[template.length - 1]!;
  const middle = order.filter((s) => template.includes(s) && !fixedStart.includes(s) && s !== last);
  const missing = template.filter((s) => !fixedStart.includes(s) && s !== last && !middle.includes(s));
  return [...fixedStart, ...middle, ...missing, last];
}

/** The event for one guest in one language: only the functions ticked for them (FR-GST-09, FR-REN-09). */
export function composeInvitation(ev: EventData, guest: Guest, lang: Lang, source: Invitation['source']): Invitation {
  const pack = PACKS[ev.template] ?? rajmahal;
  const o: Overrides = ev.i18n[lang] ?? {};
  const all = ev.events.map((e) => merge(e, o.events?.[e.id]));
  const mine = all.filter((e) => guest.events.includes(e.id)).sort((a, b) => a.start.localeCompare(b.start));
  const main = all.find((e) => e.id === ev.main) ?? all[0] ?? { id: '', art: '', name: '', start: new Date().toISOString(), venue: '', dress: '' };
  const usedVenues = new Set(mine.map((e) => e.venue));
  const venues = ev.venues.map((v) => merge(v, o.venues?.[v.id]));
  const side = (list: FamilyMember[], over?: Partial<FamilyMember>[]) => list.map((m, i) => merge(m, over?.[i]));
  const variation = pack.variations.find((v) => v.id === ev.variation);
  const guestName = lang === 'hi' && guest.nameHi?.trim() ? guest.nameHi : guest.name;
  const story = (ev.story ?? []).map((s) => merge(s, o.story?.[s.id]));
  return {
    pack,
    palette: { ...pack.palette, ...(variation?.palette ?? {}) },
    words: WORDS[lang],
    lang,
    guest: { ...guest, name: guestName },
    source,
    sections: sectionOrder(pack.sections, ev.order).filter((s) => !ev.hidden.includes(s) && (s !== 'gallery' || ev.gallery.length > 0) && (s !== 'story' || story.length > 0)),
    blessingApproval: ev.blessingApproval,
    initials: ev.initials,
    groom: merge(ev.groom, o.groom),
    bride: merge(ev.bride, o.bride),
    families: o.families?.trim() || ev.families,
    city: o.city?.trim() || ev.city,
    main,
    familyMembers: { groom: side(ev.familyMembers.groom, o.familyMembers?.groom), bride: side(ev.familyMembers.bride, o.familyMembers?.bride) },
    story,
    events: mine,
    venues: venues.filter((v) => usedVenues.has(v.id)),
    gallery: ev.gallery,
    blessings: ev.blessings,
    contacts: ev.contacts.map((c) => merge(c, o.contacts?.[c.id])),
    shagun: ev.shagun,
    music: ev.music,
    rsvpBy: ev.rsvpBy ?? '',
    thankYou: o.thankYou?.trim() || ev.thankYou || '',
    eventId: ev.id,
    guestUploads: ev.guestUploads ?? true,
  };
}

/** What the address opens: an invitation, or a friendly page for a link that no longer works (FR-INV-04). */
export type LinkState =
  | { kind: 'ok'; event: EventData; guest: Guest; lang: Lang; source: Invitation['source']; version: number | null }
  | { kind: 'ended'; event: EventData; guest: Guest; lang: Lang; source: Invitation['source']; thanks: boolean }
  | { kind: 'passcode'; event: EventData; lang: Lang }
  | { kind: 'revoked' | 'unpublished' | 'private'; lang: Lang };

/** the visitor typed this event's passcode in this visit (FR-EVT-04) */
export const passKey = (eventId: string) => `ih.pass.${eventId}`;
const passed = (eventId: string) => {
  try {
    return sessionStorage.getItem(passKey(eventId)) === '1';
  } catch {
    return false;
  }
};

/** the time the page works with: now, or `?at=<date and time>` to see a later moment (the prototype's demo and checks) */
export function currentTime(search: string): number {
  const at = new URLSearchParams(search).get('at');
  const t = at ? new Date(at).getTime() : NaN;
  return Number.isNaN(t) ? Date.now() : t;
}

/** the event's date (YYYY-MM-DD) of a moment, in the event's time zone */
const dayOf = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

/**
 * When the guests' links close (FR-INV-13, BR-72): a number of hours after the last function's day ends, in the
 * event's time zone; the event's own setting, or the platform's. Read when the link opens, so a change applies at once.
 */
export function linkClosesAt(ev: EventData, platformHours: number): number {
  const starts = ev.events.map((e) => e.start).filter(validDate).sort();
  const last = starts[starts.length - 1];
  if (!last) return Infinity;
  const end = new Date(`${dayOf(last)}T23:59:59.999${TZ_OFFSET}`).getTime();
  return end + (ev.lifetimeHours ?? platformHours) * 3600 * 1000;
}

/** replies close at the end of the "reply by" day (FR-RSVP-02); no date: they stay open while the link is */
export const repliesOpen = (rsvpBy: string, now: number) => !rsvpBy || now <= new Date(`${rsvpBy}T23:59:59.999${TZ_OFFSET}`).getTime();

/** what a guest did that earns the thank-you and memories (FR-NTF-07): a blessing, shagun declared, a photo added or liked */
export function tookPart(token: string, eventId: string): boolean {
  const r = readJSON<Partial<Reply> | null>(KEYS.reply(token), null);
  if (r?.blessing?.trim() || readJSON<Declaration[]>(KEYS.shagun(token), []).length > 0) return true;
  // a photo added or liked counts too
  return readJSON<Memory[]>(KEYS.memories(eventId), []).some((m) => m.token === token || m.likes.some((l) => l.token === token));
}

/** the language asked for in the address, if the event offers it; else the guest's own, else the event's main one */
const pickLang = (want: string | null, fallback: Lang, offered: Lang[] = DEFAULT_LANGS): Lang => {
  if (want && offered.includes(want as Lang)) return want as Lang;
  return offered.includes(fallback) ? fallback : (offered[0] ?? 'en');
};

/** `&demo=1` on a preview: the marketplace's live demo (FR-MKT-04), the sample event and never this browser's draft */
export const isDemo = (search: string) => new URLSearchParams(search).get('demo') === '1';

/**
 * Reads the address. Guest links: `?g=<token>` (`&lang=` to switch language). The studio's preview:
 * `?preview=1&fx=<function ids>&name=<guest name>&lang=` shows the host's draft; with `&demo=1` (the marketplace's
 * live demo) it shows the sample event instead. In the product the guest's link is `invite.<domain>/<event-slug>/<token>`
 * and the event comes from the server; the prototype reads the host's studio from this browser's storage
 * (`storage.ts`), and otherwise shows the sample event.
 */
export function resolveLink(search: string): LinkState {
  const found = findLink(search);
  // `&v=<variation>` shows another colour variation (the marketplace's demo and the checks)
  const v = new URLSearchParams(search).get('v');
  const s = found.kind === 'ok' && v ? { ...found, event: { ...found.event, variation: v } } : found;
  // after the link's lifetime: the thank-you for guests who took part, then the page about InvitationHub (FR-EXP-09)
  if (s.kind === 'ok' && currentTime(search) > linkClosesAt(s.event, inviteConfig.linkLifetimeHours)) {
    return { kind: 'ended', event: s.event, guest: s.guest, lang: s.lang, source: s.source, thanks: s.source !== 'preview' && tookPart(s.guest.token, s.event.id) };
  }
  return s;
}

function findLink(search: string): LinkState {
  const q = new URLSearchParams(search);
  const token = q.get('g');
  // the event's shared link (FR-INV-10): a general greeting, every function, the name asked at the reply
  const pub = q.get('p');
  if (pub) {
    const published = readJSON<Published | null>(KEYS.published, null);
    const event = published?.event.id === pub ? upgradeEvent(published.event) : SAMPLE_EVENT.id === pub ? SAMPLE_EVENT : null;
    const lang = pickLang(q.get('lang'), event?.langs[0] ?? 'en', event?.langs);
    if (!event) return { kind: 'unpublished', lang };
    if (event.privacy === 'links') return { kind: 'private', lang };
    if (event.privacy === 'passcode' && !passed(event.id)) return { kind: 'passcode', event, lang };
    const guest: Guest = { token: `public-${event.id}`, name: WORDS[lang].previewGuest, lang, events: event.events.map((e) => e.id), party: inviteConfig.publicParty };
    return { kind: 'ok', event, guest, lang, source: 'public', version: published?.version ?? null };
  }
  if (q.get('preview') === '1') {
    const event = isDemo(search) ? SAMPLE_EVENT : upgradeEvent(readJSON<EventData | null>(KEYS.draft, null) ?? SAMPLE_EVENT);
    const lang = pickLang(q.get('lang'), event.langs[0] ?? 'en', event.langs);
    const fx = q.get('fx');
    const name = q.get('name')?.trim() || WORDS[lang].previewGuest;
    const guest: Guest = { token: 'preview', name, lang, events: fx ? fx.split(',') : event.events.map((e) => e.id), party: 2 };
    return { kind: 'ok', event, guest, lang, source: 'preview', version: null };
  }
  const list = readJSON<StudioGuest[]>(KEYS.guests, []);
  const mine = token ? list.find((g) => g.token === token) : undefined;
  if (mine) {
    const pub = readJSON<Published | null>(KEYS.published, null);
    const event = pub ? upgradeEvent(pub.event) : null;
    const lang = pickLang(q.get('lang'), mine.lang, event?.langs);
    if (!pub || !event) return { kind: 'unpublished', lang };
    return { kind: 'ok', event, guest: mine, lang, source: 'studio', version: pub.version };
  }
  const was = token ? list.find((g) => g.revoked.includes(token)) : undefined;
  if (was) return { kind: 'revoked', lang: pickLang(q.get('lang'), was.lang, LANGS) };
  const guest = SAMPLE_GUESTS.find((g) => g.token === token) ?? SAMPLE_GUESTS[0]!;
  return { kind: 'ok', event: SAMPLE_EVENT, guest, lang: pickLang(q.get('lang'), guest.lang, SAMPLE_EVENT.langs), source: 'sample', version: null };
}

/** A reply as stored; replies kept before 2026-12-06 had one yes/no for every function. */
export function readReply(token: string, events: string[]): Reply | null {
  const r = readJSON<(Partial<Reply> & { coming?: boolean }) | null>(KEYS.reply(token), null);
  if (!r) return null;
  const answers: Record<string, Answer> = r.answers ?? Object.fromEntries(events.map((id) => [id, r.coming ? 'yes' : 'no'] as const));
  return { name: r.name ?? '', answers, party: r.party ?? 0, blessing: r.blessing ?? '', at: r.at ?? 0, consentThanks: !!r.consentThanks };
}

/** `{name}` placeholders filled from `vals` */
export const fill = (s: string, vals: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(vals[k] ?? ''));

export const locale = (lang: Lang) => LANG_INFO[lang]?.locale ?? 'en-IN';
/** the event's time zone (FR-EVT-01); the prototype's events are in India */
export const TZ = 'Asia/Kolkata';
export const TZ_OFFSET = '+05:30';
/** a date the host has not filled in yet (the studio's preview) prints as nothing instead of failing */
export const validDate = (iso: string) => !!iso && !Number.isNaN(new Date(iso).getTime());
export const fmtDate = (iso: string, lang: Lang) =>
  validDate(iso) ? new Intl.DateTimeFormat(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }).format(new Date(iso)) : '';
export const fmtDay = (iso: string, lang: Lang) =>
  validDate(iso) ? new Intl.DateTimeFormat(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ }).format(new Date(iso)) : '';
export const fmtTime = (iso: string, lang: Lang) =>
  validDate(iso) ? new Intl.DateTimeFormat(locale(lang), { hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(new Date(iso)) : '';
/** dd · mm · yyyy in the event's time zone */
export function fmtShort(iso: string): string {
  if (!validDate(iso)) return '';
  const p = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: TZ }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return `${g('day')} · ${g('month')} · ${g('year')}`;
}

/**
 * whether the visitor asked for less motion: the system's setting, or `?still=1` (the marketplace demo's "Reduce
 * motion" switch, FR-MKT-04)
 */
export const stillAsked = () => new URLSearchParams(window.location.search).get('still') === '1';
export const reducedMotion = () => stillAsked() || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** a map link is shown as a link only on an allowed map host (FR-CUST-11); anything else is plain text */
export function isMapLink(url: string, hosts: string[]): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && hosts.includes(u.hostname);
  } catch {
    return false;
  }
}
