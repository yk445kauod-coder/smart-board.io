/**
 * Fixed time step with frame skipping, plus a small quality governor for weak devices.
 *
 * The physics always advances in FIXED_DT slices, so results do not depend on the frame rate.
 * When the device is too slow to keep up, the simulation slows down (its backlog is dropped)
 * instead of spiralling into a long catch-up. Drawing stays at the screen rate.
 */

export const FIXED_DT = 1 / 120;
export const MAX_SUBSTEPS = 12;
/** A single frame never advances the clock by more than this (seconds, real time). */
export const MAX_FRAME_SECONDS = 0.1;
export const SPEEDS = [0.25, 0.5, 1, 2] as const;

export class FixedStepper {
  private acc = 0;

  constructor(private readonly dt: number = FIXED_DT) {}

  /** Returns how many fixed steps to run for this frame. */
  advance(frameSeconds: number, speed: number): number {
    const real = Math.min(Math.max(frameSeconds, 0), MAX_FRAME_SECONDS);
    this.acc += real * Math.max(0, speed);
    let steps = 0;
    while (this.acc >= this.dt && steps < MAX_SUBSTEPS) {
      this.acc -= this.dt;
      steps += 1;
    }
    if (steps === MAX_SUBSTEPS) this.acc = 0;
    return steps;
  }

  reset(): void {
    this.acc = 0;
  }
}

/**
 * Lowers the canvas resolution when frames run slow, and raises it again when they recover.
 * `scale()` is the backing-store ratio to use: 2 on capable screens, 1 on weak ones.
 */
export class QualityGovernor {
  private samples: number[] = [];
  private high = true;
  private sinceChange = 0;

  constructor(private readonly maxScale: number = 2) {}

  push(frameMs: number): void {
    this.samples.push(frameMs);
    if (this.samples.length > 30) this.samples.shift();
    this.sinceChange += 1;
    if (this.samples.length < 30 || this.sinceChange < 60) return;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    if (this.high && avg > 24) {
      this.high = false;
      this.sinceChange = 0;
    } else if (!this.high && avg < 12) {
      this.high = true;
      this.sinceChange = 0;
    }
  }

  scale(): number {
    return this.high ? Math.min(this.maxScale, globalThis.devicePixelRatio || 1) : 1;
  }
}
