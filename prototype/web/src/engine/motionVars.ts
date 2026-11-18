/**
 * Writes the CSS-driven motion timings of `site.config.json` → `motion` to CSS variables on the root element, so the
 * stylesheet reads them (owner rule R-1: timings are data). Called once at start.
 */
import config from '../config/site.config.json';

const bez = (p: number[]) => `cubic-bezier(${p.join(', ')})`;

export function applyMotionVars() {
  const L = config.motion.listHover;
  const vars: Record<string, string> = {
    '--lh-shift': `${L.shiftPx}px`,
    '--lh-arrow-travel': `${L.arrowTravelPx}px`,
    '--lh-arrow-in-dur': `${L.arrowIn.duration}ms`,
    '--lh-arrow-in-delay': `${L.arrowIn.delay}ms`,
    '--lh-arrow-in-ease': bez(L.arrowIn.ease),
    '--lh-arrow-out-dur': `${L.arrowOut.duration}ms`,
    '--lh-arrow-out-delay': `${L.arrowOut.delay}ms`,
    '--lh-arrow-out-ease': bez(L.arrowOut.ease),
    '--lh-letters-in-dur': `${L.lettersIn.duration}ms`,
    '--lh-letters-in-delay': `${L.lettersIn.delay}ms`,
    '--lh-letters-in-step': `${L.lettersIn.step}ms`,
    '--lh-letters-in-ease': bez(L.lettersIn.ease),
    '--lh-letters-out-dur': `${L.lettersOut.duration}ms`,
    '--lh-letters-out-delay': `${L.lettersOut.delay}ms`,
    '--lh-letters-out-step': `${L.lettersOut.step}ms`,
    '--lh-letters-out-ease': bez(L.lettersOut.ease),
  };
  // the opening counter's digit roll (reference B02)
  vars['--op-roll'] = `${config.opening.counter.rollMs}ms`;
  // the menu button's open-state background (tap feedback, reference M1)
  vars['--mb-bg-mix'] = `${config.motion.menu.button.bgMixPct}%`;
  vars['--mb-bg-ms'] = `${config.motion.menu.button.bgMs}ms`;
  // the menu's stacked cards (owner decision L-35)
  const MC = config.menuCards;
  vars['--mc-w'] = `${MC.widthPx}px`;
  vars['--mc-gap'] = `${MC.gapPx}px`;
  vars['--mc-r'] = `${MC.radiusPx}px`;
  vars['--mc-top'] = `${MC.topPx}px`;
  // hero one's inset frame (owner decision L-36); the phone values apply up to journey.heroFrame.mobileMaxPx (640)
  const HF = config.journey.heroFrame;
  vars['--hf-side'] = `${HF.sidePx}px`;
  vars['--hf-side-m'] = `${HF.sideMobilePx}px`;
  vars['--hf-bottom'] = `${HF.bottomPx}px`;
  vars['--hf-bottom-m'] = `${HF.bottomMobilePx}px`;
  vars['--hf-r'] = `${HF.radiusPx}px`;
  vars['--hf-r-m'] = `${HF.radiusMobilePx}px`;
  const st = document.documentElement.style;
  for (const [k, v] of Object.entries(vars)) st.setProperty(k, v);
}
