import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { TLink } from '../components/TLink';
import { Arrow } from '../components/Arrow';
import { RollText } from '../components/Micro';
import { MotifSvg, type Motif } from '../art/Motifs';
import { Monogram } from '../components/Logo';
import { addTick, damp } from '../engine/ticker';
import { pointer } from '../engine/pointer';
import data from '../data/templates.json';
import { useSurface } from '../theme/useSurface';
import { cubicBezier } from '../engine/ease';
import { endAnimations } from '../app/pageLeave';

gsap.registerPlugin(SplitText);

/** letter and line reveals, matched to the measured reference (config `motion.chars`, `motion.lines`) */
const MC = config.motion.chars;
const ML = config.motion.lines;
const charEase = cubicBezier(MC.ease);
const lineEase = cubicBezier(ML.ease);

/**
 * Card-stock texture for the preview card (run 3, QA-27): mid-grey with soft fibres and fine grain, drawn once and
 * blended with soft-light over the template's colour, so the preview reads as printed paper, not a flat CSS panel.
 */
let paperTexUrl = '';
export function paperTex(): string {
  if (paperTexUrl) return paperTexUrl;
  try {
    const n = 220;
    const c = document.createElement('canvas');
    c.width = c.height = n;
    // read back below (getImageData): a CPU canvas, so the read is not a wait on the GPU (60 ms at the reveal, B15)
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '';
    ctx.fillStyle = 'rgb(128,128,128)';
    ctx.fillRect(0, 0, n, n);
    let s = 7;
    const r = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    ctx.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x = r() * n;
      const y = r() * n;
      const len = 4 + r() * 14;
      const a = r() * Math.PI;
      ctx.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 0.5 + r() * 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (r() - 0.5) * 3, y + Math.sin(a) * len * 0.5 + (r() - 0.5) * 3, x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
    const img = ctx.getImageData(0, 0, n, n);
    for (let i = 0; i < img.data.length; i += 4) {
      const d = (r() - 0.5) * 22;
      img.data[i] = Math.max(0, Math.min(255, img.data[i]! + d));
      img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1]! + d));
      img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2]! + d));
    }
    ctx.putImageData(img, 0, 0);
    paperTexUrl = `url(${c.toDataURL('image/png')})`;
  } catch {
    paperTexUrl = '';
  }
  return paperTexUrl;
}

type TemplateId = keyof ReturnType<typeof useLang>['c']['templates'];
type TagId = keyof ReturnType<typeof useLang>['c']['tags'];
type FeaturedItem = (typeof data.featured)[number];

/** the cursor-following preview is shown on a fine pointer outside the static tier */
export function previewShown(tier: string): boolean {
  return tier !== 'static' && window.matchMedia('(pointer: fine)').matches;
}

/** the printed preview card of a template (the GPU warm-up, GpuWarm, paints the first one behind the opening) */
export function PreviewCardBody({ it }: { it: FeaturedItem }) {
  const { c } = useLang();
  return (
    <div className="pc" style={{ '--pc-bg': it.palette[0], '--pc-foil': it.palette[1], '--pc-ink': it.palette[2], '--pc-tex': paperTex() } as CSSProperties}>
      <div className="pc-paper">
        <span className="pc-mono">
          <Monogram size={22} />
        </span>
        <MotifSvg motif={it.motif as Motif} className="pc-motif" size={150} />
        <span className="pc-invite">{c.featured.cardInvite}</span>
        <span className="pc-name">{c.templates[it.id as TemplateId].name}</span>
      </div>
      <span className="pc-price">{c.featured.priceNote}</span>
    </div>
  );
}

/**
 * Featured templates on obsidian: titles rise letter by letter from their line masks as rows enter (words for
 * Devanagari, so conjuncts stay whole). Hover (reference row 12): an arrow slides in from the left, the letters
 * shift right with a per-letter stagger (later letters lead slightly), the index rolls, and a premium preview
 * card (pearl paper, gold foil, the motif) follows the cursor with damped lag and a lean from its velocity.
 */
