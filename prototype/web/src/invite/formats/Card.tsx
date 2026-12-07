import { useEffect } from 'react';
import { artUrl } from '../Art';
import { fill, fmtDate, fmtDay, fmtTime, type Invitation } from '../model';
import { QrCode } from '../QrCode';
import inviteConfig from '../config.json';

const CORNERS = ['tl', 'tr', 'br', 'bl'] as const;

/**
 * The printable card (L-39 design prototype, B9; `&format=card`): one page of config `formats.card.size`, made from the
 * same template and event data as the website, for this guest in their language: the greeting, the couple, the main
 * function with its venue, the guest's own functions, and a QR code that opens their invitation website. Printed, or
 * saved as a PDF, from the browser's print window. What a PDF template holds, and how it is sold, is still open (L-39a).
 */
export function Card({ inv }: { inv: Invitation }) {
  const w = inv.words;
  const fn = inv.events.find((e) => e.id === inv.main.id) ?? inv.events[0] ?? inv.main;
  const venue = inv.venues.find((v) => v.id === fn.venue);
  // the QR opens this guest's invitation website: this address without the format
  const u = new URL(window.location.href);
  u.searchParams.delete('format');
  u.searchParams.delete('fx');
  const link = u.toString();
  const corner = artUrl(inv.pack, 'corner');
  const seal = artUrl(inv.pack, 'seal');
  const paper = artUrl(inv.pack, 'parchment');
  useEffect(() => {
    document.documentElement.lang = inv.lang;
    document.title = `${inv.groom.name} & ${inv.bride.name} · ${w.cardTitle}`;
  }, [inv, w.cardTitle]);
  return (
    <div className="ic-cardpage">
      <div className="ic-card-tools">
        <button type="button" className="ic-btn ic-btn--solid" onClick={() => window.print()}>
          {w.cardPrint}
        </button>
        <p>{w.cardNote}</p>
      </div>
      <article className={`ic-card ic-card--${inviteConfig.formats.card.size.toLowerCase()}`} style={paper ? { backgroundImage: `url("${paper}")` } : undefined} aria-label={w.cardTitle}>
        {corner && CORNERS.map((c) => <img key={c} className={`ic-card-corner ic-card-corner--${c}`} src={corner} alt="" />)}
        {seal && <img className="ic-card-seal" src={seal} alt="" />}
        <p className="ic-caps ic-card-k">{w.wedding}</p>
        <p className="ic-card-dear">{fill(w.dear, { name: inv.guest.name })}</p>
        <p className="ic-card-inv">{fill(w.invites, { families: inv.families })}</p>
        <h1 className="ic-script ic-card-names">
          {inv.groom.name} <span className="ic-amp">&amp;</span> {inv.bride.name}
        </h1>
        <p className="ic-card-when">
          {fn.name} · {fmtDate(fn.start, inv.lang)} · {fmtTime(fn.start, inv.lang)}
        </p>
        {venue && (
          <p className="ic-card-where">
            {venue.name}
            {venue.address ? `, ${venue.address}` : ''}
          </p>
        )}
        {inv.events.length > 1 && (
          <div className="ic-card-fns">
            <p className="ic-caps">{w.yourFunctions}</p>
            <ul>
              {inv.events.map((e) => (
                <li key={e.id}>
                  {e.name} · {fmtDay(e.start, inv.lang)}
                </li>
              ))}
            </ul>
          </div>
        )}
        <figure className="ic-card-qr">
          <QrCode text={link} label={w.cardScan} className="ic-card-qr-code" />
          <figcaption>{w.cardScan}</figcaption>
        </figure>
      </article>
    </div>
  );
}
