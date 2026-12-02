import { useRef } from 'react';
import { gsap } from 'gsap';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';

const AI = config.home.ai;

/**
 * Start from your card (E01; spec homepage row 7, WIREFRAMES §1 item 7, AI_ARCHITECTURE: event details read from a
 * photo or PDF in R1, always checked by the host before saving). An example panel: the uploaded card, a reading row,
 * then the details found, one by one, with the host's two choices. Its steps appear once, in sequence, when the panel
 * comes into view (the conversational assistant is R2, so this is not drawn as a chat). The notice and its link sit
 * under it. Static tier: the finished panel.
 */
export function Ai() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('ai');
  const k = c.ai;
  const privacy = config.legal.find((l) => l.id === AI.privacyId);
  useReveals(root, tier, lang, (el) => {
    const panel = el.querySelector<HTMLElement>('.ai-panel');
    if (!panel) return;
    const q = (s: string) => panel.querySelectorAll<HTMLElement>(s);
    // the steps wait hidden (the timeline's first state) until the panel comes into view, then play once
    const tl = gsap.timeline({ scrollTrigger: { trigger: panel, start: AI.start, once: true } });
    tl.from(q('.ai-file'), { opacity: 0, y: 24, duration: 0.8, ease: 'expo.out' })
      .from(q('.ai-status'), { opacity: 0, y: 14, duration: 0.6, ease: 'expo.out' }, '-=0.35')
      .call(() => panel.classList.add('is-done'), [], `+=${AI.readSec}`)
      .from(q('.ai-found'), { opacity: 0, y: 24, duration: 0.8, ease: 'expo.out' })
      .from(q('.ai-f'), { opacity: 0, x: -10, duration: 0.6, ease: 'expo.out', stagger: AI.fieldStagger }, '-=0.45')
      .from(q('.ai-acts'), { opacity: 0, y: 10, duration: 0.6, ease: 'expo.out' }, '-=0.3');
  });

  return (
    <section ref={root} id="assistant" className="section ai" data-surface={surface} aria-labelledby="ai-title">
      <div className="container ai-grid">
        <div className="ai-copy">
          <p className="t-eyebrow sec-eyebrow" data-rv="fade">
            <span className="sec-rule" aria-hidden="true" />
            {k.eyebrow}
          </p>
          <h2 id="ai-title" className="ai-title t-display" data-rv="fade">
            {k.title}
          </h2>
          <p className="ai-lead t-lead" data-rv="fade">
            {k.lead}
          </p>
        </div>
        <div className="ai-side">
          <div className={`ai-panel${tier === 'static' ? ' is-done' : ''}`} role="group" aria-label={k.demo}>
            <div className="ai-file">
              <span className="ai-thumb" aria-hidden="true">
                <span className="ai-thumb-n">{k.fields[0]?.v}</span>
              </span>
              <span className="ai-fname">{k.fileName}</span>
            </div>
            <p className="ai-status">
              <span className="ai-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <svg className="ai-tick" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="ai-st-a">{k.reading}</span>
              <span className="ai-st-b">{k.readDone}</span>
            </p>
            <div className="ai-found">
              <p className="ai-found-t">{k.found}</p>
              <dl className="ai-fields">
                {k.fields.map((f) => (
                  <div key={f.k} className="ai-f">
                    <dt>{f.k}</dt>
                    <dd>{f.v}</dd>
                  </div>
                ))}
              </dl>
              <div className="ai-acts" aria-hidden="true">
                <span className="ai-btn ai-btn--yes">{k.confirm}</span>
                <span className="ai-btn">{k.edit}</span>
              </div>
            </div>
          </div>
          <p className="ai-notice" data-rv="fade">
            {k.notice}{' '}
            {privacy?.url ? (
              <a className="u-link" href={privacy.url} rel="noopener">
                {k.noticeLink}
              </a>
            ) : (
              <span className="ph">
                {k.noticeLink} <small>({c.footer.placeholderLink})</small>
              </span>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
