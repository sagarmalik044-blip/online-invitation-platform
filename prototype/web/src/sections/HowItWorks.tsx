import { useLayoutEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { useReveals } from '../app/reveals';
import { endAnimations } from '../app/pageLeave';

gsap.registerPlugin(ScrollTrigger);
const H = config.home.how;

/**
 * How it works (E01; spec homepage row 5): five steps. On screens at least `pinMinPx` wide the panel stays in view
 * (CSS sticky, no pin wrapper) while `stepVh` of scroll passes per step; one step is lit at a time, tied to the
 * scroll, its line opens and the drawing beside it changes (cross-fade plus a rise). A line along the steps fills
 * with the progress. Narrower screens and the static tier: the steps stack, every one open, each with its drawing.
 */
export function HowItWorks() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('how');
  const k = c.how;
  const n = k.steps.length;
  const stacked = tier === 'static';
  useReveals(root, tier, lang);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || stacked) return;
    const steps = Array.from(el.querySelectorAll<HTMLElement>('.how-step'));
    const ills = Array.from(el.querySelectorAll<HTMLElement>('.how-ill'));
    let last = -1;
    const set = (a: number) => {
      if (a === last) return;
      last = a;
      steps.forEach((s, i) => s.classList.toggle('is-on', i === a));
      ills.forEach((s, i) => s.classList.toggle('is-on', i === a));
    };
    set(0);
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el.querySelector('.how-track'),
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (s) => {
          el.style.setProperty('--how-p', s.progress.toFixed(4));
          set(Math.min(n - 1, Math.floor(s.progress * n)));
        },
      });
    }, el);
    return () => {
      endAnimations(ctx);
      steps.forEach((s) => s.classList.remove('is-on'));
      ills.forEach((s) => s.classList.remove('is-on'));
    };
  }, [tier, lang, n, stacked]);

  return (
    <section
      ref={root}
      id="how"
      className={`how${stacked ? ' how--stack' : ''}`}
      data-surface={surface}
      aria-labelledby="how-title"
      style={{ '--how-n': n, '--how-step': `${H.stepVh}vh`, '--how-min': `${H.pinMinPx}px` } as CSSProperties}
    >
      <div className="how-track">
        <div className="how-pin">
          <div className="container how-grid">
            <div className="how-copy">
              <p className="t-eyebrow sec-eyebrow" data-rv="fade">
                <span className="sec-rule" aria-hidden="true" />
                {k.eyebrow}
              </p>
              <h2 id="how-title" className="how-title t-display" data-rv="fade">
                {k.title}
              </h2>
              <ol className="how-steps" data-rv="items">
                {k.steps.map((s, i) => {
                  const Art = ART[i % ART.length]!;
                  return (
                    <li key={i} className="how-step">
                      <span className="how-num tabular" aria-hidden="true">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="how-t">
                        <span className="sr-only">{`${k.stepLabel} ${i + 1}: `}</span>
                        {s.t}
                      </span>
                      <span className="how-d">
                        <span>{s.d}</span>
                      </span>
                      <span className="how-inline" aria-hidden="true">
                        <Art />
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
            <div className="how-art" aria-hidden="true">
              {k.steps.map((_, i) => {
                const Art = ART[i % ART.length]!;
                return (
                  <div key={i} className="how-ill">
                    <Art />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- drawings (faith-neutral line art, theme colours) */
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const A = { fill: 'none', stroke: 'var(--accent)', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** 1. choose: three invitation cards fanned out, the front one with a monogram ring */
function ArtChoose() {
  return (
    <svg viewBox="0 0 320 320">
      <rect x="86" y="62" width="132" height="184" rx="6" transform="rotate(-12 152 154)" {...S} opacity="0.45" />
      <rect x="102" y="58" width="132" height="184" rx="6" transform="rotate(7 168 150)" {...S} opacity="0.65" />
      <rect x="94" y="70" width="132" height="184" rx="6" {...S} />
      <rect x="104" y="80" width="112" height="164" rx="3" {...A} opacity="0.7" />
      <circle cx="160" cy="134" r="22" {...A} />
      <circle cx="160" cy="134" r="14" {...S} />
      <path d="M124 186h72M136 200h48M144 214h32" {...S} />
    </svg>
  );
}

/** 2. make it yours: a card being written, a highlighted line and a caret */
function ArtPersonalise() {
  return (
    <svg viewBox="0 0 320 320">
      <rect x="78" y="56" width="164" height="208" rx="6" {...S} />
      <path d="M104 92h112M104 112h84" {...S} opacity="0.55" />
      <rect x="98" y="134" width="124" height="30" rx="4" {...A} />
      <path d="M110 149h70" {...S} />
      <path d="M190 140v18" {...A} strokeWidth="2.2" />
      <path d="M104 186h112M104 204h96M104 222h64" {...S} opacity="0.55" />
      <circle cx="236" cy="236" r="26" {...A} />
      <path d="M226 246l14-14 6 6-14 14h-6z" {...S} />
    </svg>
  );
}

/** 3. add guests: a list with round initials, two rows ticked */
function ArtGuests() {
  return (
    <svg viewBox="0 0 320 320">
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(0 ${70 + i * 48})`}>
          <circle cx="86" cy="16" r="15" {...S} />
          <path d="M116 10h96M116 24h60" {...S} opacity={i === 3 ? 0.4 : 0.75} />
          <rect x="226" y="4" width="24" height="24" rx="6" {...(i < 2 ? A : S)} opacity={i < 2 ? 1 : 0.5} />
          {i < 2 && <path d="M232 16l5 5 9-10" {...A} />}
        </g>
      ))}
    </svg>
  );
}

/** 4. share: one card, a link to three phones */
function ArtShare() {
  return (
    <svg viewBox="0 0 320 320">
      <rect x="122" y="52" width="76" height="104" rx="5" {...S} />
      <circle cx="160" cy="92" r="12" {...A} />
      <path d="M140 124h40M146 136h28" {...S} opacity="0.6" />
      <path d="M160 160v26M160 186L84 220M160 186l76 34M160 186v34" {...A} />
      {[60, 136, 212].map((x, i) => (
        <g key={i} transform={`translate(${x} 222)`}>
          <rect x="0" y="0" width="48" height="76" rx="9" {...S} />
          <path d="M14 22h20M12 34h24M16 46h16" {...S} opacity="0.55" />
        </g>
      ))}
    </svg>
  );
}

/** 5. see who is coming: a phone with replies ticked and a ring filling */
function ArtReplies() {
  return (
    <svg viewBox="0 0 320 320">
      <rect x="70" y="44" width="124" height="232" rx="18" {...S} />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${84 + i * 50})`}>
          <rect x="88" y="0" width="88" height="34" rx="10" {...S} opacity="0.7" />
          <path d="M100 17h40" {...S} opacity="0.6" />
          <path d="M152 18l5 5 9-10" {...A} />
        </g>
      ))}
      <circle cx="242" cy="122" r="36" {...S} opacity="0.35" />
      <path d="M242 86a36 36 0 1 1-34.2 47" {...A} strokeWidth="3" />
      <path d="M230 122l8 8 16-17" {...A} />
    </svg>
  );
}

const ART: (() => ReactElement)[] = [ArtChoose, ArtPersonalise, ArtGuests, ArtShare, ArtReplies];
