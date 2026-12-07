/**
 * Measurement hooks for the prototype (INTERACTION_AND_3D_SPEC §7): a scripted scroll at a fixed speed with
 * the FrameSampler running, so frame times can be reported per part of the page.
 * Usage in the console: await __ihMeasure.scroll(0, 6000, 1500)  // from, to (px), speed (px/s)
 */
import { FrameSampler, type FrameReport } from '../engine/frameSampler';
import { ScrollTrigger, scrollToY } from '../engine/scroll';
import { journey, journeySegments, scrollForHero, scrollForHold } from '../engine/journey';
import { opening, timing } from './opening';

function scroll(from: number, to: number, speed = 1500): Promise<FrameReport & { from: number; to: number; speed: number }> {
  const s = new FrameSampler();
  scrollToY(from, { immediate: true });
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      s.start();
      const t0 = performance.now();
      const dist = to - from;
      const dur = (Math.abs(dist) / speed) * 1000;
      const step = () => {
        const t = Math.min(1, (performance.now() - t0) / dur);
        scrollToY(from + dist * t, { immediate: true });
        if (t < 1) requestAnimationFrame(step);
        else setTimeout(() => resolve({ ...s.stop(), from, to, speed }), 400);
      };
      requestAnimationFrame(step);
    });
  });
}

function idle(ms: number): Promise<FrameReport> {
  const s = new FrameSampler();
  s.start();
  return new Promise((r) => setTimeout(() => r(s.stop()), ms));
}

export function installMeasure() {
  (window as unknown as { __ihMeasure: unknown }).__ihMeasure = {
    scroll,
    idle,
    hero: (i: number, k = -1) => scrollForHero(i, k),
    journey: () => ({ top: journey.top, total: journey.total, vh: journey.vh, heroes: journey.heroes, cam: journey.cam, u: [...journey.u], occ: journey.occ, wipe: journey.wipe, framed: journey.framed, mounted: journey.mounted, frame: { ...journey.frame }, heroShift: journey.heroShift, hero: journey.hero, exit: journey.exit, bend: journey.bend, coverage: journey.coverage, offsetY: journey.offsetY }),
    goto: (y: number) => scrollToY(y, { immediate: true }),
    segs: journeySegments,
    /** scroll offset of hero `i` at hold progress `u` (the story hero: i = 1) */
    hold: (i: number, u: number) => scrollForHold(i, u),
    /** jump to the invitation story at hold progress `u` */
    story: (u: number) => scrollToY(scrollForHold(journey.heroes.indexOf('invite'), u), { immediate: true }),
    opening: () => ({ phase: opening.phase, beat: opening.endAt, readyAt: timing.ready, doneAt: timing.done, skipped: opening.skipped }),
    /** live scroll triggers (a page change must not leave the old page's behind) */
    triggers: () => ScrollTrigger.getAll().length,
    /** the 3D scene as the QA scripts read it (Stage.inspect); null on a tier without the scene */
    stage: () => stageRef.current?.inspect() ?? null,
    /** switch the 3D bloom pass on or off and hold it (A06); false on a tier without it */
    bloom: (on: boolean) => stageRef.current?.qaBloom(on) ?? false,
  };
}

/** the stage on screen, set by StageHost, for `__ihMeasure.stage()` (typed loosely: the stage is a lazy chunk) */
export const stageRef: { current: { inspect: () => unknown; qaBloom: (on: boolean) => boolean } | null } = { current: null };
