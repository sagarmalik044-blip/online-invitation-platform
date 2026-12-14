import site from '../content/site.json';

const d = site.comparison;

export default function Comparison() {
  return (
    <section id="comparison" className="comparison" aria-labelledby="comparison-title">
      <div className="wrap wrap-5xl">
        <div className="comparison-head">
          <span className="pill-outline font-cinzel">{d.eyebrow}</span>
          <h2 id="comparison-title" className="font-cormorant">{d.heading}</h2>
          <p className="font-poppins">{d.lead}</p>
        </div>

        <div className="compare-table" role="table" aria-label="Printed card compared with an InvitationHub link">
          <div className="compare-row compare-head" role="row">
            <span role="columnheader" className="font-cinzel">Feature</span>
            <span role="columnheader" className="font-cinzel compare-us">{d.link}</span>
            <span role="columnheader" className="font-cinzel">{d.paper}</span>
          </div>
          {d.rows.map(([feature, paper, link]) => (
            <div className="compare-row" role="row" key={feature}>
              <span role="cell" className="compare-feature font-playfair">{feature}</span>
              <span role="cell" className="compare-us font-poppins"><i className="tick" aria-hidden="true">✓</i>{link}</span>
              <span role="cell" className="compare-paper font-poppins"><i className="cross" aria-hidden="true">✕</i>{paper}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="wrap wrap-7xl occasions">
        <h2 className="font-cormorant">{d.occasionHeading}</h2>
        <p className="font-poppins occasions-lead">{d.occasionLead}</p>
        <div className="occasion-grid">
          {d.occasions.map((o) => (
            <article key={o.title} className="occasion-card">
              <span className="occasion-eyebrow font-cinzel">{o.eyebrow}</span>
              <h3 className="font-cormorant">{o.title}</h3>
              <p className="font-poppins">{o.body}</p>
              <a className="occasion-link font-poppins" href="#plans">{o.link} →</a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
