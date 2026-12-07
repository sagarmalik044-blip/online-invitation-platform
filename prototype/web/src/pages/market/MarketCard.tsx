import type { CSSProperties } from 'react';
import { config, fill, useLang, type Content } from '../../app/i18n';
import { TLink } from '../../components/TLink';
import { Monogram } from '../../components/Logo';
import { MotifSvg, type Motif } from '../../art/Motifs';
import { paperTex } from '../../sections/Featured';
import type { CardCopy } from '../../components/PhoneScreen';
import type { Item, Palette } from './catalogue';
import { useMarketWords, type MarketWords } from './words';

type SlugKey = keyof MarketWords['catalogue']['items'];
type OccKey = keyof Content['templates'];
type FormatKey = keyof MarketWords['catalogue']['formats'];

export const itemWords = (m: MarketWords, it: Item) => m.catalogue.items[it.slug as SlugKey];
export const occasionName = (c: Content, occ: string) => c.templates[occ as OccKey]?.name ?? occ;
export const formatName = (m: MarketWords, f: string) => m.catalogue.formats[f as FormatKey] ?? f;
export const detailPath = (to: (p: string) => string, slug: string) => to(`${config.routes.templates}/${slug}`);

/**
 * The invitation words a design shows for its occasion, in a given language (Home's cards, then the templates
 * pages' own); used by a template's preview and the Playground.
 */
export function cardFor(k: Content, mk: MarketWords, occ: string): CardCopy {
  if (occ === 'wedding') return k.story.card;
  const cap = (k.capCards as unknown as Record<string, CardCopy | undefined>)[occ];
  if (cap) return cap;
  return (mk.catalogue.cards as unknown as Record<string, CardCopy | undefined>)[occ] ?? k.story.card;
}

/**
 * The printed card of a design (the same card stock, foil rule, motif and type as Home's featured preview), in one
 * of the design's palettes. Decorative: the words beside it carry the meaning.
 */
export function Poster({ item, palette, name, invite, big = false }: { item: Item; palette: Palette; name: string; invite: string; big?: boolean }) {
  const [bg, foil, ink] = palette;
  return (
    <span
      className={`pc mk-poster${big ? ' mk-poster--big' : ''}`}
      aria-hidden="true"
      style={{ '--pc-bg': bg, '--pc-foil': foil, '--pc-ink': ink, '--pc-tex': paperTex() } as CSSProperties}
    >
      <span className="pc-paper">
        <span className="pc-mono">
          <Monogram size={big ? 28 : 22} />
        </span>
        <MotifSvg motif={item.motif as Motif} className="pc-motif" size={150} />
        <span className="pc-invite">{invite}</span>
        <span className="pc-name">{name}</span>
      </span>
    </span>
  );
}

/**
 * One design in a list: its printed card (a finished template with a live demo shows its own art instead), occasion,
 * formats beyond 2D, name, line, languages and the price note.
 */
export function MarketCard({ item }: { item: Item }) {
  const { c, to } = useLang();
  const m = useMarketWords();
  const w = itemWords(m, item);
  const n = item.languages.length;
  const extra = item.formats.filter((f) => f !== '2d');
  return (
    <TLink to={detailPath(to, item.slug)} className="mk-card">
      <span className="mk-art">
        {item.demo ? (
          <img className="mk-cover" src={item.demo.cover} alt="" loading="lazy" decoding="async" />
        ) : (
          <Poster item={item} palette={item.palette as Palette} name={w.name} invite={c.featured.cardInvite} />
        )}
      </span>
      <span className="mk-meta">
        <span>{occasionName(c, item.occasion)}</span>
        {(extra.length > 0 || item.demo) && (
          <span className="mk-fmt">
            {item.demo && <b className="mk-live">{m.market.live}</b>}
            {extra.map((f) => (
              <b key={f}>{formatName(m, f)}</b>
            ))}
          </span>
        )}
      </span>
      <span className="mk-name">{w.name}</span>
      <span className="mk-line">{w.line}</span>
      <span className="mk-foot">
        <span>{n === 1 ? m.market.languagesOne : fill(m.market.languagesCount, { n: String(n) })}</span>
        <span className="mk-price">{c.featured.priceNote}</span>
      </span>
    </TLink>
  );
}
