/**
 * Deterministic placement for the AI Teacher. Every new element gets a rectangle
 * that is inside the slide, does not overlap what is already there, and sits in
 * the region the model asked for (or the next free place in reading order).
 * The model never has to guess pixels; raw coordinates are accepted but sanitized.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SLIDE_W = 1600;
export const SLIDE_H = 900;
export const SLIDE_MARGIN = 40;
/** Space kept between two elements so text never touches a neighbour. */
export const PLACE_GAP = 16;
/** Scan step for free-space search, in board units. */
const SCAN_STEP = 20;

export const REGION_NAMES = [
  'auto', 'title', 'body', 'left', 'right', 'center', 'full', 'below',
  'top-left', 'top-right', 'bottom-left', 'bottom-right',
] as const;
export type RegionName = (typeof REGION_NAMES)[number];

/** Named areas of one slide. Coordinates are in board units. */
export const SLIDE_REGIONS: Record<Exclude<RegionName, 'below'>, Rect> = {
  auto: { x: SLIDE_MARGIN, y: SLIDE_MARGIN, w: SLIDE_W - 2 * SLIDE_MARGIN, h: SLIDE_H - 2 * SLIDE_MARGIN },
  full: { x: SLIDE_MARGIN, y: SLIDE_MARGIN, w: SLIDE_W - 2 * SLIDE_MARGIN, h: SLIDE_H - 2 * SLIDE_MARGIN },
  title: { x: SLIDE_MARGIN, y: SLIDE_MARGIN, w: SLIDE_W - 2 * SLIDE_MARGIN, h: 120 },
  body: { x: SLIDE_MARGIN, y: 180, w: SLIDE_W - 2 * SLIDE_MARGIN, h: SLIDE_H - 180 - SLIDE_MARGIN },
  left: { x: SLIDE_MARGIN, y: 180, w: 740, h: SLIDE_H - 180 - SLIDE_MARGIN },
  right: { x: 820, y: 180, w: 740, h: SLIDE_H - 180 - SLIDE_MARGIN },
  center: { x: 200, y: 200, w: 1200, h: 600 },
  'top-left': { x: SLIDE_MARGIN, y: 180, w: 740, h: 340 },
  'top-right': { x: 820, y: 180, w: 740, h: 340 },
  'bottom-left': { x: SLIDE_MARGIN, y: 540, w: 740, h: 320 },
  'bottom-right': { x: 820, y: 540, w: 740, h: 320 },
};

/** Area a region covers. `below` depends on the page: it starts under the lowest element. */
export function regionRect(name: RegionName, occupied: Rect[] = []): Rect {
  if (name !== 'below') return { ...SLIDE_REGIONS[name] };
  const lowest = occupied.reduce((max, r) => Math.max(max, r.y + r.h), 0);
  const y = Math.min(SLIDE_H - SLIDE_MARGIN, lowest + PLACE_GAP);
  return { x: SLIDE_MARGIN, y, w: SLIDE_W - 2 * SLIDE_MARGIN, h: Math.max(0, SLIDE_H - SLIDE_MARGIN - y) };
}

/**
 * Sanitize a number the model sent. Numeric strings are read, NaN, Infinity and
 * anything not a number become undefined (= let the board place it), and numbers
 * outside the range are clamped.
 */
export function sanitizeNumber(value: unknown, min: number, max: number): number | undefined {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, n));
}

/** Keep a rectangle inside the slide margins. A rectangle too big for the slide is shrunk. */
export function clampRect(rect: Rect): Rect {
  const maxW = SLIDE_W - 2 * SLIDE_MARGIN;
  const maxH = SLIDE_H - 2 * SLIDE_MARGIN;
  const w = Math.min(Math.max(1, rect.w), maxW);
  const h = Math.min(Math.max(1, rect.h), maxH);
  const x = Math.min(Math.max(SLIDE_MARGIN, rect.x), SLIDE_W - SLIDE_MARGIN - w);
  const y = Math.min(Math.max(SLIDE_MARGIN, rect.y), SLIDE_H - SLIDE_MARGIN - h);
  return { x, y, w, h };
}

