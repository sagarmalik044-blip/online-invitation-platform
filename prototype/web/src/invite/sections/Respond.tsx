import { useState, type FormEvent } from 'react';
import { Art } from '../Art';
import { currentTime, fill, fmtDate, fmtDay, fmtShort, readReply, repliesOpen, type Answer, type Declaration, type Invitation, type Reply, type StudioGuest } from '../model';
import { KEYS, readJSON, writeJSON } from '../storage';
import config from '../config.json';
import { QrCode } from '../QrCode';
import { coupleLine } from './Top';

const ANSWERS: Answer[] = ['yes', 'maybe', 'no'];
const answerWord = (inv: Invitation, a: Answer) => (a === 'yes' ? inv.words.attending : a === 'maybe' ? inv.words.maybe : inv.words.cantCome);

/** gold filigree on the four corners of a card (art 22, turned for each corner) */
function Corners({ inv }: { inv: Invitation }) {
  return (
    <>
      {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
        <Art key={c} pack={inv.pack} k="corner" className={`ic-corner ic-corner--${c}`} label={false} />
      ))}
    </>
  );
}

/**
 * The reply (RSVP): one answer per function the guest is invited to, attending, maybe or can't come
 * (FR-RSVP-01, FR-RSVP-03), how many people, and a blessing. In the prototype it is kept on this device (per guest
 * token), where the host's studio reads it; the product sends it to the host's dashboard.
 */
