import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { config, fill, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { is3D } from '../engine/tier';
import { addTick } from '../engine/ticker';
import { journey, layoutJourney, OCCASIONS, scrollForHero, scrollForHold, updateJourney, type HeroId } from '../engine/journey';
import { scrollToEl, scrollToY } from '../engine/scroll';
import { onReveal } from '../app/boot';
import { useStageLost } from '../app/stageStatus';
import { TLink } from '../components/TLink';
import { Arrow } from '../components/Arrow';
import { RollText, setFillOrigin, useMagnetic } from '../components/Micro';
import { PhoneScreen } from '../components/PhoneScreen';
import { overlay, registerOverlay } from '../app/phoneScreen';
import { Journey2D } from './Journey2D';
import { StoryBoards } from './StoryBoards';
import { MotifSvg, type Motif } from '../art/Motifs';
import { backdropCss } from '../theme/theme';
import occasionData from '../data/occasions.json';
import './story.css';

gsap.registerPlugin(SplitText);

/** beat starts of the story hero, for the ticks on its rail mark */
const STORY_BEATS = Object.values(config.story.beats).filter((b) => b > 0);

type Copy = { eyebrow: string; titleA: string; titleB: string; titleAccent: string; sub: string };
const TOKEN_MOTIF: Record<string, Motif> = { ringBox: 'ringBox', heart: 'heart', balloon: 'balloon', gift: 'gift', key: 'key', rose: 'rose', sparkle: 'sparkle' };

/**
 * The multi-hero journey (brief Part D): four full-viewport heroes in one pinned, scroll-scrubbed sequence on the
 * shared canvas (3D tiers) or on layered 2D compositions (2d tier). All words are DOM: headlines rise from line
 * masks and un-rotate, paragraphs rise line by line, layers drift at different speeds. A slim rail shows the
 * active hero; the fourth hero has labelled carousel controls (buttons and arrow keys) and occasion links.
 * Static tier / reduced motion: the four heroes are stacked, readable, with no pin and no scrubbing.
 */
export function Journey() {
  const { c, to, lang } = useLang();
  const { tier } = useTier();
  const lost = useStageLost();
  const section = useRef<HTMLElement>(null);
  const sticky = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);
  const [occ, setOcc] = useState(0);
  const staticTier = tier === 'static';
  const show2d = !staticTier && (!is3D(tier) || lost);
  const heroes = journey.heroes;
  const cta = useMagnetic<HTMLAnchorElement>(0.3);
  const storyIdx = heroes.indexOf('invite');
  // the story phone's screen over the canvas (3D tiers): DOM text aligned to the 3D screen by the stage
  const showOverlay = !staticTier && is3D(tier) && !lost && storyIdx >= 0;
  const quadRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showOverlay) return;
    registerOverlay(quadRef.current, screenRef.current);
    let alive = true;
    // bubble heights change with the fonts and the language
    document.fonts.ready.then(() => alive && overlay.anim?.measure());
    return () => {
      alive = false;
      registerOverlay(null, null);
    };
  }, [showOverlay, lang]);

  // review aid: ?hero=2 (1-based) jumps to that hero after the opening; &u=0.4 to a point inside its hold
  useEffect(() => {
    if (staticTier) return;
    const q = new URLSearchParams(window.location.search);
    const h = parseInt(q.get('hero') ?? '', 10);
    if (!Number.isFinite(h) || h < 1 || h > heroes.length) return;
    const u = parseFloat(q.get('u') ?? '');
    return onReveal(() => {
      window.setTimeout(() => scrollToY(Number.isFinite(u) ? scrollForHold(h - 1, u) : scrollForHero(h - 1), { immediate: true }), 60);
    });
  }, [staticTier, heroes.length]);

  // layout: section height from the configured scroll lengths; re-measured on resize
  useLayoutEffect(() => {
    if (staticTier) {
      journey.mounted = false;
      return;
    }
    const el = section.current!;
    const measure = () => {
      const vh = window.innerHeight;
      const top = el.getBoundingClientRect().top + window.scrollY;
      layoutJourney(top, vh);
      el.style.height = `${Math.round(journey.total + vh)}px`;
    };
    measure();
    journey.mounted = true;
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener('resize', measure);
    return () => {
      journey.mounted = false;
      ro.disconnect();
      window.removeEventListener('resize', measure);
      el.style.height = '';
    };
  }, [staticTier]);

  // per-frame: journey model, copy activation, parallax, rail
  useEffect(() => {
    if (staticTier) return;
    const st = sticky.current!;
    const blocks = Array.from(st.querySelectorAll<HTMLElement>('[data-hero-copy]'));
    const parA = blocks.map((b) => b.querySelector<HTMLElement>('[data-par="a"]'));
    const parB = blocks.map((b) => b.querySelector<HTMLElement>('[data-par="b"]'));
    const railItems = Array.from(rail.current?.querySelectorAll<HTMLElement>('[data-rail]') ?? []);
    const railFill = Array.from(rail.current?.querySelectorAll<HTMLElement>('[data-rail-fill]') ?? []);
    let active = -2;
    const activeRef = { value: -2 };
    let revealed = false;
    let lastOcc = -1;
    let lastSurface = '';
    let lastRailOpacity = '';
    const splits: SplitText[] = [];
    const tls: (gsap.core.Timeline | null)[] = blocks.map(() => null);

    // prepare masks: headline lines and paragraph lines start below their masks
    const q = (b: HTMLElement, sel: string) => Array.from(b.querySelectorAll<HTMLElement>(sel));
    blocks.forEach((b, i) => {
      const sub = b.querySelector<HTMLElement>('[data-sub]');
      if (sub)
        splits.push(
          SplitText.create(sub, {
            type: 'lines',
            mask: 'lines',
            linesClass: 'sl',
            autoSplit: true,
            aria: 'auto',
            // a re-split (fonts loaded, width changed) keeps each line where its block currently is
            onSplit: (self) => {
              gsap.set(self.lines, { yPercent: i === activeRef.value ? 0 : 110 });
            },
          }),
        );
      gsap.set(q(b, '.ln-i'), { yPercent: 112, rotate: 4 });
      gsap.set(q(b, '[data-fade]'), { opacity: 0, y: 16 });
      b.dataset.active = 'false';
    });

    const enter = (i: number) => {
      const b = blocks[i];
      if (!b) return;
      tls[i]?.kill();
      b.dataset.active = 'true';
      b.classList.remove('is-leaving');
      const t = gsap.timeline();
      const eb = q(b, '[data-fade="eyebrow"]');
      const rest = q(b, '[data-fade]:not([data-fade="eyebrow"])');
      if (eb.length) t.to(eb, { opacity: 1, y: 0, duration: 0.7, ease: 'expo.out' }, 0);
      t.to(q(b, '.ln-i'), { yPercent: 0, rotate: 0, duration: 1.05, ease: 'expo.out', stagger: 0.07 }, 0.06);
      const sl = q(b, '.sl');
      if (sl.length) t.to(sl, { yPercent: 0, duration: 0.9, ease: 'expo.out', stagger: 0.05 }, 0.24);
      if (rest.length) t.to(rest, { opacity: 1, y: 0, duration: 0.75, ease: 'expo.out', stagger: 0.06 }, 0.36);
      tls[i] = t;
    };
    const leave = (i: number) => {
      const b = blocks[i];
      if (!b) return;
      tls[i]?.kill();
      b.dataset.active = 'false';
      b.classList.add('is-leaving');
      const t = gsap.timeline({ onComplete: () => b.classList.remove('is-leaving') });
      const fades = q(b, '[data-fade]');
      const sl = q(b, '.sl');
      if (fades.length) t.to(fades, { opacity: 0, y: -10, duration: 0.28, ease: 'power2.inOut' }, 0);
      t.to(q(b, '.ln-i').reverse(), { yPercent: -108, rotate: -2, duration: 0.42, ease: 'power3.inOut', stagger: 0.03 }, 0);
      if (sl.length) t.to(sl, { yPercent: -108, duration: 0.34, ease: 'power3.inOut', stagger: 0.02 }, 0);
      // park below the mask again, ready for the next entrance from below
      t.set(q(b, '.ln-i'), { yPercent: 112, rotate: 4 });
      if (sl.length) t.set(sl, { yPercent: 110 });
      tls[i] = t;
    };

    const unReveal = onReveal(() => {
      revealed = true;
    });

    const storyAt = journey.heroes.indexOf('invite');
    const un = addTick((dt) => {
      updateJourney(dt);
      // the life inside the story phone's screen follows the story's scroll (the stage places the screen later in
      // this same frame)
      if (storyAt >= 0 && overlay.anim && Math.abs(journey.cam - storyAt) < 1.05) overlay.anim.update(journey.u[storyAt] ?? 0);
      if (!revealed) return;
      // which hero's words are on screen (they leave before a flight's midpoint and arrive after it)
      let a = journey.hero;
      if (journey.flight > 0) a = journey.flight < 0.38 ? journey.hero : journey.flight > 0.62 ? journey.hero + 1 : -1;
      if (journey.exit > 0.3) a = -1;
      if (a !== active) {
        if (active >= 0) leave(active);
        if (a >= 0) enter(a);
        active = a;
        activeRef.value = a;
        railItems.forEach((r, i) => r.setAttribute('aria-current', i === a ? 'step' : 'false'));
      }
      // parallax: titles and paragraphs drift at different speeds; offsets snap to whole device pixels so the
      // words are never resampled between pixels (soft text, run 3 QA-04)
      const dpr = window.devicePixelRatio || 1;
      const snap = (v: number) => Math.round(v * dpr) / dpr;
      for (let i = 0; i < blocks.length; i++) {
        const u = journey.u[i] ?? 0;
        const near = i === journey.hero || i === journey.hero + 1;
        if (!near) continue;
        let off = (0.5 - u) * 46;
        if (i === journey.hero && journey.flight > 0) off -= journey.flight * 120;
        if (i === journey.hero + 1 && journey.flight > 0) off += (1 - journey.flight) * 90;
        const pa = parA[i];
        const pb = parB[i];
        if (pa) pa.style.transform = `translate3d(0, ${snap(off)}px, 0)`;
        if (pb) pb.style.transform = `translate3d(0, ${snap(off * 0.55)}px, 0)`;
      }
      // rail progress
      for (let i = 0; i < railFill.length; i++) {
        const f = railFill[i]!;
        const v = journey.u[i] ?? 0;
        f.style.transform = `scaleY(${v.toFixed(3)})`;
      }
      const ro = journey.exit > 0.2 ? '0' : '1';
      if (ro !== lastRailOpacity && rail.current) {
        rail.current.style.opacity = ro;
        lastRailOpacity = ro;
      }
      // text surface follows the world (a light world flips the words to ink)
      if (journey.surface !== lastSurface) {
        st.dataset.surface = journey.surface;
        lastSurface = journey.surface;
      }
      const k = Math.round(journey.occ);
      if (k !== lastOcc) {
        lastOcc = k;
        setOcc(k);
      }
    }, 5);
    return () => {
      un();
      unReveal();
      tls.forEach((t) => t?.kill());
      splits.forEach((s) => s.revert());
    };
  }, [staticTier, lang]);

  // keyboard: focusing a hero's link brings that hero into view
  const focusHero = (i: number) => {
    if (staticTier) return;
    if (journey.hero === i && journey.flight === 0) return;
    scrollToY(scrollForHero(i), { immediate: false });
  };

  const occIndex = heroes.indexOf('occasions');
  const goOcc = (k: number) => {
    const n = OCCASIONS.length;
    const kk = ((k % n) + n) % n;
    if (staticTier) {
      setOcc(kk);
      return;
    }
    scrollToY(scrollForHero(occIndex, kk), { duration: 1.1 });
  };
  const onOccKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      goOcc(occ + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      goOcc(occ - 1);
    }
  };
  const occId = OCCASIONS[occ] ?? 'wedding';
  const occName = c.templates[occId as keyof typeof c.templates]?.name ?? '';

  const copyFor = (id: HeroId): Copy => c.journey[id];
  const H = (i: number, id: HeroId) => {
    const cp = copyFor(id);
    const Tag = i === 0 ? 'h1' : 'h2';
    return (
      <div key={id} className={`jr-copy jr-copy--${id}`} data-hero-copy="" data-hero={i} onFocusCapture={() => focusHero(i)}>
        <div className="jr-par" data-par="a">
          <p className="t-eyebrow jr-eyebrow" data-fade="eyebrow">
            <span className="jr-idx tabular">{String(i + 1).padStart(2, '0')}</span>
            {cp.eyebrow}
          </p>
          <Tag className="jr-title t-display" id={`jr-title-${id}`}>
            <span className="mask ln">
              <span className="ln-i">{cp.titleA}</span>
            </span>
            <span className="mask ln">
              <span className="ln-i">
                {cp.titleB} <span className="t-accent">{cp.titleAccent}</span>
              </span>
            </span>
          </Tag>
        </div>
        <div className="jr-par jr-side" data-par="b">
          <p className="jr-sub" data-sub="">
            {cp.sub}
          </p>
          {id === 'name' && (
            <div className="jr-actions" data-fade="">
              <TLink ref={cta} to={to(config.routes.templates)} className="pill pill-gold pill-lg" data-magnetic="" onPointerEnter={setFillOrigin}>
                <span className="pill-fill" aria-hidden="true" />
                <span className="pill-arrow" aria-hidden="true">
                  <Arrow size={15} />
                </span>
                <RollText>{c.journey.name.cta}</RollText>
              </TLink>
              <span className="scroll-cue" aria-hidden="true">
                <span className="cue-line" />
                {c.journey.name.scrollCue}
              </span>
            </div>
          )}
          {id === 'occasions' && (
            <div className="occ" data-fade="">
              <div className="occ-ctrl" role="group" aria-roledescription="carousel" aria-label={c.a11y.occasionCarousel} onKeyDown={onOccKey}>
                <button type="button" className="occ-btn" aria-label={c.a11y.occasionPrev} onClick={() => goOcc(occ - 1)} data-magnetic="">
                  <Arrow size={16} style={{ transform: 'scaleX(-1)' }} />
                </button>
                <p className="occ-name" aria-live="polite" aria-atomic="true">
                  <span key={occId} className="occ-name-i">
                    {occName}
                  </span>
                  <span className="sr-only">{fill(c.a11y.occasionStatus, { name: occName, n: String(occ + 1), total: String(OCCASIONS.length) })}</span>
                </p>
                <button type="button" className="occ-btn" aria-label={c.a11y.occasionNext} onClick={() => goOcc(occ + 1)} data-magnetic="">
                  <Arrow size={16} />
                </button>
              </div>
              <ul className="occ-chips" aria-label={c.a11y.occasionList}>
                {OCCASIONS.map((o, k) => (
                  <li key={o}>
                    <a
                      href={`#feat-${o}`}
                      className="occ-chip"
                      aria-current={k === occ ? 'true' : undefined}
                      onClick={(e) => {
                        const row = document.getElementById(`feat-${o}`);
                        if (!row) return;
                        e.preventDefault();
                        scrollToEl(row, -window.innerHeight * 0.3);
                      }}
                    >
                      {c.templates[o as keyof typeof c.templates]?.name}
                    </a>
                  </li>
                ))}
              </ul>
              <a
                className="u-link occ-link"
                href={`#feat-${occId}`}
                onClick={(e) => {
                  const row = document.getElementById(`feat-${occId}`);
                  if (!row) return;
                  e.preventDefault();
                  scrollToEl(row, -window.innerHeight * 0.3);
                }}
              >
                {fill(c.journey.occasions.linkLabel, { name: occName })}
              </a>
            </div>
          )}
        </div>
      </div>
    );
  };

  if (!config.features.journey) return null;

  if (staticTier) {
    return (
      <section className="journey is-static" data-surface="dark" aria-label={c.a11y.journey}>
        {heroes.map((id, i) => {
          const world = id === 'occasions' ? (OCCASIONS[occ] ?? 'wedding') : id;
          const cp = copyFor(id);
          const Tag = i === 0 ? 'h1' : 'h2';
          return (
            <article
              key={id}
              className={`jr-static jr-static--${id}`}
              data-surface-local=""
              data-surface={id === 'occasions' && world === 'babyShower' ? 'light' : 'dark'}
              style={{ background: backdropCss(`w:${world}`) } as CSSProperties}
            >
              <div className="jr-static-art" role="img" aria-label={c.a11y.art[id]}>
                {id === 'invite' ? <StoryBoards /> : <Journey2D.Static id={id} occ={occ} />}
              </div>
              <div className="jr-static-copy">
                <p className="t-eyebrow jr-eyebrow">
                  <span className="jr-idx tabular">{String(i + 1).padStart(2, '0')}</span>
                  {cp.eyebrow}
                </p>
                <Tag className="jr-title t-display">
                  {cp.titleA} {cp.titleB} <span className="t-accent">{cp.titleAccent}</span>
                </Tag>
                <p className="jr-sub">{cp.sub}</p>
                {id === 'name' && (
                  <TLink to={to(config.routes.templates)} className="pill pill-gold pill-lg">
                    <span>{c.journey.name.cta}</span>
                    <Arrow size={15} />
                  </TLink>
                )}
                {id === 'occasions' && (
                  <ul className="occ-static">
                    {OCCASIONS.map((o) => (
                      <li key={o}>
                        <a href={`#feat-${o}`} className="occ-chip">
                          <MotifSvg motif={TOKEN_MOTIF[(occasionData.tokens as Record<string, string>)[o] ?? 'sparkle'] ?? 'sparkle'} size={28} />
                          {c.templates[o as keyof typeof c.templates]?.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          );
        })}
      </section>
    );
  }

  return (
    <section ref={section} className="journey" data-surface="dark" aria-label={c.a11y.journey}>
      <div ref={sticky} className="jr-sticky" data-surface="dark" data-surface-local="" data-cursor="scroll">
        <Journey2D visible={show2d} />
        {showOverlay && (
          <>
            <div ref={quadRef} className="ps-quad">
              <PhoneScreen ref={screenRef} />
            </div>
            {/* an untransformed copy of the opened invitation: the stage draws the far beats' WebGL screen from it */}
            <div className="ps-snap" data-ps-snap="">
              <PhoneScreen state="open" />
            </div>
          </>
        )}
        <div className="jr-art-labels sr-only">
          {heroes.map((id) => (
            <p key={id}>{c.a11y.art[id]}</p>
          ))}
        </div>
        <div className="jr-copies">{heroes.map((id, i) => H(i, id))}</div>
        <nav ref={rail} className="jr-rail" aria-label={c.a11y.journey}>
          <ol>
            {heroes.map((id, i) => (
              <li key={id}>
                <button
                  type="button"
                  data-rail=""
                  aria-current="false"
                  aria-label={fill(c.a11y.journeyStep, { n: String(i + 1), total: String(heroes.length), name: c.journey.rail[i] ?? '' })}
                  onClick={() => scrollToY(scrollForHero(i))}
                >
                  <span className="rail-label" aria-hidden="true">
                    {c.journey.rail[i]}
                  </span>
                  <span className={`rail-track${id === 'invite' ? ' rail-track--beats' : ''}`} aria-hidden="true">
                    <span className="rail-fill" data-rail-fill="" />
                    {/* the story's beats inside its one mark */}
                    {id === 'invite' && STORY_BEATS.map((b) => <span key={b} className="rail-beat" style={{ top: `${(b * 100).toFixed(1)}%` }} />)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </section>
  );
}
