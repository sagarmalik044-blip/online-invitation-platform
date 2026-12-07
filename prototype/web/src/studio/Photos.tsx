import { useEffect, useState } from 'react';
import { KEYS, readJSON, writeJSON } from '../invite/storage';
import type { EventData, Lang, Memory } from '../invite/model';
import config from './config.json';
import { newId } from './store';
import { Dialog, Field, t, when, useWords } from './ui';
import { dataUrlBytes, makeZip } from './zip';
import { creditSale } from '../portal/attribution';

/** the host's purchase of the event's photo download (FR-DL-01); a test payment in the prototype */
interface Purchase {
  ref: string;
  at: number;
  test: true;
}
/** a prepared download (FR-DL-03): the photos of that moment, a link that expires, and when it was downloaded */
interface PhotoExport {
  id: string;
  at: number;
  expires: number;
  ids: string[];
  downloads: number[];
}

const refCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 6)
    .toUpperCase();
/** a file name without the characters Windows and macOS refuse */
const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').trim() || 'guest';

/**
 * The guests' photos for the host (UJ-06, UJ-07): locked until the host buys the download for the whole event
 * (L-25; one price per event, set by admin, OD-08a), with a notice when guests add photos (L-26). Buying opens a
 * checkout (a test payment here: no money moves; in the product the active gateway's payment page, a verified payment,
 * the ledger and a GST invoice, WP-5 and WP-11). After it the photos show and the host prepares a download: a zip of
 * the photos of that moment, with a link that expires (FR-DL-03) and a download log; photos added later go into the
 * next one; reported photos are left out (UJ-07.F2).
 */
