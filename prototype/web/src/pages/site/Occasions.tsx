import { useParams } from 'react-router';
import { config, fill, useLang, type Content } from '../../app/i18n';
import { useSurface } from '../../theme/useSurface';
import { TLink } from '../../components/TLink';
import { Arrow } from '../../components/Arrow';
import { ITEMS, paletteOf } from '../market/catalogue';
import { MarketCard, Poster, itemWords } from '../market/MarketCard';
import { useMarketWords } from '../market/words';
import { Band, Hero, Page } from './Shell';
import { useSiteWords } from './words';

type OccKey = keyof Content['templates'];
type LeadKey = keyof ReturnType<typeof useSiteWords>['occasion']['leads'];

const designsOf = (occ: string) => ITEMS.filter((it) => it.occasion === occ);

/** "{n} designs" in the page's language */
function useCount() {
  const w = useSiteWords().occasion;
  return (n: number) => (n === 1 ? w.countOne : fill(w.count, { n: String(n) }));
}

/**
 * The occasions (E07): one tile per occasion that has designs, each with the printed card of its first design,
 * its line and how many designs it has, leading to the occasion's own page.
 */
export function OccasionsIndex() {
  const w = useSiteWords().occasion;
  const { c, to } = useLang();
  const m = useMarketWords();
  const count = useCount();
  const surface = useSurface('occasionsPage');
  const occasions = (Object.keys(c.templates) as OccKey[]).filter((o) => designsOf(o).length > 0);
  return (
    <Page>
      <Hero role="occasionsPage" eyebrow={w.indexEyebrow} title={w.indexTitle} lead={w.indexLead} />
      <Band id="occasion-list" surface={surface} className="sp-band--flush">
        <ul className="sp-occ-grid" data-rv="items">
          {occasions.map((o) => {
            const first = designsOf(o)[0]!;
            return (
              <li key={o}>
                <TLink to={to(`${config.routes.occasions}/${o}`)} className="sp-occ">
                  <span className="mk-art">
                    {first.demo ? (
                      <img className="mk-cover" src={first.demo.cover} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <Poster item={first} palette={paletteOf(first)} name={itemWords(m, first).name} invite={c.featured.cardInvite} />
                    )}
                  </span>
                  <span className="sp-occ-name">{c.templates[o].name}</span>
                  <span className="sp-occ-line">{c.templates[o].line}</span>
                  <span className="sp-occ-count">{count(designsOf(o).length)}</span>
                </TLink>
              </li>
            );
          })}
        </ul>
      </Band>
    </Page>
  );
}

/** The route element of one occasion's page. */
export function OccasionRoute() {
  const { occasion } = useParams();
  const { c } = useLang();
  const known = !!occasion && occasion in c.templates && designsOf(occasion).length > 0;
  return known ? <Occasion key={occasion} occ={occasion as OccKey} /> : <Missing />;
}

/**
 * One occasion (E07): its name and line, its designs as on the templates list, and a link to the full list with
 * this occasion's filter set, where search and the other filters work.
 */
function Occasion({ occ }: { occ: OccKey }) {
  const w = useSiteWords().occasion;
  const { c, to } = useLang();
  const count = useCount();
  const surface = useSurface('occasionsPage');
  const items = designsOf(occ);
  const name = c.templates[occ].name;
  return (
    <Page>
      <Hero role="occasionsPage" eyebrow={w.eyebrow} title={name} lead={w.leads[occ as LeadKey] ?? c.templates[occ].line}>
        <p className="sp-count">{count(items.length)}</p>
      </Hero>
      <Band id="occasion-designs" surface={surface} className="sp-band--flush">
        <ul className="mk-grid" data-rv="items">
          {items.map((it) => (
            <li key={it.slug} data-slug={it.slug}>
              <MarketCard item={it} />
            </li>
          ))}
        </ul>
        <p className="sp-all" data-rv="fade">
          <TLink to={`${to(config.routes.templates)}?occasion=${occ}`} className="arrow-link">
            <span className="arrow">
              <Arrow />
            </span>
            <span className="label">{fill(w.all, { occasion: name })}</span>
          </TLink>
        </p>
      </Band>
    </Page>
  );
}

function Missing() {
  const w = useSiteWords().occasion;
  const { c, to } = useLang();
  return (
    <Page>
      <Hero role="occasionsPage" eyebrow={w.indexEyebrow} title={w.missingTitle}>
        <div className="sp-actions">
          <TLink to={to(config.routes.occasions)} className="pill pill-gold pill-lg">
            <span>{c.nav.occasions}</span>
            <Arrow size={15} />
          </TLink>
          <TLink to={to(config.routes.templates)} className="pill pill-ghost pill-lg">
            <span>{w.missingBack}</span>
            <Arrow size={15} />
          </TLink>
        </div>
      </Hero>
    </Page>
  );
}
