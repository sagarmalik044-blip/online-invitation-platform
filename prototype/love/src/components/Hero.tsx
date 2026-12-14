import { useState, type CSSProperties } from 'react';
import site from '../content/site.json';

const h = site.hero;
const mobileById = Object.fromEntries(h.stickersMobile.map((m) => [m.id, m]));

export default function Hero() {
  const [paused, setPaused] = useState(false);

  return (
    <section className={`hero${paused ? ' is-paused' : ''}`} id="hero" aria-labelledby="hero-title">
      <div className="hero-glow" aria-hidden="true" />

      <div className="hero-copy">
        <h1 id="hero-title" className="hero-title">
          <span className="hero-line font-cinzel">{h.line1}</span>
          <span className="hero-script font-cormorant">{h.line2}</span>
          <span className="hero-line font-cinzel">{h.line3}</span>
        </h1>

        <p className="hero-sub font-poppins">{h.sub}</p>

        <a className="cta-pill" href="#plans">
          <span className="font-vibes">{h.cta}</span>
        </a>

        <p className="hero-rule font-montserrat">
          <span aria-hidden="true">✦</span> {h.rule} <span aria-hidden="true">✦</span>
        </p>
      </div>

      <div className="hero-stage">
        <div className="phone hero-phone">
          <div className="phone-screen">
            <img className="phone-hero-img" src="/art/lace-hero-poster.webp" alt="A lace invitation inside a phone frame" width={1080} height={2166} />
            <button
              type="button"
              className="phone-chip phone-chip-pause"
              aria-pressed={paused}
              aria-label={paused ? 'Resume the floating artwork' : 'Pause the floating artwork'}
              onClick={() => setPaused((v) => !v)}
            >
              {paused ? (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1l8 5-8 5z" fill="currentColor" /></svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1h2v10H3zM7 1h2v10H7z" fill="currentColor" /></svg>
              )}
            </button>
            <span className="phone-chip phone-chip-sound" aria-hidden="true">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4h2l3-3v10L4 8H2z" fill="currentColor" /><path d="M8 3.5c1 .8 1 4.2 0 5" fill="none" stroke="currentColor" strokeWidth="1" /></svg>
            </span>
          </div>
        </div>

        {h.stickers.map((s) => {
          const m = mobileById[s.id];
          // Desktop placement from site.json hero.stickers; the mobile placement (reference 390
          // measurements → hero.stickersMobile) reaches CSS through these custom properties
          // (sections.css, max-width: 639px).
          const style = {
            '--s-left': `${s.left}%`,
            '--s-top': `${s.top}%`,
            '--s-w': `${s.w}px`,
            ...(m ? { '--s-m-left': `${m.left}%`, '--s-m-top': `${m.top}%`, '--s-m-w': `${m.width}px` } : {}),
          } as unknown as CSSProperties;
          return (
            <img
              key={s.id}
              className={`sticker sticker-${s.id} float-${s.float}`}
              src={`/art/${s.file}`}
              alt=""
              aria-hidden="true"
              width={s.w}
              height={s.h}
              style={style}
            />
          );
        })}
      </div>
    </section>
  );
}
