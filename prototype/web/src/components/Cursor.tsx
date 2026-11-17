import { useEffect, useRef, useState } from 'react';
import { addTick, damp } from '../engine/ticker';
import { pointer } from '../engine/pointer';
import { config, useLang } from '../app/i18n';
import { useTier } from '../app/useTier';
import { stageHover } from '../stage/hover';

type State = 'default' | 'interactive' | 'label' | 'scroll';

/**
 * Custom cursor for fine pointers only (never on touch, off on the static tier). A small champagne dot tracks
 * the pointer exactly; a hairline ring follows with damped lag. States:
 *  - default;
 *  - interactive (links, buttons): the ring grows and fills softly, magnetic elements pull the ring to their centre;
 *  - label (template rows, hero objects): the ring becomes a disc with a short word from content ("View", "Open", "Explore");
 *  - scroll (the pinned journey): a slim vertical cue inside the ring.
 * The native cursor is hidden only while this is active.
 */
export function Cursor() {
  const { tier } = useTier();
  const { c } = useLang();
  const [fine, setFine] = useState(() => window.matchMedia('(pointer: fine)').matches);
  const root = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const enabled = config.features.customCursor && fine && tier !== 'static';
  const words = useRef(c.cursor);
  words.current = c.cursor;

  useEffect(() => {
    const mq = window.matchMedia('(pointer: fine)');
    const on = () => setFine(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const html = document.documentElement;
    html.classList.add('has-cursor');
    const el = root.current!;
    let rx = pointer.x;
    let ry = pointer.y;
    let rs = 1;
    let state: State = 'default';
    let domLabel = '';
    let domState: State = 'default';
    let magnet: HTMLElement | null = null;
    let lastText = '';
    let lastState = '';
    let dark = true;
    let surfEl: HTMLElement | null = null;

    const onOver = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      const lab = t.closest<HTMLElement>('[data-cursor-label]');
      const link = t.closest<HTMLElement>('a, button, [role="menuitem"], label, [data-cursor="interactive"]');
      const scroll = t.closest('[data-cursor="scroll"]');
      magnet = t.closest<HTMLElement>('[data-magnetic]');
      surfEl = t.closest<HTMLElement>('[data-surface-local], .site-header, .menu');
      domLabel = lab?.dataset.cursorLabel ?? '';
      domState = lab ? 'label' : link ? 'interactive' : scroll ? 'scroll' : 'default';
    };
    const onLeave = () => el.classList.add('is-hidden');
    const onEnter = () => el.classList.remove('is-hidden');
    const onDown = () => el.classList.add('is-down');
    const onUp = () => el.classList.remove('is-down');
    document.addEventListener('pointerover', onOver, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerup', onUp, { passive: true });
    html.addEventListener('pointerleave', onLeave);
    html.addEventListener('pointerenter', onEnter);
    let shown = false;
    if (!pointer.moved) el.classList.add('is-hidden');

    const un = addTick((dt) => {
      if (!pointer.moved) return;
      if (!shown) {
        shown = true;
        rx = pointer.x;
        ry = pointer.y;
        el.classList.remove('is-hidden');
      }
      // the 3D hero objects can ask for a label too ("Open" over the envelope, "Explore" over the carousel)
      let text = domLabel;
      state = domState;
      if (state === 'scroll' && stageHover.label) {
        state = 'label';
        text = stageHover.label === 'open' ? words.current.open : words.current.explore;
      }
      if (state === 'scroll' && !text) text = '';
      if (text !== lastText) {
        if (label.current) label.current.textContent = text;
        lastText = text;
      }
      if (state !== lastState) {
        el.dataset.state = state;
        lastState = state;
      }
      const isDark = (surfEl?.dataset.surface ?? html.dataset.surface) !== 'light';
      if (isDark !== dark) {
        dark = isDark;
        el.classList.toggle('on-light', !dark);
      }
      let tx = pointer.x;
      let ty = pointer.y;
      if (magnet && state === 'interactive') {
        const r = magnet.getBoundingClientRect();
        tx = r.left + r.width / 2 + (pointer.x - (r.left + r.width / 2)) * 0.35;
        ty = r.top + r.height / 2 + (pointer.y - (r.top + r.height / 2)) * 0.35;
      }
      const k = damp(state === 'label' ? 11 : 16, dt);
      rx += (tx - rx) * k;
      ry += (ty - ry) * k;
      const target = state === 'label' ? 2.3 : state === 'interactive' ? 1.55 : state === 'scroll' ? 1.25 : 1;
      rs += (target - rs) * damp(12, dt);
      dot.current!.style.transform = `translate3d(${pointer.x.toFixed(1)}px, ${pointer.y.toFixed(1)}px, 0)`;
      ring.current!.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0) scale(${rs.toFixed(3)})`;
      if (label.current) label.current.style.transform = `scale(${(1 / rs).toFixed(3)})`;
    }, 20);
    return () => {
      un();
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      html.removeEventListener('pointerleave', onLeave);
      html.removeEventListener('pointerenter', onEnter);
      html.classList.remove('has-cursor');
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div ref={root} className="cursor" data-state="default" aria-hidden="true">
      <div ref={ring} className="cursor-ring">
        <span ref={label} className="cursor-label" />
        <i className="cursor-scroll" />
      </div>
      <div ref={dot} className="cursor-dot" />
    </div>
  );
}
