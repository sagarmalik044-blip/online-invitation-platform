import { useLang } from '../i18n';

export default function Shagun() {
  const { c } = useLang();
  const d = c.shagun;
  return (
    <section id="shagun" className="shagun" aria-labelledby="shagun-title">
      <div className="wrap wrap-5xl">
        <div className="band-head">
          <span className="pill-outline font-cinzel">{d.eyebrow}</span>
          <h2 id="shagun-title" className="font-cormorant">{d.heading}</h2>
          <p className="font-poppins">{d.lead}</p>
        </div>
        <div className="band-grid">
          {d.points.map((point) => (
            <article key={point.n} className="band-card">
              <span className="occasion-eyebrow font-cinzel">{point.n}</span>
              <h3 className="font-cormorant">{point.title}</h3>
              <p className="font-poppins">{point.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
