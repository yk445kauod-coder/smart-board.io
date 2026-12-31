/**
 * Quality scaler. Watches the work time of each frame (an average over recent
 * frames). When the average stays over budget it drops to a cheaper level: fewer
 * particles and a lower canvas resolution. When it stays well under budget it
 * steps back up. Frames that look broken (negative, or over a second, as in a
 * background tab) are ignored, so one stall does not change the level.
 */

export interface QualityLevel { particles: number; dpr: number }

export const QUALITY_LEVELS: readonly QualityLevel[] = [
  { particles: 1, dpr: 1 },
  { particles: 0.6, dpr: 0.75 },
  { particles: 0.35, dpr: 0.5 },
];
export const FRAME_BUDGET_MS = 20;
const MAX_VALID_FRAME_MS = 1000;
const SMOOTHING = 0.1;
const MIN_SAMPLES = 5;
const DOWN_AFTER = 20;
const UP_AFTER = 120;

export function qualityLevel(index: number): QualityLevel {
  const i = Math.min(QUALITY_LEVELS.length - 1, Math.max(0, Math.floor(index)));
  return QUALITY_LEVELS[i] ?? QUALITY_LEVELS[0]!;
}

export class QualityScaler {
  private ema = 0;
  private samples = 0;
  private over = 0;
  private under = 0;
  private lvl = 0;

  constructor(private readonly budget: number = FRAME_BUDGET_MS) {}

  /** Feed one frame's work time in ms. Returns the level in effect afterwards. */
  observe(frameMs: number): number {
    if (!(frameMs >= 0 && frameMs <= MAX_VALID_FRAME_MS)) return this.lvl;
    this.samples += 1;
    this.ema = this.samples === 1 ? frameMs : this.ema + SMOOTHING * (frameMs - this.ema);
    if (this.samples < MIN_SAMPLES) return this.lvl;
    if (this.ema > this.budget) {
      this.over += 1;
      this.under = 0;
    } else if (this.ema < this.budget * 0.6) {
      this.under += 1;
      this.over = 0;
    } else {
      this.over = 0;
      this.under = 0;
    }
    if (this.over >= DOWN_AFTER && this.lvl < QUALITY_LEVELS.length - 1) {
      this.lvl += 1;
      this.restart();
    } else if (this.under >= UP_AFTER && this.lvl > 0) {
      this.lvl -= 1;
      this.restart();
    }
    return this.lvl;
  }

  level(): number {
    return this.lvl;
  }

  average(): number {
    return this.ema;
  }

  current(): QualityLevel {
    return qualityLevel(this.lvl);
  }

  private restart(): void {
    this.ema = 0;
    this.samples = 0;
    this.over = 0;
    this.under = 0;
  }
}
