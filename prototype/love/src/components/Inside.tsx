import site from '../content/site.json';

const d = site.inside;

export default function Inside() {
  return (
    <section id="inside" className="inside" aria-labelledby="inside-title">
      <div className="wrap wrap-6xl">
        <div className="inside-head">
          <span className="inside-eyebrow font-cormorant">{d.eyebrow}</span>
          <a className="inside-pill font-cormorant" href="#inside">{d.pill}</a>
        </div>

        <div className="inside-grid">
          <div className="inside-stage">
            <div className="inside-phone-col">
              <div className="phone inside-phone">
                <div className="phone-screen">
                  <img
                    className="inside-tour-img"
                    src="/art/stainedglass-strip-clean.jpg"
                    alt="A wedding invitation scrolling inside a phone"
                    width={780}
                    height={12900}
                  />
                  <div className="inside-tour-progress" aria-hidden="true"><i /></div>
                </div>
              </div>
              {/* the reference's compact step list under the phone on mobile (its 7-section list is desktop only) */}
              <ol className="inside-co font-poppins" aria-hidden="true">
                {d.items.map((item) => (
                  <li key={item.n}><b className="font-cormorant">{item.n}</b><span>{item.title}</span></li>
                ))}
              </ol>
              <a className="cta-pill inside-co-cta" href="#plans" tabIndex={-1} aria-hidden="true">
                <span className="font-vibes">{d.cta}</span>
              </a>
            </div>
          </div>

          <div className="inside-copy">
            <div className="inside-intro">
              <h2 id="inside-title" className="font-playfair">{d.heading}</h2>
              <p className="font-poppins">{d.lead}</p>
            </div>

            <ol className="inside-list">
              {d.items.map((item) => (
                <li key={item.n}>
                  <span className="inside-n font-cormorant" aria-hidden="true">{item.n}</span>
                  <div>
                    <h3 className="font-playfair">{item.title}</h3>
                    <p className="font-poppins">{item.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="inside-chips">
              <p className="chips-title font-cinzel">{d.chipsTitle}</p>
              <div className="chip-row">
                {d.chips.map((c) => (
                  <span key={c} className="chip font-poppins">{c}</span>
                ))}
                <span className="chip chip-more font-poppins">{d.chipMore}</span>
              </div>
              <p className="chip-note font-poppins">{d.chipNote}</p>
            </div>

            <div className="inside-cta">
              <a className="cta-pill" href="#plans">
                <span className="font-vibes">{d.cta}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
