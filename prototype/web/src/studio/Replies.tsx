import { useMemo, useState } from 'react';
import { KEYS, readJSON, writeJSON } from '../invite/storage';
import { locale, type EventData, type Lang, type Memory, type Reply, type StudioGuest } from '../invite/model';
import { countReplies, downloadCsv, guestViews, ledger, markShagun, plainName } from './store';
import { t, when, useWords } from './ui';
import { GuestPhotos } from './Photos';
import type { GuestRemoval } from '../invite/sections/Extras';

/**
 * The replies (FR-EVT-07, FR-RSVP-03): the numbers at a glance, the answers per function with the people coming,
 * every guest's reply, the guests' photos and their download (UJ-07, `Photos.tsx`), the blessings to approve or hide
 * (BR-90), the shagun list, and CSV downloads (FR-EVT-08).
 */
export function Replies({ ev, guests, ui, tick, onToast }: { ev: EventData; guests: StudioGuest[]; ui: Lang; tick: number; onToast: (s: string) => void }) {
  const w = useWords();
  // `tick` changes when a guest opens a link or replies in another tab
  const views = useMemo(() => guestViews(guests), [guests, tick]);
  const per = countReplies(ev, views);
  const [marks, setMarks] = useState<Record<string, 'shown' | 'hidden'>>(() => readJSON(KEYS.blessings, {}));
  const mark = (token: string, m: 'shown' | 'hidden') => {
    const next = { ...marks, [token]: m };
    setMarks(next);
    writeJSON(KEYS.blessings, next);
  };
  const replied = views.filter((v) => v.reply);
  const coming = replied.reduce((s, v) => s + (Object.values(v.reply!.answers).some((a) => a === 'yes') ? v.reply!.party : 0), 0);
  const fnName = (id: string) => ev.events.find((e) => e.id === id)?.name || id;
  const blessings = replied.filter((v) => v.reply!.blessing);
  // the shagun list (FR-GIFT-06): read again on every change, and when a guest declares in another tab (`tick`)
  const [, setMarkTick] = useState(0);
  const rows = ledger(guests);
  const photos = readJSON<Memory[]>(KEYS.memories(ev.id), []);
  // replies from the event's shared link: matched to the list by name, never merged into a guest (FR-RSVP-06)
  const publicReplies = readJSON<Reply[]>(KEYS.publicReplies(ev.id), []);
  // guests who removed their data (UJ-12 step 3): no names, their answers only as totals
  const removals = readJSON<GuestRemoval[]>(KEYS.guestRemovals, []).filter((r) => r.eventId === ev.id);
  const removedTotals = ev.events
    .map((e) => {
      const a = removals.map((r) => r.answers[e.id]).filter(Boolean);
      return a.length ? t(w.removalsFn, { fn: e.name, yes: a.filter((x) => x === 'yes').length, maybe: a.filter((x) => x === 'maybe').length, no: a.filter((x) => x === 'no').length }) : '';
    })
    .filter(Boolean)
    .join(' · ');
  const inr = (n: number) => new Intl.NumberFormat(locale(ui), { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
  const declaredSum = rows.reduce((s2, r) => s2 + r.d.amount, 0);
  const confirmed = rows.filter((r) => r.d.status === 'confirmed');
  const confirmedSum = confirmed.reduce((s2, r) => s2 + r.d.amount, 0);
  const stWord = (st: string) => (st === 'confirmed' ? w.stConfirmed : st === 'disputed' ? w.stDisputed : w.stDeclared);
  const exportShagun = () =>
    downloadCsv('shagun.csv', [
      [w.colFrom, w.colAmount, w.colMessage, w.colWhen, w.colStatus],
      ...rows.map((r) => [r.d.anonymous ? w.anonymous : r.d.name || r.guest.name, r.d.amount, r.d.message, when(r.d.at, ui), stWord(r.d.status)]),
    ]);
  const state = (token: string) => (ev.blessingApproval === 'auto' ? (marks[token] === 'hidden' ? 'hidden' : 'shown') : marks[token] === 'shown' ? 'shown' : marks[token] === 'hidden' ? 'hidden' : 'waiting');

  const exportReplies = () =>
    downloadCsv('replies.csv', [
      [w.colName, w.colGroup, ...ev.events.map((e) => e.name), w.colParty, w.colBlessing, w.colWhen],
      ...views.map((v) => [
        v.guest.name,
        v.guest.group,
        ...ev.events.map((e) => (!v.guest.events.includes(e.id) ? '' : v.reply?.answers[e.id] ? w.answers[v.reply.answers[e.id]!] : w.colNone)),
        v.reply?.party ?? '',
        v.reply?.blessing ?? '',
        v.reply ? when(v.reply.at, ui) : '',
      ]),
    ]);

  return (
    <div className="st-page">
      <div className="st-page-head">
        <div>
          <h2 className="st-h2">{w.repliesTitle}</h2>
          <p className="st-hint">{w.repliesHelp}</p>
        </div>
        <button type="button" className="st-btn" onClick={exportReplies} disabled={guests.length === 0}>
          {w.exportReplies}
        </button>
      </div>

      <dl className="st-kpis">
        <div>
          <dt>{w.kGuests}</dt>
          <dd>{guests.length}</dd>
        </div>
        <div>
          <dt>{w.kSent}</dt>
          <dd>{views.filter((v) => v.guest.shared || v.opened || v.reply).length}</dd>
        </div>
        <div>
          <dt>{w.kOpened}</dt>
          <dd>{views.filter((v) => v.opened || v.reply).length}</dd>
        </div>
        <div>
          <dt>{w.kReplied}</dt>
          <dd>{replied.length}</dd>
        </div>
        <div>
          <dt>{w.kComing}</dt>
          <dd>{coming}</dd>
        </div>
        <div>
          <dt>{w.kShagun}</dt>
          <dd>{rows.length}</dd>
        </div>
        <div>
          <dt>{w.kPhotos}</dt>
          <dd>{photos.length}</dd>
        </div>
      </dl>

      {removals.length > 0 && (
        <p className="st-note st-removals" role="status">
          {removals.length === 1 ? t(w.removalsOne, { when: when(removals[removals.length - 1]!.at, ui) }) : t(w.removalsN, { n: removals.length, when: when(removals[removals.length - 1]!.at, ui) })}
          {removedTotals ? ' ' + t(w.removalsTotals, { list: removedTotals }) : null}
        </p>
      )}

      <h3 className="st-h3">{w.perFn}</h3>
      <div className="st-table-wrap">
        <table className="st-table st-table--nums">
          <thead>
            <tr>
              <th scope="col">{w.colFn}</th>
              <th scope="col">{w.colInvited}</th>
              <th scope="col">{w.colYes}</th>
              <th scope="col">{w.colMaybe}</th>
              <th scope="col">{w.colNo}</th>
              <th scope="col">{w.colNone}</th>
            </tr>
          </thead>
          <tbody>
            {per.map((r) => (
              <tr key={r.fn.id}>
                <th scope="row">{r.fn.name}</th>
                <td data-label={w.colInvited}>{r.invited}</td>
                <td data-label={w.colYes}>
                  {r.yes} <span className="st-muted st-small">({r.yesPeople === 1 ? w.peopleOne : t(w.peopleN, { n: r.yesPeople })})</span>
                </td>
                <td data-label={w.colMaybe}>{r.maybe}</td>
                <td data-label={w.colNo}>{r.no}</td>
                <td data-label={w.colNone}>{r.none}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="st-h3">{w.byGuest}</h3>
      {replied.length === 0 ? (
        <p className="st-empty">{w.noReplies}</p>
      ) : (
        <div className="st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                <th scope="col">{w.colName}</th>
                <th scope="col">{w.colAnswers}</th>
                <th scope="col">{w.colParty}</th>
                <th scope="col">{w.colConsent}</th>
                <th scope="col">{w.colWhen}</th>
              </tr>
            </thead>
            <tbody>
              {replied.map(({ guest: g, reply: r }) => (
                <tr key={g.id}>
                  <td data-label={w.colName}>
                    <strong>{r!.name || g.name}</strong>
                    {g.group && <span className="st-muted"> · {g.group}</span>}
                  </td>
                  <td data-label={w.colAnswers}>
                    <span className="st-chips">
                      {Object.entries(r!.answers).map(([id, a]) => (
                        <span key={id} className={`st-chip st-chip--${a}`}>
                          {fnName(id)}: {w.answers[a]}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td data-label={w.colParty}>{r!.party}</td>
                  <td data-label={w.colConsent}>{r!.consentThanks ? w.yes : w.no}</td>
                  <td data-label={w.colWhen}>{when(r!.at || Date.now(), ui)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {publicReplies.length > 0 && (
        <>
          <h3 className="st-h3">{w.publicTitle}</h3>
          <div className="st-table-wrap">
            <table className="st-table">
              <thead>
                <tr>
                  <th scope="col">{w.colName}</th>
                  <th scope="col">{w.colAnswers}</th>
                  <th scope="col">{w.colParty}</th>
                  <th scope="col">{w.colStatus}</th>
                </tr>
              </thead>
              <tbody>
                {publicReplies.map((r, i) => {
                  const hits = guests.filter((g) => plainName(g.name) === plainName(r.name) || (g.nameHi && plainName(g.nameHi) === plainName(r.name)));
                  return (
                    <tr key={i}>
                      <td data-label={w.colName}>
                        <strong>{r.name}</strong>
                      </td>
                      <td data-label={w.colAnswers}>
                        <span className="st-chips">
                          {Object.entries(r.answers).map(([id, a]) => (
                            <span key={id} className={`st-chip st-chip--${a}`}>
                              {fnName(id)}: {w.answers[a]}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td data-label={w.colParty}>{r.party}</td>
                      <td data-label={w.colStatus}>
                        <span className={`st-tag st-tag--${hits.length === 1 ? 'replied' : 'sent'}`}>
                          {hits.length === 1 ? t(w.matchOne, { name: hits[0]!.name }) : hits.length > 1 ? w.matchMany : w.matchNone}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <GuestPhotos ev={ev} ui={ui} tick={tick} onToast={onToast} />

      <h3 className="st-h3">{w.blessingsTitle}</h3>
      <p className="st-hint">{ev.blessingApproval === 'auto' ? w.blessHelpAuto : w.blessHelpHost}</p>
      {blessings.length === 0 ? (
        <p className="st-empty">{w.noBlessings}</p>
      ) : (
        <ul className="st-bless">
          {blessings.map(({ guest: g, reply: r }) => {
            const s = state(g.token);
            return (
              <li key={g.id}>
                <blockquote>{r!.blessing}</blockquote>
                <p className="st-muted">
                  {r!.name || g.name} · <span className={`st-tag st-tag--b-${s}`}>{s === 'shown' ? w.tagShown : s === 'hidden' ? w.tagHidden : w.tagWaiting}</span>
                </p>
                <span className="st-btns st-btns--tight">
                  {s !== 'shown' && (
                    <button type="button" className="st-btn st-btn--small st-btn--primary" onClick={() => mark(g.token, 'shown')}>
                      {w.approve}
                    </button>
                  )}
                  {s !== 'hidden' && (
                    <button type="button" className="st-btn st-btn--small" onClick={() => mark(g.token, 'hidden')}>
                      {w.hideBless}
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <h3 className="st-h3">{w.ledgerTitle}</h3>
      <p className="st-hint">{w.ledgerHelp}</p>
      {rows.length === 0 ? (
        <p className="st-empty">{w.noShagun}</p>
      ) : (
        <>
          <p className="st-import-sum">
            <span className="st-tag st-tag--sent">{t(w.totalDeclared, { amount: inr(declaredSum), n: rows.length })}</span>{' '}
            <span className="st-tag st-tag--replied">{t(w.totalConfirmed, { amount: inr(confirmedSum), n: confirmed.length })}</span>
          </p>
          <div className="st-table-wrap">
            <table className="st-table">
              <thead>
                <tr>
                  <th scope="col">{w.colFrom}</th>
                  <th scope="col">{w.colAmount}</th>
                  <th scope="col">{w.colMessage}</th>
                  <th scope="col">{w.colWhen}</th>
                  <th scope="col">{w.colStatus}</th>
                  <th scope="col">
                    <span className="sr-only">{w.markReceived}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.guest.id}-${r.index}`}>
                    <td data-label={w.colFrom}>{r.d.anonymous ? <em>{w.anonymous}</em> : r.d.name || r.guest.name}</td>
                    <td data-label={w.colAmount}>{inr(r.d.amount)}</td>
                    <td data-label={w.colMessage}>{r.d.message || '—'}</td>
                    <td data-label={w.colWhen}>{when(r.d.at, ui)}</td>
                    <td data-label={w.colStatus}>
                      <span className={`st-tag st-tag--${r.d.status === 'confirmed' ? 'replied' : r.d.status === 'disputed' ? 'bad' : 'sent'}`}>{stWord(r.d.status)}</span>
                    </td>
                    <td>
                      <span className="st-btns st-btns--tight">
                        {r.d.status !== 'confirmed' && (
                          <button
                            type="button"
                            className="st-btn st-btn--small"
                            onClick={() => {
                              markShagun(r, 'confirmed');
                              setMarkTick((n) => n + 1);
                            }}
                          >
                            {w.markReceived}
                          </button>
                        )}
                        {r.d.status !== 'disputed' && (
                          <button
                            type="button"
                            className="st-btn st-btn--small st-btn--quiet"
                            onClick={() => {
                              markShagun(r, 'disputed');
                              setMarkTick((n) => n + 1);
                            }}
                          >
                            {w.markNot}
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="st-btn st-btn--small" onClick={exportShagun}>
            {w.exportShagun}
          </button>
        </>
      )}
    </div>
  );
}
