import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '../i18n';
import { fill } from '../lib/text';

const CARD_W = 230;
const GAP = 24;
const STEP = CARD_W + GAP; // 254 px, measured from the reference (w 230 + gap 24)
const MAX_DIST = 310; // reference falloff radius (px)

function circDist(i: number, pos: number, n: number) {
  return ((((i - pos + n / 2) % n) + n) % n) - n / 2;
}

/* Large preview of a cover (the 471:1022 artwork upscaled from the 230 px coverflow card),
   with its name plate and "Use this design" to the plans section.
   ESC and ✕ close; ←/→ move between designs; Tab is trapped inside the dialog; the page
   behind is inert while it is open; closing returns focus to the design's card. */
function PreviewModal({
  index,
  onIndex,
  onClose,
  onUse,
}: {
  index: number;
  onIndex: (fn: (i: number) => number) => void;
  onClose: () => void;
  onUse: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { c } = useLang();
  const data = c.templates;
  const N = data.cards.length;
  const card = data.cards[index]!;

  useEffect(() => {
    const root = document.getElementById('root');
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    root?.setAttribute('inert', '');
    closeRef.current?.focus();

    const focusables = () =>
      Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]') ?? []);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        onIndex((i) => (i + 1) % N);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onIndex((i) => (i - 1 + N) % N);
        return;
      }
      if (e.key === 'Tab') {
        const els = focusables();
        if (!els.length) return;
        const first = els[0]!;
        const last = els[els.length - 1]!;
        const active = document.activeElement as HTMLElement | null;
        const inside = !!active && !!dialogRef.current?.contains(active);
        if (e.shiftKey) {
          if (!inside || active === first) {
            e.preventDefault();
            last.focus();
          }
        } else if (!inside || active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = bodyOverflow;
      root?.removeAttribute('inert');
    };
  }, [onClose, onIndex]);

  return (
    <div
      className="pv-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pv-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="pv-name">
        <button ref={closeRef} type="button" className="pv-close" aria-label={data.preview.close} onClick={onClose}>
          ✕
        </button>
        <button type="button" className="pv-nav pv-prev" aria-label={data.preview.prev} onClick={() => onIndex((i) => (i - 1 + N) % N)}>
          ←
        </button>
        <figure className="pv-figure">
          <span className="pv-frame">
            <img className="pv-cover" key={card.id} src={`/art/${card.art}`} alt={fill(data.aria.cover, { name: card.name })} width={471} height={1022} />
          </span>
          <figcaption className="pv-plate">
            <span id="pv-name" className="pv-name font-cinzel">{card.name}</span>
            <span className="pv-couple font-poppins">{card.couple}</span>
          </figcaption>
        </figure>
        <button type="button" className="pv-nav pv-next" aria-label={data.preview.next} onClick={() => onIndex((i) => (i + 1) % N)}>
          →
        </button>
        <div className="pv-foot">
          <span className="pv-count font-montserrat">{index + 1} / {N}</span>
          <a
            className="cta-pill pv-use"
            href="#plans"
            onClick={(e) => {
              e.preventDefault();
              onUse();
            }}
          >
            <span className="font-vibes">{data.preview.use}</span>
          </a>
        </div>
      </div>
    </div>
  );
}

