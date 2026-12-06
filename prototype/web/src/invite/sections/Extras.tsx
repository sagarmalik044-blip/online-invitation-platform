import { useEffect, useRef, useState, type FormEvent } from 'react';
import config from '../config.json';
import { fill, readReply, validDate, type Answer, type EventItem, type Invitation, type Memory, type Venue } from '../model';
import { KEYS, readJSON, removeKey, writeJSON } from '../storage';
import { coupleLine } from './Top';

/** The sticky bottom bar (wireframe §8): reply, bless and shagun one tap away, for the sections this invitation has. */
export function QuickBar({ inv }: { inv: Invitation }) {
  const w = inv.words;
  const go = (sel: string) => document.querySelector(sel)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const items = [
    { on: inv.sections.includes('rsvp'), sel: '.ic-rsvp', label: w.barRsvp },
    { on: inv.sections.includes('blessings'), sel: '.ic-bless', label: w.barBless },
    { on: inv.sections.includes('shagun'), sel: '.ic-shagun', label: w.barShagun },
  ].filter((i) => i.on);
  if (items.length === 0) return null;
  return (
    <nav className="ic-quick" aria-label={w.barLabel}>
      {items.map((i) => (
        <button key={i.sel} type="button" className="ic-quick-btn" onClick={() => go(i.sel)}>
          {i.label}
        </button>
      ))}
    </nav>
  );
}

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');

/** Add a function to the guest's calendar (FR-EVT-06): a calendar file, or Google Calendar. */
export function CalendarLinks({ inv, e, venue }: { inv: Invitation; e: EventItem; venue: Venue | undefined }) {
  const w = inv.words;
  if (!validDate(e.start)) return null;
  const start = new Date(e.start);
  const end = new Date(start.getTime() + config.calendarHours * 3600 * 1000);
  const text = fill(w.calendarText, { fn: e.name, couple: coupleLine(inv) });
  const where = venue ? [venue.name, venue.address].filter(Boolean).join(', ') : '';
  const google = `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text, dates: `${icsDate(start)}/${icsDate(end)}`, location: where }).toString()}`;
  const download = () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//InvitationHub//Invitation//EN',
      'BEGIN:VEVENT',
      `UID:${e.id}-${inv.guest.token}@invitationhub`,
      `DTSTAMP:${icsDate(new Date())}`,
      `DTSTART:${icsDate(start)}`,
      `DTEND:${icsDate(end)}`,
      `SUMMARY:${icsText(text)}`,
      `LOCATION:${icsText(where)}`,
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${e.id}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <span className="ic-cal">
      <button type="button" className="ic-link" onClick={download}>
        {w.addCalendar}
      </button>
      <a className="ic-link" href={google} target="_blank" rel="noopener noreferrer">
        {w.googleCalendar}
      </a>
    </span>
  );
}

const CATS = ['fraud', 'phishing', 'abuse', 'impersonation', 'other'] as const;

/**
 * The footer: the switchable "Made with InvitationHub" line (FR-EXP-08) and the report button on every invitation
 * (FR-INV-15). A report never hides the invitation; in the prototype it is kept on this device with its reference
 * (the product sends it to the staff's queue, with a bot check).
 */
