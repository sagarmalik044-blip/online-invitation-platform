import { Art, frameVars } from '../Art';
import { fill, type Invitation, type Person } from '../model';

function Portrait({ inv, p, role, line }: { inv: Invitation; p: Person; role: string; line: string }) {
  return (
    <figure className="ic-person" data-rv="">
      <div className="ic-portrait">
        {p.photo ? <img className="ic-portrait-photo" src={p.photo} alt={p.fullName} /> : <span className="ic-portrait-empty ic-script" aria-hidden="true">{p.name.slice(0, 1)}</span>}
        <Art pack={inv.pack} k="portraitFrame" className="ic-portrait-frame" />
      </div>
      <figcaption>
        <span className="ic-caps ic-person-role">{role}</span>
        <span className="ic-script ic-person-name">{p.fullName}</span>
        <span className="ic-person-line">{line}</span>
      </figcaption>
    </figure>
  );
}

export function Couple({ inv }: { inv: Invitation }) {
  const w = inv.words;
  return (
    <section className="ic-sec ic-couple" aria-labelledby="ic-couple-t">
      <h2 id="ic-couple-t" className="ic-script ic-h2" data-rv="">
        {w.couple}
      </h2>
      <div className="ic-couple-row" style={frameVars(inv.pack.frames.portraitFrame)}>
        <Portrait inv={inv} p={inv.groom} role={w.groom} line={fill(w.sonOf, { parents: inv.groom.parents })} />
        <Portrait inv={inv} p={inv.bride} role={w.bride} line={fill(w.daughterOf, { parents: inv.bride.parents })} />
      </div>
    </section>
  );
}

/** The couple's love story (L-38): moments on a gold line, each with its time, a title, a few lines and a photo. */
export function Story({ inv }: { inv: Invitation }) {
  return (
    <section className="ic-sec ic-story" aria-labelledby="ic-story-t">
      <h2 id="ic-story-t" className="ic-script ic-h2" data-rv="">
        {inv.words.story}
      </h2>
      <ol className="ic-story-list">
        {inv.story.map((s) => (
          <li key={s.id} className="ic-story-item" data-rv="">
            <span className="ic-story-dot" aria-hidden="true" />
            {s.photo && <img className="ic-story-photo" src={s.photo} alt="" loading="lazy" decoding="async" />}
            {s.when && <p className="ic-caps ic-story-when">{s.when}</p>}
            {s.title && <h3 className="ic-script ic-story-title">{s.title}</h3>}
            {s.text && <p className="ic-story-text">{s.text}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Family({ inv }: { inv: Invitation }) {
  const w = inv.words;
  const side = (title: string, list: { role: string; names: string }[]) => (
    <div className="ic-family-side" data-rv="">
      <h3 className="ic-caps ic-family-t">{title}</h3>
      <dl>
        {list.map((m) => (
          <div key={m.role + m.names}>
            <dt>{m.role}</dt>
            <dd>{m.names}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
  return (
    <section className="ic-sec ic-family" aria-labelledby="ic-family-t">
      {/* two peacocks facing each other below the names, as on the gateway */}
      <Art pack={inv.pack} k="peacock" className="ic-peacock ic-peacock--l" />
      <Art pack={inv.pack} k="peacock" className="ic-peacock ic-peacock--r" label={false} />
      <h2 id="ic-family-t" className="ic-script ic-h2" data-rv="">
        {w.family}
      </h2>
      <div className="ic-family-row">
        {side(w.groomFamily, inv.familyMembers.groom)}
        {side(w.brideFamily, inv.familyMembers.bride)}
      </div>
    </section>
  );
}
