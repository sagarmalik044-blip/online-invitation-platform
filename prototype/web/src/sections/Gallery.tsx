import { useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { config, useLang, type Content } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';

gsap.registerPlugin(ScrollTrigger);
const GL = config.home.gallery;
type GalleryId = keyof Content['gallery']['items'];

/**
 * Gallery showcase (E01; spec homepage row 10, WIREFRAMES §1 item 10): sample images in a masonry with a like heart,
 * a "Preview" watermark on each and the protected-viewing promise (FR-SOC-07, FR-MED-05: no download button for
 * guests, previews can be watermarked; no screenshot-proof claim). The items fade in row by row: those that come
 * into view together rise one after another. Images are lazy-loaded with their sizes reserved. Static tier: visible.
 */
export function Gallery() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('gallery');
  const k = c.gallery;
  useReveals(root, tier, lang, (el) => {
    const items = Array.from(el.querySelectorAll<HTMLElement>('.gl-item'));
    gsap.set(items, { opacity: 0, y: 34 });
    ScrollTrigger.batch(items, {
      start: 'top 90%',
      once: true,
      onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 1.05, ease: 'expo.out', stagger: GL.stagger, overwrite: true }),
    });
  });

  return (
    <section ref={root} id="gallery" className="section gl" data-surface={surface} aria-labelledby="gl-title">
      <div className="container">
        <div className="gl-head">
          <div>
            <p className="t-eyebrow sec-eyebrow" data-rv="fade">
              <span className="sec-rule" aria-hidden="true" />
              {k.eyebrow}
            </p>
            <h2 id="gl-title" className="gl-title t-display" data-rv="fade">
              {k.title}
            </h2>
          </div>
          <div className="gl-side">
            <p className="gl-lead" data-rv="fade">
              {k.lead}
            </p>
            <p className="gl-badges" data-rv="fade">
              <span className="gl-badge">
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                  <rect x="5" y="10.5" width="14" height="10" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
                  <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
                </svg>
                {k.protected}
              </span>
              <span className="gl-note">{k.note}</span>
            </p>
          </div>
        </div>
        <ul className="gl-grid">
          {GL.items.map((it) => {
            const w = k.items[it.id as GalleryId];
            return (
              <li key={it.id} className="gl-item">
                <figure className="gl-fig">
                  <div className="gl-ph">
                    <img src={`${GL.dir}${it.id}.webp`} width={it.w} height={it.h} alt={w.alt} loading="lazy" decoding="async" />
                    <span className="gl-wm" aria-hidden="true">
                      {k.watermark}
                    </span>
                  </div>
                  <figcaption className="gl-cap">
                    <span>{w.caption}</span>
                    {/* guests can like photos (L-29); a sample shows the heart only, never an invented count (R-1) */}
                    <span className="gl-likes">
                      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill="currentColor" />
                      </svg>
                      <span className="sr-only">{k.likes}</span>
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
