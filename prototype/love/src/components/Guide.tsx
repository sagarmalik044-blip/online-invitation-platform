import { useLang } from '../i18n';

/* LOVE-11 (OD-36): the detailed on-site guide. For each step a host can buy or use it answers
   what it is, where it comes from (which plan / template), how to get it, what the preview
   shows and what it changes. All copy lives in the content dictionaries (R-1); the eight
   steps and their five fields are the same shape in every language (checks.mjs F13/F14). */
const FIELD_ORDER = ['what', 'from', 'how', 'preview', 'impact'] as const;

export default function Guide() {
  const { c } = useLang();
  const d = c.guide;
  return (
    <section id="guide" className="guide" aria-labelledby="guide-title">
      <div className="wrap wrap-7xl">
        <div className="band-head">
          <span className="pill-outline font-cinzel">{d.eyebrow}</span>
          <h2 id="guide-title" className="font-cormorant">{d.heading}</h2>
          <p className="font-poppins">{d.lead}</p>
        </div>
        <ol className="guide-grid">
          {d.steps.map((s) => (
            <li key={s.n} className="guide-card">
              <div className="guide-card-head">
                <span className="guide-n font-cormorant" aria-hidden="true">{s.n}</span>
                <h3 className="font-playfair">{s.title}</h3>
              </div>
              <dl className="guide-rows">
                {FIELD_ORDER.map((k) => (
                  <div key={k} className="guide-row">
                    <dt className="font-cinzel">{d.fields[k]}</dt>
                    <dd className="font-poppins">{s[k]}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
        <p className="guide-note font-poppins">{d.note}</p>
      </div>
    </section>
  );
}
