import type { CSSProperties } from 'react';
import { useLang } from '../i18n';

/* LOVE-11 (OD-36): "Gifts and blessings" — a sample blessing wall (the wishes are sample
   copy in the dictionary) and a link to the shagun band above, which owns the UPI promise. */
const TILTS = [-2.2, 1.6, -1.2, 2.4, -1.8, 1.2];

export default function Gifts() {
  const { c } = useLang();
  const d = c.gifts;
  return (
    <section id="gifts" className="gf" aria-labelledby="gf-title">
      <div className="wrap wrap-6xl">
        <div className="band-head">
          <span className="pill-outline font-cinzel">{d.eyebrow}</span>
          <h2 id="gf-title" className="font-cormorant">{d.heading}</h2>
          <p className="font-poppins">{d.lead}</p>
        </div>
        <ul className="gf-wall" aria-label={d.wall}>
          {d.wishes.map((w, i) => (
            <li key={`${w.by}-${i}`} className="gf-card" style={{ '--r': `${TILTS[i % TILTS.length] ?? 0}deg` } as CSSProperties}>
              <figure>
                <blockquote><p className="font-cormorant">“{w.t}”</p></blockquote>
                <figcaption className="font-cinzel">{w.by}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
        <p className="gf-more">
          <a className="gf-link font-poppins" href="#shagun">{d.link} →</a>
        </p>
      </div>
    </section>
  );
}
