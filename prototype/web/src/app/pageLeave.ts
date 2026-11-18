import type { SplitText } from 'gsap/SplitText';

/**
 * True while a page change removes the old page under its full cover (RouteTransition). The old page's sections then
 * only stop their animations (gsap context kill, SplitText kill) instead of restoring the DOM they are about to lose:
 * the restore read styles for every reveal that had not played yet and made that frame 60 to 90 ms (B15,
 * 2026-11-18). No section pins anything (a pin's wrapper would have to be restored before React removes the page).
 */
export const pageLeave = { active: false };

/** effect cleanup for a gsap context and its SplitText instances: restore while the page stays, stop when it leaves */
export function endAnimations(ctx: gsap.Context | null, splits: SplitText[] = []) {
  if (pageLeave.active) {
    splits.forEach((s) => s.kill());
    ctx?.kill();
  } else {
    splits.forEach((s) => s.revert());
    ctx?.revert();
  }
}
