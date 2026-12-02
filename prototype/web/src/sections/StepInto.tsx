import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { useSurface } from '../theme/useSurface';
import { endAnimations } from '../app/pageLeave';

gsap.registerPlugin(ScrollTrigger);
const SI = config.home.stepInto;

/** a small seeded generator, so the scene is laid out the same way on every visit */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Step into the celebration (E01): a doorway in a wall, and a celebration behind it, in real CSS 3D (one perspective,
 * layers at depth). While the panel stays in view (CSS sticky, `trackVh` of scroll, scrubbed), the doors swing open,
 * the view travels through the arch, light strings, soft lights and rose petals pass at their own depths (parallax),
 * the petals gather round the words (gather, never scatter: L-31) and the words arrive. Faith-neutral: a plain round
 * arch, roses and greenery, strings of light. The 2d tier runs the same scene (it needs no WebGL); the static tier
 * shows its last frame. The scene's art is decorative; its words are the section's heading and line.
 */
export function StepInto() {
  const { c, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const surface = useSurface('stepInto');
  const k = c.stepInto;
  const still = tier === 'static';
  const travel = SI.perspectivePx * SI.travelZ;

  const petals = useMemo(() => {
    const r = seeded(7);
    return Array.from({ length: SI.petals }, (_, i) => {
      const a = (i / SI.petals) * Math.PI * 2 + r() * 0.5;
      const far = 0.8 + r() * 0.5;
      return {
        // spread (from) and gathered (to) positions, in shares of the screen's width and height
        sx: Math.cos(a) * 0.62 * far,
        sy: Math.sin(a) * 0.5 * far,
        gx: Math.cos(a) * (0.42 + r() * 0.06),
        gy: Math.sin(a) * (0.33 + r() * 0.05),
        rot: Math.round(r() * 360),
        s: 0.7 + r() * 0.6,
      };
    });
  }, []);
  const orbs = useMemo(() => {
    const r = seeded(19);
    return Array.from({ length: SI.orbs }, () => ({ x: 8 + r() * 84, y: 6 + r() * 70, s: 3 + r() * 7, o: 0.35 + r() * 0.5, d: r() * 6 }));
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || still) return;
    const q = (s: string) => el.querySelector<HTMLElement | SVGElement>(s)!;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: { trigger: q('.ce-track'), start: 'top top', end: 'bottom bottom', scrub: SI.scrub, invalidateOnRefresh: true },
      });
      tl.to(q('.ce-door--l'), { scaleX: 0.05, skewY: -7, transformOrigin: '0% 50%', ease: 'power2.inOut', duration: SI.doorsTo }, 0)
        .to(q('.ce-door--r'), { scaleX: 0.05, skewY: 7, transformOrigin: '100% 50%', ease: 'power2.inOut', duration: SI.doorsTo }, 0)
        .fromTo(q('.ce-spill'), { opacity: 0.25 }, { opacity: 1, ease: 'none', duration: SI.doorsTo }, 0)
        .fromTo(q('.ce-scene'), { z: 0 }, { z: travel, ease: 'power1.inOut', duration: SI.travelTo - SI.travelFrom }, SI.travelFrom)
        .to(q('.ce-front'), { autoAlpha: 0, ease: 'none', duration: 0.07 }, SI.travelTo - 0.1);
      const ps = el.querySelectorAll<HTMLElement>('.ce-petal');
      tl.fromTo(
        ps,
        { x: (i: number) => petals[i]!.sx * window.innerWidth, y: (i: number) => petals[i]!.sy * window.innerHeight },
        { x: (i: number) => petals[i]!.gx * window.innerWidth, y: (i: number) => petals[i]!.gy * window.innerHeight, ease: 'power2.out', duration: 1 - SI.travelFrom },
        SI.travelFrom,
      );
      tl.fromTo(q('.ce-words-in'), { autoAlpha: 0, y: 46 }, { autoAlpha: 1, y: 0, ease: 'power2.out', duration: 1 - SI.wordsFrom }, SI.wordsFrom);
      // the timeline spans the whole track (0 to 1)
      tl.set({}, {}, 1);
    }, el);
    return () => endAnimations(ctx);
  }, [still, lang, travel, petals]);

  // the front wall's arch (the ArchArt geometry, 260 x 360, scaled 2.2 and set on the wall's floor line)
  const roses: [number, number, number][] = [
    [88, 66, 13], [70, 82, 11], [104, 52, 10], [56, 102, 12], [44, 124, 10], [40, 150, 11], [36, 176, 9], [122, 44, 9], [62, 128, 8], [214, 330, 11], [232, 318, 9],
  ];
  const leaves: [number, number, number][] = [
    [76, 58, -40], [96, 44, -60], [60, 74, -20], [48, 94, 10], [36, 116, 20], [30, 140, 30], [28, 168, 40], [30, 196, 50], [118, 36, -70], [138, 40, -90], [52, 140, 60], [64, 112, 40], [222, 336, -30], [242, 326, 20], [204, 320, -60],
  ];

  return (
    <section
      ref={root}
      id="celebrate"
      className={`ce${still ? ' ce--still' : ''}`}
      data-surface={surface}
      aria-labelledby="ce-title"
      style={{ '--ce-track': `${SI.trackVh}vh`, '--ce-p': `${SI.perspectivePx}px`, '--ce-travel': `${travel}px` } as CSSProperties}
    >
      <div className="ce-track">
        <div className="ce-stage">
          <div className="ce-scene">
            {/* far: the hall's back wall with strings of light */}
            <div className="ce-layer ce-back" style={{ '--z': `${-SI.depth.back}px` } as CSSProperties} aria-hidden="true">
              <span className="ce-light" />
              <svg className="ce-strings" viewBox="0 0 2400 1400" preserveAspectRatio="none">
                <defs>
                  <radialGradient id="ce-bulb">
                    <stop offset="0" stopColor="#fffdf4" />
                    <stop offset="0.35" stopColor="var(--brand-door-light)" />
                    <stop offset="1" stopColor="var(--brand-door-light)" stopOpacity="0" />
                  </radialGradient>
                </defs>
                {[0, 1, 2].map((row) => {
                  const y0 = 260 + row * 150;
                  const sag = 120 + row * 40;
                  const pts = Array.from({ length: SI.bulbs }, (_, i) => {
                    const t = i / (SI.bulbs - 1);
                    const x = 120 + t * 2160;
                    const y = y0 + sag * 4 * t * (1 - t);
                    return [x, y] as const;
                  });
                  return (
                    <g key={row}>
                      <path d={`M 120 ${y0} Q 1200 ${y0 + sag * 2} 2280 ${y0}`} fill="none" stroke="color-mix(in srgb, var(--brand-gold) 60%, transparent)" strokeWidth="3.5" />
                      {pts.map(([x, y], i) => (
                        <circle key={i} cx={x} cy={y + 14} r={36} fill="url(#ce-bulb)" />
                      ))}
                    </g>
                  );
                })}
              </svg>
            </div>
            {/* soft lights at middle depth */}
            <div className="ce-layer ce-orbs" style={{ '--z': `${-SI.depth.orbs}px` } as CSSProperties} aria-hidden="true">
              {orbs.map((o, i) => (
                <span key={i} className="ce-orb" style={{ left: `${o.x}%`, top: `${o.y}%`, width: `${o.s}vmin`, height: `${o.s}vmin`, opacity: o.o, animationDelay: `${-o.d}s` }} />
              ))}
            </div>
            {/* rose petals that gather round the words */}
            <div className="ce-layer ce-petals" style={{ '--z': `${-SI.depth.petals}px` } as CSSProperties} aria-hidden="true">
              {petals.map((p, i) => (
                <span
                  key={i}
                  className="ce-petal"
                  style={
                    {
                      '--rot': `${p.rot}deg`,
                      '--s': p.s,
                      ...(still ? { transform: `translate(${(p.gx * 100).toFixed(2)}vw, ${(p.gy * 100).toFixed(2)}vh)` } : {}),
                    } as CSSProperties
                  }
                >
                  <svg viewBox="0 0 40 56" width="40" height="56">
                    {/* a soft shadow drawn in, instead of a filter (a filter on every petal cost raster time) */}
                    <path d="M21 6C31 14 39 26 35 40C32 50 25 54 21 54C17 54 10 50 7 40C3 26 11 14 21 6Z" fill="rgb(0 0 0 / 0.16)" />
                    <path d="M20 2C30 10 38 22 34 36C31 46 24 50 20 50C16 50 9 46 6 36C2 22 10 10 20 2Z" fill="var(--brand-rose)" />
                    <path d="M20 8C24 18 25 30 20 46" fill="none" stroke="color-mix(in srgb, var(--brand-bloom-deep) 60%, transparent)" strokeWidth="1.2" />
                  </svg>
                </span>
              ))}
            </div>
            {/* the words, which arrive at full size at the end of the travel */}
            <div className="ce-layer ce-words" style={{ '--z': `${-SI.depth.words}px` } as CSSProperties}>
              <div className="ce-words-in">
                <p className="t-eyebrow ce-eyebrow">{k.eyebrow}</p>
                <h2 id="ce-title" className="ce-title t-display">
                  {k.title}
                </h2>
                <p className="ce-lead t-lead">{k.lead}</p>
              </div>
            </div>
            {/* near: the wall and its arch, with the doors */}
            <div className="ce-front" aria-hidden="true">
              <svg className="ce-wall" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice">
                <defs>
                  <linearGradient id="ce-stone" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor="color-mix(in srgb, var(--brand-stone) 84%, #5a5048)" />
                    <stop offset="0.3" stopColor="var(--brand-stone)" />
                    <stop offset="1" stopColor="color-mix(in srgb, var(--brand-stone) 80%, #5a5048)" />
                  </linearGradient>
                  <radialGradient id="ce-spill" cx="0.5" cy="0.78" r="0.5">
                    <stop offset="0" stopColor="var(--brand-door-light)" stopOpacity="0.5" />
                    <stop offset="1" stopColor="var(--brand-door-light)" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="ce-doorwood" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="color-mix(in srgb, var(--brand-stone) 92%, #ffffff)" />
                    <stop offset="1" stopColor="color-mix(in srgb, var(--brand-stone) 78%, #5a5048)" />
                  </linearGradient>
                </defs>
                <g transform="translate(514 208) scale(2.2)">
                  {/* the wall with the doorway cut out of it */}
                  <path
                    className="ce-wallface"
                    fillRule="evenodd"
                    d="M -400 -200 H 660 V 400 H -400 Z M 60 360 L 60 140 A 70 70 0 0 1 200 140 L 200 360 Z"
                  />
                  <ellipse className="ce-spill" cx="130" cy="220" rx="190" ry="210" fill="url(#ce-spill)" />
                  {/* the doors, hinged at the jambs; they swing inward */}
                  <g className="ce-door ce-door--l">
                    <path d="M 60 360 L 60 140 A 70 70 0 0 1 130 70 L 130 360 Z" fill="url(#ce-doorwood)" />
                    <path d="M 70 350 L 70 142 A 60 60 0 0 1 122 82 L 122 350 Z" fill="none" stroke="var(--brand-gold-deep)" strokeWidth="1.4" />
                    <circle cx="118" cy="236" r="3.2" fill="var(--brand-gold)" />
                  </g>
                  <g className="ce-door ce-door--r">
                    <path d="M 130 70 A 70 70 0 0 1 200 140 L 200 360 L 130 360 Z" fill="url(#ce-doorwood)" />
                    <path d="M 138 82 A 60 60 0 0 1 190 142 L 190 350 L 138 350 Z" fill="none" stroke="var(--brand-gold-deep)" strokeWidth="1.4" />
                    <circle cx="142" cy="236" r="3.2" fill="var(--brand-gold)" />
                  </g>
                  {/* the arch, its gold line, bases, roses and greenery */}
                  <path d="M 20 360 L 20 130 A 110 110 0 0 1 240 130 L 240 360 L 200 360 L 200 140 A 70 70 0 0 0 60 140 L 60 360 Z" fill="url(#ce-stone)" />
                  <path d="M 50 360 L 50 140 A 80 80 0 0 1 210 140 L 210 360" fill="none" stroke="var(--brand-gold-deep)" strokeWidth="1.2" />
                  <rect x="14" y="342" width="52" height="18" rx="3" fill="var(--brand-stone)" />
                  <rect x="194" y="342" width="52" height="18" rx="3" fill="var(--brand-stone)" />
                  {leaves.map(([x, y, a], i) => (
                    <ellipse key={`l${i}`} cx={x} cy={y} rx="12" ry="5" transform={`rotate(${a} ${x} ${y})`} fill="var(--brand-leaf)" />
                  ))}
                  {roses.map(([x, y, r], i) => (
                    <g key={`r${i}`}>
                      <circle cx={x} cy={y} r={r} fill={i % 4 === 3 ? 'var(--brand-bloom-deep)' : 'var(--brand-bloom)'} />
                      <path
                        d={`M ${x} ${y} m -${(r * 0.45).toFixed(1)} 0 a ${(r * 0.45).toFixed(1)} ${(r * 0.45).toFixed(1)} 0 1 1 ${(r * 0.9).toFixed(1)} 0 a ${(r * 0.3).toFixed(1)} ${(r * 0.3).toFixed(1)} 0 1 1 -${(r * 0.6).toFixed(1)} 0`}
                        fill="none"
                        stroke="color-mix(in srgb, var(--brand-bloom-deep) 75%, #000)"
                        strokeWidth="1"
                        opacity="0.6"
                      />
                    </g>
                  ))}
                </g>
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
