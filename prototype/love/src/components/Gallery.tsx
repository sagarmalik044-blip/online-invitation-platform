import { useLang } from '../i18n';

/* LOVE-11 (OD-36): "Photo gallery" — a sample gallery of protected-viewing tiles built from
   our own sticker art (no new art files, the 52-file manifest is unchanged). The tile art
   and tones are structural; alt text, captions and labels come from the dictionary. */
const TILES = [
  { file: 'lri-sticker-swans.webp', tone: 'gl-tone-a' },
  { file: 'lri-sticker-locket.webp', tone: 'gl-tone-b' },
  { file: 'lri-sticker-envelope.webp', tone: 'gl-tone-c' },
  { file: 'lri-sticker-rings.webp', tone: 'gl-tone-d' },
  { file: 'lri-sticker-bouquet.webp', tone: 'gl-tone-e' },
  { file: 'lri-sticker-villa.webp', tone: 'gl-tone-f' },
];

export default function Gallery() {
  const { c } = useLang();
  const d = c.gallery;
  return (
    <section id="gallery" className="gl" aria-labelledby="gl-title">
      <div className="wrap wrap-7xl">
        <div className="gl-head">
          <div>
            <span className="pill-outline font-cinzel">{d.eyebrow}</span>
            <h2 id="gl-title" className="gl-title font-cormorant">{d.heading}</h2>
          </div>
          <div className="gl-side">
            <p className="gl-lead font-poppins">{d.lead}</p>
            <p className="gl-badges">
              <span className="gl-badge font-cinzel">
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                  <rect x="5" y="10.5" width="14" height="10" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
                  <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
                </svg>
                {d.protected}
              </span>
              <span className="gl-note font-poppins">{d.note}</span>
            </p>
          </div>
        </div>
        <ul className="gl-grid">
          {TILES.map((t, i) => {
            const item = d.items[i];
            if (!item) return null;
            return (
              <li key={t.file} className="gl-item">
                <figure>
                  <div className={`gl-tile ${t.tone}`}>
                    <img src={`/art/${t.file}`} alt={item.alt} loading="lazy" />
                    <span className="gl-wm font-cinzel" aria-hidden="true">{d.watermark}</span>
                  </div>
                  <figcaption className="gl-cap">
                    <span className="font-poppins">{item.caption}</span>
                    <span className="gl-likes">
                      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill="currentColor" />
                      </svg>
                      <span className="sr-only">{d.likes}</span>
                    </span>
                  </figcaption>
                </figure>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
