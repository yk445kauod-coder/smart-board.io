/**
 * Pure playback math: frame index from yaw, drag and release inertia,
 * frame skipping, scrub, visibility rules and part picking. No DOM.
 */

const TAU = Math.PI * 2;
/** Inertia decay time constant in ms. */
export const INERTIA_TAU_MS = 450;
/** Speeds below this (radians per ms) stop the motion. */
const STOP_SPEED = 1e-5;

export function wrapAngle(a: number): number {
  const r = a % TAU;
  return r < 0 ? r + TAU : r;
}

/** Nearest frame index for a yaw, with n frames covering one full turn. */
export function frameIndexForYaw(yaw: number, n: number): number {
  if (n <= 0) return 0;
  return Math.round((wrapAngle(yaw) / TAU) * n) % n;
}

/** Radians of yaw per pixel of horizontal drag: a full turn spans ~1.5 widths of the board. */
export function radiansPerPixel(widthPx: number): number {
  return TAU / Math.max(200, widthPx * 1.5);
}

interface Sample {
  t: number;
  dx: number;
}

/** Yaw with drag, release inertia and auto-rotate support. */
export class YawInertia {
  yaw = 0;
  velocity = 0;
  dragging = false;
  private samples: Sample[] = [];

  grab(): void {
    this.dragging = true;
    this.velocity = 0;
    this.samples = [];
  }

  /** dx in pixels, t in ms, k = radians per pixel. */
  drag(dx: number, t: number, k: number): void {
    this.yaw += dx * k;
    this.samples.push({ t, dx });
    this.samples = this.samples.filter((s) => t - s.t <= 120);
  }

  release(t: number, k: number): void {
    this.dragging = false;
    const recent = this.samples.filter((s) => t - s.t <= 120);
    if (recent.length < 2) {
      this.velocity = 0;
      return;
    }
    const first = recent[0]!;
    const span = Math.max(1, t - first.t);
    const total = recent.reduce((acc, s) => acc + s.dx, 0);
    this.velocity = (total / span) * k;
  }

  /** Advances by dtMs. Auto-rotate adds a base speed while there is no drag. */
  step(dtMs: number, autoSpeed = 0): void {
    if (this.dragging) return;
    this.yaw += autoSpeed * dtMs;
    if (Math.abs(this.velocity) < STOP_SPEED) {
      this.velocity = 0;
      return;
    }
    this.yaw += this.velocity * dtMs;
    this.velocity *= Math.exp(-dtMs / INERTIA_TAU_MS);
  }
}

/** Frames to move on for an elapsed time. Skips frames when the device is slow. */
export function advanceFrame(current: number, n: number, elapsedMs: number, fps: number): { index: number; steps: number } {
  const steps = Math.max(1, Math.round((elapsedMs * fps) / 1000));
  return { index: (((current + steps) % n) + n) % n, steps };
}

/** Scrub by a horizontal drag: pxPerFrame pixels move one frame. */
export function scrubFrame(start: number, dxPx: number, pxPerFrame: number, n: number): number {
  const delta = Math.round(dxPx / Math.max(1, pxPerFrame));
  return (((start + delta) % n) + n) % n;
}

export interface PlaybackState {
  visible: boolean;
  documentHidden: boolean;
  reducedMotion: boolean;
  userPaused: boolean;
}

/** Only animate when the player is on screen, the tab is visible, and motion is allowed. */
export function shouldAnimate(s: PlaybackState): boolean {
  return s.visible && !s.documentHidden && !s.reducedMotion && !s.userPaused;
}

export type BoxMap = Record<string, [number, number, number, number]>;

/** Smallest part box that contains the point. Null if none does. */
export function pickPart(boxes: BoxMap, x: number, y: number): string | null {
  let best: string | null = null;
  let bestArea = Infinity;
  for (const [id, b] of Object.entries(boxes)) {
    if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
    const area = (b[2] - b[0]) * (b[3] - b[1]);
    if (area < bestArea) {
      bestArea = area;
      best = id;
    }
  }
  return best;
}
