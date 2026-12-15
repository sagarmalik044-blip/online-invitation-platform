import { useLang } from '../i18n';
import { fill } from '../lib/text';

export default function Reviews() {
  const { c } = useLang();
  const d = c.reviews;
  // sampleReviews (site.json) are sample reviews for the prototype — replace them with real verified reviews before launch.
  const s = c.sampleReviews;
  return (
    <section id="reviews" className="reviews" aria-labelledby="reviews-title">
      <div className="wrap wrap-7xl">
        <div className="reviews-head">
          <div className="reviews-left">
            <span className="pill-outline font-cinzel">{d.eyebrow}</span>
            <h2 id="reviews-title" className="font-cormorant">{d.heading}</h2>
            <p className="font-poppins">{d.lead}</p>
          </div>
          <div className="reviews-rating" aria-label={fill(d.aria.rating, { value: s.ratingValue, note: s.ratingNote.toLowerCase() })}>
            <p className="rating-value font-cormorant">{s.ratingValue}</p>
            <div>
              <p className="rating-stars" aria-hidden="true">{s.ratingStars}</p>
              <p className="rating-note font-poppins">{s.ratingNote}</p>
            </div>
          </div>
        </div>

        <div className="review-wall">
          {s.items.map((r) => (
            <article key={r.name} className="review-card">
              <p className="review-stars" aria-hidden="true">{r.stars}</p>
              <p className="review-note font-poppins">“{r.quote}”</p>
              <div className="review-meta">
                <span className="review-name font-cinzel">{r.name}</span>
                <span className="review-sub font-poppins">{r.sub}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
