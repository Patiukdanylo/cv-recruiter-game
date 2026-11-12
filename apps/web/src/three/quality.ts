import type { Tier } from '../store/ui';

export type Quality = { dpr: number; shadows: boolean; shadowMap: number; city: number; antialias: boolean };

export const QUALITY: Record<Tier, Quality> = {
  high: { dpr: 1.75, shadows: true, shadowMap: 2048, city: 260, antialias: true },
  medium: { dpr: 1.25, shadows: true, shadowMap: 1024, city: 160, antialias: true },
  low: { dpr: 1, shadows: false, shadowMap: 512, city: 90, antialias: false },
};

export const lowerTier = (t: Tier): Tier | null => (t === 'high' ? 'medium' : t === 'medium' ? 'low' : null);

/** Average FPS over a window of frames; calls back once with the result. */
export class FpsProbe {
  private frames = 0;
  private start = 0;
  constructor(
    private readonly warmupMs: number,
    private readonly windowMs: number,
    private readonly done: (fps: number) => void,
  ) {}
  private t0 = performance.now();
  private last = 0;
  private finished = false;
  tick(now: number) {
    const gap = now - this.last;
    this.last = now;
    if (this.finished || now - this.t0 < this.warmupMs) return;
    // A long gap means the browser throttled us (tab in background, window covered): restart the window.
    if (gap > 250) {
      this.frames = 0;
      this.start = 0;
      return;
    }
    if (!this.start) this.start = now;
    this.frames++;
    if (now - this.start >= this.windowMs) {
      this.finished = true;
      this.done((this.frames * 1000) / (now - this.start));
    }
  }
  reset() {
    this.frames = 0;
    this.start = 0;
    this.t0 = performance.now();
    this.last = 0;
    this.finished = false;
  }
}
