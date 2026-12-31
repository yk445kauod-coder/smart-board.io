/**
 * Shot list for the AI Teacher's camera. The executor gives the camera steps of a batch
 * (one per block written, plus explicit model actions). This module turns them into a
 * film-style sequence: establishing wide shot, push-in on the block, eased pan to a near
 * block, pull-back to wide between groups and at the end of the batch.
 */
import type { CameraStep } from '../camera';
import { panBy, zoomAroundCentre, clampZoom, type ScreenSize, type Viewport } from '../camera';
import type { Rect } from '../layout';
import { CINEMA_MAX_ZOOM, CINEMA_MIN_ZOOM, frameRect, wideFrame, type Insets } from './framing';
import type { EaseName } from './easing';

export type ShotKind = 'establish' | 'push' | 'pan' | 'pullback';

export interface Shot {
  kind: ShotKind;
  /** Where the camera ends this move. */
  view: Viewport;
  /** Time the camera takes to reach the view (0 with reduced motion). */
  moveMs: number;
  /** Time the camera rests on the view before the next shot. */
  holdMs: number;
  ease: EaseName;
  /** Board point the teacher's pointer lands on, or null when the pointer should not move. */
  focus: { x: number; y: number } | null;
}

export interface ShotInput {
  steps: CameraStep[];
  start: Viewport;
  screen: ScreenSize;
  insets: Insets;
  /** Start the batch with a wide shot (a new page, or the first batch of a lesson). */
  establish: boolean;
  /** Cinematic (default) or locked full slide. */
  cinematic: boolean;
  reduced: boolean;
}

/** A next block closer than this (board units) is reached with a pan; a farther one needs a pull-back first. */
export const NEAR_BLOCK = 700;
export const MOVE_MS = { establish: 700, push: 800, pan: 700, pullback: 800 } as const;
export const HOLD_MS = { establish: 500, push: 900, pan: 500, pullback: 300, end: 900 } as const;

const centre = (r: Rect): { x: number; y: number } => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

const sameView = (a: Viewport, b: Viewport): boolean =>
  Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.zoom - b.zoom) < 0.001;

export function planTour(input: ShotInput): Shot[] {
  const { screen, insets, reduced } = input;
  const mv = (ms: number): number => (reduced ? 0 : ms);
  const wide = wideFrame(screen, insets);

  // Full slide mode: the camera stays on the wide shot; emphasis comes from the spotlight and pointer.
  if (!input.cinematic) {
    return [{ kind: 'establish', view: wide, moveMs: mv(MOVE_MS.establish), holdMs: 0, ease: 'inOut', focus: null }];
  }

  const shots: Shot[] = [];
  let view: Viewport = input.start;
  // Already on the wide shot: no pull-back is needed before the first push-in.
  let atWide = !!input.establish || sameView(input.start, wide);
  let prev: { x: number; y: number } | null = null;

  if (input.establish) {
    shots.push({ kind: 'establish', view: wide, moveMs: mv(MOVE_MS.establish), holdMs: HOLD_MS.establish, ease: 'inOut', focus: null });
    view = wide;
    atWide = true;
  }

  for (const step of input.steps) {
    // Explicit model actions take priority over the automatic follow.
    if (step.kind === 'zoom') {
      view = zoomAroundCentre(view, clampZoom(step.zoom), screen);
      shots.push({ kind: 'push', view, moveMs: mv(MOVE_MS.push), holdMs: HOLD_MS.push, ease: 'inOut', focus: prev });
      atWide = false;
      continue;
    }
    if (step.kind === 'pan') {
      view = panBy(view, step.dx, step.dy);
      shots.push({ kind: 'pan', view, moveMs: mv(MOVE_MS.pan), holdMs: HOLD_MS.pan, ease: 'anticipate', focus: prev });
      atWide = false;
      continue;
    }

    const focus = centre(step.rect);
    const target = frameRect(step.rect, screen, insets);
    // A group too large for a readable close-up is a pull-back, not a push.
    const isGroup = target.zoom < CINEMA_MIN_ZOOM;
    if (isGroup) {
      shots.push({ kind: 'pullback', view: target, moveMs: mv(MOVE_MS.pullback), holdMs: HOLD_MS.pullback, ease: 'inOut', focus: null });
      prev = null;
    } else if (prev && dist(prev, focus) < NEAR_BLOCK) {
      shots.push({ kind: 'pan', view: target, moveMs: mv(MOVE_MS.pan), holdMs: HOLD_MS.pan, ease: 'anticipate', focus });
      prev = focus;
    } else {
      if (prev || !atWide) {
        // End of the previous group: pull back to the wide shot before the next push-in.
        shots.push({ kind: 'pullback', view: wide, moveMs: mv(MOVE_MS.pullback), holdMs: HOLD_MS.pullback, ease: 'inOut', focus: null });
      }
      shots.push({ kind: 'push', view: target, moveMs: mv(MOVE_MS.push), holdMs: HOLD_MS.push, ease: 'inOut', focus });
      prev = focus;
    }
    view = target;
    atWide = false;
  }

  // Page or batch end: back to the wide shot so the member sees the whole slide.
  if (input.steps.length > 0 && !atWide) {
    shots.push({ kind: 'pullback', view: wide, moveMs: mv(MOVE_MS.pullback), holdMs: HOLD_MS.end, ease: 'inOut', focus: null });
  }
  return shots;
}

/** Total time of a shot list at speed 1, in milliseconds. */
export function tourDuration(shots: Shot[]): number {
  return shots.reduce((sum, s) => sum + s.moveMs + s.holdMs, 0);
}

/** Largest zoom a close shot may reach. Exported so tests and the App agree on one range. */
export const CLOSE_ZOOM_RANGE = { min: CINEMA_MIN_ZOOM, max: CINEMA_MAX_ZOOM } as const;
