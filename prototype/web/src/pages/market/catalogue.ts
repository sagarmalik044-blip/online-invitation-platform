import data from '../../data/catalogue.json';
import { config } from '../../app/i18n';

/** A design in the placeholder catalogue (data/catalogue.json; its words are in content `catalogue.items`). */
export type Item = (typeof data.items)[number];
/** paper, foil, ink */
export type Palette = [string, string, string];

export const ITEMS: Item[] = data.items;
export const STYLES: string[] = data.styles;
export const FORMATS: string[] = data.formats;
export const SECTIONS: string[] = data.sections;
/** the launch languages with their own names (config `languages`) */
export const LANGS = config.languages.map((l) => ({ code: l.code, name: l.endonym }));
export const bySlug = (slug: string | undefined) => ITEMS.find((i) => i.slug === slug);
export const paletteOf = (it: Item, i = 0) => (it.variations[i] ?? it.palette) as Palette;

/** The list filters, kept in the address (FR-MKT-03: combinable and shareable). */
export const LISTS = ['occasion', 'language', 'style', 'format'] as const;
export type ListKey = (typeof LISTS)[number];
export interface Query {
  q: string;
  occasion: string[];
  language: string[];
  style: string[];
  format: string[];
  sort: string;
}

const TP = config.templatesPage;

export function parseQuery(search: string): Query {
  const p = new URLSearchParams(search);
  const list = (k: string) =>
    (p.get(k) ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  const sort = p.get('sort') ?? '';
  return {
    q: p.get('q') ?? '',
    occasion: list('occasion'),
    language: list('language'),
    style: list('style'),
    format: list('format'),
    sort: TP.sort.includes(sort) ? sort : (TP.sort[0] ?? 'featured'),
  };
}

export function queryString(q: Query): string {
  const p = new URLSearchParams();
  if (q.q.trim()) p.set('q', q.q.trim());
  for (const k of LISTS) if (q[k].length) p.set(k, q[k].join(','));
  if (q.sort !== TP.sort[0]) p.set('sort', q.sort);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/**
 * Within one group, any chosen occasion or style matches (they exclude each other); chosen languages and formats
 * must all be offered by the design (a host who needs Hindi and Tamil wants both).
 */
export function filterMatch(it: Item, q: Query): boolean {
  return (
    (!q.occasion.length || q.occasion.includes(it.occasion)) &&
    (!q.style.length || q.style.includes(it.style)) &&
    q.language.every((l) => it.languages.includes(l)) &&
    q.format.every((f) => it.formats.includes(f))
  );
}

// ---------------------------------------------------------------- search with typo tolerance (FR-MKT-02)
const norm = (s: string) => s.toLocaleLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
/** words of a text: letters with their vowel signs (Devanagari matras are marks) and digits */
export const tokens = (s: string) => norm(s).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/** Damerau-Levenshtein distance (adjacent swaps count once), stopping once every cell of a row is over `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    const row: number[] = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      if (i === 0) {
        row.push(j);
        continue;
      }
      const prev = rows[i - 1]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, rows[i - 2]![j - 2]! + 1);
      row.push(v);
      best = Math.min(best, v);
    }
    rows.push(row);
    if (i > 0 && best > max) return max + 1;
  }
  return rows[a.length]![b.length]!;
}

/**
 * Every word of the query must match a word of the design: as the start of a word, or within `typos` edits of the
 * word or of its start ("weding" finds wedding); one more edit for words of eight letters or more.
 */
export function searchMatch(words: string[], query: string, typos: number): boolean {
  const qs = tokens(query);
  if (!qs.length) return true;
  return qs.every((t) => {
    const max = typos + (t.length >= 8 ? 1 : 0);
    return words.some(
      (w) =>
        w.startsWith(t) ||
        (t.length >= 4 && (distance(w, t, max) <= max || (w.length > t.length && distance(w.slice(0, t.length), t, max) <= max))),
    );
  });
}
