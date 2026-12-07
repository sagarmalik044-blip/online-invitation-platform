/**
 * The staff console's records in this browser (B10 prototype; the product keeps them on the server, versioned and
 * audited). Every change goes through `act`, which writes an audit row (who, what, when, before, after, why; UJ-10
 * step 5, UJ-16 step 5). Keys of their own (`iha.*`), apart from the hosts' and the partners' (FR-AUTH-08).
 */
import config from './config.json';
import sample from './sample.json';
import site from '../../config/site.config.json';

export const AKEYS = { state: 'iha.state', as: 'iha.as', lang: 'iha.lang' } as const;

export type Role = 'admin' | 'support' | 'finance';
export type AuditRow = { at: number; who: string; action: string; target: string; before: string; after: string; why: string };

export type TplStage = 'draft' | 'blocked' | 'validated' | 'qaFailed' | 'qaPassed' | 'review' | 'approved' | 'canary' | 'published' | 'superseded' | 'hidden';
export type TplVersion = { v: string; stage: TplStage; uploader: string; licences: Record<string, string>; qaFixed: boolean; approver: string; at: number };
export type TplState = { versions: TplVersion[] };

export type PriceVersion = { n: number; base: number; sale: number | null; from: number; why: string; by: string; at: number };
export type OfferType = 'pct' | 'flat' | 'first' | 'flash' | 'limited';
export type Offer = { id: string; slug: string; type: OfferType; value: number; end: number | null; cap: number | null; code: string; by: string; at: number; state: 'live' | 'off' };
export type ApprovalKind = 'price' | 'offer' | 'gateway' | 'refund';
export type Approval = {
  id: string;
  kind: ApprovalKind;
  by: string;
  at: number;
  target: string;
  state: 'pending' | 'approved' | 'rejected';
  decidedBy: string;
  price?: Omit<PriceVersion, 'n'> & { slug: string };
  offer?: Offer;
  gateway?: { method: string; to: string };
  refund?: { email: string; ref: string };
};
export type FlagVersion = { on: boolean; pct: number; by: string; at: number; why: string };
export type Flag = { key: string; kind: 'release' | 'kill'; owner: string; note: string; versions: FlagVersion[] };
export type CaseStatus = 'open' | 'watch' | 'cleared' | 'stopped';
export type CaseState = { status: CaseStatus; notes: { by: string; at: number; text: string }[]; stoppedAt: number };
export type Provider = { id: string; name: string; state: string; success?: number; latencyS?: number; webhook?: string; needsQuote?: boolean };
export type GwState = { providers: Provider[]; methods: Record<string, string>; auto: boolean; kills: { id: string; by: string; at: number; reviewedBy: string }[]; log: { at: number; text: string; v: Record<string, string> }[] };
export type OrderState = Record<string, string>;

export type AdminState = {
  templates: Record<string, TplState>;
  prices: Record<string, PriceVersion[]>;
  offers: Offer[];
  approvals: Approval[];
  flags: Flag[];
  cases: Record<string, CaseState>;
  gateways: GwState;
  orders: OrderState;
  audit: AuditRow[];
};

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** the console as it starts: the site's own feature switches as flags (they are on in the build), the sample cases and gateways */
export function freshState(): AdminState {
  const features = Object.entries(site.features).filter(([k, v]) => !k.startsWith('_') && typeof v === 'boolean') as [string, boolean][];
  return {
    templates: {},
    prices: {},
    offers: [],
    approvals: [],
    flags: features.map(([key, on]) => ({ key, kind: 'release', owner: 'admin1', note: '', versions: [{ on, pct: on ? 100 : 0, by: 'build', at: 0, why: '' }] })),
    cases: Object.fromEntries(sample.cases.map((c) => [c.id, { status: 'open' as CaseStatus, notes: [], stoppedAt: 0 }])),
    gateways: { providers: clone(sample.gateways.providers) as Provider[], methods: clone(sample.gateways.methods) as Record<string, string>, auto: true, kills: [], log: [] },
    orders: {},
    audit: [],
  };
}

export function loadState(): AdminState {
  try {
    const raw = localStorage.getItem(AKEYS.state);
    if (raw) return { ...freshState(), ...(JSON.parse(raw) as Partial<AdminState>) };
  } catch {
    /* unreadable: start again */
  }
  return freshState();
}

export function saveState(s: AdminState) {
  try {
    localStorage.setItem(AKEYS.state, JSON.stringify(s));
  } catch {
    /* blocked storage: the records last this page only */
  }
}

/** a change with its audit row; returns the new state */
export function act(s: AdminState, who: string, action: string, target: string, change: (n: AdminState) => void, before = '', after = '', why = ''): AdminState {
  const n = clone(s);
  change(n);
  n.audit.unshift({ at: Date.now(), who, action, target, before, after, why });
  saveState(n);
  return n;
}

export const roleOf = (id: string): Role => (config.staff.find((x) => x.id === id)?.role ?? 'support') as Role;
export const uid = (p: string) => `${p}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0')}`;

/** the price a buyer pays under a version */
export const priceOf = (v: Pick<PriceVersion, 'base' | 'sale'>) => (v.sale ?? v.base);

/**
 * The strike-through reference (BR-101): the lowest real price charged in the `strikeDays` before the current version
 * started; shown only when the current price is lower. Computed here, never typed.
 */
export function strikeThrough(versions: PriceVersion[]): number | null {
  const cur = versions[versions.length - 1];
  if (!cur) return null;
  const since = cur.from - config.strikeDays * 86400000;
  const earlier = versions.slice(0, -1).filter((_v, i, all) => {
    const end = all[i + 1]?.from ?? cur.from;
    return end > since;
  });
  if (!earlier.length) return null;
  const low = Math.min(...earlier.map(priceOf));
  return low > priceOf(cur) ? low : null;
}

/** a discount as a share of the base price, in % */
export const discountPct = (base: number, sale: number | null) => (sale === null || base <= 0 ? 0 : ((base - sale) / base) * 100);

/** a value safe to open in a spreadsheet (a leading = + - @ is not a formula) */
export const csvCell = (v: string) => {
  const t = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
