import { useEffect, useRef } from 'react';
import site from '../content/site.json';
import { inr, finalPaise } from '../lib/price';

const d = site.story;

function ChooseVisual() {
  return (
    <div className="sv sv-choose">
      <div className="sv-deck" aria-hidden="true">
        <img className="sv-cover sv-c1" src="/art/covers/01.jpg" alt="" width={471} height={1022} />
        <img className="sv-cover sv-c2" src="/art/covers/03.jpg" alt="" width={471} height={1022} />
        <img className="sv-cover sv-c3" src="/art/covers/02.jpg" alt="" width={471} height={1022} />
      </div>
      <div className="sv-tiers">
        <p className="sv-kicker font-montserrat">A design for every function</p>
        <div className="sv-tier-row font-poppins">
          <span>Classic</span><em className="font-cormorant">{inr(finalPaise)}</em>
          <span>Signature</span><em className="font-cormorant">{inr(finalPaise)}</em>
          <span>Atelier</span><em className="font-cormorant">{inr(finalPaise)}</em>
        </div>
      </div>
    </div>
  );
}

function BriefVisual() {
  return (
    <div className="sv sv-brief">
      <div className="sv-card">
        <div className="sv-card-head">
          <b className="font-cormorant">Your brief</b>
          <span className="font-poppins">✓ Saved automatically</span>
        </div>
        <div className="sv-field"><small className="font-montserrat">Names</small><span className="font-poppins">Aarav &amp; Meera</span></div>
        <div className="sv-field"><small className="font-montserrat">Date</small><span className="font-poppins">14–16 February 2027</span></div>
        <div className="sv-field"><small className="font-montserrat">Venue</small><span className="font-poppins">Udaipur</span></div>
        <div className="sv-field"><small className="font-montserrat">Photos &amp; music</small><span className="font-poppins">3 photos · one song</span></div>
      </div>
      <div className="sv-draft">
        <div className="sv-mini-phone">
          <img src="/art/tdy-draft-cover-DNth6W1k.webp" alt="" width={390} height={844} />
        </div>
        <div className="sv-draft-copy">
          <b className="font-cormorant">Your draft is ready.</b>
          <p className="font-poppins">Review it privately before anyone else sees it.</p>
          <div className="sv-btns font-cinzel"><span>Approve</span><span>Request changes</span></div>
        </div>
      </div>
    </div>
  );
}

function ChatVisual() {
  return (
    <div className="sv sv-chat">
      <div className="sv-chat-head">
        <i aria-hidden="true" />
        <div><b className="font-cormorant">Wedding guests</b><small className="font-poppins">WhatsApp</small></div>
      </div>
      <div className="sv-bubble sv-bubble-in font-poppins">
        <span className="sv-link-card">
          <img src="/art/tdy-wa-link-clean.webp" alt="" width={1024} height={848} />
          <span>
            <b className="font-cormorant">Aarav &amp; Meera</b>
            <small>invitationhub · one link</small>
          </span>
        </span>
      </div>
      <img className="sv-reply" src="/art/tdy-wa-reply-1Rcr_MbK.webp" alt="" width={660} height={132} />
      <div className="sv-bubble sv-bubble-out font-poppins">Joyfully accepts · 2 guests</div>
      <div className="sv-rsv">
        <div className="sv-rsv-head"><b className="font-cormorant">Your RSVPs</b><span className="font-montserrat">● Live</span></div>
        <div className="sv-row font-poppins"><span>Joyfully accepts</span><b>2 guests</b></div>
        <div className="sv-row font-poppins"><span>Joyfully accepts · gluten-free</span><b>1 guest</b></div>
        <div className="sv-row font-poppins"><span>Regretfully declines</span><b>—</b></div>
      </div>
    </div>
  );
}

const visuals = [<ChooseVisual key="1" />, <BriefVisual key="2" />, <ChatVisual key="3" />];

/* The pinned story's driver. The reference runs this on view timelines with
   `animation-range: cover 22% cover 78%` and its t5-vshow keyframes; we keep that mapping
   but step it from scroll position, so it behaves identically where scroll-driven CSS
   animations are inactive (and it can be measured). The CSS path stays as the fallback;
   while this driver runs, the `story-js` class turns it off. */
