import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import config from './config.json';
import { KEYS, writeJSON } from '../invite/storage';
import { LANG_INFO, type EventData, type Lang, type Published, type StudioGuest } from '../invite/model';
import { guestMessage, guestViews, linkFor, newToken, publicLinkFor, readMessages, whatsAppUrl, type Messages } from './store';
import { Dialog, t, when, useWords } from './ui';
import { QrCode } from '../invite/QrCode';

type Mode = 'new' | 'remind' | 'all';
type Channel = 'whatsapp' | 'instagram' | 'messenger' | 'email' | 'copy' | 'share';
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/**
 * Sending (wireframes §7 and §23, ADR-006): a queue that walks the host through the guests, one tap per guest from
 * the host's own WhatsApp with the guest's personal link in the message (FR-INV-07, FR-INV-08), reminders to guests
 * who have not replied (FR-RSVP-05), the messages per language, and every guest's link with a new link on demand
 * (FR-INV-03). Nothing is sent automatically.
 */
export function Send({
  ev,
  pub,
  guests,
  setGuests,
  ui,
  tick,
  onToast,
}: {
  ev: EventData;
  pub: Published | null;
  guests: StudioGuest[];
  setGuests: (g: StudioGuest[]) => void;
  ui: Lang;
  tick: number;
  onToast: (s: string) => void;
}) {
  const w = useWords();
  const shown = pub?.event ?? ev;
  const views = useMemo(() => guestViews(guests), [guests, tick]);
  const [mode, setMode] = useState<Mode>('new');
  const canShare = typeof navigator.share === 'function';
  const [channel, setChannel] = useState<Channel>('whatsapp');
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<Set<string>>(new Set());
  const last = useRef<{ id: string; shared: number | null; reminded: number | null } | null>(null);
  const [messages, setMessages] = useState<Messages>(() => readMessages(w.msgDefault as Messages));
  const [editMsgs, setEditMsgs] = useState(false);
  // a guest's link as a QR code, and a printable sheet of every guest's code (FR-INV-07, wireframe §7)
  const [qrFor, setQrFor] = useState<StudioGuest | null>(null);
  const [sheet, setSheet] = useState(false);

  // a reminder is due a few days after the last message to a guest who has not replied (FR-RSVP-05)
  const dueAfter = config.reminderEveryDays * 24 * 3600 * 1000;
  const due = (g: StudioGuest) => !!g.shared && Date.now() - Math.max(g.shared, g.reminded ?? 0) >= dueAfter;
  const queue = views
    .filter((v) => (mode === 'new' ? !v.guest.shared : mode === 'remind' ? !v.reply && due(v.guest) : true))
    .filter((v) => !skipped.has(v.guest.id) && !done.has(v.guest.id));
  // guests in this list the chosen app cannot reach yet
  const handle = (g: StudioGuest) => (channel === 'instagram' ? g.instagram : channel === 'messenger' ? g.messenger : channel === 'email' ? g.email : 'ok');
  const missing = queue.filter((v) => !handle(v.guest)?.trim()).length;
  const total = queue.length + done.size;
  const cur = queue[0]?.guest;
  // the guest's language's messages: the host's own, else the default in that language, else English (B7)
  const defaults = w.msgDefault as Partial<Messages>;
  const msgOf = (l: Lang) => (messages as Partial<Messages>)[l] ?? defaults[l] ?? defaults.en!;
  const template = (g: StudioGuest) => (mode === 'remind' ? msgOf(g.lang).remind : msgOf(g.lang).invite);
  const msg = cur ? guestMessage(shown, cur, template(cur)) : '';

  const mark = (g: StudioGuest, shared: number | null, reminded?: number | null) =>
    setGuests(guests.map((x) => (x.id === g.id ? { ...x, shared, ...(reminded !== undefined ? { reminded } : {}) } : x)));
  const send = async () => {
    if (!cur) return;
    const h = handle(cur)?.trim();
    if (channel === 'whatsapp' && cur.phone) window.open(whatsAppUrl(cur.phone, msg), '_blank', 'noopener');
    else if ((channel === 'instagram' || channel === 'messenger') && h) {
      // these apps take no message in the link: copy it, then open the chat (FR-INV-08)
      await navigator.clipboard.writeText(msg).catch(() => undefined);
      window.open(channel === 'instagram' ? `https://ig.me/m/${encodeURIComponent(h.replace(/^@/, ''))}` : `https://m.me/${encodeURIComponent(h)}`, '_blank', 'noopener');
      onToast(w.msgCopiedApp);
    } else if (channel === 'email' && h) {
      const inv = `${shown.groom.name} & ${shown.bride.name}`;
      window.open(`mailto:${encodeURIComponent(h)}?subject=${encodeURIComponent(t(w.emailSubject, { couple: inv }))}&body=${encodeURIComponent(msg)}`, '_self');
    } else if (channel === 'share' && canShare) {
      try {
        await navigator.share({ text: msg });
      } catch {
        return;
      }
    } else {
      await navigator.clipboard.writeText(msg).catch(() => undefined);
      onToast(channel === 'whatsapp' ? t(w.noPhone, { name: cur.name }) : w.msgCopied);
    }
    last.current = { id: cur.id, shared: cur.shared, reminded: cur.reminded ?? null };
    if (mode === 'remind') mark(cur, cur.shared, Date.now());
    else mark(cur, Date.now());
    setDone(new Set(done).add(cur.id));
    if (channel === 'whatsapp' && cur.phone) onToast(t(w.markedSent, { name: cur.name }));
  };
  const skip = () => cur && setSkipped(new Set(skipped).add(cur.id));
  const undo = () => {
    const l = last.current;
    if (!l) return;
    const g = guests.find((x) => x.id === l.id);
    if (g) mark(g, l.shared, l.reminded);
    const d = new Set(done);
    d.delete(l.id);
    setDone(d);
    last.current = null;
  };
  // desktop keys from the wireframe: S send, K skip, U undo
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === 's') void send();
      else if (k === 'k') skip();
      else if (k === 'u') undo();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  const newLink = (g: StudioGuest) => {
    if (!window.confirm(t(w.revokeConfirm, { name: g.name }))) return;
    setGuests(guests.map((x) => (x.id === g.id ? { ...x, revoked: [...x.revoked, x.token], token: newToken(), shared: null } : x)));
    onToast(t(w.linkRevoked, { name: g.name }));
  };
  const example = config.productLink.replace('{slug}', shown.slug).replace('{token}', 'Ab3…');

  return (
    <div className="st-page">
      <div className="st-page-head">
        <div>
          <h2 className="st-h2">{w.sendTitle}</h2>
          <p className="st-hint">{w.sendHelp}</p>
        </div>
        <button type="button" className="st-btn" onClick={() => setEditMsgs(true)}>
          {w.messages}
        </button>
      </div>
      {!pub && <p className="st-warn">{w.publishFirst}</p>}

      <div className="st-sendbar">
        <fieldset className="st-fieldset st-seg-field">
          <legend>{w.channel}</legend>
          <div className="st-seg">
            {(['whatsapp', 'instagram', 'messenger', 'email', 'copy', ...(canShare ? ['share'] : [])] as Channel[]).map((c) => (
              <button key={c} type="button" aria-pressed={channel === c} className="st-seg-btn" onClick={() => setChannel(c)}>
                {c === 'whatsapp'
                  ? w.chWhatsApp
                  : c === 'instagram'
                    ? w.chInstagram
                    : c === 'messenger'
                      ? w.chMessenger
                      : c === 'email'
                        ? w.chEmail
                        : c === 'copy'
                          ? w.chCopy
                          : w.chShare}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="st-fieldset st-seg-field">
          <legend>{w.who}</legend>
          <div className="st-seg">
            {(['new', 'remind', 'all'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                className="st-seg-btn"
                onClick={() => {
                  setMode(m);
                  setSkipped(new Set());
                  setDone(new Set());
                }}
              >
                {m === 'new' ? w.modeNew : m === 'remind' ? w.modeRemind : w.modeAll}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      {mode === 'remind' && <p className="st-hint">{t(w.remindHint, { d: config.reminderEveryDays })}</p>}
      {missing > 0 && (channel === 'instagram' || channel === 'messenger' || channel === 'email') && (
        <p className="st-note">
          {t(w.missingHandles, { n: missing, what: channel === 'instagram' ? w.whatInstagram : channel === 'messenger' ? w.whatMessenger : w.whatEmail })}
        </p>
      )}
      <section className="st-queue" aria-live="polite">
        {cur ? (
          <>
            <p className="st-queue-pos">{t(w.queuePos, { i: done.size + 1, n: total })}</p>
            <p className="st-queue-who">
              <strong>{cur.name}</strong>
              {cur.group && <span className="st-muted"> · {cur.group}</span>}
              <span className="st-tag" lang={cur.lang}>
                {LANG_INFO[cur.lang]?.endonym ?? cur.lang}
              </span>
            </p>
            <p className="st-queue-msg" lang={cur.lang}>
              {msg}
            </p>
            <div className="st-btns">
              <button type="button" className="st-btn st-btn--wa" onClick={() => void send()}>
                {t(w.sendTo, { name: cur.name })} ▸
              </button>
              <button type="button" className="st-btn" onClick={skip}>
                {w.skip}
              </button>
              <button type="button" className="st-btn st-btn--quiet" onClick={undo} disabled={!last.current}>
                {w.undo}
              </button>
            </div>
            <p className="st-hint">{w.keysHelp}</p>
          </>
        ) : (
          <>
            <p className="st-empty">{w.queueEmpty}</p>
            {last.current && (
              <button type="button" className="st-btn st-btn--quiet" onClick={undo}>
                {w.undo}
              </button>
            )}
          </>
        )}
      </section>

      {shown.privacy !== 'links' && (
        <section className="st-public">
          <h2 className="st-h2">{w.publicLink}</h2>
          <p className="st-hint">{w.publicLinkHelp}</p>
          <p className="st-btns">
            <code className="st-link-code">{publicLinkFor(shown.id)}</code>
            <button
              type="button"
              className="st-btn st-btn--small"
              onClick={() => {
                void navigator.clipboard.writeText(publicLinkFor(shown.id)).catch(() => undefined);
                onToast(w.copied);
              }}
            >
              {w.copy}
            </button>
            <a className="st-btn st-btn--small" href={publicLinkFor(shown.id)} target="_blank" rel="noopener">
              {w.open}
            </a>
          </p>
          {shown.privacy === 'passcode' && shown.passcode && (
            <p className="st-hint">
              {w.passcode}: <strong>{shown.passcode}</strong>
            </p>
          )}
        </section>
      )}

      <div className="st-page-head">
        <h2 className="st-h2">{w.allLinks}</h2>
        <button type="button" className="st-btn" onClick={() => setSheet(true)} disabled={views.length === 0}>
          {w.qrSheet}
        </button>
      </div>
      <p className="st-hint">{t(w.protoLink, { example })}</p>
      {views.length === 0 ? (
        <p className="st-empty">{w.emptyGuests}</p>
      ) : (
        <div className="st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                <th scope="col">{w.colName}</th>
                <th scope="col">{w.colLink}</th>
                <th scope="col">{w.colStatus}</th>
                <th scope="col">{w.colOpened}</th>
                <th scope="col">
                  <span className="sr-only">{w.copy}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {views.map(({ guest: g, status, opened }) => (
                <tr key={g.id}>
                  <td data-label={w.colName}>{g.name}</td>
                  <td data-label={w.colLink}>
                    <code className="st-link-code">…?g={g.token.slice(0, 6)}…</code>
                  </td>
                  <td data-label={w.colStatus}>
                    <span className={`st-tag st-tag--${status}`}>{w.status[status]}</span>
                  </td>
                  <td data-label={w.colOpened}>{opened ? when(opened.last, ui) : w.never}</td>
                  <td>
                    <span className="st-btns st-btns--tight">
                      <button
                        type="button"
                        className="st-btn st-btn--small"
                        onClick={() => {
                          void navigator.clipboard.writeText(linkFor(g.token)).catch(() => undefined);
                          onToast(w.copied);
                        }}
                      >
                        {w.copy}
                      </button>
                      <a className="st-btn st-btn--small" href={linkFor(g.token)} target="_blank" rel="noopener">
                        {w.open}
                      </a>
                      <button type="button" className="st-btn st-btn--small" onClick={() => setQrFor(g)} aria-label={t(w.qrTitle, { name: g.name })}>
                        {w.qrOne}
                      </button>
                      <button type="button" className="st-btn st-btn--small st-btn--quiet" onClick={() => newLink(g)}>
                        {w.revoke}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {qrFor && (
        <Dialog title={t(w.qrTitle, { name: qrFor.name })} onClose={() => setQrFor(null)}>
          <div className="st-qr-one">
            <QrCode text={linkFor(qrFor.token)} label={t(w.qrLabel, { name: qrFor.name })} className="st-qr-code" />
            <p className="st-hint">{w.qrHelp}</p>
          </div>
        </Dialog>
      )}
      {sheet && <QrSheet ev={shown} guests={guests} ui={ui} onClose={() => setSheet(false)} />}
      {editMsgs && (
        <MessagesDialog
          langs={shown.langs}
          value={messages}
          defaults={w.msgDefault as Messages}
          onClose={() => setEditMsgs(false)}
          onSave={(m) => {
            setMessages(m);
            writeJSON(KEYS.messages, m);
            setEditMsgs(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * Every guest's QR code on one page to print or save as a PDF from the browser's print window (wireframe §7). Shown
 * over the studio and printed alone (`@media print` in studio.css). A new link for a guest makes their printed code stop
 * working, so the sheet is printed again after one.
 */
function QrSheet({ ev, guests, ui, onClose }: { ev: EventData; guests: StudioGuest[]; ui: Lang; onClose: () => void }) {
  const w = useWords();
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    document.body.classList.add('st-printing-sheet');
    return () => {
      window.removeEventListener('keydown', on);
      document.body.classList.remove('st-printing-sheet');
    };
  }, [onClose]);
  return createPortal(
    // outside the studio's root in the page, so it takes the studio's colours and type (.st) itself
    <div className={`st lang-${ui} st-qr-sheet`} role="dialog" aria-modal="true" aria-labelledby="st-qr-sheet-t">
      <div className="st-qr-sheet-bar">
        <div>
          <h2 id="st-qr-sheet-t" className="st-h2">
            {w.qrSheetTitle}
          </h2>
          <p className="st-hint">{w.qrSheetHelp}</p>
        </div>
        <span className="st-btns">
          <button type="button" className="st-btn st-btn--primary" onClick={() => window.print()}>
            {w.qrPrint}
          </button>
          <button ref={close} type="button" className="st-btn" onClick={onClose}>
            {w.close}
          </button>
        </span>
      </div>
      <p className="st-qr-sheet-event">
        {ev.groom.name} &amp; {ev.bride.name}
      </p>
      <ul className="st-qr-grid">
        {guests.map((g) => (
          <li key={g.id}>
            <QrCode text={linkFor(g.token)} label={t(w.qrLabel, { name: g.name })} className="st-qr-code" />
            <strong>{g.name}</strong>
            {g.group && <span className="st-muted st-small">{g.group}</span>}
          </li>
        ))}
      </ul>
    </div>,
    document.body,
  );
}

/** the invitation and reminder messages, per language (FR-INV-07: editable per language) */
function MessagesDialog({ langs, value, defaults, onClose, onSave }: { langs: Lang[]; value: Messages; defaults: Messages; onClose: () => void; onSave: (m: Messages) => void }) {
  const w = useWords();
  const [m, setM] = useState<Messages>(value);
  // a language added to the invitation later starts from its default messages
  const of = (l: Lang) => (m as Partial<Messages>)[l] ?? (defaults as Partial<Messages>)[l] ?? defaults.en;
  const set = (l: Lang, k: 'invite' | 'remind', v: string) => setM({ ...m, [l]: { ...of(l), [k]: v } });
  return (
    <Dialog title={w.messages} onClose={onClose} wide>
      <p className="st-hint">{w.msgHelp}</p>
      {langs.map((l) => (
        <div key={l} className="st-msgs" lang={l}>
          <h3 className="st-h3">{LANG_INFO[l].endonym}</h3>
          {(['invite', 'remind'] as const).map((k) => (
            <label key={k} className="st-field st-field--wide">
              <span>{k === 'invite' ? w.msgInvite : w.msgRemind}</span>
              <textarea rows={3} maxLength={600} value={of(l)[k]} onChange={(e) => set(l, k, e.target.value)} />
            </label>
          ))}
        </div>
      ))}
      <div className="st-dialog-foot">
        <button type="button" className="st-btn st-btn--quiet" onClick={() => setM(defaults)}>
          {w.msgReset}
        </button>
        <button type="button" className="st-btn" onClick={onClose}>
          {w.cancel}
        </button>
        <button type="button" className="st-btn st-btn--primary" onClick={() => onSave(m)}>
          {w.save}
        </button>
      </div>
    </Dialog>
  );
}
