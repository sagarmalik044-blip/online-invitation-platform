import { useLang } from '../i18n';
import { fillPrice } from '../lib/price';

export default function Faq() {
  const { c } = useLang();
  const d = c.faq;
  return (
    <section id="faq" className="faq" aria-labelledby="faq-title">
      <div className="wrap faq-wrap">
        <div className="faq-head">
          <span className="pill-outline font-cinzel">{d.pill}</span>
          <h2 id="faq-title" className="font-playfair">{d.heading}</h2>
          <p className="font-poppins">{d.sub}</p>
        </div>

        <div className="faq-list">
          {d.items.map((item, i) => (
            <details key={item.q} className="faq-item" open={i === 0}>
              <summary>
                <span className="faq-q font-playfair">{item.q}</span>
                <span className="faq-sign" aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                    <path className="plus-a" d="M2 7h10" />
                    <path className="plus-b" d="M7 2v10" />
                  </svg>
                </span>
              </summary>
              <p className="faq-a font-poppins">{fillPrice(item.a, c.plans)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
