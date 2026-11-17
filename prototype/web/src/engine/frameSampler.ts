/**
 * FrameSampler (INTERACTION_AND_3D_SPEC §7.3): records rAF deltas and reports p50/p90/p99,
 * the share of frames over budget and the longest run of dropped frames.
 * Uses its own rAF so it measures the real compositor cadence, not the ticker's clamped dt.
 */
export interface FrameReport {
  frames: number;
  seconds: number;
  p50: number;
  p90: number;
  p99: number;
  max: number;
  overBudgetPct: number;
  longestDropRun: number;
  budgetMs: number;
}

const CAP = 20000;

export class FrameSampler {
  private buf = new Float32Array(CAP);
  private n = 0;
  private last = -1;
  private raf = 0;
  private t0 = 0;

  start() {
    this.n = 0;
    this.last = -1;
    this.t0 = performance.now();
    const loop = (t: number) => {
      if (this.last >= 0 && this.n < CAP) this.buf[this.n++] = t - this.last;
      this.last = t;
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(budgetMs = 1000 / 60): FrameReport {
    cancelAnimationFrame(this.raf);
    const seconds = (performance.now() - this.t0) / 1000;
    const arr = Array.from(this.buf.subarray(0, this.n)).sort((a, b) => a - b);
    const q = (p: number) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(p * arr.length))]! : 0);
    let over = 0;
    let run = 0;
    let longest = 0;
    for (let i = 0; i < this.n; i++) {
      const d = this.buf[i]!;
      if (d > budgetMs * 1.5) {
        over++;
        run += Math.round(d / budgetMs) - 1;
        longest = Math.max(longest, run);
      } else run = 0;
    }
    const r2 = (x: number) => Math.round(x * 100) / 100;
    return {
      frames: this.n,
      seconds: r2(seconds),
      p50: r2(q(0.5)),
      p90: r2(q(0.9)),
      p99: r2(q(0.99)),
      max: r2(arr[arr.length - 1] ?? 0),
      overBudgetPct: r2((over / Math.max(1, this.n)) * 100),
      longestDropRun: longest,
      budgetMs: r2(budgetMs),
    };
  }
}