const INK: [number, number, number] = [187, 165, 157]; // --story-mute
const WINE: [number, number, number] = [89, 38, 47]; // --wine
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function frame(t: number) {
  // t5-vshow: 0% 0 -> 18% 1 -> 82% 1 -> 100% 0, with the same translate / scale / blur.
  if (t < 0.18) {
    const k = t / 0.18;
    return { opacity: k, y: 30 * (1 - k), scale: 0.97 + 0.03 * k, blur: 6 * (1 - k) };
  }
  if (t <= 0.82) return { opacity: 1, y: 0, scale: 1, blur: 0 };
  const k = (t - 0.82) / 0.18;
  return { opacity: 1 - k, y: -20 * k, scale: 1, blur: 6 * k };
}

function mix(a: [number, number, number], b: [number, number, number], k: number) {
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)}, ${Math.round(a[1] + (b[1] - a[1]) * k)}, ${Math.round(a[2] + (b[2] - a[2]) * k)})`;
}

function usePinnedStory(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;

    const layers = Array.from(el.querySelectorAll<HTMLElement>('.story-layer'));
    const rows = Array.from(el.querySelectorAll<HTMLElement>('.rail-row'));
    const steps = Array.from(el.querySelectorAll<HTMLElement>('.story-step'));
    if (!layers.length || !steps.length) return;

    const desktop = window.matchMedia('(min-width: 1080px)');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    const clear = () => {
      el.classList.remove('story-js');
      for (const l of layers) { l.style.opacity = ''; l.style.transform = ''; l.style.filter = ''; }
      for (const r of rows) r.style.color = '';
    };

    const apply = () => {
      if (!desktop.matches || reduce.matches) { clear(); return; }
      el.classList.add('story-js');
      const vh = window.innerHeight;
      steps.forEach((step, i) => {
        const r = step.getBoundingClientRect();
        // cover progress: 0 as the step's top reaches the viewport bottom, 1 as its bottom leaves the top
        const cover = (vh - r.top) / (r.height + vh);
        const t = clamp01((cover - 0.22) / (0.78 - 0.22));
        const layer = layers[i];
        const row = rows[i];
        if (layer) {
          const f = frame(t);
          layer.style.opacity = f.opacity.toFixed(3);
          layer.style.transform = `translate3d(0, ${f.y.toFixed(2)}px, 0) scale(${f.scale.toFixed(3)})`;
          layer.style.filter = f.blur > 0.01 ? `blur(${f.blur.toFixed(2)}px)` : 'none';
        }
        if (row) {
          const k = t < 0.12 ? t / 0.12 : t > 0.88 ? (1 - t) / 0.12 : 1;
          row.style.color = mix(INK, WINE, k);
        }
      });
    };

    const onScroll = () => { apply(); };

    apply();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    desktop.addEventListener('change', onScroll);
    reduce.addEventListener('change', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      desktop.removeEventListener('change', onScroll);
      reduce.removeEventListener('change', onScroll);
      clear();
    };
  }, [root]);
}

export default function Story() {
  const root = useRef<HTMLElement>(null);
  usePinnedStory(root);

  return (
    <section id="how-it-works" className="story" aria-labelledby="story-heading" ref={root}>
      <div className="story-wrap">
        <div className="story-head">
          <span className="font-montserrat">{d.left}</span>
          <span className="font-montserrat">{d.right}</span>
        </div>

        <div className="story-grid">
          <div className="story-rail" aria-hidden="true">
            {d.steps.map((s) => (
              <div key={s.n} className="rail-row">
                <span className="rail-n font-cormorant">{s.n}</span>
                <span className="rail-label font-poppins">{s.rail}</span>
              </div>
            ))}
          </div>

          <div className="story-vis" aria-hidden="true">
            {visuals.map((v, i) => (
              <div key={i} className={`story-layer layer-${i + 1}`}>{v}</div>
            ))}
          </div>

          <div className="story-steps" id="story-heading">
            {d.steps.map((s, i) => (
              <details key={s.n} className={`story-step step-${i + 1}`} open>
                <summary>
                  <span className="step-n font-cormorant">{s.n}</span>
                  <h3 className="font-playfair">{s.headline}</h3>
                  <svg className="step-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                </summary>
                <div className="step-body">
                  <p className="font-poppins">{s.body}</p>
                  <a className="step-link font-poppins" href={i === 0 ? '#plans' : i === 1 ? '#inside' : '#faq'}>{s.link} →</a>
                  <div className="step-mobile-vis" aria-hidden="true">{visuals[i]}</div>
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