export function Rsvp({ inv, reply, onReply }: { inv: Invitation; reply: Reply | null; onReply: (r: Reply | null) => void }) {
  const w = inv.words;
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => reply?.answers ?? {});
  const [missing, setMissing] = useState(false);
  const isPublic = inv.source === 'public';
  const [noName, setNoName] = useState(false);
  // "change my reply" opens the form with the earlier answers; the earlier reply stays until a new one is sent
  const [editing, setEditing] = useState(false);
  const done = !!reply && !editing;
  // replies close at the end of the "reply by" day (FR-RSVP-02); then the reply is read-only, with the hosts' contact
  const open = repliesOpen(inv.rsvpBy, currentTime(window.location.search));
  const byDate = inv.rsvpBy ? fmtDate(`${inv.rsvpBy}T12:00:00+05:30`, inv.lang) : '';
  const helper = inv.contacts[0];
  const coming = inv.events.some((e) => answers[e.id] === 'yes' || answers[e.id] === 'maybe');
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    // a reply from the shared link needs the guest's own name (FR-INV-10)
    if (isPublic && !String(f.get('name') || '').trim()) {
      setNoName(true);
      return;
    }
    if (inv.events.some((ev) => !answers[ev.id])) {
      setMissing(true);
      return;
    }
    const party = coming ? Math.min(inv.guest.party, Math.max(1, Number(f.get('party')) || 1)) : 0;
    const mine = Object.fromEntries(inv.events.map((ev) => [ev.id, answers[ev.id]!] as const));
    onReply({
      name: String(f.get('name') || inv.guest.name).trim(),
      answers: mine,
      party,
      blessing: String(f.get('blessing') || '').trim(),
      at: Date.now(),
      consentThanks: f.get('consent') === 'on',
    });
    setEditing(false);
  };
  return (
    <section className="ic-sec ic-rsvp" aria-labelledby="ic-rsvp-t">
      <Art pack={inv.pack} k="pattern" className="ic-pattern" label={false} tile />
      <h2 id="ic-rsvp-t" className="ic-script ic-h2" data-rv="">
        {w.rsvp}
      </h2>
      {open && byDate && !done && (
        <p className="ic-sub" data-rv="">
          {fill(w.replyBy, { date: byDate })}
        </p>
      )}
      {!open && (
        <p className="ic-sub ic-closed" data-rv="" role="status">
          {helper ? fill(w.repliesClosed, { date: byDate, name: helper.name }) : fill(w.repliesClosedNoContact, { date: byDate })}
        </p>
      )}
      {!open && !reply ? null : (done && reply) || !open ? (
        <div className="ic-rsvp-done" data-rv="" role="status">
          <Corners inv={inv} />
          <p>{fill(w.thanks, { name: reply!.name, couple: coupleLine(inv) })}</p>
          <ul className="ic-done-list">
            {inv.events.map((ev) => (
              <li key={ev.id}>
                <span>{ev.name}</span>
                <span className="ic-caps">{reply!.answers[ev.id] ? answerWord(inv, reply!.answers[ev.id]!) : '—'}</span>
              </li>
            ))}
          </ul>
          {open && (
            <button
              type="button"
              className="ic-btn ic-btn--ghost"
              onClick={() => {
                setAnswers(reply!.answers);
                setEditing(true);
              }}
            >
              {w.change}
            </button>
          )}
        </div>
      ) : (
        <form className="ic-form" onSubmit={submit} data-rv="" noValidate>
          <Corners inv={inv} />
          <label className="ic-field">
            <span className="ic-caps">{w.yourName}</span>
            <input
              name="name"
              type="text"
              defaultValue={isPublic ? reply?.name ?? '' : reply?.name || inv.guest.name}
              autoComplete="name"
              maxLength={80}
              aria-invalid={noName || undefined}
              onChange={() => setNoName(false)}
            />
          </label>
          {noName && (
            <p className="ic-form-err" role="alert">
              {w.nameNeeded}
            </p>
          )}
          {isPublic && <p className="ic-public-note">{w.publicNote}</p>}
          <fieldset className="ic-each">
            <legend className="ic-caps">{w.rsvpEach}</legend>
            {inv.events.map((ev) => (
              <div key={ev.id} className="ic-each-row" role="radiogroup" aria-labelledby={`ic-each-${ev.id}`}>
                <p id={`ic-each-${ev.id}`} className="ic-each-name">
                  {ev.name} <span>{fmtDay(ev.start, inv.lang)}</span>
                </p>
                <div className="ic-choice ic-choice--3">
                  {ANSWERS.map((a) => (
                    <label key={a} className={answers[ev.id] === a ? 'is-on' : ''}>
                      <input
                        type="radio"
                        name={`a-${ev.id}`}
                        value={a}
                        checked={answers[ev.id] === a}
                        onChange={() => {
                          setAnswers((v) => ({ ...v, [ev.id]: a }));
                          setMissing(false);
                        }}
                      />
                      {answerWord(inv, a)}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            {missing && (
              <p className="ic-form-err" role="alert">
                {w.answerNeeded}
              </p>
            )}
          </fieldset>
          {coming && (
            <label className="ic-field">
              <span className="ic-caps">{w.partySize}</span>
              <input name="party" type="number" min={1} max={inv.guest.party} defaultValue={reply?.party || inv.guest.party} inputMode="numeric" />
            </label>
          )}
          <label className="ic-field">
            <span className="ic-caps">{w.blessingLabel}</span>
            <textarea name="blessing" rows={3} maxLength={280} defaultValue={reply?.blessing ?? ''} />
          </label>
          {/* a platform message needs the guest's own tick, never ticked for them (FR-NTF-06) */}
          <label className="ic-check">
            <input type="checkbox" name="consent" defaultChecked={!!reply?.consentThanks} />
            <span>{w.consentThanks}</span>
          </label>
          <button type="submit" className="ic-btn ic-btn--solid">
            {w.send}
          </button>
        </form>
      )}
    </section>
  );
}

/**
 * Whose blessings the wall shows: on the host's event a blessing shows after the host approves it, unless the host
 * switched approval off (BR-90); the guest always sees their own, marked while it waits. In the prototype the other
 * guests' blessings are the replies sent from this browser (the studio's guests).
 */
function blessingWall(inv: Invitation, reply: Reply | null) {
  const marks = readJSON<Record<string, 'shown' | 'hidden'>>(KEYS.blessings, {});
  const visible = (token: string) => (inv.blessingApproval === 'auto' ? marks[token] !== 'hidden' : marks[token] === 'shown');
  const others: { text: string; from: string }[] = [];
  if (inv.source === 'studio' || inv.source === 'public') {
    for (const g of readJSON<StudioGuest[]>(KEYS.guests, [])) {
      if (g.token === inv.guest.token) continue;
      const r = readReply(g.token, g.events);
      if (r?.blessing && visible(g.token)) others.push({ text: r.blessing, from: r.name || g.name });
    }
  }
  const own = reply?.blessing ? { text: reply.blessing, from: reply.name, pending: inv.source !== 'preview' && !visible(inv.guest.token) } : null;
  return { own, list: [...others, ...inv.blessings] };
}

export function Blessings({ inv, reply }: { inv: Invitation; reply: Reply | null }) {
  const { own, list } = blessingWall(inv, reply);
  return (
    <section className="ic-sec ic-bless" aria-labelledby="ic-bless-t">
      <h2 id="ic-bless-t" className="ic-script ic-h2" data-rv="">
        {inv.words.blessings}
      </h2>
      {!own && list.length === 0 ? (
        <p className="ic-sub" data-rv="">
          {inv.words.blessingsEmpty}
        </p>
      ) : (
        <ul className="ic-bless-list">
          {own && (
            <li className={`ic-bless-card${own.pending ? ' is-pending' : ''}`} data-rv="">
              <p className="ic-bless-text">{own.text}</p>
              <p className="ic-caps ic-bless-from">{own.from}</p>
              {own.pending && <p className="ic-bless-wait">{inv.words.pendingBlessing}</p>}
            </li>
          )}
          {list.map((b, k) => (
            <li key={k} className="ic-bless-card" data-rv="">
              <p className="ic-bless-text">{b.text}</p>
              <p className="ic-caps ic-bless-from">{b.from}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Shagun (OD-04, OD-04a): from the guest's own UPI app to the hosts' UPI ID; copy the ID as the fallback. */
export function Shagun({ inv }: { inv: Invitation }) {
  const w = inv.words;
  const C = config.shagun;
  // a declaration belongs to a guest on the hosts' list, so the shared link only pays (FR-GIFT-05)
  const isPublicGuest = inv.source === 'public';
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [amount, setAmount] = useState<number>(C.presets[1] ?? C.min);
  const [other, setOther] = useState('');
  const [declaring, setDeclaring] = useState(false);
  const [list, setList] = useState<Declaration[]>(() => (inv.source === 'preview' ? [] : readJSON<Declaration[]>(KEYS.shagun(inv.guest.token), [])));
  const { upi, payee } = inv.shagun;
  const amt = other.trim() ? Number(other) : amount;
  const valid = Number.isFinite(amt) && amt >= C.min && amt <= C.max;
  const rupees = (n: number) => new Intl.NumberFormat(inv.lang === 'hi' ? 'hi-IN' : 'en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
  // the note carries a short gift reference, never the guest's name (FR-GIFT-02)
  const note = `Shagun ${inv.guest.token.slice(0, 6)}`;
  const href = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(payee)}&cu=INR&tn=${encodeURIComponent(note)}${valid ? `&am=${amt.toFixed(2)}` : ''}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(upi);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const declare = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const a = Number(f.get('amount'));
    if (!(a >= C.min && a <= C.max)) return;
    const d: Declaration = { amount: Math.round(a), message: String(f.get('message') || '').trim(), name: String(f.get('name') || inv.guest.name).trim(), anonymous: f.get('anon') === 'on', at: Date.now(), status: 'declared' };
    const next = [...list, d];
    setList(next);
    if (inv.source !== 'preview') writeJSON(KEYS.shagun(inv.guest.token), next);
    setDeclaring(false);
  };
  const last = list[list.length - 1];
  return (
    <section className="ic-sec ic-shagun" aria-labelledby="ic-shagun-t">
      <h2 id="ic-shagun-t" className="ic-script ic-h2" data-rv="">
        {w.shagun}
      </h2>
      <p className="ic-sub ic-shagun-p" data-rv="">
        {w.shagunText}
      </p>
      {payee && (
        <p className="ic-shagun-to" data-rv="">
          {fill(w.goesTo, { name: payee })}
        </p>
      )}
      <fieldset className="ic-amounts" data-rv="">
        <legend className="ic-caps">{w.shagunAmount}</legend>
        {C.presets.map((p) => (
          <label key={p} className={!other.trim() && amount === p ? 'is-on' : ''}>
            <input
              type="radio"
              name="shagun-amount"
              checked={!other.trim() && amount === p}
              onChange={() => {
                setAmount(p);
                setOther('');
              }}
            />
            {rupees(p)}
          </label>
        ))}
        <label className="ic-amount-other">
          <span className="sr-only">{w.shagunOther}</span>
          <input type="number" inputMode="numeric" min={C.min} max={C.max} placeholder={w.shagunOther} value={other} onChange={(e) => setOther(e.target.value)} />
        </label>
      </fieldset>
      {!valid && (
        <p className="ic-form-err" role="alert">
          {fill(w.shagunRange, { min: rupees(C.min), max: rupees(C.max) })}
        </p>
      )}
      <div className="ic-shagun-row" data-rv="">
        <a className="ic-btn ic-btn--solid" href={href}>
          {w.payUpi}
        </a>
        <button type="button" className="ic-btn ic-btn--ghost" onClick={copy}>
          {w.copyUpi}
        </button>
      </div>
      <p className="ic-shagun-id">
        {upi}
        <span role="status" className="ic-shagun-ok">
          {copied ? ` · ${w.copied}` : ''}
        </span>
      </p>
      {/* the UPI QR with the chosen amount, for paying from another phone (FR-GIFT-02); drawn only when asked for */}
      <button type="button" className="ic-link ic-qr-toggle" aria-expanded={showQr} onClick={() => setShowQr((v) => !v)}>
        {showQr ? w.shagunQrHide : w.shagunQrShow}
      </button>
      {showQr && (
        <figure className="ic-qr">
          <QrCode text={href} label={fill(w.shagunQrLabel, { name: payee || upi })} className="ic-qr-code" />
          <figcaption>{w.shagunQrNote}</figcaption>
        </figure>
      )}
      <p className="ic-shagun-small">{w.shagunNote}</p>
      {!isPublicGuest && last && !declaring && (
        <p className="ic-shagun-done" role="status">
          {fill(w.shagunDeclared, { amount: rupees(last.amount) })}
        </p>
      )}
      {isPublicGuest ? null : declaring ? (
        <form className="ic-form ic-declare" onSubmit={declare}>
          <p className="ic-caps ic-declare-t">{w.shagunDeclareTitle}</p>
          <label className="ic-field">
            <span className="ic-caps">{w.shagunAmount}</span>
            <input name="amount" type="number" inputMode="numeric" min={C.min} max={C.max} defaultValue={valid ? amt : C.presets[0]} required />
          </label>
          <label className="ic-field">
            <span className="ic-caps">{w.yourName}</span>
            <input name="name" type="text" defaultValue={inv.guest.name} maxLength={80} />
          </label>
          <label className="ic-field">
            <span className="ic-caps">{w.shagunMessage}</span>
            <textarea name="message" rows={2} maxLength={200} />
          </label>
          <label className="ic-check">
            <input type="checkbox" name="anon" />
            <span>
              {w.shagunAnon}
              <small>{w.shagunAnonNote}</small>
            </span>
          </label>
          <button type="submit" className="ic-btn ic-btn--solid">
            {w.shagunSave}
          </button>
        </form>
      ) : (
        <button type="button" className="ic-btn ic-btn--ghost ic-declare-open" onClick={() => setDeclaring(true)}>
          {w.shagunSent}
        </button>
      )}
    </section>
  );
}

export function Contacts({ inv }: { inv: Invitation }) {
  const w = inv.words;
  return (
    <section className="ic-sec ic-contacts" aria-labelledby="ic-contacts-t">
      <h2 id="ic-contacts-t" className="ic-script ic-h2" data-rv="">
        {w.contacts}
      </h2>
      <ul className="ic-contact-list">
        {inv.contacts.map((c) => (
          <li key={c.phone} className="ic-contact" data-rv="">
            <p className="ic-contact-name">{c.name}</p>
            <p className="ic-contact-role">{c.role}</p>
            <div className="ic-contact-row">
              <a className="ic-btn ic-btn--solid" href={`tel:${c.phone}`}>
                {w.call}
              </a>
              <a className="ic-btn ic-btn--ghost" href={`https://wa.me/${c.phone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">
                {w.whatsapp}
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Finale({ inv }: { inv: Invitation }) {
  return (
    <section className="ic-finale" aria-labelledby="ic-finale-t">
      <Art pack={inv.pack} k="nightPalace" className="ic-finale-art" />
      <div className="ic-finale-shade" aria-hidden="true" />
      <div className="ic-finale-words" data-rv="">
        <p className="ic-finale-k">{inv.words.finale}</p>
        <p id="ic-finale-t" className="ic-script ic-finale-names">
          {coupleLine(inv)}
        </p>
        <p className="ic-finale-date">
          {fmtShort(inv.main.start)} · {inv.city}
        </p>
      </div>
    </section>
  );
}
