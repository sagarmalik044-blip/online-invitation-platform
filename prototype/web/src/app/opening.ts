/**
 * The opening clock ("name in light", brief Part C). One clock drives the DOM counter and hairline,
 * the 3D letters (Stage reads `opening.t`) and the 2d-tier letters, so they finish in sync.
 *
 * Phases: loading (counter follows real work) -> gather (letters arrive and lock; counter paced to hit 100
 * at the lock) -> push (camera pushes through the parting word into hero one) -> done (page revealed,
 * scroll unlocked). Skippable by key or click: the remaining beat runs at speed, never cut.
 */
import config from '../config/site.config.json';

export type OpeningPhase = 'loading' | 'gather' | 'push' | 'done';

const beat = Math.max(3.2, Math.min(4.5, config.opening.beatMs / 1000));

export const opening = {
  phase: 'loading' as OpeningPhase,
  /** seconds since the gather began */
  t: 0,
  speed: 1,
  ready: false,
  skipped: false,
  /** the beat, scaled from the config (3.2 to 4.5 s): gather and lock, sweep, then the push into hero one */
  lockAt: beat * 0.52,
  pushAt: beat * 0.63,
  endAt: beat,
  /** where the beat continues: into hero one (home) or a plain reveal (other pages) */
  target: 'journey' as 'journey' | 'reveal',
};

/** measured moments (ms since navigation start), for the report and the ?debug HUD */
export const timing = { ready: 0, done: 0 };

let resolveReady: () => void = () => {};
/** resolves when the 3D stage has built and compiled everything (the opening can gather) */
export const openingReady = new Promise<void>((r) => {
  resolveReady = r;
});

export function setOpeningReady() {
  opening.ready = true;
  resolveReady();
}

export function skipOpening() {
  if (opening.phase === 'done' || opening.skipped) return;
  opening.skipped = true;
  opening.speed = 2.2;
  if (opening.phase === 'gather' && opening.t < opening.pushAt - 0.6) opening.t = opening.pushAt - 0.6;
}

/** 0..1 helpers for consumers */
export const openingGather = () => Math.min(1, opening.t / opening.lockAt);
export const openingPush = () => Math.max(0, Math.min(1, (opening.t - opening.pushAt) / (opening.endAt - opening.pushAt)));