/** True when two rectangles are closer than the gap (or overlap). */
export function collides(a: Rect, b: Rect, gap = PLACE_GAP): boolean {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

export function insideRect(inner: Rect, outer: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

/** Union of rectangles, or null for none. */
export function unionRect(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const x1 = Math.min(...rects.map((r) => r.x));
  const y1 = Math.min(...rects.map((r) => r.y));
  const x2 = Math.max(...rects.map((r) => r.x + r.w));
  const y2 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/**
 * First free spot for a w x h box inside `area`, scanning in reading order:
 * top to bottom, and from the right for Arabic (right-to-left), from the left otherwise.
 * Returns null when nothing fits without touching an occupied rectangle.
 */
export function findSlot(occupied: Rect[], w: number, h: number, area: Rect, rtl: boolean): Rect | null {
  const maxY = area.y + area.h - h;
  const minX = area.x;
  const maxX = area.x + area.w - w;
  if (maxY < area.y || maxX < minX) return null;
  // Candidate positions: a regular grid plus the exact edge just past each occupied rectangle,
  // so a box that only just fits under a block is found (a grid alone can step over that spot).
  const ySet = new Set<number>();
  const xSet = new Set<number>();
  for (let y = area.y; y <= maxY + 0.5; y += SCAN_STEP) ySet.add(y);
  for (let x = minX; x <= maxX + 0.5; x += SCAN_STEP) xSet.add(x);
  ySet.add(maxY);
  xSet.add(maxX);
  for (const o of occupied) {
    const below = o.y + o.h + PLACE_GAP;
    const beside = o.x + o.w + PLACE_GAP;
    if (below >= area.y && below <= maxY + 0.5) ySet.add(below);
    if (beside >= minX && beside <= maxX + 0.5) xSet.add(beside);
  }
  const ys = [...ySet].sort((a, b) => a - b);
  const xs = [...xSet].sort((a, b) => a - b);
  if (rtl) xs.reverse();
  for (const y of ys) {
    for (const x of xs) {
      const rect = { x, y, w, h };
      if (!occupied.some((o) => collides(rect, o))) return rect;
    }
  }
  return null;
}

export interface PlaceRequest {
  w: number;
  h: number;
  x?: unknown;
  y?: unknown;
  region?: RegionName;
}

/**
 * Resolve where a new element goes.
 * - Explicit x and y (after sanitizing) are honoured when the spot is free and inside the slide;
 *   otherwise the element moves to the nearest free spot in its region.
 * - Otherwise the region (default `auto`) is searched in reading order.
 * - Returns null when the region is full, so the caller can start the next slide.
 */
export function resolvePlacement(occupied: Rect[], request: PlaceRequest, rtl: boolean): Rect | null {
  const w = Math.min(Math.max(1, request.w), SLIDE_W - 2 * SLIDE_MARGIN);
  const h = Math.min(Math.max(1, request.h), SLIDE_H - 2 * SLIDE_MARGIN);
  const area = regionRect(request.region ?? 'auto', occupied);
  const x = sanitizeNumber(request.x, -4000, 4000);
  const y = sanitizeNumber(request.y, -4000, 4000);
  if (x !== undefined && y !== undefined) {
    const wanted = clampRect({ x, y, w, h });
    if (!occupied.some((o) => collides(wanted, o))) return wanted;
    // Honour the wish as far as possible: search the requested region, else the whole slide.
    const near = findSlot(occupied, w, h, regionRect(request.region ?? 'auto', occupied), rtl);
    return near ?? findSlot(occupied, w, h, SLIDE_REGIONS.full, rtl);
  }
  if (area.h < h || area.w < w) {
    // A named region too small for this box falls back to the whole slide.
    return findSlot(occupied, w, h, SLIDE_REGIONS.full, rtl);
  }
  const found = findSlot(occupied, w, h, area, rtl);
  if (found) return found;
  if (request.region && request.region !== 'auto' && request.region !== 'full') {
    return findSlot(occupied, w, h, SLIDE_REGIONS.full, rtl);
  }
  return null;
}

/** Sanitized camera targets for the board state: a region name or a rectangle. */
export const isRegionName = (value: unknown): value is RegionName =>
  typeof value === 'string' && (REGION_NAMES as readonly string[]).includes(value);
