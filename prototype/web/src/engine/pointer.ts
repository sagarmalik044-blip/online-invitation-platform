/**
 * Shared pointer state, written by passive listeners and read by the ticker (never setState).
 * Also answers "where should a colour wipe start?" (brief Part E): the pointer for mouse and pen,
 * the last touch point on touch, and the focused element's centre after keyboard use.
 */
export const pointer = {
  x: -9999,
  y: -9999,
  /** -1..1 in viewport, y up */
  nx: 0,
  ny: 0,
  inside: false,
  fine: false,
  moved: false,
  type: 'mouse' as string,
  /** last input modality: 'pointer' | 'touch' | 'keyboard' */
  modality: 'pointer' as 'pointer' | 'touch' | 'keyboard',
  touchX: -1,
  touchY: -1,
};

let bound = false;

export function bindPointer() {
  if (bound) return;
  bound = true;
  const mqFine = window.matchMedia('(pointer: fine)');
  pointer.fine = mqFine.matches;
  mqFine.addEventListener('change', () => (pointer.fine = mqFine.matches));
  const onMove = (e: PointerEvent) => {
    pointer.type = e.pointerType;
    if (e.pointerType === 'touch') {
      pointer.modality = 'touch';
      pointer.touchX = e.clientX;
      pointer.touchY = e.clientY;
      return; // touch: no cursor physics; the scene drifts on its own
    }
    pointer.modality = 'pointer';
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.nx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ny = -((e.clientY / window.innerHeight) * 2 - 1);
    pointer.inside = true;
    pointer.moved = true;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onMove, { passive: true });
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Enter' || e.key === ' ' || e.key === 'PageDown' || e.key === 'PageUp')
        pointer.modality = 'keyboard';
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => (pointer.inside = false));
  window.addEventListener('blur', () => (pointer.inside = false));
}

/** Origin of a colour wipe in viewport pixels (writes into `out`). */
export function wipeOrigin(out: { x: number; y: number }, fallback?: { x: number; y: number }): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (pointer.modality === 'keyboard') {
    const el = document.activeElement as HTMLElement | null;
    if (el && el !== document.body && el.getBoundingClientRect) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.bottom > 0 && r.top < h) {
        out.x = r.left + r.width / 2;
        out.y = r.top + r.height / 2;
        return;
      }
    }
  } else if (pointer.modality === 'touch' && pointer.touchX >= 0) {
    out.x = pointer.touchX;
    out.y = pointer.touchY;
    return;
  } else if (pointer.moved && pointer.inside) {
    out.x = pointer.x;
    out.y = pointer.y;
    return;
  }
  out.x = fallback?.x ?? w * 0.5;
  out.y = fallback?.y ?? h * 0.62;
}
