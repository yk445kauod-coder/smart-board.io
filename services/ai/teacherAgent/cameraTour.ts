/**
 * Camera extras for the AI Teacher, built on camera.ts without changing it.
 * - Safe insets: the chat dock covers part of the board. The insets come from an injected
 *   source (the UI branch that owns the dock will register getBoardSafeInsets); without one,
 *   a bottom inset of FALLBACK_SAFE_INSETS.bottom is assumed so the dock never hides the work.
 * - Aspect-safe framing: the frame is fitted to the visible area that is left after the insets.
 * - Readable floor: a push-in never zooms out below READABLE_ZOOM, so text stays legible.
 * - Cinematic tour: a wide shot of the discussed elements, push-in to each, then a recap.
 * - Smoothing and look-ahead: eased tweens between viewports; the camera leads toward the next target.
 * - Return-to-agent gate: a manual pan pauses the agent camera until the member taps "return".
 */
import { unionRect, type Rect } from './layout';
import { MAX_ZOOM, MIN_ZOOM, USER_PAN_HOLD_MS, userIsMoving, type CameraStep, type ScreenSize, type Viewport } from './camera';

export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Assumed when no UI source is registered: a chat dock about 120 screen pixels tall at the bottom. */
export const FALLBACK_SAFE_INSETS: SafeInsets = { top: 0, right: 0, bottom: 120, left: 0 };
const MAX_INSET = 400;
const FRAME_PADDING = 60;
/** Smallest text the board uses, in board units, and the smallest size it may show on screen. */
export const SMALLEST_TEXT_UNITS = 16;
export const MIN_SCREEN_TEXT_PX = 12;
export const READABLE_ZOOM = MIN_SCREEN_TEXT_PX / SMALLEST_TEXT_UNITS;
const PUSH_IN_MAX = 4;
const PUSH_IN_PAD = 40;

export type SafeInsetsSource = () => Partial<SafeInsets> | null | undefined;
let insetsSource: SafeInsetsSource | null = null;

/** Registers the UI's insets source (or null to go back to the fallback). */
export function setSafeInsetsSource(source: SafeInsetsSource | null): void {
  insetsSource = source;
}

const cleanInset = (value: unknown): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return Math.min(MAX_INSET, Math.max(0, Math.round(n)));
};

/** Reads insets from any shape, keeping only sane numbers. */
export function normaliseInsets(raw: Partial<SafeInsets> | null | undefined): SafeInsets {
  return { top: cleanInset(raw?.top), right: cleanInset(raw?.right), bottom: cleanInset(raw?.bottom), left: cleanInset(raw?.left) };
}

/** The insets to use now. Any failure in the source gives the fallback, never an exception. */
export function readSafeInsets(): SafeInsets {
  if (!insetsSource) return FALLBACK_SAFE_INSETS;
  try {
    const raw = insetsSource();
    return raw && typeof raw === 'object' ? normaliseInsets(raw) : FALLBACK_SAFE_INSETS;
  } catch {
    return FALLBACK_SAFE_INSETS;
  }
}

const clampZoom = (zoom: number, floor: number, cap: number): number => Math.min(cap, Math.max(floor, zoom));

/** Zoom that fits a board rectangle in the visible area (screen minus insets and padding). */
export function fitZoom(rect: Rect, screen: ScreenSize, insets: SafeInsets): number {
  const availW = Math.max(1, screen.w - insets.left - insets.right - 2 * FRAME_PADDING);
  const availH = Math.max(1, screen.h - insets.top - insets.bottom - 2 * FRAME_PADDING);
  return Math.min(availW / Math.max(1, rect.w), availH / Math.max(1, rect.h));
}

/**
 * Viewport that centres a board rectangle in the visible area and fits it without
 * distortion. `floor` is the lowest zoom allowed (MIN_ZOOM for a wide shot, READABLE_ZOOM for a push-in).
 */
export function viewportForInsets(rect: Rect, screen: ScreenSize, insets: SafeInsets, maxZoom = MAX_ZOOM, floor = MIN_ZOOM): Viewport {
  const zoom = clampZoom(fitZoom(rect, screen, insets), floor, Math.max(floor, maxZoom));
  const visW = screen.w - insets.left - insets.right;
  const visH = screen.h - insets.top - insets.bottom;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return {
    x: insets.left + visW / 2 - cx * zoom,
    y: insets.top + visH / 2 - cy * zoom,
    zoom,
  };
}

/** Grows a rectangle by a padding on every side. */
export function padRect(rect: Rect, pad: number): Rect {
  return { x: rect.x - pad, y: rect.y - pad, w: rect.w + 2 * pad, h: rect.h + 2 * pad };
}

