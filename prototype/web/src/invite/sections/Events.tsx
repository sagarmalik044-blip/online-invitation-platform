import { useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { Art, frameVars } from '../Art';
import { fill, fmtDay, fmtTime, isMapLink, type ArtKey, type Invitation } from '../model';
import config from '../config.json';
import { CalendarLinks } from './Extras';

const ART_KEYS = new Set<string>(['haldi', 'mehndi', 'sangeet', 'wedding', 'reception']);

/** Every function the guest is invited to, each on a velvet scroll that unrolls as it comes into view. */
export function Ceremonies({ inv }: { inv: Invitation }) {
  const { pack, words, lang } = inv;
  const venue = (id: string) => inv.venues.find((v) => v.id === id);
  const S = pack.scroll;
  const vars = {
    '--unroll-sec': `${pack.motion.scrollUnrollSec}s`,
    '--rod-ratio': String(S.rodRatio),
    '--body-top': `${-S.bodyTop}%`,
    '--body-bottom': `${-S.bodyBottom}%`,
    '--body-side': `${S.bodySide}%`,
  } as CSSProperties;
  return (
    <section className="ic-sec ic-cer" aria-labelledby="ic-cer-t" style={vars}>
      <h2 id="ic-cer-t" className="ic-script ic-h2" data-rv="">
        {words.festivities}
      </h2>
      <p className="ic-sub" data-rv="">
        {words.onlyYours}
      </p>
      <ol className="ic-cer-list">
        {inv.events.map((e) => {
          const v = venue(e.venue);
          return (
            <li key={e.id} className="ic-scroll" data-rv="unroll">
              <Art pack={pack} k="scrollRod" className="ic-rod ic-rod--top" label={false} />
              <div className="ic-scroll-body">
                <Art pack={pack} k="velvet" className="ic-velvet" label={false} tile />
                <div className="ic-scroll-in">
                  {ART_KEYS.has(e.art) && <Art pack={pack} k={e.art as ArtKey} className="ic-vignette" />}
                  <h3 className="ic-script ic-cer-name">{e.name}</h3>
                  <p className="ic-cer-when">
                    {fmtDay(e.start, lang)}
                    <br />
                    {fmtTime(e.start, lang)}
                  </p>
                  {v && <p className="ic-cer-where">{v.name}</p>}
                  <p className="ic-caps ic-cer-dress">
                    {words.dress} · {e.dress}
                  </p>
                  {v && isMapLink(v.map, config.mapHosts) && (
                    <a className="ic-link" href={v.map} target="_blank" rel="noopener noreferrer">
                      {words.directions}
                    </a>
                  )}
                  <CalendarLinks inv={inv} e={e} venue={v} />
                </div>
              </div>
              <Art pack={pack} k="scrollRod" className="ic-rod ic-rod--bottom" label={false} />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The couple's photos on a turning 3D ring; swipe, the arrows or the arrow keys turn it. */
export function Gallery({ inv }: { inv: Invitation }) {
  const { pack, words } = inv;
  const items = inv.gallery;
  const n = items.length;
  const [i, setI] = useState(0);
  const start = useRef<number | null>(null);
  const go = (d: number) => setI((v) => (v + d + n) % n);
  const down = (e: RPointerEvent) => (start.current = e.clientX);
  const up = (e: RPointerEvent) => {
    if (start.current == null) return;
    const dx = e.clientX - start.current;
    start.current = null;
    if (Math.abs(dx) > 30) go(dx < 0 ? 1 : -1);
  };
  return (
    <section className="ic-sec ic-gal" aria-labelledby="ic-gal-t">
      <Art pack={pack} k="courtyard" className="ic-gal-bg" />
      <div className="ic-gal-shade" aria-hidden="true" />
      <h2 id="ic-gal-t" className="ic-script ic-h2" data-rv="">
        {words.moments}
      </h2>
      <div
        className="ic-gal-ring"
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={() => (start.current = null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') go(1);
          else if (e.key === 'ArrowLeft') go(-1);
        }}
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label={`${words.moments}. ${words.momentsHint}`}
      >
        {items.map((src, k) => {
          let off = k - i;
          if (off > n / 2) off -= n;
          if (off < -n / 2) off += n;
          return (
            <figure key={k} className={`ic-gal-item${off === 0 ? ' is-on' : ''}`} style={{ '--off': off, '--abs': Math.abs(off) } as CSSProperties} aria-hidden={off !== 0}>
              {src ? (
                <img src={src} alt="" />
              ) : (
                // until the host adds a photo: the couple's seal (art 03) with their initials
                <span className="ic-gal-empty">
                  <Art pack={pack} k="seal" className="ic-gal-seal" label={false} />
                  <span className="ic-script ic-gal-i">{inv.initials}</span>
                </span>
              )}
            </figure>
          );
        })}
      </div>
      <div className="ic-gal-ctl">
        <button type="button" className="ic-round" onClick={() => go(-1)} aria-label={words.prev}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <p className="ic-gal-n" aria-live="polite">
          {fill(words.photo, { n: i + 1, total: n })}
        </p>
        <button type="button" className="ic-round" onClick={() => go(1)} aria-label={words.next}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </section>
  );
}

/** Each place the guest will go, in a palace window, with directions. */
export function Venues({ inv }: { inv: Invitation }) {
  const { pack, words } = inv;
  return (
    <section className="ic-sec ic-venues" aria-labelledby="ic-venues-t">
      <h2 id="ic-venues-t" className="ic-script ic-h2" data-rv="">
        {words.venues}
      </h2>
      <ul className="ic-venue-list" style={frameVars(pack.frames.jharokha)}>
        {inv.venues.map((v, k) => (
          <li key={v.id} className="ic-venue" data-rv="">
            <div className="ic-venue-win">
              <span className="ic-venue-map" aria-hidden="true" />
              <Art pack={pack} k="jharokha" className="ic-venue-frame" label={k === 0} />
            </div>
            <h3 className="ic-venue-name">{v.name}</h3>
            <p className="ic-venue-addr">{v.address}</p>
            {/* a map link only on an allowed map host (FR-CUST-11); the studio tells the host why another is left out */}
            {isMapLink(v.map, config.mapHosts) && (
              <a className="ic-btn" href={v.map} target="_blank" rel="noopener noreferrer">
                {words.directions}
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
