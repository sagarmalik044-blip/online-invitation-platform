/**
 * Global "ambient motion" switch (WCAG 2.2.2: anything that moves for more than 5 s on its own can be paused).
 * Pausing stops the dust drift, the breathing glow, idle orbits and glints. Scroll- and pointer-driven
 * motion is user-initiated and keeps working. Remembered for the session (try/catch: storage may be blocked).
 */
const KEY = 'ih.motionPaused';
const listeners = new Set<() => void>();
let paused = false;
try {
  paused = sessionStorage.getItem(KEY) === '1';
} catch {
  /* storage blocked */
}

export const motion = {
  get paused() {
    return paused;
  },
};

export function setMotionPaused(p: boolean) {
  if (p === paused) return;
  paused = p;
  try {
    sessionStorage.setItem(KEY, p ? '1' : '0');
  } catch {
    /* ignore */
  }
  document.documentElement.classList.toggle('motion-paused', p);
  listeners.forEach((l) => l());
}

export function subscribeMotion(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function initMotion() {
  document.documentElement.classList.toggle('motion-paused', paused);
}
