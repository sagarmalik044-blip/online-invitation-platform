import { useRef, useState, type CSSProperties } from 'react';
import { config, useLang, type Content } from '../../app/i18n';
import { useTier } from '../../app/useTier';
import { TLink } from '../../components/TLink';
import { Arrow } from '../../components/Arrow';
import { CssPhone } from '../../sections/StoryBoards';
import { cardFor } from '../market/MarketCard';
import { useMarketWords } from '../market/words';
import { Hero, Page, useFitPhone } from './Shell';
import { useSiteWords } from './words';

const CZ = config.home.customise;
type OccKey = keyof Content['templates'];
type SwatchId = keyof Content['customise']['swatches'];

/**
 * Playground (E04): a guest's name, an occasion and the colours, and the invitation's first screen on a phone
 * follows at once: it greets the name and shows the occasion's sample card in the chosen colours (the swatches of
 * Home's customisation preview, config `home.customise`). The phone repeats the fields, so it is hidden from
 * assistive technology; nothing is stored. Reduced motion or the static tier: the phone's screen holds still.
 */
export function Playground() {
  const w = useSiteWords().playground;
  const { c, to } = useLang();
  const { tier } = useTier();
  const mk = useMarketWords();
  const occasions = Object.keys(c.templates) as OccKey[];
  const [name, setName] = useState('');
  const [occ, setOcc] = useState<OccKey>(occasions[0] ?? 'wedding');
  const [sw, setSw] = useState(CZ.start);
  const stage = useRef<HTMLDivElement>(null);
  const pal = CZ.swatches.find((s) => s.id === sw) ?? CZ.swatches[0]!;
  const card = cardFor(c, mk, occ);
  const guest = name.trim() || c.story.guest;
  const still = tier === 'static' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // the phone's invitation reads the brand tokens: the swatch's stock, foil and ink
  const vars = {
    '--brand-pearl': pal.bg,
    '--brand-ink': pal.ink,
    '--brand-wine': pal.ink,
    '--brand-gold': pal.foil,
    '--brand-gold-deep': pal.foil,
    '--brand-gold-ink': `color-mix(in srgb, ${pal.foil} 55%, ${pal.ink})`,
  } as CSSProperties;

  // the phone is scaled to fit its stage, as on a template's page
  useFitPhone(stage);

  return (
    <Page>
      <Hero role="playgroundPage" eyebrow={w.eyebrow} title={w.title} lead={w.lead} wide>
        <div className="pg-grid">
          <div className="pg-edit">
            <div className="sp-field">
              <label className="sp-field-l">
                <span className="cz-label">{w.nameLabel}</span>
                <input
                  id="pg-name"
                  className="cz-input"
                  type="text"
                  maxLength={40}
                  autoComplete="off"
                  value={name}
                  placeholder={c.story.guest}
                  onChange={(e) => setName(e.target.value)}
                  aria-describedby="pg-name-hint"
                />
              </label>
              <p id="pg-name-hint" className="sp-muted">
                {w.nameHint}
              </p>
            </div>
            <fieldset className="sp-set">
              <legend className="cz-label">{w.occasionLabel}</legend>
              <div className="caps-occ-row">
                {occasions.map((o) => (
                  <label key={o} className="caps-occ-opt">
                    <input type="radio" name="pg-occasion" value={o} checked={occ === o} onChange={() => setOcc(o)} />
                    <span>{c.templates[o].name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="cz-swatches">
              <legend className="cz-label">{w.colourLabel}</legend>
              <div className="cz-sw-row">
                {CZ.swatches.map((s) => (
                  <label key={s.id} className="cz-sw" style={{ '--sw-bg': s.bg, '--sw-foil': s.foil } as CSSProperties}>
                    <input type="radio" name="pg-colour" value={s.id} checked={sw === s.id} onChange={() => setSw(s.id)} />
                    <span className="cz-sw-dot" aria-hidden="true" />
                    <span className="sr-only">{c.customise.swatches[s.id as SwatchId]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="sp-muted pg-note">{w.note}</p>
            <TLink to={to(`${config.routes.occasions}/${occ}`)} className="pill pill-gold pill-lg">
              <span>{w.cta}</span>
              <Arrow size={15} />
            </TLink>
          </div>
          <div ref={stage} className={`td-stage td-stage--phone pg-stage${still ? ' td-is-still' : ''}`} aria-hidden="true" style={vars} data-pg-colour={sw} data-pg-occasion={occ}>
            <div className="td-phone">
              <CssPhone state="open" guest={guest} card={card} />
            </div>
          </div>
        </div>
      </Hero>
    </Page>
  );
}
