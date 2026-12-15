import { useLang } from '../i18n';
import { fillPrice, finalPaiseOf, inr, rupees } from '../lib/price';

export default function Plans() {
  const { c } = useLang();
  const d = c.plans;
  const finalPaise = finalPaiseOf(d);
  const mrpPaise = d.price.mrpPaise;
  return (
    <section id="plans" className="plans" aria-labelledby="plans-title">
      <div className="wrap wrap-5xl">
        <div className="plans-head">
          <span className="eyebrow-pill font-cinzel">{d.eyebrow}</span>
          <h3 id="plans-title" className="font-cormorant">{d.heading}</h3>
          <p className="font-poppins">{d.sub}</p>
        </div>

        <div className="plans-grid">
          {d.cards.map((card) => (
            <article key={card.id} className={`plan plan-${card.id}`}>
              <span className="plan-flag font-cinzel">{card.flag}</span>

              <h3 className="plan-name font-cormorant">{card.name}</h3>

              {/* OD-31: the price comes from `plans.price` in site.json; the final is computed from
                  mrpPaise + discountPct, so changing one number changes all three cards. */}
              <p className="plan-price">
                <span className="price-cur font-cormorant">{d.currencySymbol}</span>
                <span className="price-val font-cormorant">{rupees(finalPaise)}</span>
                <span className="price-meta">
                  <del className="price-was font-cormorant">
                    <span className="sr-only">{d.listPriceLabel}{' '}</span>{inr(mrpPaise, d)}
                  </del>
                  <span className="price-off font-montserrat">{fillPrice(d.offLabel, d)}</span>
                </span>
              </p>

              <p className="plan-body font-poppins">{card.body}</p>

              <div className="plan-ctas">
                {/* plan CTAs land on the contact block in the footer — the page has no separate
                    invitation or checkout page; Atelier's second CTA goes there too. */}
                <a className={`plan-cta plan-cta-${card.id}`} href="#footer">
                  <span className="font-cinzel">{card.cta}</span>
                </a>
                {card.cta2 ? <a className="plan-cta2 font-cinzel" href="#footer">{card.cta2}</a> : null}
              </div>

              <ul className="plan-features font-poppins">
                {card.features.map((f) => (
                  <li key={f}>
                    <span className="tick" aria-hidden="true">✓</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <p className="plans-note font-poppins">{fillPrice(d.priceNote, d)}</p>
      </div>
    </section>
  );
}
