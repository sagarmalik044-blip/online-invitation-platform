import { useLang } from '../i18n';

export default function Languages() {
  const { c } = useLang();
  const d = c.languages;
  return (
    <section id="languages" className="languages" aria-labelledby="languages-title">
      <div className="wrap wrap-5xl">
        <div className="band-head">
          <span className="pill-outline font-cinzel">{d.eyebrow}</span>
          <h2 id="languages-title" className="font-cormorant">{d.heading}</h2>
          <p className="font-poppins">{d.lead}</p>
        </div>
        <div className="lang-row">
          {d.names.map((name) => (
            <span key={name} className="chip lang-chip font-poppins">{name}</span>
          ))}
        </div>
        <p className="lang-note font-poppins">{d.note}</p>
      </div>
    </section>
  );
}
