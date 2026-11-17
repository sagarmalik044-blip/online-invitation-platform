/**
 * Boot store: the opening counts real work (fonts, the 3D chunk, glyph outlines, studio lighting, shader
 * compile, card textures) and, when the opening beat ends, flips `revealed`, which starts the hero copy and
 * the header entrance. Framework-agnostic.
 */
interface Task {
  weight: number;
  done: boolean;
}
const tasks: Task[] = [];
let revealed = false;
const revealSubs = new Set<() => void>();

export function registerBootTask(p: Promise<unknown>, weight = 1) {
  const t: Task = { weight, done: false };
  tasks.push(t);
  const finish = () => {
    t.done = true;
  };
  p.then(finish, finish);
}

export function bootProgress(): { ratio: number; allDone: boolean } {
  let total = 0;
  let done = 0;
  for (const t of tasks) {
    total += t.weight;
    if (t.done) done += t.weight;
  }
  return { ratio: total ? done / total : 1, allDone: done === total };
}

export function isRevealed() {
  return revealed;
}

export function markRevealed() {
  if (revealed) return;
  revealed = true;
  document.documentElement.classList.add('is-revealed');
  revealSubs.forEach((f) => f());
}

/** Calls fn once the page is revealed (immediately if it already is). */
export function onReveal(fn: () => void): () => void {
  if (revealed) {
    fn();
    return () => {};
  }
  revealSubs.add(fn);
  return () => revealSubs.delete(fn);
}

/** Shared debug info for the ?debug HUD. */
export const debugInfo: Record<string, string | number> = {};
