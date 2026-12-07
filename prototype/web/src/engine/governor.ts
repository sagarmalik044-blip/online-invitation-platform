/**
 * Adaptive quality governor (INTERACTION_AND_3D_SPEC §4, runtime adaptation).
 * Watches a rolling 2 s window of frame times while a scene runs. If p90 stays above 1.35x the budget for the
 * detected refresh rate for 3 s (after a 4 s warm-up), it steps down: post-processing off -> DPR -0.25 (min 1.0)
 * -> halve instances -> 3d-low -> 2d.
 * Stepping back up (run 3, QA-05): frame intervals are locked to the display refresh, so they can never show
 * "headroom" below the budget (the old test, p90 < 0.8 x budget, could never pass: a brief overload left the
 * canvas upscaled and without bloom for the whole visit). Now 10 s of frames on time (p90 within 5 % of the
 * budget, under 2 % late) allow one step back up (DPR first, then post-processing). If quality has to step down
 * again within 6 s of a step up, the probe failed and quality stays where it is for this page view, so it never
 * oscillates.
 * No allocations per frame: deltas go into a preallocated ring buffer.
 */
export type GovernorStep = 'post-off' | 'post-on' | 'dpr-down' | 'dpr-up' | 'halve-instances' | 'tier-low' | 'tier-2d';

const SIZE = 240;

export class Governor {
  private ring = new Float32Array(SIZE);
  private scratch = new Float32Array(SIZE);
  private count = 0;
  private head = 0;
  private windowTime = 0;
  private evalTimer = 0;
  private overTime = 0;
  private headroomTime = 0;
  private refreshMs = 1000 / 60;
  private stage = 0; // 0 none, 1 dpr reduced at least once, 2 instances halved, 3 low, 4 2d
  private last = -1;
  private warmup = 4000;
  private postDropped = false;
  /** ms since the last step up (probe); -1 when no probe is running */
  private sinceUp = -1;
  /** a probe failed: no more steps up in this page view */
  private upLocked = false;
  enabled = true;
  /** last evaluation, for the ?debug HUD */
  readonly last5 = { p90: 0, late: 0, over: 0, n: 0 };

  constructor(
    private onStep: (s: GovernorStep) => boolean, // returns false if the step could not be taken
    private isHighTier: boolean,
  ) {}

  /** Call once per rendered frame with the real timestamp (ms). */
  sample(nowMs: number) {
    if (!this.enabled) return;
    if (this.last < 0) {
      this.last = nowMs;
      return;
    }
    const d = nowMs - this.last;
    this.last = nowMs;
    // a hidden tab or a gap over a second (tab switch, debugger) says nothing about the scene; slow frames do: they
    // were skipped when over 100 ms, so on a weak device where most frames are slower the governor never stepped
    // down (the audit's A2-01: 2 to 9 frames per second at 4x CPU, still on 3d-low after 12 s)
    if (document.hidden || d > 1000) return;
    if (this.warmup > 0) {
      this.warmup -= d; // shader compile and the reveal are not representative
      return;
    }
    this.ring[this.head] = d;
    this.head = (this.head + 1) % SIZE;
    if (this.count < SIZE) this.count++;
    this.windowTime += d;
    this.evalTimer += d;
    if (this.sinceUp >= 0) this.sinceUp += d;
    if (this.evalTimer < 500 || this.windowTime < 2000) return;
    this.evalTimer = 0;
    this.evaluate(500);
  }

  reset() {
    this.count = 0;
    this.head = 0;
    this.windowTime = 0;
    this.overTime = 0;
    this.headroomTime = 0;
    this.evalTimer = 0;
    this.last = -1;
    this.warmup = Math.max(this.warmup, 1000);
  }

  /**
   * The scene stopped drawing for a while (off screen) and draws again: drop the gap and skip the first frames (newly
   * shown objects upload), but keep the window and the time already over budget, so a weak device whose scene is on
   * screen only in short stretches still reaches the tier it can run. Starting from zero on every return (as `reset`
   * does) kept 3d-low at 6x CPU on 3d-low for a whole scroll (register C05, 2026-12-07). Time with headroom starts
   * afresh, so a light stretch never steps quality up for a heavier one.
   */
  pause() {
    this.last = -1;
    this.headroomTime = 0;
    this.warmup = Math.max(this.warmup, 250);
  }

  private evaluate(stepMs: number) {
    const n = this.count;
    for (let i = 0; i < n; i++) this.scratch[i] = this.ring[i]!;
    const view = this.scratch.subarray(0, n);
    view.sort();
    const median = view[Math.floor(n * 0.5)]!;
    const p90 = view[Math.floor(n * 0.9)]!;
    // Refresh estimate: snap the median to common display rates.
    const rates = [16.67, 11.11, 8.33, 6.94, 6.06];
    let best = rates[0]!;
    for (const r of rates) if (Math.abs(r - median) < Math.abs(best - median)) best = r;
    this.refreshMs = best;
    const budget = this.refreshMs;
    // the sorted window: count frames that missed the refresh by half a frame or more
    let late = 0;
    for (let i = n - 1; i >= 0 && view[i]! > budget * 1.5; i--) late++;
    this.last5.p90 = p90;
    this.last5.late = late / Math.max(1, n);
    this.last5.n = n;
    // over budget: p90 well above the refresh, or more than 5 % of frames late (the spec's pass mark is 95 % on
    // time, NFR-FT; with about 10 % dropped frames p90 flickers around the threshold and never stays above it)
    if (p90 > budget * 1.35 || late > n * 0.05) {
      this.overTime += stepMs;
      this.last5.over = this.overTime;
      this.headroomTime = 0;
      // a heavy overload (most frames take well over two refreshes) steps down after 1 s instead of 3 s, in the same
      // order, so a weak device reaches a tier it can run in seconds rather than a minute
      if (this.overTime >= (median > budget * 2.5 ? 1000 : 3000)) {
        this.overTime = 0;
        // a step down soon after a step up means the probe failed: keep quality where it lands
        if (this.sinceUp >= 0 && this.sinceUp < 8000) this.upLocked = true;
        this.sinceUp = -1;
        this.stepDown();
        this.reset();
      }
    } else {
      this.overTime = 0;
      if (!this.upLocked && p90 <= budget * 1.05 && late <= n * 0.02) {
        this.headroomTime += stepMs;
        if (this.headroomTime >= 10000) {
          this.headroomTime = 0;
          this.stepUp();
          this.reset();
        }
      } else this.headroomTime = 0;
    }
  }

  private stepUp() {
    // undo in reverse order of the cheap steps: DPR first, then post-processing
    if (this.onStep('dpr-up')) {
      this.sinceUp = 0;
      return;
    }
    if (this.postDropped && this.onStep('post-on')) {
      this.postDropped = false;
      this.sinceUp = 0;
    }
  }

  private stepDown() {
    // spec §4 order: drop post-processing -> DPR -0.25 (min 1.0) -> halve instances -> 3d-low -> 2d
    if (!this.postDropped) {
      this.postDropped = true;
      if (this.onStep('post-off')) return;
    }
    if (this.stage <= 1 && this.onStep('dpr-down')) {
      this.stage = 1;
      return;
    }
    if (this.stage < 2) {
      this.stage = 2;
      if (this.onStep('halve-instances')) return;
    }
    if (this.stage < 3 && this.isHighTier) {
      this.stage = 3;
      this.onStep('tier-low');
      return;
    }
    this.stage = 4;
    this.onStep('tier-2d');
  }

  get refreshEstimateMs() {
    return this.refreshMs;
  }
}
