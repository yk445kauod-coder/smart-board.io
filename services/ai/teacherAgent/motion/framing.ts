/**
 * Camera framing for the AI Teacher. Every camera move (push-in, pan, pull-back, wide shot)
 * uses the same rule: fit the block inside the usable box, which is the screen minus the
 * toolbar and the AI dock panel (right, from 1280px wide) or the bottom sheet (narrower screens),
 * with padding on every side. The zoom is kept in a readable range and a block is never cropped.
 */
import { SLIDE_H, SLIDE_MARGIN, SLIDE_W, isNarrowBoard, slideMargin, slideSize, type Rect } from '../layout';
import { MAX_ZOOM, MIN_ZOOM, PHONE_MIN_ZOOM, type ScreenSize, type Viewport } from '../camera';
import { getShellLayout, type AgentPlacement } from '../../../../components/shell/boardInsets';

/** Readable range for a close shot on one block. */
export const CINEMA_MIN_ZOOM = 1.2;
export const CINEMA_MAX_ZOOM = 2.2;
/** Space kept around the framed block, in screen pixels (per side, so 48 in total). */
export const FRAME_PAD = 24;
/** The wide shot keeps a little less air, so the whole slide is as large as it can be. */
export const WIDE_PAD = 12;
export const TOOLBAR_TOP = 64;
/** Smallest text a child should be able to read at fit zoom, in screen pixels. */
export const MIN_TEXT_PX = 20;
/** Phone close shot: body text is 18 world px at least, and it must read at 16 screen px (zoom 0.89 on a 390 px phone). */
export const PHONE_BODY_WORLD_PX = 18;
export const PHONE_BODY_MIN_PX = 16;
export const PHONE_CLOSE_MIN_ZOOM = PHONE_BODY_MIN_PX / PHONE_BODY_WORLD_PX;
/** Phone frames keep a thin margin so the page is as wide as the screen allows. */
export const PHONE_FRAME_PAD = 8;
/** Share of the screen height a phone bottom sheet covers. */
export const SHEET_RATIO = 0.42;
/** Share of the screen height the phone sheet covers while a lesson builds (a collapsed peek). */
export const SHEET_PEEK_RATIO = 0.2;

/** The page frame of the board on screen: the desktop slide, or the narrow phone column. */
export function slideFrame(): Rect {
  const size = slideSize();
  const m = slideMargin();
  return { x: m, y: m, w: size.w - 2 * m, h: size.h - 2 * m };
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ZoomRange {
  min: number;
  max: number;
}

export const SLIDE_FRAME: Rect = {
  x: SLIDE_MARGIN,
  y: SLIDE_MARGIN,
  w: SLIDE_W - 2 * SLIDE_MARGIN,
  h: SLIDE_H - 2 * SLIDE_MARGIN,
};

/**
 * Areas of the screen that cover the board: the toolbar on top, and the chat. A docked side panel
 * already shrinks the board box that `screen` is measured from, so it adds no inset. Only the
 * phone bottom sheet (placement 'bottom') covers the board. Placement comes from the shell layout
 * (set by the app), not from the board width, so a desktop board that is narrow because of the
 * docked panel is never treated as a phone.
 */
export function insetsFor(
  screen: ScreenSize,
  aiOpen: boolean,
  toolbarTop: number = TOOLBAR_TOP,
  placement: AgentPlacement = getShellLayout().agentPlacement,
): Insets {
  if (!aiOpen || placement !== 'bottom') return { top: toolbarTop, right: 0, bottom: 0, left: 0 };
  const ratio = getShellLayout().sheetPeek ? SHEET_PEEK_RATIO : SHEET_RATIO;
  return { top: toolbarTop, right: 0, bottom: Math.round(screen.h * ratio), left: 0 };
}

/** Effective on-screen text size of a world font size at a zoom, in screen pixels. */
export function effectiveTextPx(zoom: number, worldPx: number): number {
  return zoom * worldPx;
}

/** The smallest zoom at which a world font size still reads at MIN_TEXT_PX. */
export function minZoomForText(worldPx: number): number {
  return MIN_TEXT_PX / Math.max(1, worldPx);
}

/** The part of the screen a shot may use, in screen pixels. */
export function usableBox(screen: ScreenSize, insets: Insets, pad: number = FRAME_PAD): Rect {
  return {
    x: insets.left + pad,
    y: insets.top + pad,
    w: Math.max(1, screen.w - insets.left - insets.right - 2 * pad),
    h: Math.max(1, screen.h - insets.top - insets.bottom - 2 * pad),
  };
}

/**
 * Viewport that centres a board rectangle in the usable box. The zoom is the largest one that
 * still shows the whole block, kept inside the range. If even the range minimum would crop the
 * block, the fit zoom wins: the shot is wider, but nothing is cut off.
 */
export function frameRect(
  rect: Rect,
  screen: ScreenSize,
  insets: Insets,
  range: ZoomRange = { min: CINEMA_MIN_ZOOM, max: CINEMA_MAX_ZOOM },
  pad: number = FRAME_PAD,
): Viewport {
  const box = usableBox(screen, insets, pad);
  const fit = Math.min(box.w / Math.max(1, rect.w), box.h / Math.max(1, rect.h));
  const wanted = fit < range.min ? fit : Math.min(fit, range.max);
  // On a phone the whole page must fit the screen width, so the desktop floor (0.35) is lowered.
  const floor = screen.w <= 640 ? PHONE_MIN_ZOOM : MIN_ZOOM;
  const zoom = Math.min(MAX_ZOOM, Math.max(floor, wanted));
  if (isNarrowBoard()) {
    // Phone page: a block taller than the box at the width fit is shown from its top at the width zoom,
    // so text is never shrunk to fit the page height. The tour then moves down the page.
    const fitW = box.w / Math.max(1, rect.w);
    if (rect.h * fitW > box.h) {
      const z = Math.min(MAX_ZOOM, Math.max(floor, Math.min(fitW, range.max)));
      return { x: box.x + box.w / 2 - (rect.x + rect.w / 2) * z, y: box.y - rect.y * z, zoom: z };
    }
  }
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return {
    x: cx - (rect.x + rect.w / 2) * zoom,
    y: cy - (rect.y + rect.h / 2) * zoom,
    zoom,
  };
}

/** The establishing (wide) shot: the whole slide, fitted with the same insets. */
export function wideFrame(screen: ScreenSize, insets: Insets): Viewport {
  if (isNarrowBoard()) {
    // Phone: the page fits the screen WIDTH (the column is taller than the screen), top aligned under the toolbar.
    // The whole column, margins included, must fit the width: a frame that skips the margins lets 16 units spill off the screen.
    const page = slideSize();
    const box = usableBox(screen, insets, PHONE_FRAME_PAD);
    const zoom = Math.min(MAX_ZOOM, Math.max(PHONE_MIN_ZOOM, box.w / Math.max(1, page.w)));
    // The page's top margin (one slideMargin) sits just under the toolbar; the content starts at the box top.
    return { x: box.x + box.w / 2 - (page.w / 2) * zoom, y: box.y - slideMargin() * zoom, zoom };
  }
  return frameRect(slideFrame(), screen, insets, { min: 0, max: MAX_ZOOM }, WIDE_PAD);
}

/** Zoom reading level of a shot: true when the block is shown at a readable close-up. */
export function isCloseShot(view: Viewport): boolean {
  return view.zoom >= CINEMA_MIN_ZOOM - 1e-9;
}

/**
 * Viewport that shows every given block whole (a page switch or a fresh page): the union of the
 * blocks is fitted in the usable box with padding, so nothing is cropped by the toolbar or the chat dock.
 * The zoom never goes past the close-shot maximum. Returns null when there is nothing to show.
 */
export function fitContentFrame(rects: Rect[], screen: ScreenSize, insets: Insets): Viewport | null {
  if (rects.length === 0) return null;
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.w));
  const maxY = Math.max(...rects.map((r) => r.y + r.h));
  const union = { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
  if (isNarrowBoard()) return phoneWidthFrame(union, screen, insets);
  return frameRect(union, screen, insets, { min: 0, max: CINEMA_MAX_ZOOM });
}

