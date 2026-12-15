import { useState } from 'react';
import { useLang } from '../i18n';
import { fill } from '../lib/text';

/* LOVE-11 (OD-36): "What every invitation does" — the six capabilities every invitation
   carries, and the guest-name greeting preview (type a name, the card greets them). The card
   repeats the typed name, so the field and its hint carry the meaning for assistive tech. */
export default function Capabilities() {
  const { c } = useLang();
  const d = c.capabilities;
  const [name, setName] = useState('');
  const guest = name.trim() || d.sampleName;
  return (
    <section id="capabilities" className="caps" aria-labelledby="caps-title">
      <div className="wrap wrap-7xl">
        <div className="band-head">
          <span className="pill-outline font-cinzel">{d.eyebrow}</span>
          <h2 id="caps-title" className="font-cormorant">{d.heading}</h2>
          <p className="font-poppins">{d.lead}</p>
        </div>
        <div className="caps-grid">
          <div className="caps-try">
            <label className="caps-field">
              <span className="caps-label font-cinzel">{d.tryLabel}</span>
              <input
                id="caps-name"
                className="caps-input font-poppins"
                type="text"
                autoComplete="off"
                autoCapitalize="words"
                spellCheck={false}
                maxLength={24}
                placeholder={d.sampleName}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-describedby="caps-hint"
              />
            </label>
            <p id="caps-hint" className="caps-hint font-poppins">{d.tryHint}</p>
            <div className="caps-card">
              <span className="caps-dear font-cormorant">{fill(d.dear, { name: guest })}</span>
              <span className="caps-inv font-cinzel">{d.invited}</span>
              <span className="caps-couple font-cormorant">{d.couple}</span>
              <span className="caps-rule" aria-hidden="true"><i /><b /><i /></span>
              <ul className="caps-fns">
                {d.functions.map((f) => (
                  <li key={f} className="caps-fn font-poppins">{f}</li>
                ))}
              </ul>
              <span className="caps-foot font-poppins">{fill(d.cardNote, { name: guest })}</span>
            </div>
          </div>
          <ol className="caps-list">
            {d.items.map((it, i) => (
              <li key={it.t} className="caps-item">
                <span className="caps-idx font-cormorant" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3 className="font-playfair">{it.t}</h3>
                  <p className="font-poppins">{it.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
