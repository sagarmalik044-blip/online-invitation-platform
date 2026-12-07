import config from './config.json';

/**
 * The prototype's stand-in for the attribution tables (BR-20 to BR-24, FR-INF-05, FR-INF-06): a partner's link
 * records a click and the visitor's last touch; a sign-up and a purchase made while that touch is fresh are credited
 * to the partner's code, frozen at the order (BR-23). In the product this is server-side, against the session and,
 * after sign-up, the account; here it is this browser's storage, so it works on one device only. The partners'
 * realm keeps its own keys (`ihp.`), apart from the hosts' (FR-AUTH-08).
 */
export const PKEYS = {
  /** the partner signed up in this browser */
  partner: 'ihp.partner',
  /** whether that partner is logged in */
  session: 'ihp.session',
  /** the portal's own language */
  lang: 'ihp.lang',
  /** clicks on partners' links: code, when, visitor */
  clicks: 'ihp.clicks',
  /** sign-ups credited to a code */
  signups: 'ihp.signups',
  /** purchases credited to a code, frozen at the order */
  sales: 'ihp.sales',
  /** a random id for this browser, so unique visitors can be counted */
  visitor: 'ihp.visitor',
  /** the visitor's last partner touch (BR-21), read at sign-up and purchase */
  touch: 'ih.partnerTouch',
} as const;

export interface Partner {
  name: string;
  email: string;
  /** a password is never kept, even in the prototype: only whether one was chosen or a sign-in link asked for */
  signIn: 'password' | 'link';
  handles: { instagram: string; facebook: string; youtube: string; other: string[] };
  code: string;
  agreement: { version: string; at: number };
  at: number;
}
export interface Click {
  code: string;
  at: number;
  visitor: string;
}
export interface Credit {
  code: string;
  at: number;
  /** the buyer's email, kept only to check self-referral (BR-24) */
  email: string;
}
export interface Sale extends Credit {
  /** the product: a template (its marketplace slug) or a photo download */
  product: { kind: 'template' | 'photos'; slug: string };
  order: string;
  /** no commission: the buyer is the partner (BR-24) */
  self: boolean;
}

const read = <T>(k: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage full or blocked: the prototype carries on without it */
  }
};

export const readPartner = () => read<Partner | null>(PKEYS.partner, null);
export const savePartner = (p: Partner) => write(PKEYS.partner, p);
export const readClicks = () => read<Click[]>(PKEYS.clicks, []);
export const readSignups = () => read<Credit[]>(PKEYS.signups, []);
export const readSales = () => read<Sale[]>(PKEYS.sales, []);

/** a code as written in a link: letters and digits only, upper case */
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);

function visitor(): string {
  let v = read<string>(PKEYS.visitor, '');
  if (!v) {
    v = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
    write(PKEYS.visitor, v);
  }
  return v;
}

/** a visit through a partner's link (`/r/<code>`): the click, and this visitor's last touch (BR-21) */
export function recordClick(code: string) {
  const c = cleanCode(code);
  if (!c) return;
  const at = Date.now();
  write(PKEYS.clicks, [...readClicks(), { code: c, at, visitor: visitor() }]);
  write(PKEYS.touch, { code: c, at });
}

/** the partner code this visitor came through, if its window (BR-20) has not passed */
export function currentTouch(now = Date.now()): string | null {
  const t = read<{ code: string; at: number } | null>(PKEYS.touch, null);
  if (!t || now - t.at > config.attributionDays * 24 * 3600 * 1000) return null;
  return t.code;
}

/** a host signs up or in while a partner's touch is fresh: the sign-up is credited to the partner (FR-INF-06) */
export function creditSignup(email: string) {
  const code = currentTouch();
  if (!code) return;
  const list = readSignups();
  if (list.some((s) => s.code === code && s.email === email)) return;
  write(PKEYS.signups, [...list, { code, at: Date.now(), email }]);
}

/**
 * A purchase while a partner's touch is fresh: credited to the partner, frozen at the order (BR-23). No commission
 * when the buyer is the partner (BR-24).
 */
export function creditSale(email: string, product: Sale['product'], order: string) {
  const code = currentTouch();
  if (!code) return;
  const p = readPartner();
  const self = !!p && p.code === code && p.email.toLowerCase() === email.toLowerCase();
  write(PKEYS.sales, [...readSales(), { code, at: Date.now(), email, product, order, self }]);
}

/** a commission's state: none (self-referral), pending until the refund window passes, then approved (BR-30) */
export function saleState(s: Sale, now = Date.now()): 'none' | 'pending' | 'approved' {
  if (s.self) return 'none';
  return now - s.at >= config.refundWindowDays * 24 * 3600 * 1000 ? 'approved' : 'pending';
}