/**
 * Phone: the block fits the usable WIDTH, whatever its height, and is shown from its top under the toolbar.
 * A height fit would shrink a built lesson to the space left above the bottom sheet (about 0.77 on a phone),
 * which is too small to read; the section tour then moves down the page in close windows instead.
 */
export function phoneWidthFrame(rect: Rect, screen: ScreenSize, insets: Insets, pad: number = PHONE_FRAME_PAD): Viewport {
  const box = usableBox(screen, insets, pad);
  const z = Math.min(MAX_ZOOM, Math.max(PHONE_MIN_ZOOM, box.w / Math.max(1, rect.w)));
  return { x: box.x + box.w / 2 - (rect.x + rect.w / 2) * z, y: box.y - rect.y * z, zoom: z };
}

/**
 * Phone: a block too tall to show whole at the width zoom is cut into equal stacked windows, so every
 * part of it gets its own close shot and nothing is cropped. Desktop blocks come back unchanged.
 */
export function phoneWindows(rect: Rect, screen: ScreenSize, insets: Insets, pad: number = PHONE_FRAME_PAD): Rect[] {
  if (!isNarrowBoard() || !(rect.w > 0 && rect.h > 0)) return [rect];
  const box = usableBox(screen, insets, pad);
  const fitW = box.w / Math.max(1, rect.w);
  const n = Math.max(1, Math.ceil((rect.h * fitW) / box.h - 1e-9));
  if (n <= 1) return [rect];
  const h = rect.h / n;
  return Array.from({ length: n }, (_, k) => ({ x: rect.x, y: rect.y + k * h, w: rect.w, h }));
}

/**
 * Phone: a block too tall to show whole at the width zoom is cut into equal stacked windows, so every
 * part of it gets its own close shot and nothing is cropped. Desktop blocks come back unchanged.
 */
export function phoneWindows(rect: Rect, screen: ScreenSize, insets: Insets, pad: number = PHONE_FRAME_PAD): Rect[] {
  if (!isNarrowBoard() || !(rect.w > 0 && rect.h > 0)) return [rect];
  const box = usableBox(screen, insets, pad);
  const fitW = box.w / Math.max(1, rect.w);
  const n = Math.max(1, Math.ceil((rect.h * fitW) / box.h - 1e-9));
  if (n <= 1) return [rect];
  const h = rect.h / n;
  return Array.from({ length: n }, (_, k) => ({ x: rect.x, y: rect.y + k * h, w: rect.w, h }));
}