export default function Templates() {
  const { c } = useLang();
  const data = c.templates;
  // Same rating line as the reviews section — one source in the dictionary (sampleReviews); the
  // sample review wall must be replaced with real verified reviews before launch.
  const rating = c.sampleReviews;
  const N = data.cards.length;
  const viewportRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const pos = useRef(0);
  const pausedUntil = useRef(0);
  const reduced = useRef(false);
  const drag = useRef({ down: false, x: 0, startPos: 0, moved: false });
  const snapTimer = useRef(0);
  const [preview, setPreview] = useState<number | null>(null);
  const previewRef = useRef<number | null>(null);
  previewRef.current = preview;

  const setPreviewIndex = useCallback((updater: (i: number) => number) => {
    setPreview((cur) => (cur === null ? cur : ((updater(cur) % N) + N) % N));
  }, []);

  const apply = useCallback((withTransition: boolean) => {
    const w = viewportRef.current?.clientWidth ?? 1440;
    const mobile = w < 640;
    const step = mobile ? 170 + 16 : STEP;
    for (let i = 0; i < N; i++) {
      const el = cardsRef.current[i];
      if (!el) continue;
      const d = circDist(i, pos.current, N);
      const distPx = Math.abs(d) * step;
      const norm = Math.min(distPx / MAX_DIST, 1);
      const scale = 1.08 - 0.26 * norm;
      const opacity = 1 - 0.35 * norm;
      const y = -18 * (1 - norm);
      el.style.transition = withTransition ? 'transform 150ms cubic-bezier(.4, 0, .2, 1), opacity 150ms cubic-bezier(.4, 0, .2, 1)' : 'none';
      el.style.transform = `translate(-50%, -50%) translate3d(${d * step}px, ${y}px, 0) scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(2);
      el.style.zIndex = String(Math.round((1 - norm) * 50));
      el.style.pointerEvents = Math.abs(d) > 2.4 ? 'none' : 'auto';
      el.setAttribute('aria-hidden', Math.abs(d) > 2.4 ? 'true' : 'false');
      el.tabIndex = Math.abs(d) > 2.4 ? -1 : 0;
    }
  }, []);

  const snapTo = useCallback((target: number) => {
    pos.current = ((target % N) + N) % N;
    apply(true);
    window.clearTimeout(snapTimer.current);
    snapTimer.current = window.setTimeout(() => apply(false), 180);
  }, [apply]);

  const hold = (ms: number) => {
    pausedUntil.current = Date.now() + ms;
  };

  const step = (dir: number) => {
    hold(6000);
    snapTo(Math.round(pos.current) + dir);
  };

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced.current = mq.matches;
    apply(false);
    const onMq = () => {
      reduced.current = mq.matches;
      apply(false);
    };
    mq.addEventListener('change', onMq);

    // one card per ~5 s, the reference's cruise pace, snapped with its 150 ms transition
    const id = window.setInterval(() => {
      if (reduced.current || Date.now() < pausedUntil.current || drag.current.down || previewRef.current !== null) return;
      snapTo(Math.round(pos.current) + 1);
    }, 5000);

    const el = viewportRef.current;
    const onWheel = (e: WheelEvent) => {
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey;
      if (!horizontal) return; // vertical wheel keeps scrolling the page, as it should
      e.preventDefault();
      hold(6000);
      snapTo(Math.round(pos.current) + (e.deltaX + (e.shiftKey ? e.deltaY : 0) > 0 ? 1 : -1));
    };
    el?.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      window.clearInterval(id);
      window.clearTimeout(snapTimer.current);
      el?.removeEventListener('wheel', onWheel);
      mq.removeEventListener('change', onMq);
    };
  }, [apply, snapTo]);

  const onDown = (e: React.PointerEvent) => {
    drag.current = { down: true, x: e.clientX, startPos: pos.current, moved: false };
    hold(6000);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current.down) return;
    const dx = e.clientX - drag.current.x;
    if (!drag.current.moved) {
      if (Math.abs(dx) <= 4) return;
      // Capture the pointer only once the gesture is a real drag: capturing on pointerdown
      // retargets the click to the container, so a plain click would never reach the card button.
      drag.current.moved = true;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    const stepPx = (viewportRef.current?.clientWidth ?? 1440) < 640 ? 186 : STEP;
    pos.current = ((drag.current.startPos - dx / stepPx) % N + N) % N;
    apply(false);
  };
  const onUp = () => {
    if (!drag.current.down) return;
    drag.current.down = false;
    snapTo(Math.round(pos.current));
    hold(6000);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      step(-1);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      hold(6000);
      snapTo(e.key === 'Home' ? 0 : N - 1);
    }
  };

  const openPreview = useCallback(
    (i: number) => {
      pausedUntil.current = Date.now() + 6000;
      snapTo(i);
      setPreview(i);
    },
    [snapTo],
  );

  const closePreview = useCallback(() => {
    const idx = previewRef.current ?? 0;
    setPreview(null);
    snapTo(idx);
    window.requestAnimationFrame(() => cardsRef.current[idx]?.focus());
  }, [snapTo]);

  // "Use this design": close the dialog (its cleanup restores body scroll and removes
  // `inert`) and land on the plans section, like any in-page anchor — no card refocus,
  // which would scroll back to the templates.
  const useDesign = useCallback(() => {
    setPreview(null);
    window.requestAnimationFrame(() => {
      window.history.pushState(null, '', '#plans');
      document.getElementById('plans')?.scrollIntoView();
    });
  }, []);

  return (
    <>
    <section id="templates" className="templates" aria-labelledby="templates-title">
      <div className="wrap wrap-7xl">
        <div className="eyebrow-row">
          <span className="eyebrow-pill font-cinzel">{data.eyebrow}</span>
        </div>
        <div className="templates-head">
          <h2 id="templates-title" className="font-playfair">
            {data.heading[0]}
            <br />
            {data.heading[1]}
          </h2>
        </div>
      </div>

      <div
        ref={viewportRef}
        className="coverflow"
        role="group"
        aria-label={data.aria.collection}
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        <div className="cover-track">
          {data.cards.map((card, i) => (
            <button
              key={card.id}
              type="button"
              ref={(el) => {
                cardsRef.current[i] = el;
              }}
              className="cover-card"
              onClick={() => {
                if (!drag.current.moved) openPreview(i);
                drag.current.moved = false;
              }}
              aria-label={fill(data.aria.card, { name: card.name, couple: card.couple })}
            >
              <span className="cover-frame">
                <img src={`/art/${card.art}`} alt="" width={471} height={1022} draggable={false} />
              </span>
              <span className="cover-plate">
                <span className="cover-name font-cinzel">{card.name}</span>
                <span className="cover-couple font-poppins">{card.couple}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="templates-foot">
        <a className="cta-pill" href="#plans">
          <span className="font-vibes">{data.cta}</span>
        </a>
        <div className="rating" aria-label={fill(data.aria.rating, { value: rating.ratingValue, note: rating.ratingNote.toLowerCase() })}>
          <p className="rating-value font-cormorant">{rating.ratingValue}</p>
          <p className="rating-stars" aria-hidden="true">{rating.ratingStars}</p>
          <p className="rating-note font-cinzel">{rating.ratingNote}</p>
        </div>
      </div>
    </section>
    {preview !== null
      ? createPortal(
          <PreviewModal index={preview} onIndex={setPreviewIndex} onClose={closePreview} onUse={useDesign} />,
          document.body,
        )
      : null}
    </>
  );
}