export function Footer({ inv }: { inv: Invitation }) {
  const w = inv.words;
  const dlg = useRef<HTMLDialogElement>(null);
  const [ref, setRef] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const id = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 6).toUpperCase();
    const list = readJSON<unknown[]>(KEYS.reports, []);
    list.push({ ref: id, at: Date.now(), category: f.get('category'), details: String(f.get('details') || '').slice(0, 500), token: inv.guest.token });
    writeJSON(KEYS.reports, list);
    setRef(id);
  };
  return (
    <footer className="ic-foot">
      {/* the whole tab goes to the site, also from the marketplace's live demo (a frame) */}
      {config.footerBrand && (
        <a className="ic-foot-brand" href={config.brandUrl} target="_top">
          {w.madeWith} →
        </a>
      )}
      <button
        type="button"
        className="ic-foot-report"
        onClick={() => {
          setRef(null);
          setOpen(true);
        }}
      >
        {w.reportOpen}
      </button>
      {(inv.source === 'studio' || inv.source === 'sample') && <RemoveMine inv={inv} />}
      <dialog
        ref={dlg}
        className="ic-sheet"
        aria-labelledby="ic-report-t"
        onCancel={(e) => {
          e.preventDefault();
          setOpen(false);
        }}
      >
        <h2 id="ic-report-t" className="ic-sheet-t">
          {w.reportTitle}
        </h2>
        {ref ? (
          <p role="status">{fill(w.reportThanks, { ref })}</p>
        ) : (
          <form onSubmit={send} className="ic-sheet-form">
            <fieldset>
              <legend>{w.reportWhy}</legend>
              {CATS.map((c, i) => (
                <label key={c} className="ic-sheet-opt">
                  <input type="radio" name="category" value={c} defaultChecked={i === 0} />
                  <span>{w.reportCats[c]}</span>
                </label>
              ))}
            </fieldset>
            <label className="ic-field">
              <span className="ic-caps">{w.reportDetails}</span>
              <textarea name="details" rows={3} maxLength={500} />
            </label>
            <button type="submit" className="ic-btn ic-btn--solid">
              {w.reportSend}
            </button>
          </form>
        )}
        <button type="button" className="ic-btn ic-btn--ghost ic-sheet-close" onClick={() => setOpen(false)}>
          {w.close}
        </button>
      </dialog>
    </footer>
  );
}

/** what a guest's removal leaves for the hosts: no name, no token, only the totals of the answers (UJ-12 step 3) */
export interface GuestRemoval {
  at: number;
  eventId: string;
  answers: Record<string, Answer>;
  party: number;
}

/**
 * A guest removes their own data from the invitation (UJ-12 step 3): their reply and blessing, their shagun notes,
 * their photos and likes, and the mark that they opened the link. The hosts are told that a guest removed their data;
 * the answers stay only as totals. In the product the request goes to the server and the hosts get a notice.
 */
function RemoveMine({ inv }: { inv: Invitation }) {
  const w = inv.words;
  const dlg = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const token = inv.guest.token;
  const remove = () => {
    const reply = readReply(token, inv.guest.events);
    const removal: GuestRemoval = { at: Date.now(), eventId: inv.eventId, answers: reply?.answers ?? {}, party: reply?.party ?? 0 };
    writeJSON(KEYS.guestRemovals, [...readJSON<GuestRemoval[]>(KEYS.guestRemovals, []), removal]);
    removeKey(KEYS.reply(token));
    removeKey(KEYS.shagun(token));
    removeKey(KEYS.opened(token));
    const key = KEYS.memories(inv.eventId);
    const kept = readJSON<Memory[]>(key, [])
      .filter((m) => m.token !== token)
      .map((m) => ({ ...m, likes: m.likes.filter((l) => l.token !== token) }));
    writeJSON(key, kept);
    setDone(true);
  };
  return (
    <>
      <button type="button" className="ic-foot-report" onClick={() => setOpen(true)}>
        {w.removeMine}
      </button>
      <dialog
        ref={dlg}
        className="ic-sheet"
        aria-labelledby="ic-remove-t"
        onCancel={(e) => {
          e.preventDefault();
          setOpen(false);
        }}
      >
        <h2 id="ic-remove-t" className="ic-sheet-t">
          {w.removeTitle}
        </h2>
        {done ? (
          <p role="status">{w.removeDone}</p>
        ) : (
          <>
            <p>{w.removeText}</p>
            <button type="button" className="ic-btn ic-btn--solid" onClick={remove}>
              {w.removeConfirm}
            </button>
          </>
        )}
        <button
          type="button"
          className="ic-btn ic-btn--ghost ic-sheet-close"
          onClick={() => {
            setOpen(false);
            // the page shows the invitation again without the removed data
            if (done) window.location.reload();
          }}
        >
          {w.close}
        </button>
      </dialog>
    </>
  );
}

/** Inside Facebook, Instagram and similar apps some features do not work: suggest the phone's browser (FR-INV-12). */
export function InAppHint({ inv }: { inv: Invitation }) {
  const [shown, setShown] = useState(() => new RegExp(config.inAppPattern).test(navigator.userAgent));
  if (!shown) return null;
  return (
    <div className="ic-inapp" role="note">
      <p>{inv.words.inAppHint}</p>
      <button type="button" className="ic-btn ic-btn--ghost" onClick={() => setShown(false)}>
        {inv.words.dismiss}
      </button>
    </div>
  );
}
