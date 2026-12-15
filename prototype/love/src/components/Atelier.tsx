import { useLang } from '../i18n';

export default function Atelier() {
  const { c } = useLang();
  const d = c.atelier;
  return (
    <section id="atelier" className="atelier" aria-labelledby="atelier-title">
      <div className="wrap atelier-card">
        <div className="atelier-head">
          <span className="font-cinzel">{d.eyebrow}</span>
          <span className="font-montserrat">{d.right}</span>
        </div>
        <h2 id="atelier-title" className="font-playfair">{d.heading}</h2>
        <p className="atelier-lead font-poppins">{d.lead}</p>
        <ol className="atelier-stops">
          {d.stops.map((s) => (
            <li key={s.n}>
              <span className="atelier-n font-cormorant">{s.n}</span>
              <div>
                <h3 className="font-cinzel">{s.title}</h3>
                <p className="font-poppins">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <a className="atelier-cta" href="#plans">
          <span className="font-vibes">{d.cta}</span>
        </a>
      </div>
    </section>
  );
}
