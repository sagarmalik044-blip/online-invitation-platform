import { useRef, useState, type CSSProperties } from 'react';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';
import { Monogram } from '../components/Logo';

const CZ = config.home.customise;
type SwatchId = keyof ReturnType<typeof useLang>['c']['customise']['swatches'];

/**
 * Customisation preview (E01; spec homepage row 6, WIREFRAMES §1 item 6): a small editor (names, date, venue and
 * colour swatches) beside a printed card that follows it. The card's colours are registered custom properties
 * (`@property` in home.css), so a swatch change tweens them over `tweenMs`; on the static tier it swaps at once.
 * The fields start with the language's sample words; what the visitor types stays when the language changes.
 * The card repeats the fields, so it is hidden from assistive technology.
 */
export function Customise() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('customise');
  const k = c.customise;
  const [names, setNames] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [venue, setVenue] = useState<string | null>(null);
  const [sw, setSw] = useState<string>(CZ.start);
  useReveals(root, tier, lang);
  const pal = CZ.swatches.find((s) => s.id === sw) ?? CZ.swatches[0]!;
  const show = (v: string | null, sample: string) => (v ?? '').trim() || sample;

  return (
    <section
      ref={root}
      id="customise"
      className="section cz"
      data-surface={surface}
      aria-labelledby="cz-title"
      style={{ '--cz-ms': `${tier === 'static' ? 0 : CZ.tweenMs}ms` } as CSSProperties}
    >
      <div className="container cz-grid">
        <div className="cz-edit">
          <p className="t-eyebrow sec-eyebrow" data-rv="fade">
            <span className="sec-rule" aria-hidden="true" />
            {k.eyebrow}
          </p>
          <h2 id="cz-title" className="cz-title t-display" data-rv="fade">
            {k.title}
          </h2>
          <div className="cz-form" data-rv="fade">
            <label className="cz-field">
              <span className="cz-label">{k.names}</span>
              <input className="cz-input" type="text" maxLength={40} autoComplete="off" value={names ?? k.namesValue} onChange={(e) => setNames(e.target.value)} />
            </label>
            <label className="cz-field">
              <span className="cz-label">{k.date}</span>
              <input className="cz-input" type="text" maxLength={40} autoComplete="off" value={date ?? k.dateValue} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="cz-field">
              <span className="cz-label">{k.venue}</span>
              <input className="cz-input" type="text" maxLength={48} autoComplete="off" value={venue ?? k.venueValue} onChange={(e) => setVenue(e.target.value)} />
            </label>
            <fieldset className="cz-swatches">
              <legend className="cz-label">{k.colours}</legend>
              <div className="cz-sw-row">
                {CZ.swatches.map((s) => (
                  <label key={s.id} className="cz-sw" style={{ '--sw-bg': s.bg, '--sw-foil': s.foil } as CSSProperties}>
                    <input type="radio" name="cz-colour" value={s.id} checked={sw === s.id} onChange={() => setSw(s.id)} />
                    <span className="cz-sw-dot" aria-hidden="true" />
                    <span className="sr-only">{k.swatches[s.id as SwatchId]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <p className="cz-note" data-rv="fade">
            {k.note}
          </p>
        </div>
        <div className="cz-stage" aria-hidden="true">
          <div className="cz-card" style={{ '--cz-bg': pal.bg, '--cz-foil': pal.foil, '--cz-ink': pal.ink } as CSSProperties}>
            <div className="cz-paper">
              <span className="cz-mono">
                <Monogram size={28} />
              </span>
              <svg className="cz-orn" viewBox="0 0 120 64" width="120" height="64">
                <circle cx="48" cy="34" r="22" fill="none" stroke="var(--cz-foil)" strokeWidth="3" />
                <circle cx="72" cy="34" r="22" fill="none" stroke="var(--cz-foil)" strokeWidth="3" />
                <path d="M60 4l4 6-4 4-4-4z" fill="var(--cz-foil)" />
              </svg>
              <span className="cz-together">{k.together}</span>
              <span className="cz-names">{show(names, k.namesValue)}</span>
              <span className="cz-request">{k.request}</span>
              <span className="cz-rule">
                <i />
                <b />
                <i />
              </span>
              <span className="cz-date">{show(date, k.dateValue)}</span>
              <span className="cz-venue">{show(venue, k.venueValue)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
