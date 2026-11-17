import { useSyncExternalStore } from 'react';

/**
 * WebGL context state shared with the DOM (spec §6): while the context is lost, the 2D layer that is always
 * rendered underneath becomes visible at once.
 */
let lost = false;
const subs = new Set<() => void>();

export function setStageLost(v: boolean) {
  if (v === lost) return;
  lost = v;
  subs.forEach((s) => s());
}

export function isStageLost() {
  return lost;
}

const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
};

export function useStageLost() {
  return useSyncExternalStore(subscribe, isStageLost, isStageLost);
}
