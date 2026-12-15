import { useState, type CSSProperties } from 'react';
import { useLang } from '../i18n';

/* LOVE-11 (OD-36): "Make it yours" — a small preview of the studio: names, date, venue and
   five colour palettes beside a card that follows them. The palette colours are design
   geometry (like the hero sticker placement) and the names come from the dictionary; the
   card repeats the fields, so it is hidden from assistive technology. */
const PALETTE = [
  { bg: '#f6efe4', foil: '#a8761e', ink: '#2a0718' },
  { bg: '#2a0718', foil: '#ff8a5c', ink: '#fff1e6' },
  { bg: '#021440', foil: '#f3bf07', ink: '#fff6ea' },
  { bg: '#0f3236', foil: '#bef188', ink: '#f4ffea' },
  { bg: '#3f0d37', foil: '#ecbd77', ink: '#fff2e2' },
];

export default function Customise() {
  const { c } = useLang();
  const d = c.customise;
  const [names, setNames] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [venue, setVenue] = useState<string | null>(null);
  const [sw, setSw] = useState(0);
  const pal = PALETTE[sw] ?? PALETTE[0]!;
  const show = (v: string | null, sample: string) => (v ?? '').trim() || sample;
  return (
    <section id="customise" className="cz" aria-labelledby="cz-title">
      <div className="wrap wrap-6xl cz-grid">
        <div className="cz-edit">
          <span className="pill-outline font-cinzel">{d.eyebrow}</span>
          <h2 id="cz-title" className="cz-title font-cormorant">{d.heading}</h2>
          <p className="cz-lead font-poppins">{d.lead}</p>
          <div className="cz-form">
            <label className="cz-field">
              <span className="cz-label font-cinzel">{d.names}</span>
              <input className="cz-input font-poppins" type="text" maxLength={40} autoComplete="off" value={names ?? d.namesValue} onChange={(e) => setNames(e.target.value)} />
            </label>
            <label className="cz-field">
              <span className="cz-label font-cinzel">{d.date}</span>
              <input className="cz-input font-poppins" type="text" maxLength={40} autoComplete="off" value={date ?? d.dateValue} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="cz-field">
              <span className="cz-label font-cinzel">{d.venue}</span>
              <input className="cz-input font-poppins" type="text" maxLength={48} autoComplete="off" value={venue ?? d.venueValue} onChange={(e) => setVenue(e.target.value)} />
            </label>
            <fieldset className="cz-swatches">
              <legend className="cz-label font-cinzel">{d.colours}</legend>
              <div className="cz-sw-row">
                {PALETTE.map((p, i) => (
                  <label key={p.bg} className="cz-sw" style={{ '--sw-bg': p.bg, '--sw-foil': p.foil } as CSSProperties}>
                    <input type="radio" name="cz-colour" value={i} checked={sw === i} onChange={() => setSw(i)} />
                    <span className="cz-sw-dot" aria-hidden="true" />
                    <span className="sr-only">{d.swatches[i] ?? ''}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <p className="cz-note font-poppins">{d.note}</p>
        </div>
        <div className="cz-stage" aria-hidden="true">
          <div className="cz-card" style={{ '--cz-bg': pal.bg, '--cz-foil': pal.foil, '--cz-ink': pal.ink } as CSSProperties}>
            <div className="cz-paper">
              <span className="cz-together font-cinzel">{d.together}</span>
              <span className="cz-names font-cormorant">{show(names, d.namesValue)}</span>
              <span className="cz-request font-poppins">{d.request}</span>
              <span className="cz-rule"><i /><b /><i /></span>
              <span className="cz-date font-poppins">{show(date, d.dateValue)}</span>
              <span className="cz-venue font-poppins">{show(venue, d.venueValue)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
