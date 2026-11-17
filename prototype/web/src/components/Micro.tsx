import { useEffect, useRef, type ReactNode } from 'react';
import { addTick, damp } from '../engine/ticker';
import { pointer } from '../engine/pointer';
import { config } from '../app/i18n';

/**
 * Micro-interactions shared by buttons and links:
 * - useMagnetic: the element leans toward the pointer within its own area (spring back on leave). Fine pointers
 *   only, transform only, a single shared ticker; off on the static tier through the html class.
 * - RollText: two stacked copies of a label; hover rolls the first up and the second in from below.
 * - setFillOrigin: hover fills start from the side the pointer entered.
 */
export function useMagnetic<T extends HTMLElement>(strength = 0.28) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !config.features.magneticButtons || !window.matchMedia('(pointer: fine)').matches) return;
    let active = false;
    let x = 0;
    let y = 0;
    let rect: DOMRect | null = null;
    const enter = () => {
      active = true;
      rect = el.getBoundingClientRect();
    };
    const leave = () => {
      active = false;
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    const un = addTick((dt) => {
      if (document.documentElement.classList.contains('static-tier')) return;
      let tx = 0;
      let ty = 0;
      if (active && rect) {
        tx = (pointer.x - (rect.left + rect.width / 2)) * strength;
        ty = (pointer.y - (rect.top + rect.height / 2)) * strength;
      }
      const k = damp(active ? 10 : 7, dt);
      const nx = x + (tx - x) * k;
      const ny = y + (ty - y) * k;
      if (Math.abs(nx - x) < 0.01 && Math.abs(ny - y) < 0.01 && !active && Math.abs(nx) < 0.05 && Math.abs(ny) < 0.05) {
        if (x !== 0 || y !== 0) {
          x = 0;
          y = 0;
          el.style.transform = '';
        }
        return;
      }
      x = nx;
      y = ny;
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }, 18);
    return () => {
      un();
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
    };
  }, [strength]);
  return ref;
}

export function RollText({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`roll ${className}`}>
      <span className="roll-a">{children}</span>
      <span className="roll-b" aria-hidden="true">
        {children}
      </span>
    </span>
  );
}

/** pointerenter handler: the hover fill grows from the edge the pointer came in from */
export function setFillOrigin(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--fx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
  el.style.setProperty('--fy', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
}
