/**
 * Swarm-aware camera. While the cursor swarm draws a batch, the camera follows the blocks the
 * cursors are working on right now, so the camera and the swarm read as one directed shot.
 * Pure rules (no DOM): target choice, critically damped smoothing, dead zone. The App runs a
 * frame loop that feeds these with the swarm's active rectangles and writes the view to the board.
 */
import type { Rect } from '../layout';
import type { ScreenSize, Viewport } from '../camera';
import { frameRect, usableBox, wideFrame, type Insets, type ZoomRange } from './framing';

/** Readable close-up range for the swarm camera (text stays legible, the block is never cut). */
export const SWARM_ZOOM: ZoomRange = { min: 1.15, max: 1.8 };
/** Moves smaller than this many screen pixels (and this much zoom) are ignored. */
export const DEAD_ZONE_PX = 6;
export const DEAD_ZONE_LOG_ZOOM = 0.003;
/** Smoothing time (seconds) to reach a target: critically damped, so the camera never overshoots. */
export const SMOOTH_POS_S = 0.6;
export const SMOOTH_ZOOM_S = 0.8;
/** The camera pulls back to the wide shot this long after the swarm has gone quiet (holds the block between batches). */
export const WIDE_AFTER_MS = 6000;
/** Between two far apart blocks the camera passes through the wide shot for this long. */
export const REGROUP_MS = 500;
/** Blocks whose centres are farther apart than this (board units) are a new group. */
export const FAR_BLOCK = 1600;

const sameRect = (a: Rect, b: Rect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

export function centreDistance(a: Rect, b: Rect): number {
  return Math.hypot(a.x + a.w / 2 - (b.x + b.w / 2), a.y + a.h / 2 - (b.y + b.h / 2));
}

/**
 * What the camera frames for the rectangles being drawn now. One block: that block. Several blocks
 * that fit one readable shot: their union (the group). Otherwise the first one drawn keeps the focus.
 */
export function groupRect(active: Rect[], screen: ScreenSize, insets: Insets): Rect | null {
  if (active.length === 0) return null;
  if (active.length === 1) return active[0];
  const x0 = Math.min(...active.map((r) => r.x));
  const y0 = Math.min(...active.map((r) => r.y));
  const x1 = Math.max(...active.map((r) => r.x + r.w));
  const y1 = Math.max(...active.map((r) => r.y + r.h));
  const union: Rect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  const box = usableBox(screen, insets);
  const fit = Math.min(box.w / Math.max(1, union.w), box.h / Math.max(1, union.h));
  return fit >= SWARM_ZOOM.min ? union : active[0];
}

/**
 * Keeps the previous focus while it is still being drawn (the camera holds until a block finishes),
 * otherwise takes the group that is active now. Returns the same object when nothing changed.
 */
export function pickFocus(prev: Rect | null, active: Rect[], screen: ScreenSize, insets: Insets): Rect | null {
  if (prev && active.some((r) => sameRect(r, prev))) return prev;
  const next = groupRect(active, screen, insets);
  if (next && prev && sameRect(next, prev)) return prev;
  return next;
}

/** Critically damped spring step (the classic smooth-damp form). Never overshoots the target. */
export function smoothDamp(
  current: number,
  velocity: number,
  target: number,
  smoothTime: number,
  dt: number,
): { value: number; velocity: number } {
  if (dt <= 0 || smoothTime <= 0) return { value: current, velocity };
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity + omega * change) * dt;
  let vel = (velocity - omega * temp) * exp;
  let out = target + (change + temp) * exp;
  // Passed the target: stop exactly on it.
  if ((target - current > 0) === (out > target)) {
    out = target;
    vel = 0;
  }
  return { value: out, velocity: vel };
}

/** Ignores a move smaller than the threshold: the current value is kept. */
export function deadZone(current: number, target: number, threshold: number): number {
  return Math.abs(target - current) < threshold ? current : target;
}

export function viewsEqual(a: Viewport, b: Viewport): boolean {
  return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.zoom - b.zoom) < 1e-5;
}

/** The camera's own view, moved by critically damped steps toward a target view. */
export class SwarmDirector {
  private view: Viewport;
  private target: Viewport;
  private vx = 0;
  private vy = 0;
  private vz = 0;

  constructor(start: Viewport) {
    this.view = start;
    this.target = start;
  }

  get current(): Viewport {
    return this.view;
  }

  /** Take the view as it is now (the member moved the board, or the camera starts fresh). */
  sync(view: Viewport): void {
    this.view = view;
    this.target = view;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
  }

  setTarget(target: Viewport): void {
    this.target = target;
  }

  /** True when the view is within the dead zone of the target: nothing more to draw. */
  settled(): boolean {
    const v = this.view;
    const t = this.target;
    return (
      Math.abs(v.x - t.x) * v.zoom < DEAD_ZONE_PX &&
      Math.abs(v.y - t.y) * v.zoom < DEAD_ZONE_PX &&
      Math.abs(Math.log(v.zoom) - Math.log(t.zoom)) < DEAD_ZONE_LOG_ZOOM
    );
  }

  /** Advance by dtSec seconds. Zoom is smoothed in log space so it feels even. */
  step(dtSec: number): Viewport {
    if (this.settled()) {
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      return this.view;
    }
    const v = this.view;
    const t = this.target;
    const sx = smoothDamp(v.x, this.vx, t.x, SMOOTH_POS_S, dtSec);
    const sy = smoothDamp(v.y, this.vy, t.y, SMOOTH_POS_S, dtSec);
    const sz = smoothDamp(Math.log(v.zoom), this.vz, Math.log(t.zoom), SMOOTH_ZOOM_S, dtSec);
    this.vx = sx.velocity;
    this.vy = sy.velocity;
    this.vz = sz.velocity;
    this.view = { x: sx.value, y: sy.value, zoom: Math.exp(sz.value) };
    return this.view;
  }
}

/** The view that frames a focus block (close-up in the swarm range), or the wide shot when there is none. */
export function swarmFrame(focus: Rect | null, screen: ScreenSize, insets: Insets): Viewport {
  return focus ? frameRect(focus, screen, insets, SWARM_ZOOM) : wideFrame(screen, insets);
}
