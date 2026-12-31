/**
 * Camera maths for the AI Teacher. The board is a React Flow canvas: a viewport is
 * {x, y, zoom} and a board point p appears on screen at p * zoom + offset.
 * These functions are pure so they can be tested without a browser; the App
 * applies the resulting viewport with setViewport (animated, and never during a manual pan).
 */
import { SLIDE_H, SLIDE_MARGIN, SLIDE_W, isNarrowBoard, slideMargin, slideSize, type Rect, type RegionName, regionRect } from './layout';

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface ScreenSize {
  w: number;
  h: number;
  /** Parts of the screen covered by overlays (bottom toolbar, agent sheet). The camera frames only what is left. */
  insets?: { top?: number; right?: number; bottom?: number; left?: number };
}

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2;
/** Zoom used when the camera follows writing: close enough to read, wide enough for context. */
export const FOLLOW_MAX_ZOOM = 1.1;
/** A manual pan or zoom by the member blocks automatic camera moves for this long. */
export const USER_PAN_HOLD_MS = 4000;
export const ANIMATION_MS = 650;
/** Pause between two camera visits in a tour, so the member sees each piece before the view moves on. */
export const TOUR_PAUSE_MS = 900;
const FRAME_PADDING = 60;
/** Screens this narrow (phones) fit a page with a thin margin and may zoom below the desktop floor. */
const PHONE_MAX_WIDTH = 640;
const PHONE_FRAME_PADDING = 8;
export const PHONE_MIN_ZOOM = 0.2;

/** One resolved camera step. The executor turns schema actions (id, region, last) into these. */
export type CameraStep =
  | { kind: 'frame'; rect: Rect; maxZoom?: number }
  | { kind: 'zoom'; zoom: number }
  | { kind: 'pan'; dx: number; dy: number };

export const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** The part of the screen the board can use, and its centre, in screen pixels. Without insets this is the whole screen. */
function usableArea(screen: ScreenSize): { w: number; h: number; cx: number; cy: number } {
  const i = screen.insets ?? {};
  const x0 = i.left ?? 0;
  const y0 = i.top ?? 0;
  const w = Math.max(1, screen.w - x0 - (i.right ?? 0));
  const h = Math.max(1, screen.h - y0 - (i.bottom ?? 0));
  return { w, h, cx: x0 + w / 2, cy: y0 + h / 2 };
}

/** Viewport that shows a board rectangle centred on the visible part of the screen, zoomed to fit with padding. */
export function viewportFor(rect: Rect, screen: ScreenSize, maxZoom: number = MAX_ZOOM): Viewport {
  const area = usableArea(screen);
  // Phone: the whole page must fit the screen width. The desktop zoom floor (0.35) would make a
  // 1520-wide page 530 px wide on a 390 px screen, so the phone floor is lower and the margin thinner.
  const phone = screen.w <= PHONE_MAX_WIDTH;
  const pad = phone ? PHONE_FRAME_PADDING : FRAME_PADDING;
  const floor = phone ? PHONE_MIN_ZOOM : MIN_ZOOM;
  const availW = Math.max(1, area.w - 2 * pad);
  const availH = Math.max(1, area.h - 2 * pad);
  const fit = Math.min(availW / Math.max(1, rect.w), availH / Math.max(1, rect.h));
  const zoom = Math.min(Math.min(MAX_ZOOM, Math.max(floor, fit)), Math.max(floor, maxZoom));
  if (isNarrowBoard() && rect.h * (availW / Math.max(1, rect.w)) > availH) {
    // Phone page taller than the screen: fit the width and start at the top of the block (the tour goes down).
    const z = Math.min(MAX_ZOOM, Math.max(floor, Math.min(availW / Math.max(1, rect.w), maxZoom)));
    return { x: area.cx - (rect.x + rect.w / 2) * z, y: (screen.insets?.top ?? 0) + PHONE_FRAME_PADDING - rect.y * z, zoom: z };
  }
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return { x: area.cx - cx * zoom, y: area.cy - cy * zoom, zoom };
}

/** Zoom while keeping the board point at the centre of the visible area fixed on that point. */
export function zoomAroundCentre(view: Viewport, zoom: number, screen: ScreenSize): Viewport {
  const nextZoom = clampZoom(zoom);
  const area = usableArea(screen);
  const cx = (area.cx - view.x) / view.zoom;
  const cy = (area.cy - view.y) / view.zoom;
  return { x: area.cx - cx * nextZoom, y: area.cy - cy * nextZoom, zoom: nextZoom };
}

/** Pan by a distance in board units: the content moves the opposite way, as with a hand on the board. */
export function panBy(view: Viewport, dx: number, dy: number): Viewport {
  return { x: view.x - dx * view.zoom, y: view.y - dy * view.zoom, zoom: view.zoom };
}

/** Apply a list of resolved steps in order. */
export function applyCameraSteps(start: Viewport, steps: CameraStep[], screen: ScreenSize): Viewport {
  let view = start;
  for (const step of steps) {
    if (step.kind === 'frame') view = viewportFor(step.rect, screen, step.maxZoom ?? MAX_ZOOM);
    else if (step.kind === 'zoom') view = zoomAroundCentre(view, step.zoom, screen);
    else view = panBy(view, step.dx, step.dy);
  }
  return view;
}

/** Rectangle for a region name, or the whole slide when no name is given. */
export function regionFrame(name: RegionName | undefined): Rect {
  return regionRect(name ?? 'full');
}

/** The whole slide, for a fit-to-page action. */
/** The whole page on screen, in board units: the desktop slide, or the narrow phone column. */
export function currentSlideFrame(): Rect {
  const size = slideSize();
  const m = slideMargin();
  return { x: m, y: m, w: size.w - 2 * m, h: size.h - 2 * m };
}

/** True while the member is moving the board by hand, so the camera should stay still. */
export function userIsMoving(lastUserMoveAt: number | null, now: number, holdMs = USER_PAN_HOLD_MS): boolean {
  return lastUserMoveAt !== null && now - lastUserMoveAt < holdMs;
}

/** Animation length: none when the member prefers reduced motion. */
export function animationDuration(reducedMotion: boolean): number {
  return reducedMotion ? 0 : ANIMATION_MS;
}