/**
 * Camera steps for a discussion of several elements. One element, or one that already fits
 * at readable size: a single frame. A spread-out set: wide shot, then a push-in to each
 * element (at most PUSH_IN_MAX), then a recap of the whole set.
 */
export function cinematicSteps(rects: Rect[], screen: ScreenSize, insets: SafeInsets = readSafeInsets()): CameraStep[] {
  const union = unionRect(rects);
  if (!union) return [];
  const wide = fitZoom(union, screen, insets);
  if (rects.length === 1 || wide >= READABLE_ZOOM) return [{ kind: 'frame', rect: padRect(union, PUSH_IN_PAD) }];
  const steps: CameraStep[] = [{ kind: 'frame', rect: padRect(union, PUSH_IN_PAD), maxZoom: wide }];
  for (const rect of rects.slice(0, PUSH_IN_MAX)) {
    steps.push({ kind: 'frame', rect: padRect(rect, PUSH_IN_PAD), maxZoom: MAX_ZOOM });
  }
  steps.push({ kind: 'frame', rect: padRect(union, PUSH_IN_PAD), maxZoom: wide });
  return steps;
}

/** Ease in and out (cubic). Used for every automatic move. */
export function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Eased frames between two viewports, from the first to the last (inclusive). */
export function tweenViewports(from: Viewport, to: Viewport, frames: number): Viewport[] {
  const n = Math.max(1, Math.floor(frames));
  const out: Viewport[] = [];
  for (let i = 1; i <= n; i += 1) {
    const t = easeInOutCubic(i / n);
    out.push({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      zoom: from.zoom + (to.zoom - from.zoom) * t,
    });
  }
  return out;
}

/**
 * Look-ahead: the camera aims a little toward the next element before it gets there, so the
 * move feels led rather than late. `ratio` is how far toward the next centre to lean (0 to 0.5).
 */
export function lookAheadRect(current: Rect, next: Rect, ratio = 0.3): Rect {
  const k = Math.min(0.5, Math.max(0, ratio));
  const cx = current.x + current.w / 2 + ((next.x + next.w / 2) - (current.x + current.w / 2)) * k;
  const cy = current.y + current.h / 2 + ((next.y + next.h / 2) - (current.y + current.h / 2)) * k;
  return { x: cx - current.w / 2, y: cy - current.h / 2, w: current.w, h: current.h };
}

export interface AgentCameraGate {
  /** The member moved the board by hand: the agent camera stops until they tap "return". */
  noteUserMove: (now: number) => void;
  /** The member tapped "return to agent": the camera may move again. */
  returnToAgent: () => void;
  /** True when an automatic move is allowed now. */
  mayMove: (now: number) => boolean;
  /** True while the "return to agent" chip should show. */
  showReturnChip: () => boolean;
}

export function createAgentCameraGate(holdMs = USER_PAN_HOLD_MS): AgentCameraGate {
  let lastUserMove: number | null = null;
  let paused = false;
  return {
    noteUserMove(now) {
      lastUserMove = now;
      paused = true;
    },
    returnToAgent() {
      lastUserMove = null;
      paused = false;
    },
    mayMove(now) {
      return !paused && !userIsMoving(lastUserMove, now, holdMs);
    },
    showReturnChip: () => paused,
  };
}

/**
 * Turns camera steps into viewports with the safe insets. A frame whose zoom cap is below
 * readable size is a wide shot and may zoom out; every other frame keeps text readable.
 */
export function applyTourSteps(start: Viewport, steps: CameraStep[], screen: ScreenSize, insets: SafeInsets = readSafeInsets()): Viewport {
  let view = start;
  for (const step of steps) {
    if (step.kind === 'frame') {
      const wideShot = step.maxZoom !== undefined && step.maxZoom < READABLE_ZOOM;
      view = viewportForInsets(step.rect, screen, insets, step.maxZoom ?? MAX_ZOOM, wideShot ? MIN_ZOOM : READABLE_ZOOM);
    } else if (step.kind === 'zoom') {
      const zoom = clampZoom(step.zoom, MIN_ZOOM, MAX_ZOOM);
      const cx = (screen.w / 2 - view.x) / view.zoom;
      const cy = (screen.h / 2 - view.y) / view.zoom;
      view = { x: screen.w / 2 - cx * zoom, y: screen.h / 2 - cy * zoom, zoom };
    } else {
      view = { x: view.x - step.dx * view.zoom, y: view.y - step.dy * view.zoom, zoom: view.zoom };
    }
  }
  return view;
}