export function Featured() {
  const { c, to, lang } = useLang();
  const { tier } = useTier();
  const root = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const hoverRef = useRef<number | null>(null);
  const items = data.featured;
  // the section sits on its own pair of the theme (themes.json `sections.featured`, L-34a)
  const surface = useSurface('featured');
  // the first hover without a stall (P0-02): the card's soft-light paper and its motif are painted once behind the
  // opening by the GPU warm-up (GpuWarm), so the first hover has nothing new to prepare
  const showPreview = previewShown(tier);

  useLayoutEffect(() => {
    if (tier === 'static') return;
    const splits: SplitText[] = [];
    const ctx = gsap.context(() => {
      root.current!.querySelectorAll<HTMLElement>('.feat-name').forEach((el) => {
        const byChars = lang === 'en';
        const s = SplitText.create(el, {
          type: byChars ? 'chars,lines' : 'words,lines',
          mask: 'lines',
          charsClass: 'ch',
          wordsClass: 'wd',
          propIndex: true,
          autoSplit: true,
          // the visible name is hidden from assistive technology and a screen-reader copy beside it carries the words
          // (below): 'auto' would put an aria-label on a plain <span>, which ARIA does not allow (axe, F02)
          aria: 'none',
          onSplit: (self) => {
            const parts = byChars ? self.chars : self.words;
            (el.closest('.feat-row') as HTMLElement | null)?.style.setProperty('--n', String(parts.length));
            return gsap.from(parts, {
              yPercent: MC.travelPct,
              rotate: MC.rotateDeg,
              duration: MC.duration,
              ease: charEase,
              stagger: byChars ? MC.stagger : MC.wordStagger,
              scrollTrigger: { trigger: el, start: 'top 90%', once: true },
            });
          },
        });
        splits.push(s);
      });
      // the note rises line by line (reference T3)
      const note = root.current!.querySelector<HTMLElement>('.feat-note');
      if (note)
        splits.push(
          SplitText.create(note, {
            type: 'lines',
            linesClass: 'fl',
            autoSplit: true,
            // lines keep whole words, so the note reads as written (an aria-label is not allowed on a <p>; axe, F02)
            aria: 'none',
            onSplit: (self) =>
              gsap.from(self.lines, {
                y: ML.travelPx,
                opacity: 0,
                duration: ML.duration,
                ease: lineEase,
                stagger: ML.stagger,
                scrollTrigger: { trigger: root.current, start: 'top 70%', once: true },
              }),
          }),
        );
      gsap.from(root.current!.querySelectorAll('[data-feat-fade]'), {
        opacity: 0,
        y: 18,
        duration: 0.95,
        ease: 'expo.out',
        stagger: 0.07,
        scrollTrigger: { trigger: root.current, start: 'top 70%', once: true },
      });
      gsap.from(root.current!.querySelectorAll('.feat-row-line'), {
        scaleX: 0,
        transformOrigin: '0% 50%',
        duration: 1.2,
        ease: 'expo.out',
        stagger: 0.06,
        scrollTrigger: { trigger: root.current!.querySelector('.feat-list'), start: 'top 85%', once: true },
      });
    }, root);
    return () => endAnimations(ctx, splits);
  }, [tier, lang]);

  // preview card follows the cursor
  useEffect(() => {
    if (!showPreview) return;
    let x = pointer.x;
    let y = pointer.y;
    let vis = 0;
    let rot = 0;
    let lastX = x;
    const un = addTick((dt) => {
      const el = card.current;
      if (!el) return;
      const target = hoverRef.current !== null ? 1 : 0;
      vis += (target - vis) * damp(target ? 9 : 13, dt);
      if (vis < 0.002 && !target) {
        if (el.style.opacity !== '0') el.style.opacity = '0';
        x = pointer.x;
        y = pointer.y;
        return;
      }
      x += (pointer.x - x) * damp(8, dt);
      y += (pointer.y - y) * damp(8, dt);
      const vx = (x - lastX) / Math.max(dt, 1e-3);
      lastX = x;
      rot += (Math.max(-10, Math.min(10, vx * 0.01)) - rot) * damp(7, dt);
      el.style.opacity = vis.toFixed(3);
      el.style.transform = `translate3d(${(x + 170).toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${(0.88 + 0.12 * vis).toFixed(3)})`;
    }, 15);
    return un;
  }, [showPreview]);

  const setH = (i: number | null) => {
    hoverRef.current = i;
    setHover(i);
  };

  if (!config.features.featuredSection) return null;
  const h = hover !== null ? items[hover] : null;
  const hName = h ? c.templates[h.id as TemplateId] : null;

  return (
    <section ref={root} id="featured" className="section featured" data-surface={surface} aria-labelledby="feat-title">
      <div className="container">
        <div className="feat-head">
          <div>
            <p className="t-eyebrow sec-eyebrow" data-feat-fade="">
              <span className="sec-rule" aria-hidden="true" />
              {c.featured.eyebrow}
            </p>
            <h2 id="feat-title" className="feat-title t-display" data-feat-fade="">
              {c.featured.title}
            </h2>
          </div>
          <p className="feat-note">{c.featured.note}</p>
        </div>
        <ul className="feat-list" onPointerLeave={() => setH(null)}>
          {items.map((t, i) => {
            const name = c.templates[t.id as TemplateId];
            return (
              <li key={t.id} id={`feat-${t.id}`}>
                <span className="feat-row-line" aria-hidden="true" />
                <TLink
                  to={to(config.routes.templates) + `?occasion=${t.id}`}
                  className="feat-row"
                  data-cursor-label={c.featured.preview}
                  data-glow=""
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setH(i)}
                  onFocus={() => setH(null)}
                >
                  <span className="feat-idx tabular" aria-hidden="true">
                    <RollText>{String(i + 1).padStart(2, '0')}</RollText>
                  </span>
                  <span className="feat-main">
                    <span className="feat-arrow" aria-hidden="true">
                      <Arrow size={30} />
                    </span>
                    {/* the letters rise one by one (split into spans), so the visible name is hidden from screen
                        readers and its words are read from the copy beside it, in every tier */}
                    <span className="feat-name" aria-hidden="true">
                      {name.name}
                    </span>
                    <span className="sr-only">{name.name}</span>
                    <span className="feat-line">{name.line}</span>
                  </span>
                  <span className="feat-tags">
                    {t.tags.map((tag) => (
                      <span key={tag} className="chip">
                        {c.tags[tag as TagId]}
                      </span>
                    ))}
                  </span>
                </TLink>
              </li>
            );
          })}
        </ul>
        <div className="feat-foot">
          <TLink to={to(config.routes.templates)} className="arrow-link">
            <span className="arrow">
              <Arrow />
            </span>
            <span className="label">{c.featured.seeAll}</span>
          </TLink>
        </div>
      </div>
      {showPreview && (
        <div ref={card} className="preview-card" aria-hidden="true">
          {h && hName && <PreviewCardBody it={h} />}
        </div>
      )}
    </section>
  );
}
