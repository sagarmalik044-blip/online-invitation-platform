import { useLang, type Content } from '../i18n';
import { fill } from '../lib/text';

/* LOVE-11 (OD-36): "For each guest" — the same invitation on three guest cards: each greets
   its guest by name and lists only the functions that guest is invited to. Which functions
   each sample guest gets is structural (aligned with personalise.guests); every word is in
   the dictionary. */
type FnId = keyof Content['personalise']['functions'];
const GUEST_SETS: FnId[][] = [
  ['mehendi', 'sangeet', 'wedding'],
  ['wedding'],
  ['sangeet', 'wedding'],
];

export default function Personalise() {
  const { c } = useLang();
  const d = c.personalise;
  return (
    <section id="personalise" className="ps" aria-labelledby="ps-title">
      <div className="wrap wrap-7xl">
        <div className="band-head">
          <span className="pill-outline font-cinzel">{d.eyebrow}</span>
          <h2 id="ps-title" className="font-cormorant">{d.heading}</h2>
          <p className="font-poppins">{d.lead}</p>
        </div>
        <div className="ps-grid">
          {d.guests.map((g, i) => {
            const set = GUEST_SETS[i] ?? [];
            return (
              <figure key={g.name} className="ps-slot">
                <div className="ps-card">
                  <span className="ps-greet font-cormorant">{fill(d.dear, { name: g.name })}</span>
                  <span className="ps-inv font-cinzel">{d.invited}</span>
                  <span className="ps-couple font-cormorant">{d.couple}</span>
                  <span className="ps-rule" aria-hidden="true"><i /><b /><i /></span>
                  <ul className="ps-fns">
                    {set.map((f) => (
                      <li key={f} className="ps-fn">
                        <span className="ps-fn-n font-playfair">{d.functions[f]}</span>
                        <span className="ps-fn-w font-poppins">{d.when[f]}</span>
                      </li>
                    ))}
                  </ul>
                  <span className="ps-reply font-cinzel">{d.reply}</span>
                  <span className="ps-foot font-poppins">{fill(d.foot, { name: g.name })}</span>
                </div>
                <figcaption className="ps-cap font-poppins">{g.caption}</figcaption>
              </figure>
            );
          })}
        </div>
        <p className="ps-note font-poppins">{d.langNote}</p>
      </div>
    </section>
  );
}