export function GuestPhotos({ ev, ui, tick, onToast }: { ev: EventData; ui: Lang; tick: number; onToast: (s: string) => void }) {
  const w = useWords();
  const C = config.photoDownload;
  const photos = readJSON<Memory[]>(KEYS.memories(ev.id), []);
  const visible = photos.filter((m) => !m.reported);
  const reported = photos.length - visible.length;
  const couple = `${ev.groom.name} & ${ev.bride.name}`;
  const [purchase, setPurchase] = useState<Purchase | null>(() => readJSON<Purchase | null>(KEYS.photoPurchase(ev.id), null));
  const [exports, setExports] = useState<PhotoExport[]>(() => readJSON<PhotoExport[]>(KEYS.photoExports(ev.id), []));
  const [buying, setBuying] = useState(false);
  // the notice counts the photos added since the host last looked; looking now marks them seen for next time
  const [since] = useState(() => readJSON<number>(KEYS.photosSeen(ev.id), 0));
  useEffect(() => {
    writeJSON(KEYS.photosSeen(ev.id), Date.now());
  }, [ev.id, tick]);
  const fresh = visible.filter((m) => m.at > since).length;

  const saveExports = (next: PhotoExport[]) => {
    setExports(next);
    writeJSON(KEYS.photoExports(ev.id), next);
  };
  const buy = () => {
    const p: Purchase = { ref: `${C.refPrefix}-${refCode()}`, at: Date.now(), test: true };
    writeJSON(KEYS.photoPurchase(ev.id), p);
    // a host referred by a partner: the photo download counts for the partner too (BR-111)
    creditSale(readJSON<{ email: string } | null>(KEYS.account, null)?.email ?? '', { kind: 'photos', slug: ev.id }, p.ref);
    setPurchase(p);
    setBuying(false);
    onToast(t(w.unlockedToast, { ref: p.ref }));
  };
  const prepare = () => {
    const now = Date.now();
    saveExports([{ id: newId('dl'), at: now, expires: now + C.linkHours * 3600 * 1000, ids: visible.map((m) => m.id), downloads: [] }, ...exports]);
  };
  const download = (x: PhotoExport) => {
    const now = Date.now();
    if (now > x.expires) return;
    // a photo reported or deleted after the download was prepared is left out (UJ-07.F2)
    const current = new Map(readJSON<Memory[]>(KEYS.memories(ev.id), []).map((m) => [m.id, m]));
    const files = x.ids
      .map((id) => current.get(id))
      .filter((m): m is Memory => !!m && !m.reported)
      .map((m, i) => ({ name: `${String(i + 1).padStart(2, '0')} ${safeName(m.name)}.jpg`, data: dataUrlBytes(m.data) }));
    const url = URL.createObjectURL(makeZip(files));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName(t(w.zipName, { couple }))}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    saveExports(exports.map((e) => (e.id === x.id ? { ...e, downloads: [...e.downloads, now] } : e)));
  };

  return (
    <section className="st-photos-sec" aria-labelledby="st-photos-t">
      <h3 id="st-photos-t" className="st-h3">
        {w.photosTitle}
      </h3>
      <p className="st-hint">{w.photosHelp}</p>
      {fresh > 0 && (
        <p className="st-note st-photos-new" role="status">
          {purchase ? (fresh === 1 ? w.photosNewBoughtOne : t(w.photosNewBought, { n: fresh })) : fresh === 1 ? w.photosNewOne : t(w.photosNew, { n: fresh })}
        </p>
      )}
      {purchase && (
        <p className="st-import-sum">
          <span className="st-tag st-tag--replied">{t(w.boughtLine, { when: when(purchase.at, ui), ref: purchase.ref })}</span>
        </p>
      )}
      {photos.length === 0 ? (
        <p className="st-empty">{w.noPhotos}</p>
      ) : !purchase ? (
        <>
          <p className="st-muted">{t(w.photosCount, { n: photos.length, r: reported })}</p>
          {/* locked until the host buys the download for the event (L-25, FR-SOC-05) */}
          <ul className="st-locked-photos" aria-hidden="true">
            {visible.slice(0, 12).map((m) => (
              <li key={m.id}>
                <img src={m.data} alt="" />
              </li>
            ))}
          </ul>
          <p className="st-hint">{w.photosPriceLine}</p>
          <p className="st-btns">
            <button type="button" className="st-btn st-btn--primary" onClick={() => setBuying(true)}>
              {w.photosBuy}
            </button>
            <span className="st-hint">{w.photosBuyNote}</span>
          </p>
        </>
      ) : (
        <>
          <p className="st-muted">{t(w.photosCount, { n: photos.length, r: reported })}</p>
          <ul className="st-photos">
            {visible.map((m) => (
              <li key={m.id}>
                <img src={m.data} alt={t(w.photoAlt, { name: m.name })} loading="lazy" />
                <span className="st-photo-by">{t(w.photoBy, { name: m.name })}</span>
                <span className="st-muted st-small">{m.likes.length === 0 ? w.photoLikesNone : m.likes.length === 1 ? w.photoLikesOne : t(w.photoLikes, { n: m.likes.length })}</span>
              </li>
            ))}
          </ul>
          {reported > 0 && <p className="st-hint">{reported === 1 ? w.reportedOutOne : t(w.reportedOut, { n: reported })}</p>}
          <h4 className="st-h4">{w.exportsTitle}</h4>
          <p className="st-hint">{t(w.exportNote, { h: C.linkHours })}</p>
          <p className="st-btns">
            <button type="button" className="st-btn st-btn--primary" onClick={prepare} disabled={visible.length === 0}>
              {exports.length ? w.prepareAgain : w.prepare}
            </button>
          </p>
          {exports.length > 0 && (
            <ul className="st-exports">
              {exports.map((x) => {
                const live = Date.now() <= x.expires;
                const last = x.downloads[x.downloads.length - 1];
                return (
                  <li key={x.id}>
                    <span>
                      <strong>{t(w.exportLine, { n: x.ids.length, when: when(x.at, ui) })}</strong>
                      <span className="st-muted st-small">
                        {' · '}
                        {live ? t(w.exportUntil, { when: when(x.expires, ui) }) : w.exportExpired}
                        {' · '}
                        {last === undefined ? w.notDownloaded : x.downloads.length === 1 ? t(w.downloadedOne, { when: when(last, ui) }) : t(w.downloadedN, { n: x.downloads.length, when: when(last, ui) })}
                      </span>
                    </span>
                    <button type="button" className="st-btn st-btn--small" onClick={() => download(x)} disabled={!live}>
                      {w.downloadZip}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {buying && (
        <Dialog title={w.coTitle} onClose={() => setBuying(false)}>
          <dl className="st-checkout">
            <div>
              <dt>{w.coWhat}</dt>
              <dd>{t(w.coWhatV, { couple })}</dd>
            </div>
            <div>
              <dt>{w.coPhotos}</dt>
              <dd>{t(w.coCount, { n: visible.length })}</dd>
            </div>
            <div>
              <dt>{w.coPrice}</dt>
              <dd>{w.coPriceV}</dd>
            </div>
            <div>
              <dt>{w.coTax}</dt>
              <dd>{w.coTaxV}</dd>
            </div>
          </dl>
          <Field label={w.coCoupon} hint={w.coCouponNote}>
            {(id, d) => <input id={id} aria-describedby={d} type="text" disabled />}
          </Field>
          <p className="st-note">{w.coTest}</p>
          <div className="st-dialog-foot">
            <button type="button" className="st-btn" onClick={() => setBuying(false)}>
              {w.cancel}
            </button>
            <button type="button" className="st-btn st-btn--primary" onClick={buy}>
              {w.coPay}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
